# Quick Alarm & Reminder

Chrome Extension Manifest V3, chạy trực tiếp bằng HTML/CSS/JS. Build chỉ sao chép
file và đóng gói ZIP; không bundler, framework hay biến đổi JavaScript.

## Build để cài thủ công hoặc phát hành

```sh
yarn install --frozen-lockfile
yarn test
yarn build
```

Một lệnh `yarn build` tạo cả hai đầu ra từ cùng source:

| Đầu ra | Cách dùng |
| --- | --- |
| `dist/` | Chrome → `chrome://extensions` → Developer mode → Load unpacked → chọn **dist** |
| `web-ext-artifacts/quick-alarm-<version>.zip` | Gói để upload lên Chrome Web Store Developer Dashboard |

`manifest.json` nằm ngay ở gốc của `dist/` và ZIP. Chỉ file runtime được đưa
vào bản build, không có `node_modules`, Chrome profile, tests, scripts hay
cấu hình dev. Danh sách file được quản lý trong `scripts/build.cjs`; khi thêm
file runtime mới, bổ sung vào danh sách này. Nội dung file được giữ nguyên.

Mỗi lần build sẽ tạo lại `dist/`, loại file cũ; không sửa trực tiếp trong đó.
Sau khi sửa source, chạy lại `yarn build` rồi nhấn Reload trên thẻ extension
đã nạp từ `dist/`. Đừng Load unpacked thư mục repo nếu muốn xem dung lượng
thực của bản extension. Bản nạp từ `dist/` có thể có ID và dữ liệu riêng so
với bản nạp từ repo; tắt bản cũ nếu không muốn hai bản cùng chạy báo thức.

`yarn dev` vẫn phục vụ phát triển với auto-reload từ source và remote debugging.
Profile dev vẫn ở `.chrome-dev-profile/`, nhưng không được sao chép vào bản build.
`dist/` không tự mở cổng debug hay tạo Chrome profile: chúng là cấu hình của
công cụ dev, không phải code runtime của extension.

