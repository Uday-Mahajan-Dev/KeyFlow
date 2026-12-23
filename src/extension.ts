import * as vscode from 'vscode';
import { registerExplorerActions } from './actions/explorerActions';
import { registerFileActions } from './actions/fileActions';
import { registerNotebookActions } from './actions/notebookActions';
import { registerWorkbenchActions } from './actions/workbenchActions';
import {
  type CommandAvailabilityReport,
  WorkbenchAdapter,
} from './actions/workbenchAdapter';
import { detectHostEnvironment } from './core/hostDetector';
import { SettingsStore } from './core/settingsStore';
import type { HostEnvironment } from './types/host';
import { KeyFlowPanel } from './ui/keyFlowPanel';

export interface KeyFlowExtensionApi {
  readonly host: HostEnvironment;
  readonly adapter: WorkbenchAdapter;
  readonly commandAvailability: Promise<CommandAvailabilityReport>;
}

export function activate(
  context: vscode.ExtensionContext,
): KeyFlowExtensionApi {
  const host = detectHostEnvironment({
    appName: vscode.env.appName,
    uriScheme: vscode.env.uriScheme,
    platform: process.platform,
    globalStoragePath: context.globalStorageUri.fsPath,
    installedExtensionIds: vscode.extensions.all.map((ext) => ext.id),
    env: process.env,
  });

  const store = new SettingsStore(context.globalState, (key, value) =>
    vscode.commands.executeCommand('setContext', key, value),
  );
  void store.syncAllContextKeys();

  const adapter = new WorkbenchAdapter({
    executeCommand: <T = unknown>(command: string, ...args: unknown[]) =>
      vscode.commands.executeCommand<T>(command, ...args),
    getCommands: (filterInternal = false) =>
      vscode.commands.getCommands(filterInternal),
  });

  const outputChannel = vscode.window.createOutputChannel('KeyFlow');
  const commandAvailability = adapter.verifyCommandAvailability().then((report) => {
    if (report.missing.length > 0) {
      outputChannel.appendLine(
        `[KeyFlow] Missing internal workbench commands on ${host.appName}: ${report.missing.join(', ')}`,
      );
    } else {
      outputChannel.appendLine(
        `[KeyFlow] All ${report.available.length} workbench/explorer commands verified on ${host.appName}.`,
      );
    }
    return report;
  });

  const openManagerDisposable = vscode.commands.registerCommand(
    'keyflow.openManager',
    () => {
      KeyFlowPanel.show(context.extensionUri, host, store);
    },
  );

  context.subscriptions.push(
    outputChannel,
    openManagerDisposable,
    ...registerExplorerActions(adapter),
    ...registerFileActions(adapter),
    ...registerWorkbenchActions(adapter),
    ...registerNotebookActions(adapter),
  );

  return { host, adapter, commandAvailability };
}

export function deactivate(): void {
  // No-op
}
