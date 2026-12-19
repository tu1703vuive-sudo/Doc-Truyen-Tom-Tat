# Novel Reader PWA v2.0

Ứng dụng đọc truyện tóm tắt SQLite, chạy trên GitHub Pages, Windows, Android và iPhone/Safari. Hỗ trợ thư viện DB công khai trên GitHub và nhập nhiều DB cá nhân. Tải DB một lần để đọc ngoại tuyến; không cần máy chủ hoặc npm build.

## Cập nhật repository hiện tại

1. Giải nén ZIP vào thư mục riêng.
2. Mở repository Doc-Truyen-Tom-Tat trên GitHub (hoặc GitHub Desktop).
3. Chép toàn bộ **nội dung bên trong ZIP** vào thư mục gốc repository, ghi đè các file cũ. Giữ nguyên thư mục `db/`, `icons/`, `vendor/` và `.nojekyll`. Commit/push lên main.
4. Settings → Pages → Deploy from a branch → main → / (root). Nếu đã bật Pages thì không cần cài lại.
5. Sau khi Pages triển khai xong, mở:

   https://tu1703vuive-sudo.github.io/Doc-Truyen-Tom-Tat/

   Trên PWA đã cài bản cũ, đóng/mở lại và tải lại trang sau khi cập nhật để service worker nhận bản mới. Không xóa dữ liệu trang nếu muốn giữ DB cá nhân.

## 1. Thư viện có sẵn

Bản này kèm DB đọc đã rút gọn của **Người khác luyện cấp ta tu tiên**, có 1.009 chương và 129 chương tóm tắt hiện hành. DB công khai chỉ chứa cột phục vụ việc đọc và không chứa nhật ký pipeline, prompt, dữ liệu phản hồi AI thô hoặc đường dẫn máy tính nội bộ. File DB nguồn của bạn không bị chỉnh sửa.

Ứng dụng đọc danh sách `db/catalog.json`. Trên GitHub Pages dạng username.github.io/repository/, app cũng có thể tự phát hiện các DB trong thư mục `db/` bằng GitHub Contents API công khai. Khi API tạm lỗi hoặc bị giới hạn, catalog.json là phương án dự phòng. API đọc nhánh mặc định, nên nếu nhánh triển khai khác nhánh mặc định, hãy dùng catalog.json được tạo đúng cho nhánh triển khai.

- Truyện đầu tiên được tự tải trong lần đầu mở nếu thư viện cá nhân đang trống.
- Truyện khác hiển thị trạng thái Chạm để tải. Chạm vào để tải DB và đọc.
- Nút **↓ Tải tất cả** tải toàn bộ truyện chưa lưu hoặc có bản mới.
- **↻ Đồng bộ** cập nhật danh sách. DB đã tải vẫn có thể đọc offline kể cả khi truyện trên GitHub bị đổi hoặc xóa.
- Cập nhật: ghi đè DB cùng tên trên GitHub, đợi Pages triển khai, đồng bộ, sau đó chọn dấu ⋯ → Tải bản mới từ GitHub hoặc Tải tất cả. Tiến độ đọc và đánh dấu vẫn giữ nếu ID chương không đổi.

## 2. Thêm truyện vào GitHub

Cấu trúc thư mục:

```
db/
  catalog.json
  nguoi-khac-luyen-cap-ta-tu-tien.db
  truyen-moi.db
  truyen-khac.db
```

Bạn có thể upload nhiều file .db (tên khác nhau) vào thư mục `db/` trên GitHub. Sau khi Pages triển khai, nhấn Đồng bộ. Để bảo đảm không phụ thuộc GitHub API và có đúng tên/tiến độ ngay trên danh sách, chạy `generate-catalog.bat` trên Windows (Python 3 cần được cài), hoặc:

```sh
python tools/generate-catalog.py
```

Upload lại `db/catalog.json` cùng các DB tương ứng. Script tự đọc tên truyện, số chương, số bản tóm tắt và mã kiểm tra nội dung file. Nếu thêm DB trực tiếp trên web GitHub mà không chạy script, app vẫn cố tự nhận diện bằng API; tên có thể tạm là tên file cho đến khi tải.

