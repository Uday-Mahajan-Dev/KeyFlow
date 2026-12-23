import type { TargetPlatform } from '../types/host';
import type {
  ConflictAssessment,
  ConflictFinding,
  ConflictStatus,
  ExtensionKeybindingContribution,
  KeybindingEntry,
  KeyFlowAssignment,
} from '../types/keybindings';
import { getDefaultShortcutSnapshot } from './defaultShortcutsSnap';
import { isKeyFlowOwnedCommand } from './keybindingsFile';
import { findReservedShortcut } from './reservedShortcuts';
import {
  hasChordPrefixConflict,
  normalizeShortcut,
  toTargetPlatform,
} from './shortcutNormalizer';

export interface ConflictDetectionInput {
  readonly shortcut: string;
  readonly targetCommand: string;
  readonly targetWhen?: string;
  readonly platform?: TargetPlatform;
  readonly isAntigravityActive?: boolean;
  readonly keyFlowAssignments?: readonly KeyFlowAssignment[];
  readonly userKeybindings?: {
    readonly ok: boolean;
    readonly entries: readonly KeybindingEntry[];
    readonly error?: string;
  };
  readonly extensionContributions?: readonly ExtensionKeybindingContribution[];
}

const KNOWN_DISJOINT_FOCUS_GROUPS: readonly (readonly string[])[] = [
  [
    'editorTextFocus',
    'filesExplorerFocus',
    'terminalFocus',
    'sideBarFocus',
    'notebookEditorFocused',
  ],
  ['editorFocus', 'filesExplorerFocus', 'terminalFocus'],
];

function extractSimpleTokens(whenClause: string): Set<string> {
  return new Set(
    whenClause
      .split(/&&|\|\|/)
      .map((part) => part.trim())
      .filter((part) => /^[!]?[a-zA-Z0-9_.]+$/.test(part)),
  );
}

/**
 * Conservative static `when` clause overlap check.
 * Arbitrary `when` expressions and runtime contexts cannot be fully evaluated statically,
 * so this only marks two clauses as disjoint when they contain explicit contradictions
 * (e.g. `X` vs `!X` or mutually exclusive focus contexts).
 */
export function areWhenClausesClearlyDisjoint(
  whenA?: string,
  whenB?: string,
): boolean {
  const a = whenA?.trim();
  const b = whenB?.trim();
  if (!a || !b) {
    return false;
  }

  const tokensA = extractSimpleTokens(a);
  const tokensB = extractSimpleTokens(b);

  for (const token of tokensA) {
    const negated = token.startsWith('!') ? token.slice(1) : `!${token}`;
    if (tokensB.has(negated)) {
      return true;
    }
  }

  for (const group of KNOWN_DISJOINT_FOCUS_GROUPS) {
    const inA = group.filter((ctx) => tokensA.has(ctx));
    const inB = group.filter((ctx) => tokensB.has(ctx));
    if (
      inA.length > 0 &&
      inB.length > 0 &&
      inA.every((ctx) => !inB.includes(ctx))
    ) {
      return true;
    }
  }

  return false;
}

function resolveExtensionKeyForPlatform(
  ext: ExtensionKeybindingContribution,
  platform: TargetPlatform,
): string | undefined {
  if (platform === 'darwin' && ext.mac) {
    return ext.mac;
  }
  if (platform === 'win32' && ext.win) {
    return ext.win;
  }
  if (platform === 'linux' && ext.linux) {
    return ext.linux;
  }
  return ext.key;
}

function resolveUserEntryKeyForPlatform(
  entry: KeybindingEntry,
  platform: TargetPlatform,
): string {
  if (platform === 'darwin' && entry.mac) {
    return entry.mac;
  }
  if (platform === 'win32' && entry.win) {
    return entry.win;
  }
  if (platform === 'linux' && entry.linux) {
    return entry.linux;
  }
  return entry.key;
}

function tryNormalize(
  rawKey: string,
  platform: TargetPlatform,
): ReturnType<typeof normalizeShortcut> | null {
  try {
    return normalizeShortcut(rawKey, platform);
  } catch {
    return null;
  }
}

