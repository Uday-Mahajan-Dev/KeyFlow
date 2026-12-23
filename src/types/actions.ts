export type ActionCategory = 'explorer' | 'files' | 'workbench';

export type FocusContext = 'any' | 'editor' | 'explorer';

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
