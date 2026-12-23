import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { KEYFLOW_ACTIONS, getActionById } from '../../src/actions/actionRegistry';
import {
  INTERNAL_WORKBENCH_COMMANDS,
  WorkbenchAdapter,
  type CommandExecutor,
} from '../../src/actions/workbenchAdapter';

describe('actionRegistry & workbenchAdapter', () => {
  it('registers all required Phase 3 actions with unique IDs and commands', () => {
    const ids = new Set(KEYFLOW_ACTIONS.map((a) => a.id));
    const commands = new Set(KEYFLOW_ACTIONS.map((a) => a.command));
    assert.equal(ids.size, KEYFLOW_ACTIONS.length);
    assert.equal(commands.size, KEYFLOW_ACTIONS.length);

    assert.ok(getActionById('explorer.focus'));
    assert.ok(getActionById('explorer.returnToEditor'));
    assert.ok(getActionById('file.newFile'));
    assert.ok(getActionById('file.newFolder'));
    assert.ok(getActionById('file.delete')?.requiresConfirmation);
    assert.ok(getActionById('file.duplicateActive'));
    assert.ok(getActionById('workbench.openTerminal'));
    assert.ok(getActionById('workbench.toggleExplorer'));
    assert.ok(getActionById('workbench.closeActiveEditor'));
  });

  it('verifies command availability and gracefully rejects missing commands', async () => {
    const executed: string[] = [];
    const executor: CommandExecutor = {
      async executeCommand<T>(command: string): Promise<T> {
        executed.push(command);
        return undefined as T;
      },
      async getCommands(): Promise<string[]> {
        return [
          INTERNAL_WORKBENCH_COMMANDS.focusFilesExplorer,
          INTERNAL_WORKBENCH_COMMANDS.listFocusDown,
        ];
      },
    };

    const adapter = new WorkbenchAdapter(executor);
    const report = await adapter.verifyCommandAvailability();

    assert.deepEqual(report.available, ['focusFilesExplorer', 'listFocusDown']);
    assert.equal(report.missing.includes('newFile'), true);

    const okRes = await adapter.focusFilesExplorer();
    assert.equal(okRes.ok, true);
    assert.deepEqual(executed, [INTERNAL_WORKBENCH_COMMANDS.focusFilesExplorer]);

    const missingRes = await adapter.newFile();
    assert.equal(missingRes.ok, false);
    assert.ok(missingRes.error?.includes('not available'));
  });

  it('catches and reports command execution errors without throwing', async () => {
    const executor: CommandExecutor = {
      async executeCommand(): Promise<never> {
        throw new Error('Workbench busy');
      },
      async getCommands(): Promise<string[]> {
        return Object.values(INTERNAL_WORKBENCH_COMMANDS);
      },
    };

    const adapter = new WorkbenchAdapter(executor);
    await adapter.verifyCommandAvailability();
    const res = await adapter.listExpand();
    assert.equal(res.ok, false);
    assert.ok(res.error?.includes('Workbench busy'));
  });
});
