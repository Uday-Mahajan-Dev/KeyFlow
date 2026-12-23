import type {
  ActionViewModel,
  HostToWebviewMessage,
  ManagerStatePayload,
  WebviewToHostMessage,
} from '../keyFlowController';
import type { ConflictStatus } from '../../types/keybindings';

interface VsCodeApi {
  postMessage(message: WebviewToHostMessage): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

const vscode = acquireVsCodeApi();

let currentState: ManagerStatePayload | null = null;
let activeCategory = 'all';
let searchQuery = '';

// Recorder state (isolated to modal)
let recordingActionId: string | null = null;
let capturedChords: string[] = [];
let awaitingSecondChord = false;
let canSaveRecorded = false;

const hostMetaEl = document.getElementById('host-meta')!;
const verificationNoteEl = document.getElementById('verification-note')!;
const actionsListEl = document.getElementById('actions-list')!;
const emptyStateEl = document.getElementById('empty-state')!;
const searchInputEl = document.getElementById('search-input') as HTMLInputElement;
const categoryTabsEl = document.getElementById('category-tabs')!;
const infoBannerEl = document.getElementById('info-banner')!;
const infoTextEl = document.getElementById('info-text')!;
const infoDismissBtn = document.getElementById('info-dismiss')!;
const errorBannerEl = document.getElementById('error-banner')!;
const errorTextEl = document.getElementById('error-text')!;
const errorDismissBtn = document.getElementById('error-dismiss')!;

const importBtn = document.getElementById('import-btn')!;
const exportBtn = document.getElementById('export-btn')!;
const resetBtn = document.getElementById('reset-btn')!;
const resetConfirmEl = document.getElementById('reset-confirm')!;
const resetConfirmBtn = document.getElementById('reset-confirm-btn')!;
const resetCancelBtn = document.getElementById('reset-cancel-btn')!;

const recorderBackdropEl = document.getElementById('recorder-backdrop')!;
const recorderActionNameEl = document.getElementById('recorder-action-name')!;
const recorderBoxEl = document.getElementById('recorder-box')!;
const recorderDisplayEl = document.getElementById('recorder-display')!;
const recorderChordRowEl = document.getElementById('recorder-chord-row')!;
const addChordBtn = document.getElementById('add-chord-btn')!;
const clearChordBtn = document.getElementById('clear-chord-btn')!;
const recorderStatusEl = document.getElementById('recorder-status')!;
const recorderBadgeEl = document.getElementById('recorder-badge')!;
const recorderExplanationEl = document.getElementById('recorder-explanation')!;
const recorderCancelBtn = document.getElementById('recorder-cancel-btn')!;
const recorderSaveBtn = document.getElementById('recorder-save-btn') as HTMLButtonElement;

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta']);

function categoryLabel(category: string): string {
  return category === 'notebook' ? 'Jupyter Notebook' : category;
}

function statusLabel(status: ConflictStatus): string {
  switch (status) {
    case 'blocked':
      return 'Blocked';
    case 'conflicting':
      return 'Conflicting';
    case 'contextual':
      return 'Contextual';
    case 'available':
      return 'Available';
    case 'unverified':
      return 'Unverified';
  }
}

function showError(message: string): void {
  errorTextEl.textContent = message;
  errorBannerEl.classList.remove('hidden');
}

function showInfo(message: string): void {
  infoTextEl.textContent = message;
  infoBannerEl.classList.remove('hidden');
}

function hideError(): void {
  errorBannerEl.classList.add('hidden');
}

function render(): void {
  if (!currentState) {
    return;
  }

  const hostLabel =
    currentState.host.kind === 'antigravity'
      ? 'Antigravity IDE'
      : currentState.host.appName;
  hostMetaEl.textContent = `Host: ${hostLabel} (${currentState.host.platform}) · Target: ${currentState.host.keybindingsPath}`;
  verificationNoteEl.textContent = currentState.verificationLimitationNote;

  const query = searchQuery.trim().toLowerCase();
  const filtered = currentState.actions.filter((item) => {
    if (activeCategory !== 'all' && item.action.category !== activeCategory) {
      return false;
    }
    if (!query) {
      return true;
    }
    return (
      item.action.title.toLowerCase().includes(query) ||
      item.action.description.toLowerCase().includes(query) ||
      item.action.id.toLowerCase().includes(query) ||
      categoryLabel(item.action.category).toLowerCase().includes(query)
    );
  });

  actionsListEl.innerHTML = '';
  emptyStateEl.classList.toggle('hidden', filtered.length > 0);

  for (const item of filtered) {
    actionsListEl.appendChild(createActionRow(item));
  }
}

function createActionRow(item: ActionViewModel): HTMLElement {
  const row = document.createElement('div');
  row.className = `action-row${item.shortcut && !item.enabled ? ' disabled-row' : ''}`;
  row.setAttribute('role', 'listitem');

  const info = document.createElement('div');
  info.className = 'action-info';

  const titleLine = document.createElement('div');
  titleLine.className = 'action-title-line';

  const title = document.createElement('span');
  title.className = 'action-title';
  title.textContent = item.action.title.replace(/^KeyFlow:\s*/i, '');

  const cat = document.createElement('span');
  cat.className = 'category-pill';
  cat.textContent = categoryLabel(item.action.category);

  titleLine.appendChild(title);
  titleLine.appendChild(cat);

  const desc = document.createElement('div');
  desc.className = 'action-desc';
  desc.textContent = item.action.description;

  info.appendChild(titleLine);
  info.appendChild(desc);

  if (item.assessment) {
    const conflictLine = document.createElement('div');
    conflictLine.className = 'conflict-line';

    const badge = document.createElement('span');
    badge.className = `badge badge-${item.assessment.status}`;
    badge.textContent = statusLabel(item.assessment.status);

    const reason = document.createElement('span');
    reason.textContent = item.assessment.summary;

    conflictLine.appendChild(badge);
    conflictLine.appendChild(reason);
    info.appendChild(conflictLine);
  }

  const shortcutCol = document.createElement('div');
  shortcutCol.className = 'action-shortcut';
  if (item.displayShortcut) {
    const kbd = document.createElement('kbd');
    kbd.textContent = item.displayShortcut;
    shortcutCol.appendChild(kbd);
  } else {
    const none = document.createElement('span');
    none.className = 'unassigned';
    none.textContent = 'Not assigned';
    shortcutCol.appendChild(none);
  }

  const controls = document.createElement('div');
  controls.className = 'action-controls';

  if (item.shortcut) {
    const toggleLabel = document.createElement('label');
    toggleLabel.className = 'toggle-label';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = item.enabled;
    checkbox.setAttribute('aria-label', `Enable ${item.action.title}`);
    checkbox.addEventListener('change', () => {
      vscode.postMessage({
        type: 'toggleEnabled',
        actionId: item.action.id,
        enabled: checkbox.checked,
      });
    });
    toggleLabel.appendChild(checkbox);
    toggleLabel.appendChild(document.createTextNode('Enabled'));
    controls.appendChild(toggleLabel);
  }

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'btn btn-secondary btn-sm';
  editBtn.textContent = item.shortcut ? 'Edit' : 'Assign';
  editBtn.addEventListener('click', () => openRecorder(item));
  controls.appendChild(editBtn);

  if (item.shortcut) {
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn btn-secondary btn-sm';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => {
      vscode.postMessage({
        type: 'removeShortcut',
        actionId: item.action.id,
      });
    });
    controls.appendChild(removeBtn);
  }

  row.appendChild(info);
  row.appendChild(shortcutCol);
  row.appendChild(controls);
  return row;
}

