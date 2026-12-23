import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { SettingsStore } from '../core/settingsStore';
import type { HostEnvironment } from '../types/host';
import type { ExtensionKeybindingContribution } from '../types/keybindings';
import { KeyFlowPanelController } from './keyFlowController';

interface RawContributedKeybinding {
  command?: unknown;
  key?: unknown;
  mac?: unknown;
  win?: unknown;
  linux?: unknown;
  when?: unknown;
}

export function collectExtensionKeybindings(
  extensions: readonly vscode.Extension<unknown>[],
): ExtensionKeybindingContribution[] {
  const result: ExtensionKeybindingContribution[] = [];

  for (const ext of extensions) {
    if (ext.id === 'keyflow.keyflow') {
      continue;
    }
    const pkg = ext.packageJSON as
      | { contributes?: { keybindings?: unknown } }
      | undefined;
    const rawBindings = pkg?.contributes?.keybindings;
    if (!Array.isArray(rawBindings)) {
      continue;
    }

    for (const item of rawBindings as RawContributedKeybinding[]) {
      if (typeof item?.command !== 'string') {
        continue;
      }
      result.push({
        extensionId: ext.id,
        command: item.command,
        key: typeof item.key === 'string' ? item.key : undefined,
        mac: typeof item.mac === 'string' ? item.mac : undefined,
        win: typeof item.win === 'string' ? item.win : undefined,
        linux: typeof item.linux === 'string' ? item.linux : undefined,
        when: typeof item.when === 'string' ? item.when : undefined,
      });
    }
  }

  return result;
}

export class KeyFlowPanel {
  private static currentPanel: KeyFlowPanel | undefined;

  private readonly panel: vscode.WebviewPanel;
  private readonly controller: KeyFlowPanelController;
  private readonly disposables: vscode.Disposable[] = [];

  private constructor(
    panel: vscode.WebviewPanel,
    private readonly extensionUri: vscode.Uri,
    host: HostEnvironment,
    store: SettingsStore,
  ) {
    this.panel = panel;
    this.controller = new KeyFlowPanelController({
      host,
      store,
      getExtensionContributions: () =>
        collectExtensionKeybindings(vscode.extensions.all),
    });

    this.panel.webview.html = this.buildHtml(this.panel.webview);

    this.panel.webview.onDidReceiveMessage(
      async (message: unknown) => {
        const record =
          typeof message === 'object' && message !== null
            ? (message as Record<string, unknown>)
            : null;
        if (record?.type === 'exportProfile') {
          await this.handleExportProfile();
          return;
        }
        if (record?.type === 'importProfile') {
          await this.handleImportProfile();
          return;
        }
        const response = await this.controller.handleMessage(message);
        await this.panel.webview.postMessage(response);
      },
      null,
      this.disposables,
    );

    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
  }

  private async handleExportProfile(): Promise<void> {
    const uri = await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file('keyflow-profile.json'),
      filters: { 'KeyFlow Profile (JSON)': ['json'] },
      saveLabel: 'Export Profile',
    });
    if (!uri) {
      return;
    }
    const profile = this.controller.exportProfileData();
    const content = Buffer.from(JSON.stringify(profile, null, 2), 'utf8');
    await vscode.workspace.fs.writeFile(uri, content);
    await this.panel.webview.postMessage({
      type: 'profileResult',
      message: `Exported ${profile.assignments.length} shortcut(s) to ${path.basename(uri.fsPath)}.`,
    });
  }

  private async handleImportProfile(): Promise<void> {
    const uris = await vscode.window.showOpenDialog({
      canSelectMany: false,
      filters: { 'KeyFlow Profile (JSON)': ['json'] },
      openLabel: 'Import Profile',
    });
    if (!uris || uris.length === 0) {
      return;
    }
    const bytes = await vscode.workspace.fs.readFile(uris[0]);
    const rawJson = Buffer.from(bytes).toString('utf8');
    const summary = await this.controller.importProfileJson(rawJson);

    if (!summary.ok) {
      await this.panel.webview.postMessage({
        type: 'error',
        message: summary.error ?? 'Failed to import profile.',
      });
      return;
    }

    const parts = [
      `Imported: ${summary.imported.length}`,
      `Conflicts skipped: ${summary.conflicts.length}`,
      `Invalid entries: ${summary.invalid.length}`,
    ];
    await this.panel.webview.postMessage({
      type: 'profileResult',
      message: `Profile import complete (${parts.join(' · ')}).`,
      summary,
    });
    await this.panel.webview.postMessage({
      type: 'state',
      payload: await this.controller.buildStatePayload(),
    });
  }

  public static show(
    extensionUri: vscode.Uri,
    host: HostEnvironment,
    store: SettingsStore,
  ): KeyFlowPanel {
    if (KeyFlowPanel.currentPanel) {
      KeyFlowPanel.currentPanel.panel.reveal(vscode.ViewColumn.One);
      return KeyFlowPanel.currentPanel;
    }

    const webviewRoot = vscode.Uri.joinPath(extensionUri, 'dist', 'webview');
    const panel = vscode.window.createWebviewPanel(
      'keyflow.manager',
      'KeyFlow Shortcut Manager',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [webviewRoot],
      },
    );

    KeyFlowPanel.currentPanel = new KeyFlowPanel(
      panel,
      extensionUri,
      host,
      store,
    );
    return KeyFlowPanel.currentPanel;
  }

  private buildHtml(webview: vscode.Webview): string {
    const htmlPath = path.join(
      this.extensionUri.fsPath,
      'dist',
      'webview',
      'index.html',
    );
    const template = fs.readFileSync(htmlPath, 'utf8');
    const nonce = crypto.randomBytes(16).toString('base64');

    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'styles.css'),
    );
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'main.js'),
    );

    return template
      .replace(/\{\{cspSource\}\}/g, webview.cspSource)
      .replace(/\{\{nonce\}\}/g, nonce)
      .replace(/\{\{styleUri\}\}/g, styleUri.toString())
      .replace(/\{\{scriptUri\}\}/g, scriptUri.toString());
  }

  public dispose(): void {
    KeyFlowPanel.currentPanel = undefined;
    this.panel.dispose();
    while (this.disposables.length > 0) {
      this.disposables.pop()?.dispose();
    }
  }
}
