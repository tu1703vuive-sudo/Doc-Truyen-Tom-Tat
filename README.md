# Novel Reader PWA

Ứng dụng web đọc truyện tóm tắt từ cơ sở dữ liệu SQLite. Giao diện tiếng Việt, hỗ trợ điện thoại, máy tính, cài như ứng dụng PWA. Không cần API, tài khoản, máy chủ xử lý hoặc npm build. SQLite được đọc trực tiếp trong trình duyệt bằng sql.js (WebAssembly), đã kèm trong thư mục vendor.

## 1. Đưa lên GitHub Pages

1. Giải nén ZIP. Tạo repository mới trên GitHub (ví dụ `novel-reader`).
2. Đưa **toàn bộ nội dung** trong thư mục `NovelReader-PWA` vào thư mục gốc của repository (không đưa nguyên thư mục lồng thêm một cấp). Giữ các thư mục con `icons`, `vendor` và file `.nojekyll`. Không tải file DB truyện lên repository nếu bạn muốn giữ dữ liệu riêng tư.
3. Vào repository → **Settings → Pages**.
4. Ở **Build and deployment**, chọn **Deploy from a branch**, branch `main`, folder `/ (root)`, rồi Save.
5. Sau khi GitHub Pages triển khai xong, mở URL được GitHub cung cấp (thường có dạng `https://USERNAME.github.io/novel-reader/`).

Nếu dùng GitHub Desktop, tạo repo, chép nội dung dự án vào repo, commit và publish, sau đó cài Pages như trên.

## 2. Cách dùng

- Nhấn **Nhập DB** và chọn một hoặc nhiều file `.db`, `.sqlite` hoặc `.sqlite3`; cũng có thể kéo thả file.
- Chọn truyện trong thư viện. Tên mặc định lấy từ `project_meta.book_title` nếu có.
- Mặc định danh sách chương chỉ hiện chương có tóm tắt hiện hành. Chọn **Tất cả** để xem cả chương chờ hoặc lỗi; chọn **Đã lưu** để xem chương đã đánh dấu.
- Tìm số chương, tiêu đề, vai trò hoặc tên nhân vật; dùng nút trước/sau hoặc phím ← → để chuyển.
- Dùng ☆ để lưu chương; ứng dụng ghi nhớ chương đang đọc và truyện đang chọn. Nút Aa chỉnh cỡ chữ, giãn dòng, font, chế độ sáng/giấy/tối và ẩn/hiện thông tin phân tích.
- Nút ⋯ bên danh sách chương: đổi tên truyện, cập nhật từ DB mới hoặc xóa khỏi thư viện. Khi cập nhật, các dấu trang và chương đang đọc được giữ nếu ID chương vẫn tồn tại.
- File DB trùng nội dung được nhận diện để tránh nhập lặp. Khi nhập file phiên bản mới bằng nút Nhập DB, app tạo một mục riêng; sử dụng **Cập nhật từ file DB mới** để thay thế truyện cũ.

## 3. Cài PWA và đọc offline

- Chrome/Edge desktop hoặc Android: mở URL HTTPS GitHub Pages, dùng nút **Cài ứng dụng** khi hiện hoặc menu trình duyệt → Install app/Thêm vào màn hình chính.
- iPhone/iPad: Safari → Chia sẻ → Thêm vào màn hình chính.
- Mở ứng dụng lần đầu với mạng và chờ lưu tài nguyên. Khi trình duyệt hỗ trợ service worker, có thể đóng/mở lại và đọc offline, kể cả nhập DB mới ngoại tuyến.
- Nội dung tóm tắt được trích xuất và lưu vào IndexedDB của trình duyệt. Tùy chọn & vị trí chương được lưu ở localStorage. Không gửi dữ liệu ra mạng. Xóa cache/dữ liệu trang hoặc đổi trình duyệt/thiết bị có thể mất thư viện; hãy giữ file DB gốc. Không đồng bộ giữa thiết bị.
- Link “Xem chương gốc” là link bên ngoài và cần mạng; app không tải nguyên văn truyện.

## 4. Chạy trên máy Windows trước khi đưa lên GitHub

Cần Python 3. Nhấp đúp `run-local.bat` hoặc mở CMD tại thư mục chứa index.html và chạy:

```bat
python -m http.server 8080
```

Mở `http://localhost:8080`. Không mở trực tiếp index.html bằng file://, vì web worker và service worker cần máy chủ HTTP(S). Nếu cổng 8080 bận, đổi cổng và URL.

## 5. Schema SQLite được hỗ trợ

Thiết kế theo file mẫu 01_chapter_knowledge.db từ Novel Intelligence:

- `chapter_info`: `chapter_id` (bắt buộc), `chapter_order`, `chapter_number`, `title`, `status`, `role`, `central_characters_json`, `source_url`, `contexts_present_json` (tùy chọn).
- `chapter_summaries`: `chapter_id` và `main_content` (bắt buộc), `short_summary`, `revision`, `is_current`, `updated_at` (tùy chọn).
- Nếu có `is_current`, ứng dụng lấy chính xác hàng `is_current = 1`, ưu tiên revision cao nhất nếu có nhiều hàng hiện hành. Nếu không có cột này, ưu tiên revision cao nhất. Không đọc bản cũ đã hủy hiệu lực.
- `project_meta(key,value)` với key `book_title` (tùy chọn).
- DB có schema khác cần chỉnh adapter `db-reader.js`; ứng dụng không nhận mọi SQLite của mọi chương trình. Không nhập DB mã hóa. File nên được sao chép sau khi quá trình ghi DB kết thúc và SQLite đã checkpoint WAL, để bảo đảm chứa dữ liệu mới nhất. Giới hạn 256 MiB/file để tránh quá tải RAM; trên điện thoại yếu nên dùng file nhỏ hơn.

## 6. Cấu trúc

```
index.html             giao diện
style.css              giao diện responsive + theme
app.js                 quản lý thư viện, thiết lập và tương tác
db-reader.js           chuyển SQLite thành dữ liệu chương
db-worker.js           đọc SQLite trong web worker
vendor/                sql.js 1.13.0 + WASM + giấy phép
manifest.webmanifest   manifest PWA
sw.js                  lưu tài nguyên offline
icons/                 biểu tượng PWA
tests/                 kiểm tra tương thích file mẫu
run-local.bat          chạy thử với Python trên Windows
.nojekyll              tắt Jekyll trên GitHub Pages
```

Khi tự cập nhật JS/CSS ở phiên bản sau, tăng giá trị CACHE trong sw.js để trình duyệt lưu phiên bản mới.

## 7. Kiểm tra

Chạy `node tests/test-db.cjs <đường dẫn file DB mẫu>` bằng Node.js. Test xác nhận mẫu có 1.009 chương và 129 bản tóm tắt hiện hành, đồng thời kiểm tra bỏ qua revision cũ bằng DB giả lập.

Đã kiểm thử bằng Chromium trên máy tính và kích thước 390×844: nhập hai DB cùng lúc, tìm chương, lọc trạng thái, đánh dấu, chuyển chương, ghi nhớ truyện/chương qua reload, giao diện tối, mở offline và nhập một DB khác khi offline. Đã kiểm tra cả URL có thư mục con như GitHub Pages. File mẫu DB thật không nằm trong mã nguồn.
