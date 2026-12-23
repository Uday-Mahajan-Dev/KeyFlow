import type { TargetPlatform } from '../types/host';
import {
  normalizeShortcut,
  toTargetPlatform,
} from './shortcutNormalizer';

export interface ReservedShortcutRule {
  readonly shortcut: string;
  readonly category: 'os-editor' | 'antigravity';
  readonly reason: string;
  readonly platforms?: readonly TargetPlatform[];
}

export interface ReservedMatch {
  readonly canonical: string;
  readonly category: 'os-editor' | 'antigravity';
  readonly reason: string;
}

const CRITICAL_OS_AND_EDITOR_RULES: readonly ReservedShortcutRule[] = [
  { shortcut: 'ctrlcmd+c', category: 'os-editor', reason: 'System/Editor Copy' },
  { shortcut: 'ctrlcmd+v', category: 'os-editor', reason: 'System/Editor Paste' },
  { shortcut: 'ctrlcmd+x', category: 'os-editor', reason: 'System/Editor Cut' },
  { shortcut: 'ctrlcmd+z', category: 'os-editor', reason: 'System/Editor Undo' },
  { shortcut: 'ctrlcmd+y', category: 'os-editor', reason: 'System/Editor Redo', platforms: ['win32', 'linux'] },
  { shortcut: 'ctrlcmd+shift+z', category: 'os-editor', reason: 'System/Editor Redo', platforms: ['darwin'] },
  { shortcut: 'ctrlcmd+a', category: 'os-editor', reason: 'Select All' },
  { shortcut: 'ctrlcmd+s', category: 'os-editor', reason: 'Save File' },
  { shortcut: 'ctrlcmd+shift+s', category: 'os-editor', reason: 'Save As' },
  { shortcut: 'ctrlcmd+w', category: 'os-editor', reason: 'Close Active Tab / Window' },
  { shortcut: 'ctrlcmd+q', category: 'os-editor', reason: 'Quit Application' },
  { shortcut: 'alt+f4', category: 'os-editor', reason: 'Close Application Window (OS)', platforms: ['win32', 'linux'] },
  { shortcut: 'ctrlcmd+shift+p', category: 'os-editor', reason: 'Command Palette' },
  { shortcut: 'f1', category: 'os-editor', reason: 'Command Palette (F1)' },
  { shortcut: 'ctrlcmd+p', category: 'os-editor', reason: 'Quick Open File' },
  { shortcut: 'ctrlcmd+f', category: 'os-editor', reason: 'Find in File' },
  { shortcut: 'ctrlcmd+h', category: 'os-editor', reason: 'Find and Replace', platforms: ['win32', 'linux'] },
  { shortcut: 'ctrlcmd+k ctrlcmd+s', category: 'os-editor', reason: 'Open Keyboard Shortcuts' },
];

const ANTIGRAVITY_RESERVED_RULES: readonly ReservedShortcutRule[] = [
  { shortcut: 'ctrlcmd+l', category: 'antigravity', reason: 'Antigravity Agent Panel / Quote Selection' },
  { shortcut: 'ctrlcmd+i', category: 'antigravity', reason: 'Antigravity Inline AI Command' },
  { shortcut: 'ctrlcmd+shift+l', category: 'antigravity', reason: 'Antigravity Agent / Multi-Selection Shortcut' },
  { shortcut: 'ctrlcmd+shift+i', category: 'antigravity', reason: 'Antigravity Agent Secondary Shortcut' },
];

export function getReservedShortcuts(
  platform: TargetPlatform = toTargetPlatform(),
  includeAntigravity = false,
): ReservedMatch[] {
  const allRules = includeAntigravity
    ? [...CRITICAL_OS_AND_EDITOR_RULES, ...ANTIGRAVITY_RESERVED_RULES]
    : [...CRITICAL_OS_AND_EDITOR_RULES];

  const matches: ReservedMatch[] = [];
  for (const rule of allRules) {
    if (rule.platforms && !rule.platforms.includes(platform)) {
      continue;
    }
    const normalized = normalizeShortcut(rule.shortcut, platform);
    matches.push({
      canonical: normalized.canonical,
      category: rule.category,
      reason: rule.reason,
    });
  }
  return matches;
}

export function findReservedShortcut(
  shortcutInput: string,
  platform: TargetPlatform = toTargetPlatform(),
  includeAntigravity = false,
): ReservedMatch | null {
  const target = normalizeShortcut(shortcutInput, platform).canonical;
  const reserved = getReservedShortcuts(platform, includeAntigravity);
  return reserved.find((item) => item.canonical === target) ?? null;
}
