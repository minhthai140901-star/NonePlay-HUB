# NonePlay cho Android (từ bản web)

Đóng gói đúng app web trong `src/` thành APK. `server.ts` chạy ngay trong app (Web Worker), không cần Publish.

- `web/`: phần nối giữa giao diện web, `server.ts` và Android
- `java/`: vỏ Android (cửa sổ nổi, phát nền, đăng nhập Google, mở link)
- `build-web.mjs` rồi `./gradlew :android-web:assembleRelease`: tạo APK chưa ký (GitHub Actions làm tự động)
- `test/`: `parity.mjs` so với `server.ts` gốc, `shell.mjs` thử cửa sổ nổi, link và đăng nhập

APK phải được ký bằng khóa trong `Khoa-ky-app` (không đưa lên GitHub). Mỗi bản mới tăng `versionCode` trong `build.gradle.kts`.
Phần Kotlin trong `app/` là một app khác, không phải bản này.
