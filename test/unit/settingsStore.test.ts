import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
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

describe('settingsStore', () => {
  it('persists assignments, toggles enabled state, and syncs context keys', async () => {
    const mem = createMemoryStore();
    const contextCalls: Array<[string, boolean]> = [];
    const store = new SettingsStore(mem, async (k, v) => {
      contextCalls.push([k, v]);
    });

    await store.setAssignment({
      actionId: 'focusExplorer',
      command: 'keyflow.explorer.focus',
      shortcut: 'alt+e',
      enabled: true,
    });

    assert.equal(store.getAllAssignments().length, 1);
    assert.deepEqual(contextCalls.at(-1), ['keyflow.enabled.focusExplorer', true]);

    await store.setEnabled('focusExplorer', false);
    assert.equal(store.getAssignment('focusExplorer')?.enabled, false);
    assert.deepEqual(contextCalls.at(-1), ['keyflow.enabled.focusExplorer', false]);

    // Simulate restart by creating a new SettingsStore from the same backing storage
    const reloaded = new SettingsStore(mem);
    assert.equal(reloaded.getAssignment('focusExplorer')?.shortcut, 'alt+e');
    assert.equal(reloaded.getAssignment('focusExplorer')?.enabled, false);

    await reloaded.removeAssignment('focusExplorer');
    assert.equal(reloaded.getAllAssignments().length, 0);
  });
});
