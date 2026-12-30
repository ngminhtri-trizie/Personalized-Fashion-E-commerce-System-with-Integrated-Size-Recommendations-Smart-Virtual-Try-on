# Chương 6. Xây dựng Dashboard tương tác cho Fashion Fit

*Bản nháp dựa trên dữ liệu mô phỏng từ ngày 01/09/2025 đến hết ngày 31/12/2025. Các con số dưới đây phục vụ kiểm thử chức năng và minh họa cách đọc báo cáo.*

## 6.1. Mục tiêu

Người quản trị cần biết khách rời quy trình mua ở bước nào, kích cỡ nào thường bị đổi trả và nguồn truy cập nào mang lại nhiều đơn hàng. Dashboard kết hợp các chỉ số tổng quan với thao tác xem từng đơn đổi trả, từng nhóm khách hàng và từng chiến dịch. Phần vận hành theo dõi kết quả thanh toán và các lần đăng nhập thất bại.

![Tổng quan kinh doanh với bộ dữ liệu mô phỏng bốn tháng](images/tong-quan.png)

*Hình 6.1. Dashboard khi chọn toàn bộ thời gian, bộ sưu tập và nguồn truy cập.*

## 6.2. Dữ liệu và phương pháp tổng hợp

Bộ dữ liệu gồm 60 sản phẩm, 240 biến thể, 150 khách hàng, 2.633 phiên và 8.296 sự kiện. Trong 492 đơn có kết quả thanh toán, 442 đơn thành công và 50 đơn thất bại. Có 422 sản phẩm đã giao, trong đó 49 sản phẩm được duyệt đổi trả.

Bộ sinh sử dụng hạt giống cố định để có thể tái lập cùng tập dữ liệu. Mỗi phiên mô phỏng chỉ xét một sản phẩm, tối đa một lần thanh toán và một chiếc trên mỗi đơn. Ngày thanh toán trùng ngày truy cập. Đơn đã giao có thời điểm giao sau khi đặt ba ngày. Yêu cầu đổi trả phát sinh hai ngày sau khi giao. Mô hình này đơn giản hóa trường hợp giỏ nhiều sản phẩm và thanh toán lại.

~~~mermaid
flowchart LR
  A[Phiên và sự kiện] --> V[Thông tin từng phiên]
  B[Đơn hàng và thanh toán] --> V
  C[Dòng hàng và đổi trả] --> V
  V --> R[Tổng hợp theo kỳ và bộ lọc]
  D[Nhật ký đăng nhập] --> R
  R --> E[API báo cáo]
  E --> F[Dashboard và CSV]
~~~

*Hình 6.2. Luồng dữ liệu trong chế độ mô phỏng PostgreSQL.*

Schema riêng lưu các bảng theo cấu trúc cửa hàng và bổ sung phiên, sự kiện, đổi trả, nhật ký. View `visit_facts` sắp xếp sự kiện theo thời gian và mã sự kiện. Hệ thống chỉ chấp nhận sự kiện mua khi đơn và giao dịch cùng có trạng thái đã thanh toán. Dòng đổi trả liên kết với dòng hàng bằng cặp khóa `order_id` và `variant_id`. API đọc dữ liệu theo kỳ và bộ sưu tập, sau đó áp dụng chiến dịch cho các biểu đồ liên quan. Biểu đồ kênh vẫn hiển thị các nguồn để người dùng so sánh. Nhật ký đăng nhập chỉ phụ thuộc vào thời gian.

## 6.3. Chỉ số và kết quả minh họa

| Chỉ số | Phép tính toàn kỳ | Kết quả |
|---|---|---:|
| Doanh thu thuần mô phỏng | 198.958.000 ₫ đã thanh toán trừ 23.051.000 ₫ đã hoàn | 175.907.000 ₫ |
| Tỷ lệ chuyển đổi | 442 phiên mua / 2.633 phiên | 16,8% |
| Tỷ lệ đổi trả | 49 chiếc được duyệt / 422 chiếc đã giao | 11,6% |
| Tỷ lệ thanh toán thất bại | 50 giao dịch lỗi / 492 giao dịch đã có kết quả | 10,2% |
| Đăng nhập thất bại | Tổng số bản ghi đăng nhập lỗi trong kỳ | 278 |

### 6.3.1. Phễu chuyển đổi

| Bước theo thứ tự trong cùng phiên | Số phiên | Tỷ lệ trên số phiên xem |
|---|---:|---:|
| Xem sản phẩm | 2.330 | 100% |
| Hoàn thành thử đồ | 1.319 | 56,6% |
| Thêm giỏ sau khi thử | 742 | 31,8% |
| Thanh toán sau khi thêm giỏ | 302 | 13,0% |

