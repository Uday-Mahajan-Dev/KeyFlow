export type CanonicalModifier = 'ctrl' | 'shift' | 'alt' | 'meta';

export interface ParsedChord {
  readonly modifiers: readonly CanonicalModifier[];
  readonly key: string;
  readonly canonical: string;
}

export interface NormalizedShortcut {
  readonly chords: readonly ParsedChord[];
  readonly canonical: string;
  readonly isMultiChord: boolean;
}

/**
 * Conflict classification statuses for shortcut assignment evaluation.
 * - blocked: Protected/reserved OS, editor, or Antigravity shortcut (e.g. Ctrl+C, Ctrl+V, Ctrl+S).
 * - conflicting: Clashes with another KeyFlow, user keybindings.json, or extension entry in overlapping scope.
 * - contextual: Shares a chord with another binding that has a clearly disjoint `when` clause or chord-prefix.
 * - available: No conflict found in inspectable layers (still subject to runtime `when` context limits).
 * - unverified: Cannot verify against host runtime keybinding table or malformed/unreadable keybindings.json.
 */
export type ConflictStatus =
  | 'blocked'
  | 'conflicting'
  | 'contextual'
  | 'available'
  | 'unverified';

export interface KeybindingEntry {
  key: string;
  command: string;
  when?: string;
  mac?: string;
  win?: string;
  linux?: string;
  args?: unknown;
}

export type ConflictSource =
  | 'keyflow'
  | 'reserved'
  | 'antigravity'
  | 'user-keybindings'
  | 'extension'
  | 'vscode-default-snapshot'
  | 'verification-gap';

export interface ConflictFinding {
  readonly source: ConflictSource;
  readonly severity: 'blocked' | 'conflicting' | 'contextual' | 'unverified';
  readonly command?: string;
  readonly owner?: string;
  readonly key: string;
  readonly when?: string;
  readonly reason: string;
}

export interface ConflictAssessment {
  readonly status: ConflictStatus;
  readonly normalizedShortcut: string;
  readonly findings: readonly ConflictFinding[];
  readonly summary: string;
  readonly canAssign: boolean;
  readonly verificationNote: string;
}

export interface KeyFlowAssignment {
  readonly actionId: string;
  readonly command: string;
  readonly shortcut: string;
  readonly when?: string;
  readonly enabled: boolean;
}

export interface ExtensionKeybindingContribution {
  readonly extensionId: string;
  readonly command: string;
  readonly key?: string;
  readonly mac?: string;
  readonly win?: string;
  readonly linux?: string;
  readonly when?: string;
}
