import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  areShortcutsEqual,
  formatShortcutForDisplay,
  hasChordPrefixConflict,
  isBarePrintableKey,
  normalizeShortcut,
  parseChord,
  ShortcutParseError,
} from '../../src/core/shortcutNormalizer';

describe('shortcutNormalizer', () => {
  describe('parseChord & normalizeShortcut', () => {
    it('normalizes modifier order to ctrl+shift+alt+meta', () => {
      const result = normalizeShortcut('Alt+Shift+Ctrl+E', 'win32');
      assert.equal(result.canonical, 'ctrl+shift+alt+e');
      assert.equal(result.isMultiChord, false);
      assert.deepEqual(result.chords[0].modifiers, ['ctrl', 'shift', 'alt']);
      assert.equal(result.chords[0].key, 'e');
    });

    it('handles spaces around + signs', () => {
      const result = normalizeShortcut('  Alt + Shift + E  ', 'win32');
      assert.equal(result.canonical, 'shift+alt+e');
    });

    it('resolves ctrlcmd / cmdorctrl / mod per platform', () => {
      const winResult = normalizeShortcut('ctrlcmd+s', 'win32');
      assert.equal(winResult.canonical, 'ctrl+s');

      const linuxResult = normalizeShortcut('cmdorctrl+s', 'linux');
      assert.equal(linuxResult.canonical, 'ctrl+s');

      const macResult = normalizeShortcut('ctrlcmd+s', 'darwin');
      assert.equal(macResult.canonical, 'meta+s');

      const macMod = normalizeShortcut('mod+n', 'darwin');
      assert.equal(macMod.canonical, 'meta+n');
    });

    it('resolves modifier and key aliases', () => {
      const macOpt = normalizeShortcut('Option+Cmd+Esc', 'darwin');
      assert.equal(macOpt.canonical, 'alt+meta+escape');

      const arrow = normalizeShortcut('Ctrl+ArrowDown', 'win32');
      assert.equal(arrow.canonical, 'ctrl+down');

      const del = normalizeShortcut('Shift+Del', 'win32');
      assert.equal(del.canonical, 'shift+delete');

      const plusKey = normalizeShortcut('Ctrl++', 'win32');
      assert.equal(plusKey.canonical, 'ctrl+=');
    });

    it('parses two-chord sequences', () => {
      const chord = normalizeShortcut('Ctrl+K Ctrl+S', 'win32');
      assert.equal(chord.isMultiChord, true);
      assert.equal(chord.chords.length, 2);
      assert.equal(chord.canonical, 'ctrl+k ctrl+s');
    });

    it('rejects empty, modifier-only, trailing +, multi-key, and >2 chord inputs', () => {
      assert.throws(() => normalizeShortcut('', 'win32'), ShortcutParseError);
      assert.throws(() => normalizeShortcut('   ', 'win32'), ShortcutParseError);
      assert.throws(() => normalizeShortcut('Ctrl+Shift', 'win32'), ShortcutParseError);
      assert.throws(() => normalizeShortcut('Ctrl+', 'win32'), ShortcutParseError);
      assert.throws(() => normalizeShortcut('Ctrl+A+B', 'win32'), ShortcutParseError);
      assert.throws(
        () => normalizeShortcut('Ctrl+A Ctrl+B Ctrl+C', 'win32'),
        ShortcutParseError,
      );
    });
  });

  describe('formatShortcutForDisplay', () => {
    it('formats shortcuts cleanly for Windows/Linux and macOS', () => {
      assert.equal(
        formatShortcutForDisplay('alt+shift+e', 'win32'),
        'Shift+Alt+E',
      );
      assert.equal(
        formatShortcutForDisplay('alt+meta+e', 'darwin'),
        'Option+Cmd+E',
      );
      assert.equal(
        formatShortcutForDisplay('ctrl+k ctrl+s', 'win32'),
        'Ctrl+K Ctrl+S',
      );
      assert.equal(formatShortcutForDisplay('f2', 'linux'), 'F2');
    });
  });

  describe('equality and prefix helpers', () => {
    it('compares equivalent shortcuts regardless of order or casing', () => {
      assert.equal(
        areShortcutsEqual('Alt + Shift + N', 'shift+alt+n', 'win32'),
        true,
      );
      assert.equal(
        areShortcutsEqual('Ctrl+S', 'ctrlcmd+s', 'darwin'),
        false,
      );
      assert.equal(
        areShortcutsEqual('Cmd+S', 'ctrlcmd+s', 'darwin'),
        true,
      );
    });

    it('detects chord-prefix conflicts between single and two-chord bindings', () => {
      const single = normalizeShortcut('Ctrl+K', 'win32');
      const sequence = normalizeShortcut('Ctrl+K Ctrl+S', 'win32');
      const unrelated = normalizeShortcut('Ctrl+P', 'win32');

      assert.equal(hasChordPrefixConflict(single, sequence), true);
      assert.equal(hasChordPrefixConflict(sequence, single), true);
      assert.equal(hasChordPrefixConflict(single, single), false);
      assert.equal(hasChordPrefixConflict(unrelated, sequence), false);
    });

    it('identifies bare printable keys without modifiers', () => {
      assert.equal(isBarePrintableKey(parseChord('a', 'win32')), true);
      assert.equal(isBarePrintableKey(parseChord('f2', 'win32')), false);
      assert.equal(isBarePrintableKey(parseChord('alt+e', 'win32')), false);
    });
  });
});
