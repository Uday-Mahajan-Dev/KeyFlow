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
  const sampleNotebook = {
    cells: [
      {
        cell_type: 'code',
        execution_count: 1,
        metadata: {},
        outputs: [
          {
            name: 'stdout',
            output_type: 'stream',
            text: ['hello from notebook\n'],
          },
        ],
        source: ['print("hello from notebook")'],
      },
      {
        cell_type: 'markdown',
        metadata: {},
        source: ['# Sample Heading'],
      },
    ],
    metadata: {
      kernelspec: {
        display_name: 'Python 3',
        language: 'python',
        name: 'python3',
      },
      language_info: {
        name: 'python',
      },
    },
    nbformat: 4,
    nbformat_minor: 5,
  };
  await fs.writeFile(
    path.join(workspaceDir, 'sample.ipynb'),
    JSON.stringify(sampleNotebook, null, 2),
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
      launchArgs: [workspaceDir],
    });
  } finally {
    await fs.rm(workspaceDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Failed to run integration tests:', err);
  process.exit(1);
});
