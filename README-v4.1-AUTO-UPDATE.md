# Novel Reader PWA v4.1 — Tự cập nhật DB GitHub

Bản vá nhỏ trên v4. Không thay giao diện, schema DB, thư mục truyện gốc/tóm tắt, cài đặt hoặc dữ liệu người dùng.

## Cài đặt
1. Giải nén ZIP vào **thư mục gốc repository** Doc-Truyen-Tom-Tat (nơi có index.html), ghi đè đúng các file có trong ZIP.
2. Commit/upload chúng lên GitHub. Chờ GitHub Pages triển khai.
3. Mở app khi có mạng, tải lại trang nếu còn chạy v4, rồi nhấn **Đồng bộ**. App sẽ tự kiểm tra và cập nhật các DB đã tải.
4. **Không xóa website data, IndexedDB hoặc bản truyện đang đọc.** ZIP không chứa DB và không ghi đè db/catalog.json.

## Từ nay khi có chương mới
- Ghi đè file DB trên GitHub đúng tên, đúng đường dẫn như trước.
- Mở lại app hoặc nhấn Đồng bộ. App kiểm tra khi khởi động, khi có Internet trở lại, khi trở về app sau ít nhất một phút từ lần kiểm tra trước, và khoảng 10 phút một lần khi đang mở.
- App không tự tải tất cả truyện hoàn toàn mới; chỉ cập nhật bản đã tải hoặc bản nhập có khả năng ghép với danh mục.
- Khi GitHub API trả SHA mới, app tải bản từ Pages và xác thực Git blob SHA. Nếu Pages chưa triển khai, bản cũ vẫn được đọc và sẽ thử lại ở lần đồng bộ sau.
- Nếu không dùng được API (ví dụ bị giới hạn truy vấn hoặc catalog tĩnh cũ), app kiểm tra file trên chính Pages, dùng ETag nếu có. Lần kiểm tra đầu/fallback có thể cần tải toàn bộ DB để đối chiếu; các lần bình thường không tải lại nếu SHA không đổi.

## Không tạo bản trùng và giữ tiến độ
- Định danh bản GitHub theo đường dẫn cố định (không theo phiên bản nội dung).
- Lưu đè vào cùng ID trong IndexedDB. Nếu xác minh bản nhập cục bộ hoặc bản cũ đã dời thư mục thật sự là cùng DB, gộp dữ liệu và dấu trang; không ghép chỉ dựa vào tiêu đề.
- Khi DB mới thay đổi ID chương, ghép chương theo URL hoặc ID/số chương duy nhất. Giữ chương đang đọc, dấu trang, các chương đã mở và vị trí cuộn đã lưu.
- Nếu DB mới lỗi, khác loại, thiếu chương đã đọc/đánh dấu hoặc không thể lưu, giữ DB cũ. Nếu Pages fallback phục vụ lại phiên bản đã biết cũ hơn, không tự hạ phiên bản.
- Chỉ gộp các bản được xác minh. Nếu GitHub thật sự còn hai file tại hai đường dẫn khác nhau, hoặc hai DB nhập không xác minh được là cùng truyện, app không tự xóa/gộp nhầm. Truyện gốc và truyện tóm tắt luôn tách riêng.

## Kiểm thử
- Node: tests/test-update.mjs (đường dẫn ổn định, ghép cặp, đổi ID chương, bảo toàn tiến độ, chương thiếu), tests/test-catalog.mjs, các kiểm thử DB gốc/tóm tắt của v4.
- Chromium màn hình điện thoại: nâng cấp v4→v4.1 trên cùng URL và IndexedDB, DB cũ 5/20 → DB mới 10/20 → 12/20 (giữ nguyên đường dẫn, catalog tĩnh cũ, ID chương thay đổi); hợp nhất bản nhập cục bộ trùng; giữ chương 4, dấu trang chương 2/3 và vị trí cuộn; nguyên bản gốc độc lập; đọc lại offline; DB lỗi, thiếu chương hoặc trả phiên bản cũ không làm mất bản đã tải.
- Mô phỏng GitHub Contents API và Pages: không tải lại khi SHA không đổi; API báo SHA mới nhưng Pages vẫn cũ thì giữ bản cũ; cập nhật khi Pages phục vụ đúng SHA mới.
- Chưa chạy trực tiếp trên iPhone Safari hoặc repository thực tế của người dùng.
