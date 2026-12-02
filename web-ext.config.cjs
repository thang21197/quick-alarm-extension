const path = require('node:path');

module.exports = {
  sourceDir: __dirname,
  ignoreFiles: [
    'assets/**',
    'package.json',
    'yarn.lock',
    'README.md',
    'web-ext.config.cjs',
    'tests/**',
    'scripts/**',
    'dist/**',
    'docs/**',
  ],
  run: {
    target: ['chromium'],
    ...(process.env.CHROME_PATH
      ? { chromiumBinary: process.env.CHROME_PATH }
      : {}),
    chromiumProfile: path.join(__dirname, '.chrome-dev-profile'),
    profileCreateIfMissing: true,
    keepProfileChanges: true,
    reload: true,
    args: ['--remote-debugging-port=9222', '--remote-debugging-address=127.0.0.1'],
    startUrl: ['chrome://extensions/'],
    watchIgnored: [
      '**/node_modules/**',
      '**/.chrome-dev-profile/**',
      '**/.git/**',
      '**/.vscode/**',
      '**/web-ext-artifacts/**',
      '**/dist/**',
      '**/scripts/**',
      '**/docs/**',
    ],
  },
};
