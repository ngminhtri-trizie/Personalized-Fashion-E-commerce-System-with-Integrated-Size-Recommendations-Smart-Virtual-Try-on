# Dashboard SV3

Chạy `npm run dev` và mở [/admin/dashboard](http://localhost:3000/admin/dashboard).
API `GET /api/admin/analytics` nhận các bộ lọc tùy chọn `month` (YYYY-MM), `collection`, `campaign`.
Mặc định dùng `ANALYTICS_DATA_SOURCE=mock`. Nguồn khác trả về HTTP 503. Không cần DATABASE_URL cho hai đường dẫn này.
Chạy kiểm thử bằng `node --import tsx --test src/lib/analytics/report.test.ts`.

## Cách đọc số liệu

Dữ liệu sinh trong bộ nhớ theo hạt giống cố định, từ tháng 9 đến tháng 12 năm 2025, với 60 sản phẩm. Mỗi phiên có một sản phẩm, tối đa một lần thanh toán và một đơn một chiếc. Mỗi lượt bắt đầu thanh toán giả định có kết quả cuối cùng. Đơn được thanh toán trong ngày truy cập. Mỗi đổi trả được duyệt giả định hoàn đủ tiền.

- Doanh thu thuần tính theo ngày mua, trừ toàn bộ tiền đã hoàn cho nhóm đơn đó, kể cả hoàn sau kỳ. Tỷ lệ đổi trả dùng cùng nhóm đơn, tính trên số chiếc đã giao. Ô trống nghĩa là chưa giao chiếc nào.
- Tỷ lệ chuyển đổi dùng tất cả phiên làm mẫu số. Phễu đếm phiên đúng thứ tự và hiển thị phần trăm so với bước xem sản phẩm. Mua trực tiếp là phiên mua không thử đồ.
- RFM chỉ xét đơn trong kỳ đã lọc. R tính đến cuối kỳ, F đếm đơn đã trả tiền, M tính sau hoàn. Ngưỡng nhóm là giả định minh họa được ghi dưới biểu đồ.
- Biểu đồ chiến dịch so sánh mọi nguồn trong tháng và bộ sưu tập đang chọn. Độ dài thanh biểu diễn số đơn so với nguồn cao nhất. Đăng nhập lỗi chỉ lọc theo thời gian.
- Thử chọn tháng 10/2025 và Basic, để mọi chiến dịch. Kết quả dự kiến là 74 phiên, 14 đơn, 6.437.000 đồng và 1/14 sản phẩm đổi trả.

## Khi tích hợp

Phối hợp SV1 để kiểm tra quyền admin ở máy chủ trước khi trả dữ liệu thật. Thay nguồn trong repository.ts và danh sách bộ lọc mẫu bằng dữ liệu PostgreSQL. Giữ kiểu Report cho giao diện. Dùng visit_id, thời gian và thứ tự sự kiện từ SV2, đối chiếu purchase do máy chủ xác nhận theo order_id. Tách giao dịch thử lại khỏi số đơn. Tổng hợp riêng dòng hàng, số lượng đã giao, khoản hoàn và số lượng trả theo order_item_id trước khi nối để tránh nhân đôi. Chốt quy tắc phân bổ doanh thu đơn nhiều bộ sưu tập và khoảng thời gian với nhóm.

## Kiểm tra bộ lọc và xuất báo cáo

1. Mở toàn kỳ, chọn VIP trong biểu đồ hoặc danh sách. Hộp thoại hiển thị 34 khách theo chi tiêu giảm dần. Mỗi dòng có mã mô phỏng, số ngày từ lần mua cuối, số đơn và số tiền chi ròng.
2. Chọn Khoảng ngày từ 31/10/2025 đến 01/11/2025. API nhận `from=2025-10-31&to=2025-11-01` thay cho `month`, tính cả hai ngày. Khoảng đảo ngược hoặc ngày không tồn tại trả HTTP 400.
3. Chọn Xuất CSV theo ngày. Tệp UTF-8 có dòng tiêu đề và hai dòng ngày, bao gồm cả ngày không có đơn. Cộng cột doanh thu và số đơn để so với thẻ tổng quan. Lỗi đăng nhập áp dụng toàn hệ thống trong kỳ.
