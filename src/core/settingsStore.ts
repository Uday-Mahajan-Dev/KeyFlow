import type { KeyFlowAssignment } from '../types/keybindings';

export interface KeyValueStore {
  get<T>(key: string): T | undefined;
  get<T>(key: string, defaultValue: T): T;
  update(key: string, value: unknown): PromiseLike<void>;
}

export type ContextSetter = (key: string, value: boolean) => PromiseLike<unknown>;

export interface KeyFlowPersistedState {
  readonly version: 1;
  readonly assignments: Record<string, KeyFlowAssignment>;
}

const STORAGE_KEY = 'keyflow.state.v1';

export class SettingsStore {
  private state: KeyFlowPersistedState;

  constructor(
    private readonly storage: KeyValueStore,
    private readonly setContext?: ContextSetter,
  ) {
    const existing = this.storage.get<KeyFlowPersistedState>(STORAGE_KEY);
    if (existing && existing.version === 1 && existing.assignments) {
      this.state = {
        version: 1,
        assignments: { ...existing.assignments },
      };
    } else {
      this.state = { version: 1, assignments: {} };
    }
  }

  public getAllAssignments(): KeyFlowAssignment[] {
    return Object.values(this.state.assignments);
  }

  public getAssignment(actionId: string): KeyFlowAssignment | undefined {
    return this.state.assignments[actionId];
  }

  public async setAssignment(assignment: KeyFlowAssignment): Promise<void> {
    this.state = {
      version: 1,
      assignments: {
        ...this.state.assignments,
        [assignment.actionId]: assignment,
      },
    };
    await this.persist();
    await this.syncContextKey(assignment.actionId, assignment.enabled);
  }

  public async setEnabled(actionId: string, enabled: boolean): Promise<boolean> {
    const existing = this.state.assignments[actionId];
    if (!existing) {
      return false;
    }
    await this.setAssignment({ ...existing, enabled });
    return true;
  }

  public async removeAssignment(actionId: string): Promise<boolean> {
    if (!(actionId in this.state.assignments)) {
      return false;
    }
    const next = { ...this.state.assignments };
    delete next[actionId];
    this.state = { version: 1, assignments: next };
    await this.persist();
    await this.syncContextKey(actionId, false);
    return true;
  }

  public async clearAll(): Promise<void> {
    const actionIds = Object.keys(this.state.assignments);
    this.state = { version: 1, assignments: {} };
    await this.persist();
    for (const actionId of actionIds) {
      await this.syncContextKey(actionId, false);
    }
  }

  public async syncAllContextKeys(): Promise<void> {
    for (const assignment of this.getAllAssignments()) {
      await this.syncContextKey(assignment.actionId, assignment.enabled);
    }
  }

  private async persist(): Promise<void> {
    await this.storage.update(STORAGE_KEY, this.state);
  }

  private async syncContextKey(actionId: string, enabled: boolean): Promise<void> {
    if (!this.setContext) {
      return;
    }
    await this.setContext(`keyflow.enabled.${actionId}`, enabled);
  }
}