Có 140 phiên mua trực tiếp, đưa tổng số phiên mua lên 442. Trong nhóm đã thử và thêm giỏ, 440 trong 742 phiên không hoàn tất thanh toán. Cửa hàng có thể kiểm tra thêm phí giao hàng, tình trạng còn hàng và lỗi thanh toán tại bước này. Các số đếm hiện tại chưa xác định được nguyên nhân khách rời giỏ.

### 6.3.2. Đổi trả theo sản phẩm và kích cỡ

| Kích cỡ | Đã giao | Đổi trả | Tỷ lệ |
|---|---:|---:|---:|
| S | 115 | 10 | 8,7% |
| M | 104 | 8 | 7,7% |
| L | 111 | 25 | 22,5% |
| XL | 92 | 6 | 6,5% |

![Chi tiết một đơn đổi trả sau khi chọn kích cỡ L](images/doi-tra.png)

*Hình 6.3. Chọn size L và chỉ hiển thị mẫu có đổi trả.*

Kích cỡ L có tỷ lệ đổi trả cao nhất trong kịch bản mô phỏng. Đây là tình huống được chủ động tạo trong bộ sinh dữ liệu. Khi áp dụng với dữ liệu thật, người quản trị có thể chọn từng mẫu, kiểm tra số chiếc đã giao và xem lý do trước khi đề xuất sửa bảng size. Ô chưa giao hiển thị dấu gạch ngang. Ô có ít hơn năm sản phẩm đã giao hiển thị lời nhắc khi mở chi tiết.

### 6.3.3. Phân khúc RFM và chiến dịch

R đo số ngày từ lần mua cuối đến ngày cuối kỳ. F đếm đơn đã thanh toán. M cộng số tiền đã trả sau khi trừ khoản hoàn trong mô phỏng. Các ngưỡng dưới đây là quy tắc minh họa, xét theo thứ tự từ trên xuống.

| Nhóm | Điều kiện | Số khách |
|---|---|---:|
| Có nguy cơ rời đi | R lớn hơn 45 ngày | 35 |
| VIP | F từ 3 đơn và M từ 1,5 triệu đồng | 34 |
| Trung thành | F từ 2 đơn | 46 |
| Mới mua | Còn lại | 18 |

Tổng cộng 133 tài khoản có giao dịch thành công. Nếu kỳ lọc ngắn hơn 46 ngày thì không thể nhận diện nhóm có R lớn hơn 45 ngày theo cách tính trong kỳ. Khi triển khai chiến dịch giữ chân khách, cần tính thêm lịch sử mua trước ngày bắt đầu kỳ.

| Nguồn | Phiên | Đơn thành công | Tỷ lệ |
|---|---:|---:|---:|
| Email · Thu đông | 644 | 160 | 24,8% |
| Facebook · Công sở | 655 | 106 | 16,2% |
| Google · Basic | 641 | 95 | 14,8% |
| Trực tiếp | 693 | 81 | 11,7% |

Email có số đơn và tỷ lệ chuyển đổi cao nhất trong kịch bản này. Để so sánh hiệu quả đầu tư, cần thu thập thêm chi phí từng kênh và so sánh cùng bộ sưu tập trong cùng khoảng thời gian.

## 6.4. Kiểm chứng và phạm vi tích hợp

| Tình huống | Kết quả quan sát trên môi trường thử nghiệm |
|---|---|
| Nạp dữ liệu lần thứ hai | Giữ nguyên schema đã tạo và ba đơn thử có sẵn trong public |
| Lọc tháng 10/2025 và Basic | 74 phiên, 14 đơn, doanh thu 6.437.000 ₫ |
| Chọn size L và mẫu Áo blazer kem | 1/8 chiếc đổi trả, mã FF-10436, lý do chật |
| Đối chiếu SQL với Dashboard | Kết quả phễu và số lượng theo từng ô khớp ở năm tổ hợp bộ lọc |
| Truy cập API khi chưa đăng nhập hoặc dùng tài khoản khách | Nhận mã 401 và 403 tương ứng |

Ở chế độ cửa hàng, hệ thống sử dụng ngày cập nhật kết quả thanh toán theo giờ Việt Nam và cộng giá mua của từng dòng khi lọc bộ sưu tập. Doanh thu cửa hàng chưa trừ hoàn tiền. Hiện chưa có bảng nghiệp vụ chung cho phiên truy cập, đổi trả và nhật ký đăng nhập. Trước khi nghiệm thu, cần kiểm tra một giao dịch Sandbox từ đường dẫn chiến dịch đến Dashboard, xác nhận thanh toán lặp không tạo thêm đơn và đối chiếu một yêu cầu đổi trả với đúng biến thể. Các hình trên minh họa bản mô phỏng.
