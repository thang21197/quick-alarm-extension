const fs = require('node:fs/promises');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist');

// Explicit runtime-only list: adding a dev file can never ship it by accident.
// Add new extension assets here when introducing them to the source.
const files = [
  'manifest.json',
  'background.js',
  'i18n.js',
  'popup.html',
  'popup.css',
  'popup.js',
  'offscreen.html',
  'offscreen.js',
  'alert.html',
  'alert.css',
  'alert.js',
  'icons/icon16.png',
  'icons/icon32.png',
  'icons/icon48.png',
  'icons/icon128.png',
  'sounds/beep.wav',
];

async function build() {
  // Read everything first so a missing source file doesn't erase the last build.
  const contents = await Promise.all(files.map(file => fs.readFile(path.join(root, file))));
  const manifest = JSON.parse(contents[0].toString('utf8'));
  if (manifest.manifest_version !== 3 || !manifest.version) {
    throw new Error('Expected a Manifest V3 extension with a version.');
  }

  // dist is generated output; clean it to remove files deleted from the source.
  await fs.rm(output, { recursive: true, force: true });
  for (const [index, file] of files.entries()) {
    const destination = path.join(output, file);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, contents[index]);
  }
  const bytes = contents.reduce((total, content) => total + content.length, 0);
  console.log(`Built v${manifest.version}: ${files.length} files, ${(bytes / 1024).toFixed(1)} KiB → dist/`);
}

build().catch(error => {
  console.error(`Build failed: ${error.message}`);
  process.exitCode = 1;
});
