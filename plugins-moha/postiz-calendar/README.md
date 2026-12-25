# Lịch đăng bài (plugin Paperclip của MOHA)

Trang `/<company>/lich-dang-bai` và ô trên Dashboard, đọc bài từ public API của Postiz. Chỉ xem, không sửa bài.

Thư mục này cố ý nằm ngoài pnpm workspace để rebase theo upstream không đụng `pnpm-lock.yaml`.

- Kiểm tra và build: `node --test calendar.test.mjs && node build.mjs` (cần `node_modules` của repo).
- Cài: chép `package.json` và `dist/` vào `/paperclip/plugins/postiz-calendar` (thư mục dữ liệu của container), rồi
  `POST /api/plugins/install {"packageName":"/paperclip/plugins/postiz-calendar","isLocalPath":true}`.
- Cấu hình ở trang cài đặt plugin: địa chỉ Postiz và khoá API, khoá lưu thành secret của company.
- Gỡ: tắt hoặc gỡ plugin trong System plugins; Postiz không bị ảnh hưởng.
