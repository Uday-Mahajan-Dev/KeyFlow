import { getActionById } from '../actions/actionRegistry';
import type { TargetPlatform } from '../types/host';
import type {
  ConflictStatus,
  ExtensionKeybindingContribution,
  KeyFlowAssignment,
} from '../types/keybindings';
import { evaluateShortcutConflict } from './conflictDetector';
import {
  readKeybindingsFile,
  upsertKeyFlowBinding,
} from './keybindingsFile';
import type { SettingsStore } from './settingsStore';
import {
  normalizeShortcut,
  toTargetPlatform,
} from './shortcutNormalizer';

export const PROFILE_SCHEMA_VERSION = 1 as const;

export interface ExportedProfileEntry {
  readonly actionId: string;
  readonly shortcut: string;
  readonly when?: string;
  readonly enabled: boolean;
}

export interface KeyFlowProfile {
  readonly schemaVersion: typeof PROFILE_SCHEMA_VERSION;
  readonly exportedAt: string;
  readonly sourceHost: string;
  readonly assignments: readonly ExportedProfileEntry[];
}

export interface ProfileValidationResult {
  readonly ok: boolean;
  readonly validEntries: readonly ExportedProfileEntry[];
  readonly invalidReasons: readonly string[];
  readonly error?: string;
}

export interface ProfileImportConflict {
  readonly actionId: string;
  readonly shortcut: string;
  readonly status: ConflictStatus;
  readonly reason: string;
}

export interface ProfileImportSummary {
  readonly ok: boolean;
  readonly imported: readonly string[];
  readonly skipped: ReadonlyArray<{ readonly actionId: string; readonly reason: string }>;
  readonly conflicts: readonly ProfileImportConflict[];
  readonly invalid: readonly string[];
  readonly error?: string;
}

export function exportProfile(
  assignments: readonly KeyFlowAssignment[],
  sourceHost: string,
): KeyFlowProfile {
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    sourceHost,
    assignments: assignments.map((a) => ({
      actionId: a.actionId,
      shortcut: a.shortcut,
      ...(a.when ? { when: a.when } : {}),
      enabled: a.enabled,
    })),
  };
}

export function parseAndValidateProfile(
  rawJson: string,
  platform: TargetPlatform = toTargetPlatform(),
): ProfileValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      validEntries: [],
      invalidReasons: [],
      error: `Invalid JSON in profile: ${(err as Error).message}`,
    };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      validEntries: [],
      invalidReasons: [],
      error: 'Profile root must be a JSON object.',
    };
  }

  const record = parsed as Record<string, unknown>;
  if (record.schemaVersion !== PROFILE_SCHEMA_VERSION) {
    return {
      ok: false,
      validEntries: [],
      invalidReasons: [],
      error: `Unsupported profile schemaVersion: ${String(record.schemaVersion)}.`,
    };
  }

  if (!Array.isArray(record.assignments)) {
    return {
      ok: false,
      validEntries: [],
      invalidReasons: [],
      error: 'Profile "assignments" must be an array.',
    };
  }

  const validEntries: ExportedProfileEntry[] = [];
  const invalidReasons: string[] = [];
  const seenActionIds = new Set<string>();

  for (let i = 0; i < record.assignments.length; i++) {
    const item = record.assignments[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      invalidReasons.push(`Entry #${i + 1}: must be an object.`);
      continue;
    }

    const actionId = item.actionId;
    const shortcut = item.shortcut;
    const enabled = typeof item.enabled === 'boolean' ? item.enabled : true;
    const when = typeof item.when === 'string' ? item.when : undefined;

    if (typeof actionId !== 'string' || !getActionById(actionId)) {
      invalidReasons.push(
        `Entry #${i + 1}: unknown or invalid actionId "${String(actionId)}".`,
      );
      continue;
    }

    if (seenActionIds.has(actionId)) {
      invalidReasons.push(
        `Entry #${i + 1}: duplicate actionId "${actionId}" in profile.`,
      );
      continue;
    }

    if (typeof shortcut !== 'string') {
      invalidReasons.push(
        `Entry #${i + 1} (${actionId}): shortcut must be a string.`,
      );
      continue;
    }

    try {
      const normalized = normalizeShortcut(shortcut, platform);
      seenActionIds.add(actionId);
      validEntries.push({
        actionId,
        shortcut: normalized.canonical,
        ...(when ? { when } : {}),
        enabled,
      });
    } catch (err) {
      invalidReasons.push(
        `Entry #${i + 1} (${actionId}): ${(err as Error).message}`,
      );
    }
  }

  return {
    ok: true,
    validEntries,
    invalidReasons,
  };
}

export interface ImportProfileOptions {
  readonly rawJson: string;
  readonly keybindingsPath: string;
  readonly store: SettingsStore;
  readonly platform: TargetPlatform;
  readonly isAntigravityActive: boolean;
  readonly extensionContributions: readonly ExtensionKeybindingContribution[];
}

export async function applyImportedProfile(
  options: ImportProfileOptions,
): Promise<ProfileImportSummary> {
  const validation = parseAndValidateProfile(options.rawJson, options.platform);
  if (!validation.ok) {
    return {
      ok: false,
      imported: [],
      skipped: [],
      conflicts: [],
      invalid: [...validation.invalidReasons],
      error: validation.error,
    };
  }

  const userKb = await readKeybindingsFile(options.keybindingsPath);
  if (!userKb.ok) {
    return {
      ok: false,
      imported: [],
      skipped: [],
      conflicts: [],
      invalid: [...validation.invalidReasons],
      error:
        userKb.error ??
        'Cannot import profile: keybindings.json is malformed or unreadable.',
    };
  }

  const imported: string[] = [];
  const skipped: Array<{ actionId: string; reason: string }> = [];
  const conflicts: ProfileImportConflict[] = [];

  for (const entry of validation.validEntries) {
    const action = getActionById(entry.actionId);
    if (!action) {
      skipped.push({ actionId: entry.actionId, reason: 'Unknown action.' });
      continue;
    }

    const assessment = evaluateShortcutConflict({
      shortcut: entry.shortcut,
      targetCommand: action.command,
      targetWhen: action.defaultWhen,
      platform: options.platform,
      isAntigravityActive: options.isAntigravityActive,
      keyFlowAssignments: options.store.getAllAssignments(),
      userKeybindings: userKb,
      extensionContributions: options.extensionContributions,
    });

    if (!assessment.canAssign) {
      conflicts.push({
        actionId: entry.actionId,
        shortcut: entry.shortcut,
        status: assessment.status,
        reason: assessment.summary,
      });
      skipped.push({
        actionId: entry.actionId,
        reason: assessment.summary,
      });
      continue;
    }

    const whenClause =
      entry.when ??
      (action.defaultWhen
        ? `${action.defaultWhen} && keyflow.enabled.${action.id}`
        : `keyflow.enabled.${action.id}`);

    const writeRes = await upsertKeyFlowBinding(options.keybindingsPath, {
      key: entry.shortcut,
      command: action.command,
      when: whenClause,
    });

    if (!writeRes.ok) {
      skipped.push({
        actionId: entry.actionId,
        reason: writeRes.error ?? 'Failed to write keybindings.json.',
      });
      continue;
    }

    await options.store.setAssignment({
      actionId: action.id,
      command: action.command,
      shortcut: entry.shortcut,
      when: whenClause,
      enabled: entry.enabled,
    });

    imported.push(action.id);
  }

  return {
    ok: true,
    imported,
    skipped,
    conflicts,
    invalid: [...validation.invalidReasons],
  };
}
