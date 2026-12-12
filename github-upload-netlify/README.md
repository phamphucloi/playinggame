# Rút bài cùng hội bạn

Trang dùng HTML, CSS và JavaScript. Dùng Node.js 22.12 trở lên. Chạy `node server.mjs` trong thư mục dự án rồi mở [http://127.0.0.1:3000](http://127.0.0.1:3000).

## Deploy

### Netlify

Deploy từ Git hoặc Netlify CLI để Netlify đóng gói cả giao diện và Function đọc, ghi dữ liệu.

- Nếu repo chứa thư mục `vong-quay-moi`, đặt **Base directory** là `vong-quay-moi`. Nếu repo đã chứa trực tiếp nội dung của thư mục này, để trống Base directory.
- `netlify.toml` thiết lập **Build command** là `npm run build:netlify`, **Publish directory** là `netlify-dist` và **Functions directory** là `netlify/functions`.
- Người chơi mở trang để rút bài. Khi sửa danh sách, bấm **Lưu** để cập nhật trực tiếp, không cần mã chỉnh sửa hay biến môi trường bổ sung.
- Bất kỳ ai truy cập được trang đều có thể sửa và lưu cả ba danh sách dùng chung.

Dữ liệu được lưu thành đối tượng `settings.json` trong Netlify Blobs, store `wheel-settings`, và tồn tại qua các lần deploy. Bản mới khởi đầu bằng dữ liệu mẫu. Có thể xem và tải tệp trong **Data & Storage → Blobs**.

Để deploy từ máy bằng CLI, chạy trong thư mục dự án:

```powershell
npm ci
npx netlify-cli deploy --prod --context production
```

Kéo thả thư mục chỉ đưa lên các tệp tĩnh. Ứng dụng này cần API `/api/settings`, nên dùng quy trình Git hoặc CLI ở trên để deploy đầy đủ.

### Sites và máy chủ riêng

Sites chạy `node build.mjs` để đóng gói Worker và lưu tệp `settings.json` bằng binding R2 `BUCKET`. Trang Sites hiện dùng quyền truy cập riêng tư.

Khi chạy với Node.js, tệp được tạo ở `data/settings.json` trong lần lưu đầu tiên. Có thể đặt đường dẫn tệp lưu bằng biến môi trường `WHEEL_SETTINGS_FILE`. Dữ liệu mẫu nằm ở `data/settings.example.json`. Trên máy chủ riêng, dùng ổ lưu trữ bền vững và đặt ứng dụng sau lớp kiểm soát truy cập cho người dùng đã xác thực.

## Ba chế độ

Bấm một trong ba nút để chuyển chế độ. Bộ bài được xào và dàn thành các hàng 5 thẻ. Chạm một thẻ để lật và đọc đầy đủ kết quả, hoặc bấm **Bốc ngẫu nhiên** để chọn một lá chưa lật trong chế độ hiện tại. Nút tự khóa khi đã bốc hết bài. Thẻ đã lật giữ nguyên kết quả, bấm **Xào lại bài** để bắt đầu bộ mới.

- **Người chơi** mở mặc định. Trong **Sửa danh sách**, nhập mỗi người một dòng theo dạng `Tên | Nhóm | Điểm MVP`. Tên là trường bắt buộc.
- **Hình phạt** dùng danh sách riêng. Trong **Sửa hình phạt**, nhập mỗi hình phạt một dòng.
- **Cách phạt** chọn một quy tắc và hiện người hoặc nhóm chịu phạt. Trong **Sửa quy tắc**, có thể thêm hoặc xóa quy tắc chọn nhóm, chọn ngẫu nhiên hoặc chọn theo hạng MVP.

Danh mục mẫu có 40 thẻ thử thách, gồm 24 thẻ điều kiện như người dùng iPhone, trang phục và sở thích, cùng 28 cách chọn người chịu phạt. Bấm **Xem bộ bài** để xem danh sách của chế độ đang mở.

Những người có cùng điểm MVP được xếp cùng hạng. Hạng 2 là mức điểm cao thứ hai. Quy tắc chỉ vào vòng quay khi có đủ người đúng hạng hoặc đủ dữ liệu nhóm.

Trong hộp chỉnh sửa, bấm **Lưu** để cập nhật danh sách hoặc **Tải JSON** để lấy bản sao cả ba danh sách. Trên Sites hoặc máy chủ Node.js, lần đầu trang mở mà chưa có tệp đã lưu, dữ liệu cũ từ trình duyệt đang dùng sẽ được chuyển vào tệp nếu có. Netlify dùng dữ liệu mẫu khi chưa có bản lưu; danh sách được chỉnh sửa và lưu trực tiếp trên trang, không tự nhập dữ liệu cũ của trình duyệt vào kho dùng chung.
