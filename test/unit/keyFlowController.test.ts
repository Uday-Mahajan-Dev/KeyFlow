import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { readKeybindingsFile } from '../../src/core/keybindingsFile';
import {
  SettingsStore,
  type KeyValueStore,
} from '../../src/core/settingsStore';
import {
  KeyFlowPanelController,
  parseWebviewMessage,
} from '../../src/ui/keyFlowController';
import type { HostEnvironment } from '../../src/types/host';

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

async function withTempHost(
  fn: (host: HostEnvironment, mem: KeyValueStore) => Promise<void>,
): Promise<void> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'keyflow-ui-test-'));
  const kbPath = path.join(dir, 'keybindings.json');
  await fs.writeFile(
    kbPath,
    '// Existing user config\n[{ "key": "ctrl+alt+9", "command": "user.keepMe" }]\n',
    'utf8',
  );

  const host: HostEnvironment = {
    kind: 'vscode',
    appName: 'Visual Studio Code',
    uriScheme: 'vscode',
    platform: 'win32',
    userConfigDir: dir,
    keybindingsPath: kbPath,
    isAntigravityExtensionActive: false,
  };
  try {
    await fn(host, createMemoryStore());
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

describe('KeyFlowPanelController', () => {
  it('initializes with all registered actions and verification limitation note', async () => {
    await withTempHost(async (host, mem) => {
      const store = new SettingsStore(mem);
      const controller = new KeyFlowPanelController({
        host,
        store,
        getExtensionContributions: () => [],
      });

      const res = await controller.handleMessage({ type: 'ready' });
      assert.equal(res.type, 'state');
      if (res.type === 'state') {
        assert.equal(res.payload.actions.length, 17);
        assert.ok(res.payload.verificationLimitationNote.includes('cannot be fully evaluated'));
      }
    });
  });

  it('rejects invalid messages and malformed inputs safely', async () => {
    assert.equal(parseWebviewMessage(null), null);
    assert.equal(parseWebviewMessage({ type: 'unknown' }), null);
    assert.equal(parseWebviewMessage({ type: 'saveShortcut', actionId: 123 }), null);

    await withTempHost(async (host, mem) => {
      const store = new SettingsStore(mem);
      const controller = new KeyFlowPanelController({
        host,
        store,
        getExtensionContributions: () => [],
      });

      const invalidMsg = await controller.handleMessage({ type: 'bogus' });
      assert.equal(invalidMsg.type, 'error');

      const unknownAction = await controller.handleMessage({
        type: 'saveShortcut',
        actionId: 'does.not.exist',
        shortcut: 'alt+e',
      });
      assert.equal(unknownAction.type, 'error');

      const malformedShortcut = await controller.handleMessage({
        type: 'checkConflict',
        actionId: 'explorer.focus',
        shortcut: 'Ctrl+Shift',
      });
      assert.equal(malformedShortcut.type, 'error');
    });
  });

  it('blocks protected shortcuts and provides conflict feedback before saving', async () => {
    await withTempHost(async (host, mem) => {
      const store = new SettingsStore(mem);
      const controller = new KeyFlowPanelController({
        host,
        store,
        getExtensionContributions: () => [],
      });

      const check = await controller.handleMessage({
        type: 'checkConflict',
        actionId: 'explorer.focus',
        shortcut: 'ctrl+c',
      });
      assert.equal(check.type, 'conflictResult');
      if (check.type === 'conflictResult') {
        assert.equal(check.assessment.status, 'blocked');
        assert.equal(check.assessment.canAssign, false);
      }

      const saveBlocked = await controller.handleMessage({
        type: 'saveShortcut',
        actionId: 'explorer.focus',
        shortcut: 'ctrl+s',
      });
      assert.equal(saveBlocked.type, 'error');
      assert.equal(store.getAssignment('explorer.focus'), undefined);
    });
  });

  it('assigns, toggles, persists across reopen, removes, and resets without touching user entries', async () => {
    await withTempHost(async (host, mem) => {
      const contextCalls: Array<[string, boolean]> = [];
      const store1 = new SettingsStore(mem, async (k, v) => {
        contextCalls.push([k, v]);
      });
      const ctrl1 = new KeyFlowPanelController({
        host,
        store: store1,
        getExtensionContributions: () => [],
      });

      // Assign shortcut
      const saveRes = await ctrl1.handleMessage({
        type: 'saveShortcut',
        actionId: 'explorer.focus',
        shortcut: 'Alt + E',
      });
      assert.equal(saveRes.type, 'state');

      // Disable shortcut
      const toggleRes = await ctrl1.handleMessage({
        type: 'toggleEnabled',
        actionId: 'explorer.focus',
        enabled: false,
      });
      assert.equal(toggleRes.type, 'state');
      assert.deepEqual(contextCalls.at(-1), ['keyflow.enabled.explorer.focus', false]);

      // Simulate reopening manager with fresh SettingsStore + Controller
      const store2 = new SettingsStore(mem);
      const ctrl2 = new KeyFlowPanelController({
        host,
        store: store2,
        getExtensionContributions: () => [],
      });
      const reopenRes = await ctrl2.handleMessage({ type: 'ready' });
      assert.equal(reopenRes.type, 'state');
      if (reopenRes.type === 'state') {
        const item = reopenRes.payload.actions.find(
          (a) => a.action.id === 'explorer.focus',
        );
        assert.equal(item?.shortcut, 'alt+e');
        assert.equal(item?.enabled, false);
      }

      // Remove shortcut
      const removeRes = await ctrl2.handleMessage({
        type: 'removeShortcut',
        actionId: 'explorer.focus',
      });
      assert.equal(removeRes.type, 'state');
      assert.equal(store2.getAssignment('explorer.focus'), undefined);

      // Assign another and reset all KeyFlow defaults
      await ctrl2.handleMessage({
        type: 'saveShortcut',
        actionId: 'explorer.returnToEditor',
        shortcut: 'alt+q',
      });
      const resetRes = await ctrl2.handleMessage({ type: 'resetDefaults' });
      assert.equal(resetRes.type, 'state');
      assert.equal(store2.getAllAssignments().length, 0);

      // Verify user entry and comment in keybindings.json were never touched
      const kb = await readKeybindingsFile(host.keybindingsPath);
      assert.equal(kb.ok, true);
      assert.deepEqual(
        kb.entries.map((e) => e.command),
        ['user.keepMe'],
      );
      assert.ok(kb.rawText.includes('// Existing user config'));
    });
  });
});
