import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { runTests } from '@vscode/test-electron';

async function createSampleWorkspace(): Promise<string> {
  const workspaceDir = await fs.mkdtemp(
    path.join(os.tmpdir(), 'keyflow-e2e-ws-'),
  );
  await fs.mkdir(path.join(workspaceDir, 'alphaFolder', 'nested'), {
    recursive: true,
  });
  await fs.writeFile(
    path.join(workspaceDir, 'alphaFolder', 'nested', 'deep.txt'),
    'deep content\n',
    'utf8',
  );
  await fs.writeFile(
    path.join(workspaceDir, 'rootFile.txt'),
    'root content\n',
    'utf8',
  );
  return workspaceDir;
}

async function main(): Promise<void> {
  // Ensure VS Code Electron launches as the IDE rather than plain Node
  delete process.env.ELECTRON_RUN_AS_NODE;

  const extensionDevelopmentPath = path.resolve(__dirname, '../../../');
  const extensionTestsPath = path.resolve(__dirname, './suite/index.js');
  const workspaceDir = await createSampleWorkspace();

  try {
    await runTests({
      extensionDevelopmentPath,
      extensionTestsPath,
      launchArgs: [workspaceDir, '--disable-extensions'],
    });
  } finally {
    await fs.rm(workspaceDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Failed to run integration tests:', err);
  process.exit(1);
});