export function evaluateShortcutConflict(
  input: ConflictDetectionInput,
): ConflictAssessment {
  const platform = input.platform ?? toTargetPlatform();
  const normalizedTarget = normalizeShortcut(input.shortcut, platform);
  const findings: ConflictFinding[] = [];

  // Layer 2: Protected OS / Editor / Antigravity shortcuts
  const reserved = findReservedShortcut(
    normalizedTarget.canonical,
    platform,
    Boolean(input.isAntigravityActive),
  );
  if (reserved) {
    findings.push({
      source: reserved.category === 'antigravity' ? 'antigravity' : 'reserved',
      severity: 'blocked',
      key: normalizedTarget.canonical,
      reason: `Protected ${reserved.category === 'antigravity' ? 'Antigravity' : 'OS/Editor'} shortcut (${reserved.reason}).`,
    });
  }

  // Layer 1: KeyFlow internal assignments
  for (const assignment of input.keyFlowAssignments ?? []) {
    if (!assignment.enabled || assignment.command === input.targetCommand) {
      continue;
    }
    const otherNorm = tryNormalize(assignment.shortcut, platform);
    if (!otherNorm) {
      continue;
    }

    if (otherNorm.canonical === normalizedTarget.canonical) {
      const disjoint = areWhenClausesClearlyDisjoint(
        input.targetWhen,
        assignment.when,
      );
      findings.push({
        source: 'keyflow',
        severity: disjoint ? 'contextual' : 'conflicting',
        command: assignment.command,
        key: otherNorm.canonical,
        when: assignment.when,
        reason: disjoint
          ? `Shares shortcut with KeyFlow action "${assignment.actionId}" in a disjoint context.`
          : `Duplicate KeyFlow assignment already bound to "${assignment.actionId}".`,
      });
    } else if (hasChordPrefixConflict(normalizedTarget, otherNorm)) {
      findings.push({
        source: 'keyflow',
        severity: 'contextual',
        command: assignment.command,
        key: otherNorm.canonical,
        when: assignment.when,
        reason: `Chord-prefix overlap with KeyFlow action "${assignment.actionId}" (${otherNorm.canonical}).`,
      });
    }
  }

  // Layer 3: User keybindings.json & installed extensions
  const unboundPairs = new Set<string>();
  const userKb = input.userKeybindings;

  if (!userKb || !userKb.ok) {
    findings.push({
      source: 'verification-gap',
      severity: 'unverified',
      key: normalizedTarget.canonical,
      reason:
        userKb?.error ??
        'User keybindings.json could not be read or parsed; conflict status is unverified.',
    });
  } else {
    for (const entry of userKb.entries) {
      const entryKey = resolveUserEntryKeyForPlatform(entry, platform);
      const entryNorm = tryNormalize(entryKey, platform);
      if (!entryNorm) {
        continue;
      }

      if (entry.command.startsWith('-')) {
        unboundPairs.add(`${entry.command.slice(1)}::${entryNorm.canonical}`);
        continue;
      }

      if (isKeyFlowOwnedCommand(entry.command)) {
        continue;
      }

      if (entryNorm.canonical === normalizedTarget.canonical) {
        const disjoint = areWhenClausesClearlyDisjoint(
          input.targetWhen,
          entry.when,
        );
        findings.push({
          source: 'user-keybindings',
          severity: disjoint ? 'contextual' : 'conflicting',
          command: entry.command,
          key: entryNorm.canonical,
          when: entry.when,
          reason: disjoint
            ? `Shares shortcut with user keybinding "${entry.command}" in a disjoint context.`
            : `Conflicts with existing user keybinding "${entry.command}" in keybindings.json.`,
        });
      } else if (hasChordPrefixConflict(normalizedTarget, entryNorm)) {
        findings.push({
          source: 'user-keybindings',
          severity: 'contextual',
          command: entry.command,
          key: entryNorm.canonical,
          when: entry.when,
          reason: `Chord-prefix overlap with user keybinding "${entry.command}" (${entryNorm.canonical}).`,
        });
      }
    }
  }

  for (const ext of input.extensionContributions ?? []) {
    if (isKeyFlowOwnedCommand(ext.command)) {
      continue;
    }
    const rawExtKey = resolveExtensionKeyForPlatform(ext, platform);
    if (!rawExtKey) {
      continue;
    }
    const extNorm = tryNormalize(rawExtKey, platform);
    if (!extNorm) {
      continue;
    }
    if (unboundPairs.has(`${ext.command}::${extNorm.canonical}`)) {
      continue;
    }

    if (extNorm.canonical === normalizedTarget.canonical) {
      const disjoint = areWhenClausesClearlyDisjoint(
        input.targetWhen,
        ext.when,
      );
      findings.push({
        source: 'extension',
        severity: disjoint ? 'contextual' : 'conflicting',
        command: ext.command,
        owner: ext.extensionId,
        key: extNorm.canonical,
        when: ext.when,
        reason: disjoint
          ? `Shares shortcut with extension "${ext.extensionId}" (${ext.command}) in a disjoint context.`
          : `Conflicts with extension "${ext.extensionId}" (${ext.command}).`,
      });
    } else if (hasChordPrefixConflict(normalizedTarget, extNorm)) {
      findings.push({
        source: 'extension',
        severity: 'contextual',
        command: ext.command,
        owner: ext.extensionId,
        key: extNorm.canonical,
        when: ext.when,
        reason: `Chord-prefix overlap with extension "${ext.extensionId}" (${extNorm.canonical}).`,
      });
    }
  }

  // Layer 4: Best-effort VS Code built-in default snapshot
  for (const def of getDefaultShortcutSnapshot(platform)) {
    if (unboundPairs.has(`${def.command}::${def.key}`)) {
      continue;
    }
    if (def.key === normalizedTarget.canonical) {
      const disjoint = areWhenClausesClearlyDisjoint(
        input.targetWhen,
        def.when,
      );
      findings.push({
        source: 'vscode-default-snapshot',
        severity: disjoint ? 'contextual' : 'conflicting',
        command: def.command,
        key: def.key,
        when: def.when,
        reason: disjoint
          ? `Matches built-in default "${def.description}" (${def.command}) in a disjoint context.`
          : `Likely conflicts with built-in default "${def.description}" (${def.command}).`,
      });
    }
  }

  const status = resolveOverallStatus(findings);
  const canAssign = status === 'available' || status === 'contextual';
  const verificationNote =
    'Arbitrary `when` expressions and VS Code internal runtime keybindings cannot be fully evaluated via the Extension API.';

  return {
    status,
    normalizedShortcut: normalizedTarget.canonical,
    findings,
    summary: buildSummary(status, findings),
    canAssign,
    verificationNote,
  };
}

function resolveOverallStatus(findings: readonly ConflictFinding[]): ConflictStatus {
  if (findings.some((f) => f.severity === 'blocked')) {
    return 'blocked';
  }
  if (findings.some((f) => f.severity === 'conflicting')) {
    return 'conflicting';
  }
  if (findings.some((f) => f.severity === 'unverified')) {
    return 'unverified';
  }
  if (findings.some((f) => f.severity === 'contextual')) {
    return 'contextual';
  }
  return 'available';
}

function buildSummary(
  status: ConflictStatus,
  findings: readonly ConflictFinding[],
): string {
  switch (status) {
    case 'blocked':
      return findings.find((f) => f.severity === 'blocked')?.reason ?? 'Shortcut is protected.';
    case 'conflicting':
      return findings.find((f) => f.severity === 'conflicting')?.reason ?? 'Shortcut conflicts with an existing binding.';
    case 'unverified':
      return findings.find((f) => f.severity === 'unverified')?.reason ?? 'Conflict status could not be verified.';
    case 'contextual':
      return findings.find((f) => f.severity === 'contextual')?.reason ?? 'Contextual overlap detected.';
    case 'available':
      return 'No known conflicts in inspectable sources (internal runtime table not inspectable via API).';
  }
}
