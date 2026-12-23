import * as os from 'node:os';
import * as path from 'node:path';
import type {
  HostDetectionInput,
  HostEnvironment,
  HostKind,
  TargetPlatform,
} from '../types/host';
import { toTargetPlatform } from './shortcutNormalizer';

const ANTIGRAVITY_EXTENSION_PATTERNS = [
  'google.google-antigravity',
  'google.antigravity',
];

function detectHostKind(appName: string, uriScheme: string): HostKind {
  const combined = `${appName} ${uriScheme}`.toLowerCase();
  if (combined.includes('antigravity') || combined.includes('agy')) {
    return 'antigravity';
  }
  if (combined.includes('visual studio code') || uriScheme.toLowerCase() === 'vscode' || uriScheme.toLowerCase() === 'vscode-insiders') {
    return 'vscode';
  }
  return 'unknown';
}

function getAppFolderName(kind: HostKind, appName: string): string {
  if (kind === 'antigravity') {
    return 'Antigravity IDE';
  }
  if (appName.toLowerCase().includes('insiders')) {
    return 'Code - Insiders';
  }
  return 'Code';
}

function resolveDefaultUserConfigDir(
  kind: HostKind,
  appName: string,
  platform: TargetPlatform,
  env: HostDetectionInput['env'],
): string {
  const folderName = getAppFolderName(kind, appName);
  const home = env?.HOME || env?.USERPROFILE || os.homedir();

  if (platform === 'win32') {
    const appData = env?.APPDATA || path.join(home, 'AppData', 'Roaming');
    return path.join(appData, folderName, 'User');
  }
  if (platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', folderName, 'User');
  }
  const xdgConfig = env?.XDG_CONFIG_HOME || path.join(home, '.config');
  return path.join(xdgConfig, folderName, 'User');
}

function resolveUserConfigDirFromGlobalStorage(
  globalStoragePath: string,
): string {
  // globalStorageUri typically points to <UserConfigDir>/globalStorage/<ext-id>
  return path.resolve(globalStoragePath, '..', '..');
}

export function detectHostEnvironment(
  input: HostDetectionInput,
): HostEnvironment {
  const platform = toTargetPlatform(input.platform);
  const kind = detectHostKind(input.appName, input.uriScheme);

  const userConfigDir = input.globalStoragePath
    ? resolveUserConfigDirFromGlobalStorage(input.globalStoragePath)
    : resolveDefaultUserConfigDir(kind, input.appName, platform, input.env);

  const keybindingsPath = path.join(userConfigDir, 'keybindings.json');
  const installedIds = (input.installedExtensionIds ?? []).map((id) =>
    id.toLowerCase(),
  );
  const isAntigravityExtensionActive =
    kind === 'antigravity' ||
    installedIds.some((id) =>
      ANTIGRAVITY_EXTENSION_PATTERNS.some((pattern) => id.includes(pattern)),
    );

  return {
    kind,
    appName: input.appName,
    uriScheme: input.uriScheme,
    platform,
    userConfigDir,
    keybindingsPath,
    isAntigravityExtensionActive,
  };
}
