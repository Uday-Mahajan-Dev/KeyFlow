import { KEYFLOW_ACTIONS, getActionById } from '../actions/actionRegistry';
import { evaluateShortcutConflict } from '../core/conflictDetector';
import {
  applyImportedProfile,
  exportProfile,
  type KeyFlowProfile,
  type ProfileImportSummary,
} from '../core/profileManager';
import {
  readKeybindingsFile,
  removeKeyFlowBinding,
  resetKeyFlowBindings,
  upsertKeyFlowBinding,
} from '../core/keybindingsFile';
import type { SettingsStore } from '../core/settingsStore';
import {
  ShortcutParseError,
  formatShortcutForDisplay,
  normalizeShortcut,
} from '../core/shortcutNormalizer';
import type { ActionDefinition } from '../types/actions';
import type { HostEnvironment } from '../types/host';
import type {
  ConflictAssessment,
  ExtensionKeybindingContribution,
} from '../types/keybindings';

export interface ActionViewModel {
  readonly action: ActionDefinition;
  readonly shortcut: string | null;
  readonly displayShortcut: string | null;
  readonly enabled: boolean;
  readonly assessment: ConflictAssessment | null;
}

export interface ManagerStatePayload {
  readonly host: {
    readonly kind: HostEnvironment['kind'];
    readonly appName: string;
    readonly platform: HostEnvironment['platform'];
    readonly keybindingsPath: string;
    readonly isAntigravityExtensionActive: boolean;
  };
  readonly verificationLimitationNote: string;
  readonly actions: readonly ActionViewModel[];
}

export type WebviewToHostMessage =
  | { readonly type: 'ready' }
  | { readonly type: 'checkConflict'; readonly actionId: string; readonly shortcut: string }
  | { readonly type: 'saveShortcut'; readonly actionId: string; readonly shortcut: string }
  | { readonly type: 'removeShortcut'; readonly actionId: string }
  | { readonly type: 'toggleEnabled'; readonly actionId: string; readonly enabled: boolean }
  | { readonly type: 'resetDefaults' }
  | { readonly type: 'exportProfile' }
  | { readonly type: 'importProfile' };

export type HostToWebviewMessage =
  | { readonly type: 'state'; readonly payload: ManagerStatePayload }
  | {
      readonly type: 'conflictResult';
      readonly actionId: string;
      readonly displayShortcut: string;
      readonly assessment: ConflictAssessment;
    }
  | {
      readonly type: 'profileResult';
      readonly message: string;
      readonly summary?: ProfileImportSummary;
    }
  | {
      readonly type: 'error';
      readonly message: string;
      readonly assessment?: ConflictAssessment;
    };

export interface ControllerDependencies {
  readonly host: HostEnvironment;
  readonly store: SettingsStore;
  readonly getExtensionContributions: () => readonly ExtensionKeybindingContribution[];
}

const VERIFICATION_LIMITATION_NOTE =
  'Conflict checks inspect KeyFlow assignments, protected OS/editor/Antigravity shortcuts, user keybindings.json, installed extension manifests, and a curated VS Code default snapshot. Arbitrary `when` expressions and compiled runtime keybindings cannot be fully evaluated via the Extension API.';

