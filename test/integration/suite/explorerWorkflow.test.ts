import * as assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { KeyFlowExtensionApi } from '../../../src/extension';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

suite('KeyFlow Native Explorer & Actions Integration', () => {
  test('activates and verifies all internal workbench/explorer commands exist', async () => {
    const ext = vscode.extensions.getExtension<KeyFlowExtensionApi>('keyflow.keyflow');
    assert.ok(ext, 'KeyFlow extension should be present');
    const api = await ext.activate();
    const report = await api.commandAvailability;

    assert.deepEqual(
      report.missing,
      [],
      `Expected no missing commands, missing: ${report.missing.join(', ')}`,
    );
  });

  test('navigates native Explorer, opens nested file, returns to editor, duplicates, and closes editor', async () => {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    assert.ok(workspaceFolder, 'Expected a workspace folder to be open');

    const rootFileUri = vscode.Uri.joinPath(workspaceFolder.uri, 'rootFile.txt');
    const doc = await vscode.workspace.openTextDocument(rootFileUri);
    await vscode.window.showTextDocument(doc);
    assert.equal(
      vscode.window.activeTextEditor?.document.uri.fsPath,
      rootFileUri.fsPath,
    );

    // Focus native Explorer, navigate, expand/collapse, and return focus to the editor
    await vscode.commands.executeCommand('keyflow.explorer.focus');
    await sleep(150);
    await vscode.commands.executeCommand('keyflow.explorer.previous');
    await sleep(100);
    await vscode.commands.executeCommand('keyflow.explorer.expand');
    await sleep(150);
    await vscode.commands.executeCommand('keyflow.explorer.next');
    await sleep(100);
    await vscode.commands.executeCommand('keyflow.explorer.expand');
    await sleep(150);
    await vscode.commands.executeCommand('keyflow.explorer.next');
    await sleep(100);
    await vscode.commands.executeCommand('keyflow.explorer.select');
    await sleep(300);

    // Verify we can reveal active file, navigate parent/collapse, and return focus to the editor
    await vscode.commands.executeCommand('keyflow.explorer.revealActive');
    await sleep(150);
    await vscode.commands.executeCommand('keyflow.explorer.selectParent');
    await sleep(150);
    await vscode.commands.executeCommand('keyflow.explorer.collapse');
    await sleep(150);
    await vscode.commands.executeCommand('keyflow.explorer.returnToEditor');
    await sleep(150);
    assert.ok(vscode.window.activeTextEditor, 'Active editor should remain available');

    // Re-open rootFile.txt and duplicate it via keyflow.file.duplicateActive
    const rootDoc = await vscode.workspace.openTextDocument(rootFileUri);
    await vscode.window.showTextDocument(rootDoc);
    const duplicatedUri = await vscode.commands.executeCommand<vscode.Uri | undefined>(
      'keyflow.file.duplicateActive',
      undefined,
      'rootFile.duplicated.txt',
    );
    assert.ok(duplicatedUri, 'Duplicate should return created URI');

    const duplicatedPath = path.join(
      workspaceFolder.uri.fsPath,
      'rootFile.duplicated.txt',
    );
    const duplicatedContent = await fs.readFile(duplicatedPath, 'utf8');
    assert.equal(duplicatedContent, 'root content\n');
    assert.equal(
      vscode.window.activeTextEditor?.document.uri.fsPath,
      duplicatedPath,
    );

    // Close active editor
    await vscode.commands.executeCommand('keyflow.workbench.closeActiveEditor');
    await sleep(200);
    assert.notEqual(
      vscode.window.activeTextEditor?.document.uri.fsPath,
      duplicatedPath,
    );

    // Toggle Explorer & Terminal execute without errors
    await vscode.commands.executeCommand('keyflow.workbench.toggleExplorer');
    await sleep(150);
    await vscode.commands.executeCommand('keyflow.workbench.toggleExplorer');
    await sleep(150);
    await vscode.commands.executeCommand('keyflow.workbench.openTerminal');
    await sleep(150);

    // Open KeyFlow Shortcut Manager WebviewPanel
    await vscode.commands.executeCommand('keyflow.openManager');
    await sleep(300);
  });

  test('executes native Jupyter Notebook cell creation, output clearing, and deletion on sample.ipynb', async () => {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    assert.ok(workspaceFolder, 'Expected a workspace folder to be open');

    const nbUri = vscode.Uri.joinPath(workspaceFolder.uri, 'sample.ipynb');
    const nbDoc = await vscode.workspace.openNotebookDocument(nbUri);
    const nbEditor = await vscode.window.showNotebookDocument(nbDoc);
    await sleep(300);

    assert.ok(vscode.window.activeNotebookEditor, 'Notebook editor should be active');
    assert.equal(nbDoc.cellCount, 2);
    assert.equal(nbDoc.cellAt(0).outputs.length, 1);

    // Select first cell (code cell)
    nbEditor.selection = new vscode.NotebookRange(0, 1);
    await sleep(100);

    // Clear all outputs while preserving cell source and count
    await vscode.commands.executeCommand('keyflow.notebook.clearAllOutputs');
    await sleep(250);
    assert.equal(nbDoc.cellCount, 2);
    assert.equal(nbDoc.cellAt(0).outputs.length, 0);
    assert.equal(
      nbDoc.cellAt(0).document.getText(),
      'print("hello from notebook")',
    );

    // Insert code cell above & below
    nbEditor.selection = new vscode.NotebookRange(0, 1);
    await vscode.commands.executeCommand('keyflow.notebook.addCodeAbove');
    await sleep(200);
    assert.equal(nbDoc.cellCount, 3);
    assert.equal(nbDoc.cellAt(0).kind, vscode.NotebookCellKind.Code);
    assert.equal(
      nbDoc.cellAt(1).document.getText(),
      'print("hello from notebook")',
    );

    nbEditor.selection = new vscode.NotebookRange(1, 2);
    await vscode.commands.executeCommand('keyflow.notebook.addCodeBelow');
    await sleep(200);
    assert.equal(nbDoc.cellCount, 4);
    assert.equal(nbDoc.cellAt(2).kind, vscode.NotebookCellKind.Code);

    // Insert markdown cell above & below
    await vscode.commands.executeCommand('keyflow.notebook.addMarkdownAbove');
    await sleep(200);
    assert.equal(nbDoc.cellCount, 5);
    assert.equal(nbDoc.cellAt(2).kind, vscode.NotebookCellKind.Markup);

    await vscode.commands.executeCommand('keyflow.notebook.addMarkdownBelow');
    await sleep(200);
    assert.equal(nbDoc.cellCount, 6);
    assert.equal(nbDoc.cellAt(3).kind, vscode.NotebookCellKind.Markup);

    // Insert code cell below when the last cell is selected
    const lastIdx = nbDoc.cellCount - 1;
    nbEditor.selection = new vscode.NotebookRange(lastIdx, lastIdx + 1);
    await vscode.commands.executeCommand('keyflow.notebook.addCodeBelow');
    await sleep(200);
    assert.equal(nbDoc.cellCount, 7);
    assert.equal(
      nbDoc.cellAt(nbDoc.cellCount - 1).kind,
      vscode.NotebookCellKind.Code,
    );

    // Delete current cell without deleting sample.ipynb on disk
    await vscode.commands.executeCommand('keyflow.notebook.deleteCell');
    await sleep(200);
    assert.equal(nbDoc.cellCount, 6);
    const stat = await fs.stat(nbUri.fsPath);
    assert.equal(stat.isFile(), true);

    // Switching to a normal text file deactivates activeNotebookEditor
    // and invoking a notebook command does not modify the text file or notebook
    const rootFileUri = vscode.Uri.joinPath(workspaceFolder.uri, 'rootFile.txt');
    const txtDoc = await vscode.workspace.openTextDocument(rootFileUri);
    await vscode.window.showTextDocument(txtDoc);
    await sleep(200);
    assert.equal(vscode.window.activeNotebookEditor, undefined);
    const beforeTxt = txtDoc.getText();
    await vscode.commands.executeCommand('keyflow.notebook.addCodeBelow');
    await sleep(150);
    assert.equal(txtDoc.getText(), beforeTxt);
    assert.equal(nbDoc.cellCount, 6);
  });
});
