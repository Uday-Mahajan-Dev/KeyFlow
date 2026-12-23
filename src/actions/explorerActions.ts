import * as vscode from 'vscode';
import type {
  CommandExecutionResult,
  WorkbenchAdapter,
} from './workbenchAdapter';

function reportFailure(result: CommandExecutionResult): void {
  if (!result.ok && result.error) {
    void vscode.window.showErrorMessage(`KeyFlow: ${result.error}`);
  }
}

export function registerExplorerActions(
  adapter: WorkbenchAdapter,
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand('keyflow.explorer.focus', async () => {
      reportFailure(await adapter.focusFilesExplorer());
    }),
    vscode.commands.registerCommand(
      'keyflow.explorer.returnToEditor',
      async () => {
        reportFailure(await adapter.focusActiveEditorGroup());
      },
    ),
    vscode.commands.registerCommand('keyflow.explorer.next', async () => {
      reportFailure(await adapter.listFocusDown());
    }),
    vscode.commands.registerCommand('keyflow.explorer.previous', async () => {
      reportFailure(await adapter.listFocusUp());
    }),
    vscode.commands.registerCommand('keyflow.explorer.expand', async () => {
      reportFailure(await adapter.listExpand());
    }),
    vscode.commands.registerCommand('keyflow.explorer.collapse', async () => {
      reportFailure(await adapter.listCollapse());
    }),
    vscode.commands.registerCommand('keyflow.explorer.select', async () => {
      reportFailure(await adapter.listSelect());
    }),
    vscode.commands.registerCommand(
      'keyflow.explorer.revealActive',
      async () => {
        reportFailure(await adapter.showActiveFileInExplorer());
      },
    ),
    vscode.commands.registerCommand(
      'keyflow.explorer.selectParent',
      async () => {
        // In VS Code's native tree, list.collapse collapses an expanded folder
        // or moves selection to the parent folder when on a file/collapsed folder.
        reportFailure(await adapter.listCollapse());
      },
    ),
  ];
}
