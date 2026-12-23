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

async function runWithActiveNotebook(
  action: () => Promise<CommandExecutionResult>,
): Promise<void> {
  if (!vscode.window.activeNotebookEditor) {
    void vscode.window.showInformationMessage(
      'KeyFlow: Open and focus a Jupyter Notebook (.ipynb) first.',
    );
    return;
  }
  reportFailure(await action());
}

export function registerNotebookActions(
  adapter: WorkbenchAdapter,
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(
      'keyflow.notebook.addCodeAbove',
      async () => {
        await runWithActiveNotebook(() =>
          adapter.notebookInsertCodeCellAbove(),
        );
      },
    ),
    vscode.commands.registerCommand(
      'keyflow.notebook.addCodeBelow',
      async () => {
        await runWithActiveNotebook(() =>
          adapter.notebookInsertCodeCellBelow(),
        );
      },
    ),
    vscode.commands.registerCommand(
      'keyflow.notebook.addMarkdownAbove',
      async () => {
        await runWithActiveNotebook(() =>
          adapter.notebookInsertMarkdownCellAbove(),
        );
      },
    ),
    vscode.commands.registerCommand(
      'keyflow.notebook.addMarkdownBelow',
      async () => {
        await runWithActiveNotebook(() =>
          adapter.notebookInsertMarkdownCellBelow(),
        );
      },
    ),
    vscode.commands.registerCommand(
      'keyflow.notebook.addTextAbove',
      async () => {
        // Native .ipynb notebooks use Markup (Markdown) cells for text/prose.
        await runWithActiveNotebook(() =>
          adapter.notebookInsertMarkdownCellAbove(),
        );
      },
    ),
    vscode.commands.registerCommand(
      'keyflow.notebook.addTextBelow',
      async () => {
        // Native .ipynb notebooks use Markup (Markdown) cells for text/prose.
        await runWithActiveNotebook(() =>
          adapter.notebookInsertMarkdownCellBelow(),
        );
      },
    ),
    vscode.commands.registerCommand('keyflow.notebook.runAll', async () => {
      await runWithActiveNotebook(() => adapter.notebookExecuteAll());
    }),
    vscode.commands.registerCommand(
      'keyflow.notebook.runFromCurrent',
      async () => {
        await runWithActiveNotebook(() =>
          adapter.notebookExecuteCellAndBelow(),
        );
      },
    ),
    vscode.commands.registerCommand(
      'keyflow.notebook.clearAllOutputs',
      async () => {
        await runWithActiveNotebook(() => adapter.notebookClearAllOutputs());
      },
    ),
    vscode.commands.registerCommand(
      'keyflow.notebook.deleteCell',
      async () => {
        await runWithActiveNotebook(() => adapter.notebookDeleteCell());
      },
    ),
  ];
}
