# Báo cáo kinh doanh Fashion Fit

Truy cập trực tiếp `/admin/dashboard`. Khi tích hợp menu quản trị, thêm liên kết **Thống kê** đến đường dẫn này. Chạy kiểm thử bằng `npm run test:analytics`.

## Dữ liệu cửa hàng

Khi có `DATABASE_URL`, báo cáo mặc định đọc PostgreSQL. Dùng cùng `BETTER_AUTH_URL` và `BETTER_AUTH_SECRET` với website. Cần đủ năm migration trong `db/migrations`. Đăng nhập bằng tài khoản có vai trò `admin`. Trang báo cáo và API đều kiểm tra phiên đăng nhập.

- Mặc định xem 30 ngày gần nhất theo giờ Việt Nam. API `GET /api/admin/analytics?from=2026-01-01&to=2026-01-31` nhận thêm `collection`, tối đa 366 ngày kể cả hai đầu.
- Ngày báo cáo dựa vào `payments.updated_at` khi VNPay cập nhật kết quả. Tính doanh thu khi cả đơn và thanh toán đều là `paid`. Bỏ qua giao dịch chờ. Tỷ lệ lỗi bằng số giao dịch thất bại chia tổng số đã có kết quả.
- Khi lọc bộ sưu tập, chỉ cộng giá mua nhân số lượng của các dòng hàng phù hợp. Mỗi đơn xuất hiện một lần trong từng bộ lọc. Một đơn có thể chứa nhiều bộ sưu tập nên không cộng số đơn từ các bộ lọc khác nhau.
- Trạng thái giao hàng là trạng thái hiện tại của các đơn đã thanh toán trong kỳ. RFM nhóm theo tài khoản, chỉ hiển thị mã tạm trong phạm vi báo cáo. Đơn mất liên kết tài khoản vẫn tính vào doanh thu.
- Chưa có nguồn dữ liệu hoàn tiền, đổi trả, sự kiện, chiến dịch và đăng nhập lỗi. Doanh thu cửa hàng chưa trừ tiền hoàn. Các phân tích còn thiếu chỉ có trong bản mô phỏng.

## Bản mô phỏng

