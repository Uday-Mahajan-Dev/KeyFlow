import type {
  CanonicalModifier,
  NormalizedShortcut,
  ParsedChord,
} from '../types/keybindings';
import type { TargetPlatform } from '../types/host';

export class ShortcutParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ShortcutParseError';
  }
}

const MODIFIER_ORDER: readonly CanonicalModifier[] = [
  'ctrl',
  'shift',
  'alt',
  'meta',
];

const KEY_ALIASES: Record<string, string> = {
  esc: 'escape',
  return: 'enter',
  del: 'delete',
  ins: 'insert',
  pgup: 'pageup',
  pgdn: 'pagedown',
  pgdown: 'pagedown',
  arrowup: 'up',
  arrowdown: 'down',
  arrowleft: 'left',
  arrowright: 'right',
  spacebar: 'space',
  ' ': 'space',
  plus: '=',
  add: 'numpad_add',
  subtract: 'numpad_subtract',
  multiply: 'numpad_multiply',
  divide: 'numpad_divide',
  oem_plus: '=',
  oem_minus: '-',
  oem_comma: ',',
  oem_period: '.',
};

const DISPLAY_KEY_NAMES: Record<string, string> = {
  escape: 'Escape',
  enter: 'Enter',
  delete: 'Delete',
  backspace: 'Backspace',
  insert: 'Insert',
  tab: 'Tab',
  space: 'Space',
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  numpad_add: 'Numpad+',
  numpad_subtract: 'Numpad-',
  numpad_multiply: 'Numpad*',
  numpad_divide: 'Numpad/',
};

export function toTargetPlatform(
  platform: NodeJS.Platform = process.platform,
): TargetPlatform {
  if (platform === 'darwin') {
    return 'darwin';
  }
  if (platform === 'linux') {
    return 'linux';
  }
  return 'win32';
}

function resolveModifierToken(
  token: string,
  platform: TargetPlatform,
): CanonicalModifier | null {
  switch (token) {
    case 'ctrl':
    case 'control':
      return 'ctrl';
    case 'shift':
      return 'shift';
    case 'alt':
    case 'option':
    case 'opt':
      return 'alt';
    case 'meta':
    case 'cmd':
    case 'command':
    case 'win':
    case 'windows':
    case 'super':
      return 'meta';
    case 'ctrlcmd':
    case 'cmdorctrl':
    case 'mod':
      return platform === 'darwin' ? 'meta' : 'ctrl';
    default:
      return null;
  }
}

function normalizeKeyToken(rawKey: string): string {
  const lower = rawKey.toLowerCase();
  if (lower in KEY_ALIASES) {
    return KEY_ALIASES[lower];
  }
  return lower;
}

function splitChordTokens(rawChord: string): string[] {
  // Handle trailing '+' when '+' itself is the key (e.g., "ctrl++" or "ctrl+shift++")
  const trimmed = rawChord.trim();
  if (!trimmed) {
    throw new ShortcutParseError('Shortcut chord cannot be empty.');
  }

  let normalized = trimmed.replace(/\s*\+\s*/g, '+');
  let trailingPlus = false;
  if (normalized === '+') {
    return ['plus'];
  }
  if (normalized.endsWith('++')) {
    normalized = normalized.slice(0, -1);
    trailingPlus = true;
  } else if (normalized.endsWith('+')) {
    throw new ShortcutParseError(
      `Invalid shortcut chord "${rawChord}": trailing "+" with no key.`,
    );
  }

  const parts = normalized.split('+').filter((part) => part.length > 0);
  if (trailingPlus) {
    parts.push('plus');
  }
  return parts;
}