function buildWhenClause(action: ActionDefinition): string {
  const enabledKey = `keyflow.enabled.${action.id}`;
  return action.defaultWhen
    ? `${action.defaultWhen} && ${enabledKey}`
    : enabledKey;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseWebviewMessage(raw: unknown): WebviewToHostMessage | null {
  if (!isPlainObject(raw) || typeof raw.type !== 'string') {
    return null;
  }

  switch (raw.type) {
    case 'ready':
    case 'resetDefaults':
      return { type: raw.type };
    case 'checkConflict':
    case 'saveShortcut':
      if (typeof raw.actionId === 'string' && typeof raw.shortcut === 'string') {
        return { type: raw.type, actionId: raw.actionId, shortcut: raw.shortcut };
      }
      return null;
    case 'removeShortcut':
      if (typeof raw.actionId === 'string') {
        return { type: 'removeShortcut', actionId: raw.actionId };
      }
      return null;
    case 'toggleEnabled':
      if (typeof raw.actionId === 'string' && typeof raw.enabled === 'boolean') {
        return { type: 'toggleEnabled', actionId: raw.actionId, enabled: raw.enabled };
      }
      return null;
    default:
      return null;
  }
}

export class KeyFlowPanelController {
  constructor(private readonly deps: ControllerDependencies) {}

  public async buildStatePayload(): Promise<ManagerStatePayload> {
    const userKb = await readKeybindingsFile(this.deps.host.keybindingsPath);
    const extensions = this.deps.getExtensionContributions();
    const allAssignments = this.deps.store.getAllAssignments();

    const actions: ActionViewModel[] = KEYFLOW_ACTIONS.map((action) => {
      const saved = this.deps.store.getAssignment(action.id);
      if (!saved) {
        return {
          action,
          shortcut: null,
          displayShortcut: null,
          enabled: false,
          assessment: null,
        };
      }

      let displayShortcut: string | null = saved.shortcut;
      let assessment: ConflictAssessment | null = null;
      try {
        displayShortcut = formatShortcutForDisplay(
          saved.shortcut,
          this.deps.host.platform,
        );
        assessment = evaluateShortcutConflict({
          shortcut: saved.shortcut,
          targetCommand: action.command,
          targetWhen: action.defaultWhen,
          platform: this.deps.host.platform,
          isAntigravityActive: this.deps.host.isAntigravityExtensionActive,
          keyFlowAssignments: allAssignments,
          userKeybindings: userKb,
          extensionContributions: extensions,
        });
      } catch {
        assessment = {
          status: 'unverified',
          normalizedShortcut: saved.shortcut,
          findings: [],
          summary: 'Saved shortcut could not be parsed.',
          canAssign: false,
          verificationNote: VERIFICATION_LIMITATION_NOTE,
        };
      }

      return {
        action,
        shortcut: saved.shortcut,
        displayShortcut,
        enabled: saved.enabled,
        assessment,
      };
    });

    return {
      host: {
        kind: this.deps.host.kind,
        appName: this.deps.host.appName,
        platform: this.deps.host.platform,
        keybindingsPath: this.deps.host.keybindingsPath,
        isAntigravityExtensionActive: this.deps.host.isAntigravityExtensionActive,
      },
      verificationLimitationNote: VERIFICATION_LIMITATION_NOTE,
      actions,
    };
  }

  public async handleMessage(raw: unknown): Promise<HostToWebviewMessage> {
    const msg = parseWebviewMessage(raw);
    if (!msg) {
      return { type: 'error', message: 'Invalid request payload.' };
    }

    switch (msg.type) {
      case 'ready':
        return { type: 'state', payload: await this.buildStatePayload() };

      case 'checkConflict':
        return this.handleCheckConflict(msg.actionId, msg.shortcut);

      case 'saveShortcut':
        return this.handleSaveShortcut(msg.actionId, msg.shortcut);

      case 'removeShortcut':
        return this.handleRemoveShortcut(msg.actionId);

      case 'toggleEnabled':
        return this.handleToggleEnabled(msg.actionId, msg.enabled);

      case 'resetDefaults':
        return this.handleResetDefaults();

      case 'exportProfile':
      case 'importProfile':
        return {
          type: 'error',
          message: 'Profile file dialogs must be handled by the host panel.',
        };
    }
  }

  public exportProfileData(): KeyFlowProfile {
    return exportProfile(
      this.deps.store.getAllAssignments(),
      this.deps.host.appName,
    );
  }

  public async importProfileJson(
    rawJson: string,
  ): Promise<ProfileImportSummary> {
    return applyImportedProfile({
      rawJson,
      keybindingsPath: this.deps.host.keybindingsPath,
      store: this.deps.store,
      platform: this.deps.host.platform,
      isAntigravityActive: this.deps.host.isAntigravityExtensionActive,
      extensionContributions: this.deps.getExtensionContributions(),
    });
  }

  private async handleCheckConflict(
    actionId: string,
    shortcut: string,
  ): Promise<HostToWebviewMessage> {
    const action = getActionById(actionId);
    if (!action) {
      return { type: 'error', message: `Unknown action "${actionId}".` };
    }

    try {
      const normalized = normalizeShortcut(shortcut, this.deps.host.platform);
      const userKb = await readKeybindingsFile(this.deps.host.keybindingsPath);
      const assessment = evaluateShortcutConflict({
        shortcut: normalized.canonical,
        targetCommand: action.command,
        targetWhen: action.defaultWhen,
        platform: this.deps.host.platform,
        isAntigravityActive: this.deps.host.isAntigravityExtensionActive,
        keyFlowAssignments: this.deps.store.getAllAssignments(),
        userKeybindings: userKb,
        extensionContributions: this.deps.getExtensionContributions(),
      });

      return {
        type: 'conflictResult',
        actionId,
        displayShortcut: formatShortcutForDisplay(
          normalized,
          this.deps.host.platform,
        ),
        assessment,
      };
    } catch (err) {
      if (err instanceof ShortcutParseError) {
        return { type: 'error', message: err.message };
      }
      return {
        type: 'error',
        message: `Failed to evaluate shortcut: ${(err as Error).message}`,
      };
    }
  }

  private async handleSaveShortcut(
    actionId: string,
    shortcut: string,
  ): Promise<HostToWebviewMessage> {
    const action = getActionById(actionId);
    if (!action) {
      return { type: 'error', message: `Unknown action "${actionId}".` };
    }

    let normalized;
    try {
      normalized = normalizeShortcut(shortcut, this.deps.host.platform);
    } catch (err) {
      return {
        type: 'error',
        message: err instanceof Error ? err.message : 'Invalid shortcut.',
      };
    }

    const userKb = await readKeybindingsFile(this.deps.host.keybindingsPath);
    const assessment = evaluateShortcutConflict({
      shortcut: normalized.canonical,
      targetCommand: action.command,
      targetWhen: action.defaultWhen,
      platform: this.deps.host.platform,
      isAntigravityActive: this.deps.host.isAntigravityExtensionActive,
      keyFlowAssignments: this.deps.store.getAllAssignments(),
      userKeybindings: userKb,
      extensionContributions: this.deps.getExtensionContributions(),
    });

    if (!assessment.canAssign) {
      return {
        type: 'error',
        message: assessment.summary,
        assessment,
      };
    }

    const whenClause = buildWhenClause(action);
    const writeRes = await upsertKeyFlowBinding(
      this.deps.host.keybindingsPath,
      {
        key: normalized.canonical,
        command: action.command,
        when: whenClause,
      },
      userKb.contentHash,
    );

    if (!writeRes.ok) {
      return {
        type: 'error',
        message: writeRes.error ?? 'Failed to update keybindings.json.',
      };
    }

    await this.deps.store.setAssignment({
      actionId: action.id,
      command: action.command,
      shortcut: normalized.canonical,
      when: whenClause,
      enabled: true,
    });

    return { type: 'state', payload: await this.buildStatePayload() };
  }

  private async handleRemoveShortcut(
    actionId: string,
  ): Promise<HostToWebviewMessage> {
    const action = getActionById(actionId);
    if (!action) {
      return { type: 'error', message: `Unknown action "${actionId}".` };
    }

    const userKb = await readKeybindingsFile(this.deps.host.keybindingsPath);
    if (!userKb.ok) {
      return {
        type: 'error',
        message: userKb.error ?? 'Cannot read keybindings.json.',
      };
    }

    const removeRes = await removeKeyFlowBinding(
      this.deps.host.keybindingsPath,
      action.command,
      userKb.contentHash,
    );
    if (!removeRes.ok) {
      return {
        type: 'error',
        message: removeRes.error ?? 'Failed to remove shortcut from keybindings.json.',
      };
    }

    await this.deps.store.removeAssignment(action.id);
    return { type: 'state', payload: await this.buildStatePayload() };
  }

  private async handleToggleEnabled(
    actionId: string,
    enabled: boolean,
  ): Promise<HostToWebviewMessage> {
    const action = getActionById(actionId);
    if (!action) {
      return { type: 'error', message: `Unknown action "${actionId}".` };
    }

    const updated = await this.deps.store.setEnabled(actionId, enabled);
    if (!updated) {
      return {
        type: 'error',
        message: `No shortcut assigned to "${action.title}".`,
      };
    }

    return { type: 'state', payload: await this.buildStatePayload() };
  }

  private async handleResetDefaults(): Promise<HostToWebviewMessage> {
    const userKb = await readKeybindingsFile(this.deps.host.keybindingsPath);
    if (!userKb.ok) {
      return {
        type: 'error',
        message: userKb.error ?? 'Cannot read keybindings.json.',
      };
    }

    const resetRes = await resetKeyFlowBindings(
      this.deps.host.keybindingsPath,
      userKb.contentHash,
    );
    if (!resetRes.ok) {
      return {
        type: 'error',
        message: resetRes.error ?? 'Failed to reset KeyFlow keybindings.',
      };
    }

    await this.deps.store.clearAll();
    return { type: 'state', payload: await this.buildStatePayload() };
  }
}