Chạy `npm run dev` và mở [Dashboard](http://localhost:3000/admin/dashboard). Khi không có `DATABASE_URL`, chỉ trang báo cáo và API báo cáo được thiết kế để chạy độc lập trong môi trường phát triển. Khi đã cấu hình CSDL, có thể đặt `ANALYTICS_DATA_SOURCE=mock` rồi khởi động lại để thử dữ liệu mẫu với quyền quản trị. Đặt lại `postgres` để đọc dữ liệu cửa hàng. API mô phỏng nhận `month` hoặc `from` và `to`, cùng `collection` và `campaign`.

## Cách đọc số liệu

Dữ liệu sinh trong bộ nhớ theo hạt giống cố định, từ tháng 9 đến tháng 12 năm 2025, với 60 sản phẩm. Mỗi phiên có một sản phẩm, tối đa một lần thanh toán và một đơn một chiếc. Mỗi lượt bắt đầu thanh toán giả định có kết quả cuối cùng. Đơn được thanh toán trong ngày truy cập. Mỗi đổi trả được duyệt giả định hoàn đủ tiền.

- Doanh thu thuần tính theo ngày mua, trừ toàn bộ tiền đã hoàn cho nhóm đơn đó, kể cả hoàn sau kỳ. Tỷ lệ đổi trả dùng cùng nhóm đơn, tính trên số chiếc đã giao. Ô trống nghĩa là chưa giao chiếc nào.
- Tỷ lệ chuyển đổi dùng tất cả phiên làm mẫu số. Phễu đếm phiên đúng thứ tự và hiển thị phần trăm so với bước xem sản phẩm. Mua trực tiếp là phiên mua không thử đồ.
- RFM chỉ xét đơn trong kỳ đã lọc. R tính đến cuối kỳ, F đếm đơn đã trả tiền, M tính sau hoàn. Ngưỡng nhóm là giả định minh họa được ghi dưới biểu đồ.
- Biểu đồ chiến dịch so sánh mọi nguồn trong tháng và bộ sưu tập đang chọn. Độ dài thanh biểu diễn số đơn so với nguồn cao nhất. Đăng nhập lỗi chỉ lọc theo thời gian.
- Thử chọn tháng 10/2025 và Basic, để mọi chiến dịch. Kết quả dự kiến là 74 phiên, 14 đơn, 6.437.000 đồng và 1/14 sản phẩm đổi trả.

## Kiểm tra bộ lọc và xuất báo cáo

1. Mở toàn kỳ, chọn VIP trong biểu đồ hoặc danh sách. Hộp thoại hiển thị 34 khách theo chi tiêu giảm dần. Mỗi dòng có mã mô phỏng, số ngày từ lần mua cuối, số đơn và số tiền chi ròng.
2. Chọn Khoảng ngày từ 31/10/2025 đến 01/11/2025. API nhận `from=2025-10-31&to=2025-11-01` thay cho `month`, tính cả hai ngày. Khoảng đảo ngược hoặc ngày không tồn tại trả HTTP 400.
3. Chọn Xuất CSV theo ngày. Tệp UTF-8 có dòng tiêu đề và hai dòng ngày, bao gồm cả ngày không có đơn. Cộng cột doanh thu và số đơn để so với thẻ tổng quan. Lỗi đăng nhập áp dụng toàn hệ thống trong kỳ.

## Nạp bộ mô phỏng vào PostgreSQL thử nghiệm

Chạy từ thư mục gốc với Node 22 và các thư viện trong lockfile. Có ba lựa chọn cho `ANALYTICS_DATA_SOURCE`.

| Giá trị | Nguồn báo cáo | Điều kiện |
|---|---|---|
| `mock` | TypeScript sinh dữ liệu trong bộ nhớ | Dùng được khi phát triển mà chưa có CSDL |
| `demo` | PostgreSQL, schema `analytics_demo` | Đã nạp mẫu và có tài khoản quản trị của website |
| `postgres` | PostgreSQL, schema `public` | Cấu hình CSDL cửa hàng và tài khoản quản trị |

1. Kiểm chứng bằng `npm run test:analytics`. Bộ kiểm thử tự tạo PostgreSQL trong bộ nhớ và không dùng thông tin kết nối bên ngoài.
2. Để lưu dữ liệu, đặt biến môi trường shell `ANALYTICS_SEED_URL` trỏ tới CSDL thử nghiệm có quyền tạo schema rồi chạy `npm run analytics:seed`. Lệnh không tự đọc tệp .env.local. Script không dùng ngầm DATABASE_URL và không thực hiện thao tác xóa. Nếu schema đã tồn tại, lệnh giữ nguyên dữ liệu. Lần tạo đầu chạy trong một giao dịch.
3. Cấu hình website dùng `DATABASE_URL` trỏ cùng CSDL thử nghiệm, đặt `ANALYTICS_DATA_SOURCE=demo` và khởi động lại. Tài khoản đăng nhập vẫn thuộc `public`, cần năm migration gốc và tài khoản admin đã có. Các khách mô phỏng không có thông tin đăng nhập.
4. Mở Dashboard và kiểm tra nhãn “Mô phỏng · PostgreSQL”. Lọc tháng 10/2025 và Basic để đối chiếu số liệu. Không trộn số liệu schema mô phỏng với giao dịch của cửa hàng.

Hai truy vấn đối chiếu trong `db/analytics/funnel.sql` và `db/analytics/returns.sql` nhận lần lượt bốn tham số gồm ngày đầu, ngày cuối, bộ sưu tập và chiến dịch. Dùng chuỗi rỗng để chọn tất cả bộ sưu tập hoặc chiến dịch. Xem [bản nháp chương 6](chuong-6.md) để biết phạm vi và giả định.