**Quan trọng:** Repository công khai nghĩa là bất kỳ ai cũng có thể tải các DB trong db/. Không đưa DB cá nhân hoặc dữ liệu không được phép chia sẻ lên đó. Chỉ xuất bản dữ liệu bạn muốn công khai. Bạn có thể tạo bản DB tối giản từ file Novel Intelligence gốc bằng:

```sh
python tools/export-public-db.py "01_chapter_knowledge.db" "db/truyen-moi.db"
python tools/generate-catalog.py
```

Lệnh đầu chỉ tạo file mới, không ghi đè file nguồn hoặc file đích có sẵn.

## 3. DB cá nhân và đọc offline

- Chọn **Nhập DB**, có thể chọn nhiều file .db, .sqlite hoặc .sqlite3 cùng lúc. Có thể kéo thả trên desktop. DB cá nhân không được upload lên GitHub.
- Tìm chương, lọc đã tóm tắt/tất cả/đã lưu, đánh dấu chương, chuyển trước/sau và cài giao diện Aa.
- Chương trước đó, dấu trang và tùy chỉnh được lưu trên thiết bị. DB được trích xuất và lưu IndexedDB; không cần giữ file DB gốc trong cache.
- Mở ứng dụng với Internet lần đầu để tải bộ đọc và truyện cần đọc, kiểm tra trạng thái **Đã lưu offline**. Sau đó có thể đọc hoặc nhập DB cá nhân ngay cả khi mất mạng.
- Dữ liệu không đồng bộ qua các thiết bị; trình duyệt có thể xóa bộ nhớ khi thiếu dung lượng hoặc khi bạn xóa dữ liệu website. Hãy luôn giữ file DB gốc.
- Chrome/Edge/Android: cài ứng dụng bằng nút Cài ứng dụng hoặc menu trình duyệt.
- iPhone: mở URL trong Safari → Chia sẻ → Thêm vào màn hình chính. Không cần máy tính mở liên tục.

## 4. Chạy thử ở Windows

Nhấn đúp `run-local.bat` (Python 3), hoặc chạy `python -m http.server 8080` trong thư mục chứa index.html và mở http://localhost:8080. Không mở qua file://.

## 5. Schema

Đọc trực tiếp file dạng Novel Intelligence:
- `chapter_info` có `chapter_id`, số chương và thông tin phân tích.
- `chapter_summaries` có `chapter_id`, `main_content`. Nếu có `is_current`, chỉ dùng bản hiện hành; ưu tiên revision cao nhất.
- `project_meta(key,value)` với key `book_title` dùng làm tên truyện.
- Không hỗ trợ DB SQLite mã hóa hoặc schema không tương thích. Hãy checkpoint WAL trước khi copy DB đang mở. Giới hạn đọc 256 MiB/file; trên điện thoại yếu nên dùng DB đã rút gọn. GitHub giới hạn file upload riêng, nên ưu tiên file nhỏ.

## 6. Tệp chính

- index.html, style.css, app.js: giao diện và quản lý thư viện.
- catalog.js: đọc catalog và tự phát hiện DB GitHub Pages.
- db-reader.js, db-worker.js, vendor/: SQLite WebAssembly.
- db/: file DB công khai và danh mục.
- manifest.webmanifest, sw.js, icons/: PWA.
- tools/: xuất DB đọc và tạo danh mục.
- tests/: kiểm thử reader.

Khi cập nhật app trong tương lai, tăng phiên bản cache trong sw.js để tránh dùng code cũ.

## 7. Kiểm thử đã thực hiện

- `node tests/test-db.cjs db/nguoi-khac-luyen-cap-ta-tu-tien.db`: kiểm tra 1.009 chương, 129 tóm tắt hiện hành, bỏ qua phiên bản cũ.
- `node tests/test-catalog.mjs`: kiểm tra catalog và logic phát hiện DB mới qua GitHub API giả lập.
- Chromium ở URL chứa thư mục con: tự tải truyện đầu tiên, tải tất cả, nhập nhiều DB riêng, mở offline, nhập DB mới offline, cập nhật DB GitHub và giữ đánh dấu, kiểm tra hiển thị 390×844. Chưa kiểm thử trực tiếp trên iPhone/Safari thật.
- Kiểm tra nâng cấp v1 → v2 trên cùng URL: giữ DB đã nhập, chương đang đọc và dấu trang; nếu DB công khai có nội dung chương tương đương DB cá nhân, app liên kết hai mục thay vì tạo bản lặp.
