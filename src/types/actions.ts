export type ActionCategory = 'explorer' | 'files' | 'workbench' | 'notebook';

export type FocusContext = 'any' | 'editor' | 'explorer' | 'notebook';

export interface ActionDefinition {
  readonly id: string;
  readonly command: string;
  readonly title: string;
  readonly category: ActionCategory;
  readonly description: string;
  readonly defaultShortcut?: {
    readonly default: string;
    readonly mac?: string;
  };
  readonly defaultWhen?: string;
  readonly requiresConfirmation?: boolean;
}
