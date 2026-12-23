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

export function registerWorkbenchActions(
  adapter: WorkbenchAdapter,
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(
      'keyflow.workbench.openTerminal',
      async () => {
        reportFailure(await adapter.toggleTerminal());
      },
    ),
    vscode.commands.registerCommand(
      'keyflow.workbench.toggleExplorer',
      async () => {
        reportFailure(await adapter.toggleSidebarVisibility());
      },
    ),
    vscode.commands.registerCommand(
      'keyflow.workbench.closeActiveEditor',
      async () => {
        reportFailure(await adapter.closeActiveEditor());
      },
    ),
  ];
}
