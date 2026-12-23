import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  findReservedShortcut,
  getReservedShortcuts,
} from '../../src/core/reservedShortcuts';

describe('reservedShortcuts', () => {
  it('protects critical OS/editor shortcuts like Ctrl+C, Ctrl+V, Ctrl+S', () => {
    assert.ok(findReservedShortcut('ctrl+c', 'win32', false));
    assert.ok(findReservedShortcut('ctrl+v', 'linux', false));
    assert.ok(findReservedShortcut('ctrl+s', 'win32', false));
    assert.ok(findReservedShortcut('cmd+c', 'darwin', false));
    assert.ok(findReservedShortcut('cmd+s', 'darwin', false));
    assert.ok(findReservedShortcut('alt+f4', 'win32', false));
  });

  it('does not block Antigravity shortcuts when Antigravity is inactive', () => {
    assert.equal(findReservedShortcut('ctrl+l', 'win32', false), null);
    assert.equal(findReservedShortcut('ctrl+i', 'win32', false), null);
  });

  it('blocks Antigravity shortcuts when Antigravity is active', () => {
    const ctrlL = findReservedShortcut('ctrl+l', 'win32', true);
    const ctrlI = findReservedShortcut('ctrl+i', 'win32', true);
    const cmdL = findReservedShortcut('cmd+l', 'darwin', true);

    assert.equal(ctrlL?.category, 'antigravity');
    assert.equal(ctrlI?.category, 'antigravity');
    assert.equal(cmdL?.category, 'antigravity');
  });

  it('returns platform-filtered reserved list', () => {
    const winList = getReservedShortcuts('win32', false);
    const macList = getReservedShortcuts('darwin', false);
    assert.equal(winList.some((r) => r.canonical === 'alt+f4'), true);
    assert.equal(macList.some((r) => r.canonical === 'alt+f4'), false);
  });
});
