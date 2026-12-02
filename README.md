# Quick Alarm & Reminder

A Manifest V3 Chrome extension built with vanilla HTML, CSS, and JavaScript.
The build copies runtime files and creates a ZIP archive without a bundler,
framework, or JavaScript transformation.

Requires Chrome 120 or later, as declared in `manifest.json`.

## Build for manual installation or release

```sh
yarn install --frozen-lockfile
yarn test
yarn build
```

A single `yarn build` command creates both outputs from the same source:

| Output | Usage |
| --- | --- |
| `dist/` | Open `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose **dist** |
| `web-ext-artifacts/quick-alarm-<version>.zip` | Upload to the Chrome Web Store Developer Dashboard |

`manifest.json` is at the root of both `dist/` and the ZIP archive. The build
includes only runtime files, excluding `node_modules`, Chrome profiles, tests,
scripts, and development configuration. The file list is maintained in
`scripts/build.cjs`; add new runtime files there when introducing them.
File contents are copied unchanged.

Each build recreates `dist/` and removes stale files. Do not edit generated
files directly. After changing the source, run `yarn build` again and click
**Reload** on the extension loaded from `dist/`. Load `dist/` rather than the
repository root to see the actual extension size. An extension loaded from
`dist/` may have a different ID and separate data from one loaded from the
repository root. Disable the old installation to avoid duplicate alarms.

Use `yarn dev` for development with automatic source reloads and remote debugging.
The development profile remains in `.chrome-dev-profile/` and is excluded from
the build. The extension in `dist/` does not open a debugging port or create a
Chrome profile; those settings belong to the development tools.

For an update, increase `version` in `manifest.json`, run the tests and build,
verify the extension in `dist/`, and upload the ZIP. Building overwrites the ZIP
for the same version and preserves archives for other versions. `yarn build`
**does not publish automatically**. Publishing also requires a developer account,
store listing details, and Store review. See the
[Chrome Web Store publishing guide](https://developer.chrome.com/docs/webstore/publish/).

## Language and alarm sounds

The interface defaults to English. Select **Language → Tiếng Việt** in the popup
to switch to Vietnamese. Your language preference is saved locally, and custom
alarm labels remain unchanged.

When an alarm is due, it stays in the list until dismissed. If sound is enabled,
it plays for 15 seconds, pauses for 3 seconds, and repeats while Chrome is
running, even when the popup is closed. Click **Stop** in the popup, click the
notification, or use its stop button to dismiss the alarm. Manually closing a
notification also dismisses the alarm when the operating system reports that
user action; a notification disappearing automatically does not stop the sound.
If several audible alarms are ringing, sound stops only after all of them have
been dismissed. Silent alarms still show a notification and a stop button in
the alarm list.

Run logic tests with `yarn test`, using the built-in Node.js test runner without
additional test dependencies.

## Development

Requires Node.js 22+ and Yarn. Install dependencies before the first run:

```sh
yarn install
yarn dev
```

`web-ext` runs with the `chromium` target, opens a browser window using the
separate `.chrome-dev-profile/` profile in the repository, loads the extension,
and reloads it when source files change: JavaScript, HTML, CSS, the manifest,
sounds, and icons. This profile is separate from your main Chrome profile and
preserves development data between runs. Press Ctrl+C to stop.
Do not run two development sessions using the same profile and port.

If `CHROME_PATH` is unset, web-ext finds the default Chrome installation.
To select another executable, specify the binary path, not the `.app` directory:

```sh
CHROME_PATH="/path/to/chrome-for-testing" yarn dev
```

PowerShell:

```powershell
$env:CHROME_PATH = 'C:\path\to\chrome.exe'
yarn dev
```

web-ext 10.8 loads the extension through the Chrome DevTools Protocol, supporting
modern Chrome without relying on the `--load-extension` flag removed in Chrome
137. You can also select
[Chrome for Testing](https://googlechromelabs.github.io/chrome-for-testing/)
or Chromium through `CHROME_PATH`.
No global development tools are required; web-ext is a `devDependency`.

## Debugging with VS Code

1. Run `yarn dev` and keep the terminal open.
2. In the development Chrome window, enable **Developer mode** at
   `chrome://extensions/` to find the ID of Quick Alarm & Reminder.
3. Open `chrome-extension://<ID>/popup.html` in a tab in that window. This keeps
   the popup page alive when switching to VS Code.
4. In VS Code, select **Run and Debug → Attach Quick Alarm Chrome**, press F5,
   and set breakpoints in `popup.js`. This uses the built-in JavaScript debugger.
5. To debug `background.js`, trigger the extension, for example by creating an
   alarm, so its service worker is running. Select the appropriate extension
   target if VS Code shows a list. You can also use **Inspect views → service
   worker** at `chrome://extensions/` to inspect it with Chrome DevTools.

Remote debugging uses port `9222` on localhost. If the port is busy, stop the
previous development session or change the port in both `web-ext.config.cjs`
and `.vscode/launch.json`.

Breakpoints may remain unbound until the popup or worker exists. Reloading the
extension can close its popup, restart its worker, and disconnect the debugger.
Reopen the popup tab and attach again if needed. `offscreen.js` is available only
when the extension creates an offscreen document.

Development configuration files, `node_modules`, and browser profiles are
excluded from reload monitoring. Restart `yarn dev` after changing development
configuration.

Reference: [web-ext command reference](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/).

## Recognizing and dismissing alarms

When an alarm is due, the extension opens a dedicated window showing
**Quick Alarm & Reminder**, the reminder text, and **Stop** and **Stop all ringing
alarms** buttons. Multiple alarms share one window. Closing the alarm window
with its X button also dismisses all ringing alarms; future alarms remain
scheduled. Closing the timer setup popup does not dismiss alarms.

The extension icon shows a `!` badge while alarms are ringing, and the popup
provides a button to show the alarm window. The window includes a gently animated
alarm icon that respects reduced-motion preferences, a descriptive title, and a
Chrome attention request using
[`drawAttention`](https://developer.chrome.com/docs/extensions/reference/api/windows#method-update).
Taskbar or Dock attention effects depend on the operating system. This is not
physical vibration and cannot force an unrelated website tab to light up.

Chrome must remain running for alarms to fire at the scheduled time. Closing a
browser window while Chrome continues running in the background is different
from quitting Chrome entirely. When Chrome starts again, the extension restores
saved alarms and handles overdue ones.

An arriving alarm brings its window to the front and restores it if minimized,
so the reminder and stop controls are visible. **Show ringing alarms** also
brings that window to the front. Clicking **Stop** or **Stop all ringing alarms**
stops the sound, clears the attention request, and leaves the window showing
**All alarms stopped**. The completed view closes automatically after 6 seconds,
or you can close it sooner with X. If another alarm starts ringing during those
6 seconds, automatic closing is canceled so the new reminder stays visible.
When the window closes, the operating system decides which window receives focus next.
