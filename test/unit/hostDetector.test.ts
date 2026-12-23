import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'node:path';
import { detectHostEnvironment } from '../../src/core/hostDetector';

describe('hostDetector', () => {
  it('detects Visual Studio Code and resolves keybindings.json from globalStoragePath', () => {
    const storagePath = path.join(
      'C:',
      'Users',
      'dev',
      'AppData',
      'Roaming',
      'Code',
      'User',
      'globalStorage',
      'keyflow.keyflow',
    );
    const host = detectHostEnvironment({
      appName: 'Visual Studio Code',
      uriScheme: 'vscode',
      platform: 'win32',
      globalStoragePath: storagePath,
      installedExtensionIds: [],
    });

    assert.equal(host.kind, 'vscode');
    assert.equal(host.platform, 'win32');
    assert.equal(host.isAntigravityExtensionActive, false);
    assert.equal(
      host.keybindingsPath,
      path.resolve(storagePath, '..', '..', 'keybindings.json'),
    );
  });

  it('detects standalone Antigravity IDE and resolves its config path', () => {
    const host = detectHostEnvironment({
      appName: 'Antigravity IDE',
      uriScheme: 'antigravity',
      platform: 'win32',
      env: {
        APPDATA: path.join('C:', 'Users', 'dev', 'AppData', 'Roaming'),
      },
    });

    assert.equal(host.kind, 'antigravity');
    assert.equal(host.isAntigravityExtensionActive, true);
    assert.equal(
      host.keybindingsPath,
      path.join(
        'C:',
        'Users',
        'dev',
        'AppData',
        'Roaming',
        'Antigravity IDE',
        'User',
        'keybindings.json',
      ),
    );
  });

  it('detects Antigravity extension inside standard VS Code', () => {
    const host = detectHostEnvironment({
      appName: 'Visual Studio Code',
      uriScheme: 'vscode',
      platform: 'darwin',
      installedExtensionIds: ['google.google-antigravity'],
      env: {
        HOME: '/Users/dev',
      },
    });

    assert.equal(host.kind, 'vscode');
    assert.equal(host.platform, 'darwin');
    assert.equal(host.isAntigravityExtensionActive, true);
    assert.equal(
      host.keybindingsPath,
      path.join(
        '/Users/dev',
        'Library',
        'Application Support',
        'Code',
        'User',
        'keybindings.json',
      ),
    );
  });

  it('resolves Linux XDG_CONFIG_HOME fallback', () => {
    const host = detectHostEnvironment({
      appName: 'Visual Studio Code',
      uriScheme: 'vscode',
      platform: 'linux',
      env: {
        HOME: '/home/dev',
        XDG_CONFIG_HOME: '/home/dev/.xdg-config',
      },
    });

    assert.equal(host.platform, 'linux');
    assert.equal(
      host.keybindingsPath,
      path.join('/home/dev/.xdg-config', 'Code', 'User', 'keybindings.json'),
    );
  });
});