Khi phát hành bản cập nhật, tăng `version` trong `manifest.json`, chạy test và
build lại, kiểm tra bản `dist/` rồi upload ZIP. ZIP cùng phiên bản được ghi đè,
ZIP của các phiên bản khác được giữ. `yarn build` **không tự publish**; việc
phát hành còn cần tài khoản, thông tin listing và xét duyệt trên Store.
Tham khảo [quy trình Chrome Web Store](https://developer.chrome.com/docs/webstore/publish/).

## Ngôn ngữ và chuông báo

Giao diện mặc định là tiếng Anh. Chọn **Language → Tiếng Việt** trong popup để
đổi ngôn ngữ; lựa chọn được lưu trên máy. Nhãn do bạn nhập được giữ nguyên.

Khi đến giờ, báo thức vẫn nằm trong danh sách cho đến khi bạn tắt. Nếu bật âm
thanh, chuông phát 15 giây, nghỉ 3 giây và lặp lại khi Chrome đang chạy, kể cả
khi đóng popup. Nhấn **Stop / Tắt chuông** trong popup hoặc nhấn thông báo/nút
tắt trên thông báo để dừng. Đóng thông báo bằng thao tác người dùng cũng tắt
báo thức khi hệ điều hành gửi sự kiện đó; thông báo tự biến mất không tắt chuông.
Nếu nhiều báo thức cùng kêu, âm thanh chỉ dừng khi tất cả báo thức có âm thanh
đã được tắt. Báo thức im lặng vẫn hiện thông báo và nút tắt trong danh sách.

Chạy kiểm tra logic bằng `yarn test` (Node.js test runner, không thêm thư viện).

## Chạy dev

Cần Node.js 22+ và Yarn. Cài dependency một lần:

```sh
yarn install
yarn dev
```

`web-ext` chạy target `chromium`, mở cửa sổ trình duyệt bằng profile riêng
`.chrome-dev-profile/` trong repo, nạp extension và tự reload khi lưu source
(JS, HTML, CSS, manifest, sounds, icons). Profile này không dùng dữ liệu của
Chrome chính và giữ dữ liệu dev giữa các lần chạy. Nhấn Ctrl+C để dừng.
Không chạy đồng thời hai phiên `yarn dev` dùng cùng profile/cổng.

Nếu không đặt `CHROME_PATH`, web-ext tự tìm Chrome mặc định. Để chọn executable
khác (đường dẫn tới binary, không phải thư mục `.app`):

```sh
CHROME_PATH="/path/to/chrome-for-testing" yarn dev
```

PowerShell:

```powershell
$env:CHROME_PATH = 'C:\path\to\chrome.exe'
yarn dev
```

web-ext 10.8 nạp extension qua Chrome DevTools Protocol, hỗ trợ Chrome hiện đại
mà không phụ thuộc cờ `--load-extension` đã bị bỏ từ Chrome 137.
Cũng có thể dùng [Chrome for Testing](https://googlechromelabs.github.io/chrome-for-testing/)
hoặc Chromium bằng `CHROME_PATH`.
Không cần cài công cụ dev toàn cục; web-ext nằm trong `devDependencies`.

## Debug với VS Code

1. Chạy `yarn dev` và giữ terminal mở.
2. Trong cửa sổ Chrome dev, bật Developer mode ở `chrome://extensions/` để xem ID
   của Quick Alarm & Reminder.
3. Mở tab `chrome-extension://<ID>/popup.html` trong cửa sổ đó. Tab này giúp giữ
   popup sống khi chuyển sang VS Code.
4. Trong VS Code, chọn **Run and Debug → Attach Quick Alarm Chrome**, nhấn F5,
   rồi đặt breakpoint trong `popup.js`. Dùng debugger JavaScript tích hợp sẵn.
5. Để debug `background.js`, kích hoạt extension (ví dụ tạo báo thức) để service
   worker đang chạy; chọn target extension tương ứng nếu VS Code hiện danh sách.
   Có thể dùng **Inspect views → service worker** tại `chrome://extensions/`
   để kiểm tra worker bằng Chrome DevTools.

Cổng remote debugging là `9222` trên localhost. Nếu cổng bận, dừng phiên dev cũ
hoặc đổi cùng lúc cổng trong `web-ext.config.cjs` và `.vscode/launch.json`.
Breakpoint có thể chưa bind khi popup/worker chưa được tạo. Reload extension
có thể đóng popup, khởi động lại worker và ngắt debugger; mở lại tab popup và
attach lại nếu cần. `offscreen.js` chỉ xuất hiện khi extension tạo offscreen document.

File cấu hình dev, node_modules và profile được loại khỏi theo dõi reload.
Sau khi sửa cấu hình dev, dừng rồi chạy lại `yarn dev`.

Tham khảo: [web-ext command reference](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/).

## Nhận biết và tắt báo thức

Khi đến giờ, extension mở một cửa sổ báo thức riêng với tên **Quick Alarm &
Reminder**, nội dung lời nhắc và các nút **Stop / Tắt chuông**, **Stop all ringing
alarms / Tắt tất cả chuông đang kêu**. Nhiều báo thức dùng chung một cửa sổ.
Đóng cửa sổ báo thức bằng nút X cũng tắt tất cả báo thức đang kêu; các báo thức
chưa đến giờ vẫn được giữ. Đóng popup đặt giờ không tắt báo thức.

Biểu tượng extension hiện badge `!` khi đang báo; popup có nút mở lại cửa sổ
báo thức. Cửa sổ có biểu tượng chuông chuyển động nhẹ (tôn trọng thiết lập giảm
chuyển động), tiêu đề rõ ràng và yêu cầu Chrome thu hút chú ý bằng
[`drawAttention`](https://developer.chrome.com/docs/extensions/reference/api/windows#method-update).
Hiệu ứng nhấp nháy/thu hút chú ý ở taskbar hoặc Dock do hệ điều hành quyết định,
không phải rung vật lý và không thể ép tab của website khác sáng lên.

Chrome cần tiếp tục chạy để báo đúng lúc. Đóng cửa sổ trình duyệt nhưng Chrome
vẫn chạy nền khác với Quit/thoát hoàn toàn Chrome; khi mở lại, extension khôi
phục các báo thức đã lưu và xử lý báo thức quá giờ.


Khi báo thức đến giờ, cửa sổ báo thức được đưa lên trước; nếu đang thu nhỏ,
cửa sổ được khôi phục để người dùng thấy nội dung và nút tắt. Nút **Xem báo thức
đang kêu** cũng đưa cửa sổ đó lên trước. Nhấn **Tắt chuông / Tắt tất cả** sẽ dừng âm thanh, xóa yêu
cầu thu hút chú ý và giữ cửa sổ ở trạng thái **Đã tắt tất cả chuông**, tránh
việc tự đóng cửa sổ làm Chrome phía sau được đưa lên trước. Nếu tự đóng bằng
nút X, hệ điều hành vẫn quyết định cửa sổ nào nhận focus tiếp theo.
