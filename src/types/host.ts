export type TargetPlatform = 'win32' | 'darwin' | 'linux';

export type HostKind = 'vscode' | 'antigravity' | 'unknown';

export interface HostDetectionInput {
  appName: string;
  uriScheme: string;
  platform: NodeJS.Platform;
  globalStoragePath?: string;
  installedExtensionIds?: readonly string[];
  env?: {
    APPDATA?: string;
    HOME?: string;
    USERPROFILE?: string;
    XDG_CONFIG_HOME?: string;
  };
}

export interface HostEnvironment {
  kind: HostKind;
  appName: string;
  uriScheme: string;
  platform: TargetPlatform;
  userConfigDir: string;
  keybindingsPath: string;
  isAntigravityExtensionActive: boolean;
}
