# Novel Reader PWA v4 — Truyện gốc và truyện tóm tắt

Bản vá trên nền v3, không thay DB, không xóa thư viện đã tải. Không cần cài thêm backend.

## Cài bản vá
1. Giải nén ZIP vào thư mục gốc của repository `Doc-Truyen-Tom-Tat` (cùng nơi có index.html). Cho phép ghi đè các file trong ZIP. Giữ nguyên các file còn lại, đặc biệt `db/catalog.json` và DB đã có.
2. Đặt DB theo cấu trúc:

```
Doc-Truyen-Tom-Tat/
  index.html
  db/
    catalog.json
    truyen-goc/
      nguoi-khac-luyen-cap-ta-tu-tien.db
    truyen-tom-tat/
      nguoi-khac-luyen-cap-ta-tu-tien_tomtat.db
```

- Đổi tên file `novel.db` đã gửi thành `nguoi-khac-luyen-cap-ta-tu-tien.db`, đặt tại `db/truyen-goc/`.
- Bản tóm tắt tương ứng đặt tên `nguoi-khac-luyen-cap-ta-tu-tien_tomtat.db` tại `db/truyen-tom-tat/`. Có thể giữ DB tóm tắt cũ trong `db/` nếu chưa muốn chuyển: DB cũ cùng tên cơ sở vẫn ghép được.
- Nếu chuyển bản tóm tắt từ vị trí cũ, không cần giữ thêm bản sao trùng nội dung ở đó. Nếu muốn giữ nhiều phiên bản khác nhau, đổi tên để tránh ghép mơ hồ.
- Tên cơ sở phải giống nhau (không tính đuôi .db, hậu tố _tomtat, hoa/thường và các dạng Unicode tương đương). Không ghép theo tiêu đề hay vị trí chương.
- Cũng hỗ trợ hai thư mục `truyen-goc/` và `truyen-tom-tat/` ngay tại gốc repo; nên dùng cấu trúc dưới `db/` ở trên cho thống nhất.
3. Nếu có Python trên Windows, chạy `generate-catalog.bat` (hoặc `python tools/generate-catalog.py`) để tái tạo danh mục. Commit danh mục cùng file DB. Nếu upload qua giao diện GitHub, app cũng tự tìm file trong hai thư mục qua GitHub Contents API công khai khi bấm Đồng bộ (phụ thuộc mạng, quota API và Pages đã triển khai).
4. Commit và push / upload các file mới và thay đổi lên GitHub. Chờ GitHub Pages triển khai, mở app có mạng rồi bấm Đồng bộ. Nếu vẫn hiện giao diện cũ, tải lại trang sau khi service worker cập nhật. Không xóa website data vì sẽ mất tiến độ offline.

**ZIP chỉ chứa bản vá và hai thư mục trống, không chứa DB gốc/tóm tắt.** Chỉ đưa lên GitHub các DB mà bạn có quyền công khai; GitHub Pages không giới hạn truy cập các file đã xuất bản. File có thể chứa các bảng dữ liệu phụ; nên kiểm tra trước khi công khai. Có thể không đưa DB lên GitHub mà dùng nút Nhập DB ngay trong Safari.

## Sử dụng
- 2 tab chính: Truyện tóm tắt, Truyện gốc. Bộ lọc Đã tải / GitHub / Cá nhân / Đánh dấu vẫn dùng được. Bấm lại bộ lọc để bỏ lọc.
- Thẻ truyện hiện có bản tương ứng nếu ghép được.
- Trong màn hình đọc, chọn Truyện gốc hoặc Truyện tóm tắt. Chuyển đúng chương theo URL nguồn (nếu duy nhất) hoặc số chương (nếu duy nhất); không tự nhảy sang chương khác nếu không khớp. Nếu chưa tóm tắt chương đó, app hiện trạng thái chưa có tóm tắt.
- Mỗi bản giữ tiến độ, dấu trang và vị trí cuộn riêng. DB thiếu bản tương ứng hoặc nhiều bản trùng tên sẽ không tự chọn.
- Có thể nhập nhiều DB cùng lúc bằng nút Nhập DB. Kiểm tra schema để phân biệt hai loại. Nếu bạn từng nhập file cục bộ nhưng sau đó đổi tên, nhập lại file y hệt sẽ cho phép xác nhận dùng tên mới để ghép mà giữ tiến độ.
- Muốn đọc offline cả hai loại, tải DB của cả hai tab hoặc chuyển sang bản tương ứng khi còn mạng. Kiểm tra nhãn Đã lưu offline. Safari có thể thu hồi dữ liệu website khi thiếu dung lượng; nên giữ file DB gốc bên ngoài app.

## Phạm vi hỗ trợ DB
- Tóm tắt: schema cũ chapter_info + chapter_summaries (bản hiện hành).
- Gốc: schema thực tế file novel.db: books + chapters, num, text lưu UTF-8 nén zlib. Hỗ trợ thêm chapters.chapter_number + content dạng TEXT.
- Mỗi DB chứa một truyện; giới hạn hiện tại 256 MB cho file DB, 8 MB nội dung một chương, 180 MB tổng nội dung sau giải nén với DB gốc. Các schema khác báo lỗi thay vì diễn giải tùy tiện.
- Không thay đổi cấu trúc file DB. Bộ giải nén fflate được lưu nội bộ, không cần CDN và có giấy phép MIT (vendor/fflate-LICENSE).

## Kiểm thử
```
node tests/test-catalog.mjs
node tests/test-db.cjs [duong-dan-DB-tom-tat-mau]
node tests/test-original.cjs [duong-dan-novel.db]
```
- Đối chiếu giải nén toàn bộ 1.009 chương với Node zlib, kiểm thử DB tóm tắt 129/1.009 chương trên mẫu hiện có.
- Thử nghiệm Chromium mô phỏng màn hình điện thoại: tải, chuyển đúng chương, dấu trang riêng, tab, 320/390 px, tải lại offline và chuyển qua lại offline. Không thử nghiệm trên iPhone/Safari thực tế.
- Kiểm thử nâng cấp v3→v4 trên cùng địa chỉ: giữ ID DB, chương đang đọc, dấu trang khi chuyển/đổi tên file tóm tắt có cùng nội dung. Nhập nhiều DB cùng lúc khi offline, ghép cặp và đọc bản gốc offline.
