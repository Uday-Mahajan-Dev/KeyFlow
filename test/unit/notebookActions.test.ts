import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { KEYFLOW_ACTIONS, getActionById } from '../../src/actions/actionRegistry';
import {
  INTERNAL_WORKBENCH_COMMANDS,
  WorkbenchAdapter,
  type CommandExecutor,
} from '../../src/actions/workbenchAdapter';
import { evaluateShortcutConflict } from '../../src/core/conflictDetector';
import {
  applyImportedProfile,
  exportProfile,
} from '../../src/core/profileManager';
import {
  SettingsStore,
  type KeyValueStore,
} from '../../src/core/settingsStore';
import { normalizeShortcut } from '../../src/core/shortcutNormalizer';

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

describe('Jupyter Notebook actions & conflicts', () => {
  const notebookActionIds = [
    'notebook.addCodeAbove',
    'notebook.addCodeBelow',
    'notebook.addMarkdownAbove',
    'notebook.addMarkdownBelow',
    'notebook.addTextAbove',
    'notebook.addTextBelow',
    'notebook.runAll',
    'notebook.runFromCurrent',
    'notebook.clearAllOutputs',
    'notebook.deleteCell',
  ];

  it('registers all 10 Jupyter Notebook actions with notebookEditorFocused context', () => {
    const notebookActions = KEYFLOW_ACTIONS.filter(
      (a) => a.category === 'notebook',
    );
    assert.equal(notebookActions.length, 10);

    for (const id of notebookActionIds) {
      const action = getActionById(id);
      assert.ok(action, `Missing action ${id}`);
      assert.equal(action.category, 'notebook');
      assert.equal(action.defaultWhen, 'notebookEditorFocused');
    }
  });

  it('validates all suggested default notebook shortcuts are conflict-free and non-duplicate', () => {
    const notebookActions = KEYFLOW_ACTIONS.filter(
      (a) => a.category === 'notebook' && a.defaultShortcut,
    );
    const seen = new Set<string>();

    for (const action of notebookActions) {
      const normalized = normalizeShortcut(
        action.defaultShortcut!.default,
        'win32',
      );
      assert.equal(
        seen.has(normalized.canonical),
        false,
        `Duplicate default shortcut ${normalized.canonical}`,
      );
      seen.add(normalized.canonical);

      const assessment = evaluateShortcutConflict({
        shortcut: normalized.canonical,
        targetCommand: action.command,
        targetWhen: action.defaultWhen,
        platform: 'win32',
        isAntigravityActive: true,
        userKeybindings: { ok: true, entries: [] },
      });
      assert.equal(
        assessment.status,
        'available',
        `Expected ${normalized.canonical} for ${action.id} to be available, got ${assessment.status}: ${assessment.summary}`,
      );
      assert.equal(assessment.canAssign, true);
    }
  });

  it('treats notebookEditorFocused as contextual when overlapping editorTextFocus', () => {
    const assessment = evaluateShortcutConflict({
      shortcut: 'ctrl+shift+alt+k',
      targetCommand: 'keyflow.notebook.addCodeAbove',
      targetWhen: 'notebookEditorFocused',
      platform: 'win32',
      userKeybindings: {
        ok: true,
        entries: [
          {
            key: 'ctrl+shift+alt+k',
            command: 'some.editor.only.command',
            when: 'editorTextFocus',
          },
        ],
      },
    });
    assert.equal(assessment.status, 'contextual');
    assert.equal(assessment.canAssign, true);
  });

  it('flags native VS Code notebook default shortcuts like Ctrl+Enter as conflicting', () => {
    const assessment = evaluateShortcutConflict({
      shortcut: 'ctrl+enter',
      targetCommand: 'keyflow.notebook.runAll',
      targetWhen: 'notebookEditorFocused',
      platform: 'win32',
      userKeybindings: { ok: true, entries: [] },
    });
    assert.equal(assessment.status, 'conflicting');
    assert.equal(assessment.canAssign, false);
  });

  it('gracefully handles missing notebook commands in WorkbenchAdapter', async () => {
    const executor: CommandExecutor = {
      async executeCommand<T>(): Promise<T> {
        return undefined as T;
      },
      async getCommands(): Promise<string[]> {
        return [INTERNAL_WORKBENCH_COMMANDS.focusFilesExplorer];
      },
    };
    const adapter = new WorkbenchAdapter(executor);
    const report = await adapter.verifyCommandAvailability();
    assert.equal(report.missing.includes('notebookExecuteAll'), true);

    const res = await adapter.notebookExecuteAll();
    assert.equal(res.ok, false);
    assert.ok(res.error?.includes('not available'));
  });

  it('exports and imports notebook shortcuts in profiles', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'keyflow-nb-prof-'));
    try {
      const kbPath = path.join(dir, 'keybindings.json');
      await fs.writeFile(kbPath, '[]', 'utf8');

      const exported = exportProfile(
        [
          {
            actionId: 'notebook.addCodeAbove',
            command: 'keyflow.notebook.addCodeAbove',
            shortcut: 'ctrl+shift+alt+k',
            when: 'notebookEditorFocused && keyflow.enabled.notebook.addCodeAbove',
            enabled: true,
          },
        ],
        'Visual Studio Code',
      );

      const store = new SettingsStore(createMemoryStore());
      const summary = await applyImportedProfile({
        rawJson: JSON.stringify(exported),
        keybindingsPath: kbPath,
        store,
        platform: 'win32',
        isAntigravityActive: false,
        extensionContributions: [],
      });

      assert.equal(summary.ok, true);
      assert.deepEqual(summary.imported, ['notebook.addCodeAbove']);
      assert.equal(
        store.getAssignment('notebook.addCodeAbove')?.shortcut,
        'ctrl+shift+alt+k',
      );
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
