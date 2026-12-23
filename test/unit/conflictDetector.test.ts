import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  areWhenClausesClearlyDisjoint,
  evaluateShortcutConflict,
} from '../../src/core/conflictDetector';

describe('conflictDetector', () => {
  it('returns blocked for critical OS/editor shortcuts', () => {
    const res = evaluateShortcutConflict({
      shortcut: 'ctrl+s',
      targetCommand: 'keyflow.file.newFile',
      platform: 'win32',
      userKeybindings: { ok: true, entries: [] },
    });

    assert.equal(res.status, 'blocked');
    assert.equal(res.canAssign, false);
    assert.equal(res.findings[0].source, 'reserved');
  });

  it('returns blocked for Antigravity shortcuts only when Antigravity is active', () => {
    const inVsCode = evaluateShortcutConflict({
      shortcut: 'ctrl+l',
      targetCommand: 'keyflow.file.newFile',
      platform: 'win32',
      isAntigravityActive: false,
      userKeybindings: { ok: true, entries: [] },
    });
    assert.equal(inVsCode.status, 'available');

    const inAntigravity = evaluateShortcutConflict({
      shortcut: 'ctrl+l',
      targetCommand: 'keyflow.file.newFile',
      platform: 'win32',
      isAntigravityActive: true,
      userKeybindings: { ok: true, entries: [] },
    });
    assert.equal(inAntigravity.status, 'blocked');
    assert.equal(inAntigravity.canAssign, false);
    assert.equal(inAntigravity.findings[0].source, 'antigravity');
  });

  it('detects conflicting duplicate KeyFlow assignments and ignores disabled or self', () => {
    const conflict = evaluateShortcutConflict({
      shortcut: 'alt+e',
      targetCommand: 'keyflow.file.newFile',
      platform: 'win32',
      keyFlowAssignments: [
        {
          actionId: 'focusExplorer',
          command: 'keyflow.explorer.focus',
          shortcut: 'alt+e',
          enabled: true,
        },
      ],
      userKeybindings: { ok: true, entries: [] },
    });
    assert.equal(conflict.status, 'conflicting');
    assert.equal(conflict.canAssign, false);

    const selfOrDisabled = evaluateShortcutConflict({
      shortcut: 'alt+e',
      targetCommand: 'keyflow.explorer.focus',
      platform: 'win32',
      keyFlowAssignments: [
        {
          actionId: 'focusExplorer',
          command: 'keyflow.explorer.focus',
          shortcut: 'alt+e',
          enabled: true,
        },
        {
          actionId: 'disabledOther',
          command: 'keyflow.other',
          shortcut: 'alt+e',
          enabled: false,
        },
      ],
      userKeybindings: { ok: true, entries: [] },
    });
    assert.equal(selfOrDisabled.status, 'available');
  });

  it('distinguishes contextual conflicts when when-clauses are clearly disjoint', () => {
    assert.equal(
      areWhenClausesClearlyDisjoint('filesExplorerFocus', 'editorTextFocus'),
      true,
    );
    assert.equal(
      areWhenClausesClearlyDisjoint('editorTextFocus', '!editorTextFocus'),
      true,
    );
    assert.equal(areWhenClausesClearlyDisjoint('editorTextFocus', undefined), false);

    const res = evaluateShortcutConflict({
      shortcut: 'alt+j',
      targetCommand: 'keyflow.explorer.next',
      targetWhen: 'filesExplorerFocus',
      platform: 'win32',
      userKeybindings: {
        ok: true,
        entries: [
          {
            key: 'alt+j',
            command: 'some.editor.action',
            when: 'editorTextFocus',
          },
        ],
      },
    });

    assert.equal(res.status, 'contextual');
    assert.equal(res.canAssign, true);
  });

  it('respects user -command unbindings for extension and built-in default shortcuts', () => {
    const res = evaluateShortcutConflict({
      shortcut: 'ctrl+g',
      targetCommand: 'keyflow.custom.action',
      platform: 'win32',
      userKeybindings: {
        ok: true,
        entries: [{ key: 'ctrl+g', command: '-workbench.action.gotoLine' }],
      },
    });

    assert.equal(res.status, 'available');
  });

  it('returns unverified when user keybindings.json is malformed or unreadable', () => {
    const res = evaluateShortcutConflict({
      shortcut: 'alt+e',
      targetCommand: 'keyflow.explorer.focus',
      platform: 'win32',
      userKeybindings: {
        ok: false,
        entries: [],
        error: 'Malformed JSONC',
      },
    });

    assert.equal(res.status, 'unverified');
    assert.equal(res.canAssign, false);
  });

  it('returns available with honest verificationNote when no inspectable conflicts exist', () => {
    const res = evaluateShortcutConflict({
      shortcut: 'alt+shift+e',
      targetCommand: 'keyflow.explorer.revealActive',
      platform: 'win32',
      userKeybindings: { ok: true, entries: [] },
      extensionContributions: [],
    });

    assert.equal(res.status, 'available');
    assert.equal(res.canAssign, true);
    assert.ok(res.verificationNote.includes('cannot be fully evaluated'));
  });
});
