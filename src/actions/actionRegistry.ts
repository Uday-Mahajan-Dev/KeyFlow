import type { ActionDefinition } from '../types/actions';

export const KEYFLOW_ACTIONS: readonly ActionDefinition[] = [
  // Explorer Navigation & Focus
  {
    id: 'explorer.focus',
    command: 'keyflow.explorer.focus',
    title: 'KeyFlow: Focus Explorer',
    category: 'explorer',
    description: 'Focus the native File Explorer from anywhere in the IDE while preserving selection.',
    defaultShortcut: { default: 'alt+e' },
  },
  {
    id: 'explorer.returnToEditor',
    command: 'keyflow.explorer.returnToEditor',
    title: 'KeyFlow: Return to Active Editor',
    category: 'explorer',
    description: 'Return focus to the active editor group while preserving Explorer selection.',
    defaultShortcut: { default: 'alt+q' },
  },
  {
    id: 'explorer.next',
    command: 'keyflow.explorer.next',
    title: 'KeyFlow: Next Explorer Item',
    category: 'explorer',
    description: 'Move native Explorer selection down to the next item.',
    defaultShortcut: { default: 'alt+j' },
    defaultWhen: 'filesExplorerFocus',
  },
  {
    id: 'explorer.previous',
    command: 'keyflow.explorer.previous',
    title: 'KeyFlow: Previous Explorer Item',
    category: 'explorer',
    description: 'Move native Explorer selection up to the previous item.',
    defaultShortcut: { default: 'alt+k' },
    defaultWhen: 'filesExplorerFocus',
  },
  {
    id: 'explorer.expand',
    command: 'keyflow.explorer.expand',
    title: 'KeyFlow: Expand Selected Folder',
    category: 'explorer',
    description: 'Expand the currently selected folder in the native Explorer.',
    defaultShortcut: { default: 'alt+l' },
    defaultWhen: 'filesExplorerFocus',
  },
  {
    id: 'explorer.collapse',
    command: 'keyflow.explorer.collapse',
    title: 'KeyFlow: Collapse Selected Folder',
    category: 'explorer',
    description: 'Collapse the currently selected folder (or jump to parent if collapsed/file).',
    defaultShortcut: { default: 'alt+h' },
    defaultWhen: 'filesExplorerFocus',
  },
  {
    id: 'explorer.select',
    command: 'keyflow.explorer.select',
    title: 'KeyFlow: Open / Select Explorer Item',
    category: 'explorer',
    description: 'Open the selected file or toggle the selected folder in the native Explorer.',
    defaultWhen: 'filesExplorerFocus',
  },
  {
    id: 'explorer.revealActive',
    command: 'keyflow.explorer.revealActive',
    title: 'KeyFlow: Reveal Active File in Explorer',
    category: 'explorer',
    description: 'Reveal and select the active editor file in the native File Explorer.',
    defaultShortcut: { default: 'alt+shift+e' },
  },
  {
    id: 'explorer.selectParent',
    command: 'keyflow.explorer.selectParent',
    title: 'KeyFlow: Select Parent Folder in Explorer',
    category: 'explorer',
    description: 'Navigate selection to the parent folder in the native Explorer.',
    defaultShortcut: { default: 'alt+u' },
    defaultWhen: 'filesExplorerFocus',
  },

  // File & Folder Operations
  {
    id: 'file.newFile',
    command: 'keyflow.file.newFile',
    title: 'KeyFlow: Create New File',
    category: 'files',
    description: 'Create a new file in the selected Explorer folder (or parent of selected file / root).',
    defaultShortcut: { default: 'alt+n' },
  },
  {
    id: 'file.newFolder',
    command: 'keyflow.file.newFolder',
    title: 'KeyFlow: Create New Folder',
    category: 'files',
    description: 'Create a new folder in the selected Explorer folder (or parent of selected file / root).',
    defaultShortcut: { default: 'alt+shift+n' },
  },
  {
    id: 'file.rename',
    command: 'keyflow.file.rename',
    title: 'KeyFlow: Rename Selected File or Folder',
    category: 'files',
    description: 'Trigger native rename for the currently selected Explorer item.',
  },
  {
    id: 'file.delete',
    command: 'keyflow.file.delete',
    title: 'KeyFlow: Delete Selected File or Folder',
    category: 'files',
    description: 'Delete the currently selected Explorer item with confirmation.',
    requiresConfirmation: true,
  },
  {
    id: 'file.duplicateActive',
    command: 'keyflow.file.duplicateActive',
    title: 'KeyFlow: Duplicate Active File',
    category: 'files',
    description: 'Duplicate the active editor file (or context-menu target) with a new name.',
  },

  // Workbench Operations
  {
    id: 'workbench.openTerminal',
    command: 'keyflow.workbench.openTerminal',
    title: 'KeyFlow: Toggle Integrated Terminal',
    category: 'workbench',
    description: 'Open or toggle the integrated terminal.',
  },
  {
    id: 'workbench.toggleExplorer',
    command: 'keyflow.workbench.toggleExplorer',
    title: 'KeyFlow: Toggle Explorer Sidebar',
    category: 'workbench',
    description: 'Show or hide the primary sidebar containing the Explorer.',
  },
  {
    id: 'workbench.closeActiveEditor',
    command: 'keyflow.workbench.closeActiveEditor',
    title: 'KeyFlow: Close Active Editor',
    category: 'workbench',
    description: 'Close the currently active editor tab.',
  },
];

export function getActionById(id: string): ActionDefinition | undefined {
  return KEYFLOW_ACTIONS.find((action) => action.id === id);
}
