import esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');

function copyWebviewStaticAssets() {
  const outDir = path.resolve('dist/webview');
  fs.mkdirSync(outDir, { recursive: true });
  fs.copyFileSync(
    path.resolve('src/ui/webview/index.html'),
    path.join(outDir, 'index.html'),
  );
  fs.copyFileSync(
    path.resolve('src/ui/webview/styles.css'),
    path.join(outDir, 'styles.css'),
  );
}

async function main() {
  const extCtx = await esbuild.context({
    entryPoints: ['src/extension.ts'],
    bundle: true,
    format: 'cjs',
    minify: production,
    sourcemap: !production,
    sourcesContent: false,
    platform: 'node',
    mainFields: ['module', 'main'],
    outfile: 'dist/extension.js',
    external: ['vscode'],
    logLevel: 'info',
  });

  const webviewCtx = await esbuild.context({
    entryPoints: ['src/ui/webview/main.ts'],
    bundle: true,
    format: 'iife',
    minify: production,
    sourcemap: !production,
    sourcesContent: false,
    platform: 'browser',
    outfile: 'dist/webview/main.js',
    logLevel: 'info',
  });

  copyWebviewStaticAssets();

  if (watch) {
    await Promise.all([extCtx.watch(), webviewCtx.watch()]);
  } else {
    await Promise.all([extCtx.rebuild(), webviewCtx.rebuild()]);
    await Promise.all([extCtx.dispose(), webviewCtx.dispose()]);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
