import * as path from 'node:path';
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

export function buildDefaultDuplicateName(fileName: string): string {
  const parsed = path.parse(fileName);
  return `${parsed.name} copy${parsed.ext}`;
}

async function uriExists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

async function ensureExplorerFocusAndRun(
  adapter: WorkbenchAdapter,
  action: () => Promise<CommandExecutionResult>,
): Promise<void> {
  const focusResult = await adapter.focusFilesExplorer();
  if (!focusResult.ok) {
    reportFailure(focusResult);
    return;
  }
  reportFailure(await action());
}

export async function duplicateFileUri(
  sourceUri: vscode.Uri,
  newNameOverride?: string,
): Promise<vscode.Uri | undefined> {
  const dirUri = vscode.Uri.file(path.dirname(sourceUri.fsPath));
  const defaultName = buildDefaultDuplicateName(path.basename(sourceUri.fsPath));

  const targetName =
    newNameOverride ??
    (await vscode.window.showInputBox({
      prompt: 'Enter name for duplicated file',
      value: defaultName,
      validateInput: (val) => {
        const trimmed = val.trim();
        if (!trimmed) {
          return 'File name cannot be empty.';
        }
        if (trimmed.includes('/') || trimmed.includes('\\')) {
          return 'Enter a file name without path separators.';
        }
        return undefined;
      },
    }));

  if (!targetName) {
    return undefined;
  }

  const targetUri = vscode.Uri.joinPath(dirUri, targetName.trim());
  const exists = await uriExists(targetUri);
  let overwrite = false;
  if (exists) {
    const choice = await vscode.window.showWarningMessage(
      `File "${targetName.trim()}" already exists. Overwrite?`,
      { modal: true },
      'Overwrite',
    );
    if (choice !== 'Overwrite') {
      return undefined;
    }
    overwrite = true;
  }

  await vscode.workspace.fs.copy(sourceUri, targetUri, { overwrite });
  const doc = await vscode.workspace.openTextDocument(targetUri);
  await vscode.window.showTextDocument(doc);
  return targetUri;
}

export function registerFileActions(
  adapter: WorkbenchAdapter,
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand('keyflow.file.newFile', async () => {
      await ensureExplorerFocusAndRun(adapter, () => adapter.newFile());
    }),
    vscode.commands.registerCommand('keyflow.file.newFolder', async () => {
      await ensureExplorerFocusAndRun(adapter, () => adapter.newFolder());
    }),
    vscode.commands.registerCommand('keyflow.file.rename', async () => {
      await ensureExplorerFocusAndRun(adapter, () => adapter.renameFile());
    }),
    vscode.commands.registerCommand('keyflow.file.delete', async () => {
      const confirmDelete = vscode.workspace
        .getConfiguration('explorer')
        .get<boolean>('confirmDelete', true);

      if (!confirmDelete) {
        const choice = await vscode.window.showWarningMessage(
          'Delete the currently selected item in the Explorer?',
          { modal: true },
          'Delete',
        );
        if (choice !== 'Delete') {
          return;
        }
      }

      await ensureExplorerFocusAndRun(adapter, () => adapter.deleteFile());
    }),
    vscode.commands.registerCommand(
      'keyflow.file.duplicateActive',
      async (contextUri?: vscode.Uri, newNameOverride?: string) => {
        const targetUri =
          contextUri instanceof vscode.Uri
            ? contextUri
            : vscode.window.activeTextEditor?.document.uri;

        if (!targetUri || targetUri.scheme !== 'file') {
          void vscode.window.showInformationMessage(
            'KeyFlow: Open a saved file in the editor (or use Explorer context menu) to duplicate.',
          );
          return undefined;
        }

        try {
          return await duplicateFileUri(targetUri, newNameOverride);
        } catch (err) {
          void vscode.window.showErrorMessage(
            `KeyFlow: Failed to duplicate file: ${(err as Error).message}`,
          );
          return undefined;
        }
      },
    ),
  ];
}