export function parseChord(
  rawChord: string,
  platform: TargetPlatform = toTargetPlatform(),
): ParsedChord {
  const tokens = splitChordTokens(rawChord);
  const modifiers = new Set<CanonicalModifier>();
  let key: string | null = null;

  for (const token of tokens) {
    const lower = token.toLowerCase();
    const mod = resolveModifierToken(lower, platform);
    if (mod !== null) {
      modifiers.add(mod);
      continue;
    }

    const normalizedKey = normalizeKeyToken(token);
    if (!normalizedKey) {
      throw new ShortcutParseError(`Empty key token in "${rawChord}".`);
    }
    if (key !== null) {
      throw new ShortcutParseError(
        `Invalid shortcut chord "${rawChord}": multiple non-modifier keys ("${key}" and "${normalizedKey}").`,
      );
    }
    key = normalizedKey;
  }

  if (key === null) {
    throw new ShortcutParseError(
      `Invalid shortcut chord "${rawChord}": modifier-only shortcuts are not allowed.`,
    );
  }

  const orderedModifiers = MODIFIER_ORDER.filter((m) => modifiers.has(m));
  const canonical =
    orderedModifiers.length > 0
      ? `${orderedModifiers.join('+')}+${key}`
      : key;

  return {
    modifiers: orderedModifiers,
    key,
    canonical,
  };
}

export function normalizeShortcut(
  input: string,
  platform: TargetPlatform = toTargetPlatform(),
): NormalizedShortcut {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new ShortcutParseError('Shortcut string cannot be empty.');
  }

  // Collapse spaces around '+' first so "Alt + Shift + E" stays one chord,
  // while "Ctrl+K Ctrl+S" splits into two chords.
  const collapsedPlusSpaces = trimmed.replace(/\s*\+\s*/g, '+');
  const rawChords = collapsedPlusSpaces.split(/\s+/).filter(Boolean);

  if (rawChords.length === 0) {
    throw new ShortcutParseError('Shortcut string cannot be empty.');
  }
  if (rawChords.length > 2) {
    throw new ShortcutParseError(
      `Invalid shortcut "${input}": VS Code supports at most 2 chords in a sequence.`,
    );
  }

  const chords = rawChords.map((raw) => parseChord(raw, platform));
  return {
    chords,
    canonical: chords.map((c) => c.canonical).join(' '),
    isMultiChord: chords.length > 1,
  };
}

function formatModifierForDisplay(
  mod: CanonicalModifier,
  platform: TargetPlatform,
): string {
  switch (mod) {
    case 'ctrl':
      return 'Ctrl';
    case 'shift':
      return 'Shift';
    case 'alt':
      return platform === 'darwin' ? 'Option' : 'Alt';
    case 'meta':
      if (platform === 'darwin') {
        return 'Cmd';
      }
      return platform === 'win32' ? 'Win' : 'Super';
  }
}

function formatKeyForDisplay(key: string): string {
  if (key in DISPLAY_KEY_NAMES) {
    return DISPLAY_KEY_NAMES[key];
  }
  if (/^f\d{1,2}$/i.test(key)) {
    return key.toUpperCase();
  }
  if (key.length === 1) {
    return key.toUpperCase();
  }
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export function formatShortcutForDisplay(
  shortcut: string | NormalizedShortcut,
  platform: TargetPlatform = toTargetPlatform(),
): string {
  const normalized =
    typeof shortcut === 'string'
      ? normalizeShortcut(shortcut, platform)
      : shortcut;

  return normalized.chords
    .map((chord) => {
      const mods = chord.modifiers.map((m) =>
        formatModifierForDisplay(m, platform),
      );
      return [...mods, formatKeyForDisplay(chord.key)].join('+');
    })
    .join(' ');
}

export function areShortcutsEqual(
  a: string,
  b: string,
  platform: TargetPlatform = toTargetPlatform(),
): boolean {
  const normA = normalizeShortcut(a, platform);
  const normB = normalizeShortcut(b, platform);
  return normA.canonical === normB.canonical;
}

export function hasChordPrefixConflict(
  a: NormalizedShortcut,
  b: NormalizedShortcut,
): boolean {
  if (a.chords.length === b.chords.length) {
    return false;
  }
  const [shorter, longer] =
    a.chords.length < b.chords.length ? [a, b] : [b, a];
  return shorter.chords[0].canonical === longer.chords[0].canonical;
}

export function isBarePrintableKey(chord: ParsedChord): boolean {
  return chord.modifiers.length === 0 && chord.key.length === 1;
}
