# Novel Reader v3.0 — Bản cập nhật UI/UX cho v2

## Cách cài đặt an toàn

Đây là bản **patch cho NovelReader-PWA-v2**. ZIP chỉ chứa 4 file cần thay thế và hướng dẫn này. Không chứa hoặc thay đổi thư mục `db/`, `db/catalog.json`, schema SQLite, thư viện vendor, db-worker.js hay catalog.js.

1. Sao lưu 4 file cũ ở repository: index.html, app.js, style.css, sw.js.
2. Giải nén ZIP và chép đè đúng 4 file ở thư mục gốc repository Doc-Truyen-Tom-Tat.
3. Không xóa các file khác. Commit/push lên main. Chờ Pages triển khai.
4. Mở https://tu1703vuive-sudo.github.io/Doc-Truyen-Tom-Tat/ bằng Safari/Chrome, tải lại trang. Nếu đã cài PWA, đóng/mở lại hoặc mở URL trong Safari và tải lại để service worker nhận phiên bản v3.
5. Không xóa dữ liệu website nếu muốn giữ các DB cá nhân, chương đã đọc và đánh dấu.

Nếu chưa dùng bản v2 (repository không có catalog.js và chức năng đồng bộ DB), cần nâng cấp v2 trước khi dùng patch này.

## Nghiên cứu trước khi triển khai

Các ứng dụng đọc sách mã nguồn mở được đối chiếu:

| Dự án | Tham khảo | Áp dụng vào Novel Reader |
| --- | --- | --- |
| [Readest](https://github.com/readest/readest) (AGPL-3.0) | README: tìm toàn văn, cài giao diện đọc, thư viện | Tìm cả tóm tắt, tùy chỉnh lề/kích thước trang, xem trước typography |
| [LightRead](https://github.com/yzfly/LightRead/blob/main/README.en.md) (AGPL-3.0) | Tài liệu layout mobile, nút đọc trong tầm tay, bottom sheet | Mục lục và cài đặt dạng bảng trượt, nút chương trước/sau và Aa ở thanh đáy |
| [Foliate](https://github.com/johnfactotum/foliate) (GPL-3.0) và [trang giới thiệu](https://johnfactotum.github.io/foliate/) | Mục lục và tìm theo tiến độ, môi trường đọc giảm phân tâm | Nút nhảy chương theo số/vị trí, chế độ tập trung, nhớ vị trí trong chương |
| [Kavita](https://github.com/Kareadita/Kavita) (GPL-3.0) | Quản lý bộ sách, bộ lọc, responsive | Thư viện riêng với tìm, sắp xếp, lọc DB theo nguồn và trạng thái |
| [ThinkRead](https://github.com/nikunjsingh93/thinkread-ebook-reader) (MIT) | Kệ sách, cài đọc, vị trí đọc từng sách | Thẻ truyện, chế độ lưới/danh sách và thẻ Đọc tiếp |

Tham khảo bổ sung: [Folio](https://github.com/3trnty/Folio) (mã nguồn được xem công khai, chưa xác minh được giấy phép OSS; không sử dụng code dự án này). Đã xem [app.html](https://github.com/3trnty/Folio/blob/main/app.html) để tìm hiểu cách tách thư viện, mục lục và toolbar đọc. Tất cả thay đổi trong patch được viết độc lập dựa trên mã Novel Reader v2; không sao chép mã nguồn, tài sản hình ảnh, logo hoặc giao diện nguyên mẫu của dự án khác.

## Những thay đổi có phạm vi rõ ràng

- Thư viện là một màn hình riêng, có thể quay lại từ màn hình đọc. Hiện truyện đang đọc gần nhất; chọn lưới/danh sách; tìm tên không dấu/có dấu; lọc và sắp xếp.
- Thẻ truyện có số chương tóm tắt, nguồn GitHub/cá nhân, trạng thái offline và dấu hiệu có bản mới. Tiến độ trong thư viện tính số chương tóm tắt **đã mở**, không tự khẳng định đã đọc hết.
- Màn đọc có khổ trang, cỡ chữ và lề tùy chỉnh, chế độ sáng/giấy/tối/tự động theo hệ thống, chế độ tập trung có thể tắt.
- Mục lục dưới dạng bảng trượt trên điện thoại; thanh điều khiển đáy dễ chạm. Tìm metadata hoặc toàn văn tóm tắt và hiện đoạn có từ khóa. Nút thanh tiến độ mở hộp nhảy chương.
- Ghi nhớ vị trí cuộn gần nhất (tối đa 40 chương/truyện) ở localStorage, không thay đổi cấu trúc dữ liệu sách trong IndexedDB. Khi mở lại truyện, khôi phục vị trí cuộn chương gần nhất.
- Giữ chức năng cũ: nhập nhiều SQLite, đồng bộ danh mục GitHub, tải tất cả, cập nhật DB, bookmark, lọc đã tóm tắt/chưa tóm tắt, đọc offline, tự tải truyện đầu tiên.
- Service worker tăng cache lên v3.0.0 để cập nhật HTML/CSS/JS offline; không xóa IndexedDB và không cache lại các DB nguồn.

Không thêm backend, đăng nhập, dữ liệu cloud, AI, library JavaScript ngoài hay font từ CDN. Giữ toàn bộ tệp DB riêng và DB công khai như trước.

## Kiểm thử

Kiểm thử thực tế bằng Chromium với URL thư mục con như GitHub Pages:
- 1440×900, 390×844, 320×640; không tràn ngang.
- Danh sách/lưới, lọc, tìm tên, tìm trong tóm tắt, chuyển chương trực tiếp, đánh dấu, chỉnh theme/cỡ lề, mục lục mobile.
- Khôi phục vị trí cuộn, nhập 2 DB cùng lúc, đọc/tải DB GitHub, tải tất cả, reload offline và nhập DB mới trong offline.
- Nâng cấp v2 → v3 trên cùng URL và cùng IndexedDB: giữ DB riêng, DB GitHub, chương đang đọc và dấu trang; khôi phục vị trí cuộn khi reload offline.
- Kiểm tra bộ đọc file mẫu: 1.009 chương, 129 tóm tắt hiện hành.

Chưa chạy thử Safari/iPhone thật; có kiểm thử bố cục mobile ở Chromium. Không truy cập được trạng thái repo trực tiếp vào lúc nâng cấp, nên patch dựa trên bản v2 đã cung cấp. Nếu repo có chỉnh sửa app.js riêng sau v2, hãy sao lưu trước khi ghi đè.
