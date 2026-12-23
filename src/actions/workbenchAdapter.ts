/**
 * Isolated registry of undocumented/internal VS Code & Antigravity workbench commands.
 * Keeping all raw internal command IDs here ensures host compatibility changes
 * do not leak into the rest of KeyFlow's architecture.
 */
export const INTERNAL_WORKBENCH_COMMANDS = {
  focusFilesExplorer: 'workbench.files.action.focusFilesExplorer',
  focusActiveEditorGroup: 'workbench.action.focusActiveEditorGroup',
  showActiveFileInExplorer: 'workbench.files.action.showActiveFileInExplorer',
  toggleSidebarVisibility: 'workbench.action.toggleSidebarVisibility',
  toggleTerminal: 'workbench.action.terminal.toggleTerminal',
  closeActiveEditor: 'workbench.action.closeActiveEditor',
  listFocusDown: 'list.focusDown',
  listFocusUp: 'list.focusUp',
  listExpand: 'list.expand',
  listCollapse: 'list.collapse',
  listSelect: 'list.select',
  newFile: 'explorer.newFile',
  newFolder: 'explorer.newFolder',
  renameFile: 'renameFile',
  deleteFile: 'deleteFile',
  notebookInsertCodeCellAbove: 'notebook.cell.insertCodeCellAbove',
  notebookInsertCodeCellBelow: 'notebook.cell.insertCodeCellBelow',
  notebookInsertMarkdownCellAbove: 'notebook.cell.insertMarkdownCellAbove',
  notebookInsertMarkdownCellBelow: 'notebook.cell.insertMarkdownCellBelow',
  notebookExecuteAll: 'notebook.execute',
  notebookExecuteCellAndBelow: 'notebook.cell.executeCellAndBelow',
  notebookClearAllOutputs: 'notebook.clearAllCellsOutputs',
  notebookDeleteCell: 'notebook.cell.delete',
} as const;

export type InternalCommandKey = keyof typeof INTERNAL_WORKBENCH_COMMANDS;

export interface CommandAvailabilityReport {
  readonly available: readonly InternalCommandKey[];
  readonly missing: readonly InternalCommandKey[];
}

export interface CommandExecutionResult {
  readonly ok: boolean;
  readonly commandId: string;
  readonly error?: string;
}

export interface CommandExecutor {
  executeCommand<T = unknown>(command: string, ...args: unknown[]): PromiseLike<T>;
  getCommands(filterInternal?: boolean): PromiseLike<string[]>;
}

export class WorkbenchAdapter {
  private availableCommandsCache: Set<string> | null = null;

  constructor(private readonly executor: CommandExecutor) {}

  public async verifyCommandAvailability(): Promise<CommandAvailabilityReport> {
    const allCommands = await this.executor.getCommands(false);
    this.availableCommandsCache = new Set(allCommands);

    const available: InternalCommandKey[] = [];
    const missing: InternalCommandKey[] = [];

    for (const [key, commandId] of Object.entries(
      INTERNAL_WORKBENCH_COMMANDS,
    ) as Array<[InternalCommandKey, string]>) {
      if (this.availableCommandsCache.has(commandId)) {
        available.push(key);
      } else {
        missing.push(key);
      }
    }

    return { available, missing };
  }

  public async executeInternal(
    key: InternalCommandKey,
    ...args: unknown[]
  ): Promise<CommandExecutionResult> {
    const commandId = INTERNAL_WORKBENCH_COMMANDS[key];

    if (
      this.availableCommandsCache !== null &&
      !this.availableCommandsCache.has(commandId)
    ) {
      return {
        ok: false,
        commandId,
        error: `Command "${commandId}" is not available in this IDE host.`,
      };
    }

    try {
      await this.executor.executeCommand(commandId, ...args);
      return { ok: true, commandId };
    } catch (err) {
      return {
        ok: false,
        commandId,
        error: `Failed to execute "${commandId}": ${(err as Error).message}`,
      };
    }
  }

  public focusFilesExplorer(): Promise<CommandExecutionResult> {
    return this.executeInternal('focusFilesExplorer');
  }

  public focusActiveEditorGroup(): Promise<CommandExecutionResult> {
    return this.executeInternal('focusActiveEditorGroup');
  }

  public showActiveFileInExplorer(): Promise<CommandExecutionResult> {
    return this.executeInternal('showActiveFileInExplorer');
  }

  public toggleSidebarVisibility(): Promise<CommandExecutionResult> {
    return this.executeInternal('toggleSidebarVisibility');
  }

  public toggleTerminal(): Promise<CommandExecutionResult> {
    return this.executeInternal('toggleTerminal');
  }

  public closeActiveEditor(): Promise<CommandExecutionResult> {
    return this.executeInternal('closeActiveEditor');
  }

  public listFocusDown(): Promise<CommandExecutionResult> {
    return this.executeInternal('listFocusDown');
  }

  public listFocusUp(): Promise<CommandExecutionResult> {
    return this.executeInternal('listFocusUp');
  }

  public listExpand(): Promise<CommandExecutionResult> {
    return this.executeInternal('listExpand');
  }

  public listCollapse(): Promise<CommandExecutionResult> {
    return this.executeInternal('listCollapse');
  }

  public listSelect(): Promise<CommandExecutionResult> {
    return this.executeInternal('listSelect');
  }

  public newFile(): Promise<CommandExecutionResult> {
    return this.executeInternal('newFile');
  }

  public newFolder(): Promise<CommandExecutionResult> {
    return this.executeInternal('newFolder');
  }

  public renameFile(): Promise<CommandExecutionResult> {
    return this.executeInternal('renameFile');
  }

  public deleteFile(): Promise<CommandExecutionResult> {
    return this.executeInternal('deleteFile');
  }

  public notebookInsertCodeCellAbove(): Promise<CommandExecutionResult> {
    return this.executeInternal('notebookInsertCodeCellAbove');
  }

  public notebookInsertCodeCellBelow(): Promise<CommandExecutionResult> {
    return this.executeInternal('notebookInsertCodeCellBelow');
  }

  public notebookInsertMarkdownCellAbove(): Promise<CommandExecutionResult> {
    return this.executeInternal('notebookInsertMarkdownCellAbove');
  }

  public notebookInsertMarkdownCellBelow(): Promise<CommandExecutionResult> {
    return this.executeInternal('notebookInsertMarkdownCellBelow');
  }

  public notebookExecuteAll(): Promise<CommandExecutionResult> {
    return this.executeInternal('notebookExecuteAll');
  }

  public notebookExecuteCellAndBelow(): Promise<CommandExecutionResult> {
    return this.executeInternal('notebookExecuteCellAndBelow');
  }

  public notebookClearAllOutputs(): Promise<CommandExecutionResult> {
    return this.executeInternal('notebookClearAllOutputs');
  }

  public notebookDeleteCell(): Promise<CommandExecutionResult> {
    return this.executeInternal('notebookDeleteCell');
  }
}
