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

    // Focus native Explorer, move down to alphaFolder, expand, move into nested, expand, and select deep.txt
    await vscode.commands.executeCommand('keyflow.explorer.focus');
    await sleep(150);
    await vscode.commands.executeCommand('keyflow.explorer.next');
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
});
