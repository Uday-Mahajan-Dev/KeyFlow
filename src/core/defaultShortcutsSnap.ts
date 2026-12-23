import type { TargetPlatform } from '../types/host';
import {
  normalizeShortcut,
  toTargetPlatform,
} from './shortcutNormalizer';

export interface DefaultShortcutSnapshotEntry {
  readonly command: string;
  readonly key: string;
  readonly when?: string;
  readonly description: string;
}

interface PlatformDefaultSpec {
  readonly command: string;
  readonly key: string;
  readonly mac?: string;
  readonly when?: string;
  readonly description: string;
}

/**
 * Curated best-effort snapshot of common built-in VS Code default keybindings.
 * VS Code does not expose its compiled runtime keybinding table via Extension API,
 * so this snapshot provides advisory warnings only.
 */
const COMMON_VSCODE_DEFAULTS: readonly PlatformDefaultSpec[] = [
  { command: 'workbench.action.files.newUntitledFile', key: 'ctrl+n', mac: 'cmd+n', description: 'New Untitled Text File' },
  { command: 'workbench.action.files.openFile', key: 'ctrl+o', mac: 'cmd+o', description: 'Open File' },
  { command: 'workbench.action.showCommands', key: 'ctrl+shift+p', mac: 'cmd+shift+p', description: 'Show All Commands' },
  { command: 'workbench.view.explorer', key: 'ctrl+shift+e', mac: 'cmd+shift+e', when: 'viewContainer.workbench.view.explorer.enabled', description: 'Show Explorer' },
  { command: 'workbench.view.search', key: 'ctrl+shift+f', mac: 'cmd+shift+f', when: 'viewContainer.workbench.view.search.enabled', description: 'Show Search' },
  { command: 'workbench.view.scm', key: 'ctrl+shift+g', mac: 'ctrl+shift+g', description: 'Show Source Control' },
  { command: 'workbench.action.toggleSidebarVisibility', key: 'ctrl+b', mac: 'cmd+b', description: 'Toggle Primary Side Bar Visibility' },
  { command: 'workbench.action.terminal.toggleTerminal', key: 'ctrl+`', mac: 'ctrl+`', when: 'terminal.active', description: 'Toggle Integrated Terminal' },
  { command: 'workbench.action.terminal.new', key: 'ctrl+shift+`', mac: 'ctrl+shift+`', description: 'Create New Terminal' },
  { command: 'workbench.action.closeActiveEditor', key: 'ctrl+f4', mac: 'cmd+w', description: 'Close Active Editor' },
  { command: 'renameFile', key: 'f2', when: 'filesExplorerFocus && foldersViewVisible && !explorerResourceIsRoot && !explorerResourceReadonly && !inputFocus', description: 'Rename File/Folder in Explorer' },
  { command: 'deleteFile', key: 'delete', mac: 'cmd+backspace', when: 'filesExplorerFocus && foldersViewVisible && !explorerResourceReadonly && !inputFocus', description: 'Delete File/Folder in Explorer' },
  { command: 'workbench.files.action.showActiveFileInExplorer', key: 'ctrl+k r', mac: 'cmd+k r', description: 'Reveal Active File in Explorer' },
  { command: 'editor.action.commentLine', key: 'ctrl+/', mac: 'cmd+/', when: 'editorTextFocus && !editorReadonly', description: 'Toggle Line Comment' },
  { command: 'workbench.action.gotoLine', key: 'ctrl+g', mac: 'ctrl+g', description: 'Go to Line/Column' },
  { command: 'notebook.cell.execute', key: 'ctrl+enter', mac: 'cmd+enter', when: 'notebookEditorFocused', description: 'Notebook: Execute Cell' },
  { command: 'notebook.cell.executeAndSelectBelow', key: 'shift+enter', when: 'notebookEditorFocused', description: 'Notebook: Execute Cell and Select Below' },
  { command: 'notebook.cell.insertCodeCellAbove', key: 'a', when: 'notebookEditorFocused && !inputFocus', description: 'Notebook: Insert Code Cell Above' },
  { command: 'notebook.cell.insertCodeCellBelow', key: 'b', when: 'notebookEditorFocused && !inputFocus', description: 'Notebook: Insert Code Cell Below' },
  { command: 'notebook.cell.delete', key: 'shift+delete', when: 'notebookEditorFocused && !inputFocus', description: 'Notebook: Delete Cell' },
];

export function getDefaultShortcutSnapshot(
  platform: TargetPlatform = toTargetPlatform(),
): DefaultShortcutSnapshotEntry[] {
  const result: DefaultShortcutSnapshotEntry[] = [];
  for (const spec of COMMON_VSCODE_DEFAULTS) {
    const rawKey = platform === 'darwin' && spec.mac ? spec.mac : spec.key;
    const normalized = normalizeShortcut(rawKey, platform);
    result.push({
      command: spec.command,
      key: normalized.canonical,
      when: spec.when,
      description: spec.description,
    });
  }
  return result;
}
