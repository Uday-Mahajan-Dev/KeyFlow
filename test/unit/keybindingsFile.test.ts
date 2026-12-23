import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  readKeybindingsFile,
  removeKeyFlowBinding,
  resetKeyFlowBindings,
  upsertKeyFlowBinding,
} from '../../src/core/keybindingsFile';

async function withTempDir(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'keyflow-kb-test-'));
  try {
    await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

describe('keybindingsFile', () => {
  it('handles missing keybindings.json cleanly and creates on first upsert', async () => {
    await withTempDir(async (dir) => {
      const filePath = path.join(dir, 'keybindings.json');
      const initial = await readKeybindingsFile(filePath);
      assert.equal(initial.ok, true);
      assert.equal(initial.exists, false);
      assert.deepEqual(initial.entries, []);

      const writeRes = await upsertKeyFlowBinding(filePath, {
        key: 'alt+e',
        command: 'keyflow.explorer.focus',
      });
      assert.equal(writeRes.ok, true);
      assert.equal(writeRes.modifiedCount, 1);

      const after = await readKeybindingsFile(filePath);
      assert.equal(after.ok, true);
      assert.equal(after.entries.length, 1);
      assert.equal(after.entries[0].command, 'keyflow.explorer.focus');
    });
  });

  it('preserves JSONC comments, trailing commas, and unrelated user entries, and creates a backup', async () => {
    await withTempDir(async (dir) => {
      const filePath = path.join(dir, 'keybindings.json');
      const originalContent = [
        '// User header comment',
        '[',
        '  // Important user binding',
        '  {',
        '    "key": "ctrl+alt+t",',
        '    "command": "workbench.action.terminal.new",',
        '  },',
        ']',
      ].join('\n');
      await fs.writeFile(filePath, originalContent, 'utf8');

      const readRes = await readKeybindingsFile(filePath);
      assert.equal(readRes.ok, true);

      const writeRes = await upsertKeyFlowBinding(
        filePath,
        {
          key: 'alt+e',
          command: 'keyflow.explorer.focus',
          when: 'keyflow.enabled.focusExplorer',
        },
        readRes.contentHash,
      );

      assert.equal(writeRes.ok, true);
      assert.ok(writeRes.backupPath);
      const backupText = await fs.readFile(writeRes.backupPath, 'utf8');
      assert.equal(backupText, originalContent);

      const updatedText = await fs.readFile(filePath, 'utf8');
      assert.ok(updatedText.includes('// User header comment'));
      assert.ok(updatedText.includes('// Important user binding'));
      assert.ok(updatedText.includes('workbench.action.terminal.new'));

      const reRead = await readKeybindingsFile(filePath);
      assert.equal(reRead.entries.length, 2);
    });
  });

  it('aborts safely on malformed JSONC without modifying the file', async () => {
    await withTempDir(async (dir) => {
      const filePath = path.join(dir, 'keybindings.json');
      const broken = '[{ "key": "alt+e", "command": ';
      await fs.writeFile(filePath, broken, 'utf8');

      const readRes = await readKeybindingsFile(filePath);
      assert.equal(readRes.ok, false);

      const writeRes = await upsertKeyFlowBinding(filePath, {
        key: 'alt+e',
        command: 'keyflow.explorer.focus',
      });
      assert.equal(writeRes.ok, false);
      assert.equal(writeRes.errorCode, 'malformed_jsonc');

      const afterText = await fs.readFile(filePath, 'utf8');
      assert.equal(afterText, broken);
    });
  });

  it('aborts safely when external modification occurs between read and write', async () => {
    await withTempDir(async (dir) => {
      const filePath = path.join(dir, 'keybindings.json');
      await fs.writeFile(filePath, '[]', 'utf8');
      const readRes = await readKeybindingsFile(filePath);

      // Simulate external edit
      await fs.writeFile(
        filePath,
        '[{ "key": "ctrl+k", "command": "user.custom" }]',
        'utf8',
      );

      const writeRes = await upsertKeyFlowBinding(
        filePath,
        { key: 'alt+e', command: 'keyflow.explorer.focus' },
        readRes.contentHash,
      );
      assert.equal(writeRes.ok, false);
      assert.equal(writeRes.errorCode, 'external_modification');
    });
  });

  it('refuses to modify or remove non-KeyFlow commands', async () => {
    await withTempDir(async (dir) => {
      const filePath = path.join(dir, 'keybindings.json');
      await fs.writeFile(
        filePath,
        '[{ "key": "ctrl+s", "command": "workbench.action.files.save" }]',
        'utf8',
      );

      const upsertRes = await upsertKeyFlowBinding(filePath, {
        key: 'ctrl+s',
        command: 'workbench.action.files.save',
      });
      assert.equal(upsertRes.ok, false);
      assert.equal(upsertRes.errorCode, 'invalid_command');

      const removeRes = await removeKeyFlowBinding(
        filePath,
        'workbench.action.files.save',
      );
      assert.equal(removeRes.ok, false);
      assert.equal(removeRes.errorCode, 'invalid_command');
    });
  });

  it('resetKeyFlowBindings removes only KeyFlow-owned entries and preserves user entries', async () => {
    await withTempDir(async (dir) => {
      const filePath = path.join(dir, 'keybindings.json');
      const initial = JSON.stringify(
        [
          { key: 'ctrl+alt+1', command: 'user.first' },
          { key: 'alt+e', command: 'keyflow.explorer.focus' },
          { key: 'ctrl+alt+2', command: 'user.second' },
          { key: 'alt+q', command: 'keyflow.editor.focus' },
        ],
        null,
        2,
      );
      await fs.writeFile(filePath, initial, 'utf8');

      const resetRes = await resetKeyFlowBindings(filePath);
      assert.equal(resetRes.ok, true);
      assert.equal(resetRes.modifiedCount, 2);

      const after = await readKeybindingsFile(filePath);
      assert.equal(after.ok, true);
      assert.deepEqual(
        after.entries.map((e) => e.command),
        ['user.first', 'user.second'],
      );
    });
  });
});
