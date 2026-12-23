import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { readKeybindingsFile } from '../../src/core/keybindingsFile';
import {
  applyImportedProfile,
  exportProfile,
  parseAndValidateProfile,
} from '../../src/core/profileManager';
import {
  SettingsStore,
  type KeyValueStore,
} from '../../src/core/settingsStore';

function createMemoryStore(): KeyValueStore {
  const map = new Map<string, unknown>();
  return {
    get<T>(key: string, defaultValue?: T): T {
      return map.has(key) ? (map.get(key) as T) : (defaultValue as T);
    },
    async update(key: string, value: unknown): Promise<void> {
      map.set(key, value);
    },
  };
}

async function withTempDir(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'keyflow-profile-test-'));
  try {
    await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

describe('profileManager', () => {
  it('exports current assignments into a portable schemaVersion 1 profile', () => {
    const profile = exportProfile(
      [
        {
          actionId: 'explorer.focus',
          command: 'keyflow.explorer.focus',
          shortcut: 'alt+e',
          when: 'keyflow.enabled.explorer.focus',
          enabled: true,
        },
      ],
      'Visual Studio Code',
    );

    assert.equal(profile.schemaVersion, 1);
    assert.equal(profile.sourceHost, 'Visual Studio Code');
    assert.equal(profile.assignments.length, 1);
    assert.equal(profile.assignments[0].actionId, 'explorer.focus');
  });

  it('rejects malformed JSON, unsupported schemaVersion, unknown actionId, and duplicate actionId', () => {
    const badJson = parseAndValidateProfile('{not valid');
    assert.equal(badJson.ok, false);

    const badVersion = parseAndValidateProfile(
      JSON.stringify({ schemaVersion: 99, assignments: [] }),
    );
    assert.equal(badVersion.ok, false);

    const mixed = parseAndValidateProfile(
      JSON.stringify({
        schemaVersion: 1,
        assignments: [
          { actionId: 'explorer.focus', shortcut: 'alt+e', enabled: true },
          { actionId: 'explorer.focus', shortcut: 'alt+r', enabled: true },
          { actionId: 'nonexistent.action', shortcut: 'alt+t', enabled: true },
          { actionId: 'explorer.returnToEditor', shortcut: 'Ctrl+Shift', enabled: true },
        ],
      }),
      'win32',
    );

    assert.equal(mixed.ok, true);
    assert.equal(mixed.validEntries.length, 1);
    assert.equal(mixed.invalidReasons.length, 3);
  });

  it('imports valid non-conflicting entries, skips conflicts/reserved/duplicates, and preserves user keybindings', async () => {
    await withTempDir(async (dir) => {
      const kbPath = path.join(dir, 'keybindings.json');
      await fs.writeFile(
        kbPath,
        '// Keep me\n[{ "key": "alt+u", "command": "user.existingCommand" }]\n',
        'utf8',
      );

      const store = new SettingsStore(createMemoryStore());
      const rawProfile = JSON.stringify({
        schemaVersion: 1,
        assignments: [
          // Valid & available
          { actionId: 'explorer.focus', shortcut: 'alt+e', enabled: true },
          // Conflicts with first entry in the same import batch
          { actionId: 'explorer.returnToEditor', shortcut: 'alt+e', enabled: true },
          // Blocked by reserved Ctrl+S
          { actionId: 'file.newFile', shortcut: 'ctrl+s', enabled: true },
          // Conflicts with user.existingCommand in keybindings.json
          { actionId: 'explorer.selectParent', shortcut: 'alt+u', enabled: true },
          // Valid & available
          { actionId: 'workbench.openTerminal', shortcut: 'alt+t', enabled: true },
        ],
      });

      const summary = await applyImportedProfile({
        rawJson: rawProfile,
        keybindingsPath: kbPath,
        store,
        platform: 'win32',
        isAntigravityActive: false,
        extensionContributions: [],
      });

      assert.equal(summary.ok, true);
      assert.deepEqual(summary.imported, [
        'explorer.focus',
        'workbench.openTerminal',
      ]);
      assert.equal(summary.conflicts.length, 3);
      assert.equal(summary.skipped.length, 3);

      const kb = await readKeybindingsFile(kbPath);
      assert.equal(kb.ok, true);
      assert.deepEqual(
        kb.entries.map((e) => e.command),
        [
          'user.existingCommand',
          'keyflow.explorer.focus',
          'keyflow.workbench.openTerminal',
        ],
      );
      assert.ok(kb.rawText.includes('// Keep me'));
    });
  });
});