function openRecorder(item: ActionViewModel): void {
  recordingActionId = item.action.id;
  capturedChords = [];
  awaitingSecondChord = false;
  canSaveRecorded = false;

  recorderActionNameEl.textContent = item.action.title;
  recorderDisplayEl.textContent = 'Press desired key combination...';
  recorderChordRowEl.classList.add('hidden');
  recorderStatusEl.classList.add('hidden');
  recorderSaveBtn.disabled = true;

  recorderBackdropEl.classList.remove('hidden');
  recorderBoxEl.focus();
}

function closeRecorder(): void {
  recordingActionId = null;
  capturedChords = [];
  awaitingSecondChord = false;
  canSaveRecorded = false;
  recorderBackdropEl.classList.add('hidden');
}

function keyEventToChordString(e: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key)) {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey) {
    parts.push('ctrl');
  }
  if (e.shiftKey) {
    parts.push('shift');
  }
  if (e.altKey) {
    parts.push('alt');
  }
  if (e.metaKey) {
    parts.push('meta');
  }

  let key = e.key;
  if (key === ' ') {
    key = 'space';
  } else if (key === '+') {
    key = 'plus';
  } else if (key.length === 1) {
    key = key.toLowerCase();
  } else {
    key = key.toLowerCase();
  }

  parts.push(key);
  return parts.join('+');
}

// Only capture keystrokes while recorder modal is open
document.addEventListener('keydown', (e: KeyboardEvent) => {
  if (recordingActionId === null) {
    return;
  }

  if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
    e.preventDefault();
    e.stopPropagation();
    closeRecorder();
    return;
  }

  if (MODIFIER_KEYS.has(e.key)) {
    const held: string[] = [];
    if (e.ctrlKey) held.push('Ctrl');
    if (e.shiftKey) held.push('Shift');
    if (e.altKey) held.push('Alt');
    if (e.metaKey) held.push('Meta');
    if (held.length > 0 && (capturedChords.length === 0 || awaitingSecondChord)) {
      const prefix = awaitingSecondChord ? `${capturedChords[0]} ` : '';
      recorderDisplayEl.textContent = `${prefix}${held.join('+')}+...`;
    }
    return;
  }

  e.preventDefault();
  e.stopPropagation();

  const chord = keyEventToChordString(e);
  if (!chord) {
    return;
  }

  if (awaitingSecondChord && capturedChords.length === 1) {
    capturedChords = [capturedChords[0], chord];
    awaitingSecondChord = false;
  } else {
    capturedChords = [chord];
    awaitingSecondChord = false;
  }

  const combined = capturedChords.join(' ');
  recorderDisplayEl.textContent = combined;
  recorderChordRowEl.classList.remove('hidden');
  addChordBtn.classList.toggle('hidden', capturedChords.length >= 2);
  canSaveRecorded = false;
  recorderSaveBtn.disabled = true;

  vscode.postMessage({
    type: 'checkConflict',
    actionId: recordingActionId,
    shortcut: combined,
  });
});

addChordBtn.addEventListener('click', () => {
  if (capturedChords.length === 1) {
    awaitingSecondChord = true;
    recorderDisplayEl.textContent = `${capturedChords[0]} ...`;
    recorderBoxEl.focus();
  }
});

clearChordBtn.addEventListener('click', () => {
  capturedChords = [];
  awaitingSecondChord = false;
  canSaveRecorded = false;
  recorderDisplayEl.textContent = 'Press desired key combination...';
  recorderChordRowEl.classList.add('hidden');
  recorderStatusEl.classList.add('hidden');
  recorderSaveBtn.disabled = true;
  recorderBoxEl.focus();
});

recorderCancelBtn.addEventListener('click', closeRecorder);

recorderSaveBtn.addEventListener('click', () => {
  if (!recordingActionId || capturedChords.length === 0 || !canSaveRecorded) {
    return;
  }
  vscode.postMessage({
    type: 'saveShortcut',
    actionId: recordingActionId,
    shortcut: capturedChords.join(' '),
  });
  closeRecorder();
});

searchInputEl.addEventListener('input', () => {
  searchQuery = searchInputEl.value;
  render();
});

categoryTabsEl.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const tab = target.closest('.tab') as HTMLElement | null;
  if (!tab) {
    return;
  }
  activeCategory = tab.dataset.category ?? 'all';
  for (const el of categoryTabsEl.querySelectorAll('.tab')) {
    const isActive = el === tab;
    el.classList.toggle('active', isActive);
    el.setAttribute('aria-selected', String(isActive));
  }
  render();
});

errorDismissBtn.addEventListener('click', hideError);
infoDismissBtn.addEventListener('click', () => {
  infoBannerEl.classList.add('hidden');
});

importBtn.addEventListener('click', () => {
  vscode.postMessage({ type: 'importProfile' });
});

exportBtn.addEventListener('click', () => {
  vscode.postMessage({ type: 'exportProfile' });
});

resetBtn.addEventListener('click', () => {
  resetConfirmEl.classList.remove('hidden');
});

resetCancelBtn.addEventListener('click', () => {
  resetConfirmEl.classList.add('hidden');
});

resetConfirmBtn.addEventListener('click', () => {
  resetConfirmEl.classList.add('hidden');
  vscode.postMessage({ type: 'resetDefaults' });
});

window.addEventListener('message', (event: MessageEvent<HostToWebviewMessage>) => {
  const msg = event.data;
  if (!msg || typeof msg.type !== 'string') {
    return;
  }

  switch (msg.type) {
    case 'state':
      currentState = msg.payload;
      hideError();
      render();
      break;

    case 'conflictResult':
      if (recordingActionId !== msg.actionId) {
        return;
      }
      recorderDisplayEl.textContent = msg.displayShortcut;
      recorderBadgeEl.className = `badge badge-${msg.assessment.status}`;
      recorderBadgeEl.textContent = statusLabel(msg.assessment.status);
      recorderExplanationEl.textContent = msg.assessment.summary;
      recorderStatusEl.classList.remove('hidden');
      canSaveRecorded = msg.assessment.canAssign;
      recorderSaveBtn.disabled = !canSaveRecorded;
      break;

    case 'profileResult':
      showInfo(msg.message);
      break;

    case 'error':
      showError(msg.message);
      break;
  }
});

vscode.postMessage({ type: 'ready' });
