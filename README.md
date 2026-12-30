# Personalized-Fashion-E-commerce-System-with-Integrated-Size-Recommendations-Smart-Virtual-Try-on

## Chạy thử Dashboard với dữ liệu mô phỏng

Mở Terminal trong VS Code tại thư mục chứa `package.json`. Bản thử tự tạo dữ liệu bán hàng trong 4 tháng trên máy, không cần cấu hình `DATABASE_URL` hay kết nối CSDL chung.

Khi mới lấy dự án về hoặc khi `package-lock.json` thay đổi, cài các thư viện bằng lệnh sau.

```bash
npm ci --legacy-peer-deps
```

Mỗi lần muốn xem Dashboard, chạy lệnh sau và giữ Terminal mở.

```bash
npm run analytics:preview
```

1. Đợi dòng `✓ Ready`, rồi mở liên kết **Đăng nhập** trong Terminal. Cổng mặc định là `3018`. Nếu cổng này đang bận, chương trình tự chọn cổng khác.
2. Đăng nhập bằng `dashboard@example.org` và **Mật khẩu tạm** vừa hiện trong Terminal. Mật khẩu thay đổi sau mỗi lần khởi động.
3. Nếu được chuyển về trang chủ, mở liên kết **/admin/dashboard** trong cùng Terminal. Giữ nguyên địa chỉ và cổng của lần chạy đó.
4. Với bộ lọc mặc định, kiểm tra có **442 đơn đã thanh toán**. Chọn **Facebook · Công sở** để xem phễu của chiến dịch, rồi bấm vào một ô có tỷ lệ đổi trả lớn hơn 0 để xem chi tiết.

Nhấn `Ctrl + C` để dừng. Các thay đổi trong bản thử sẽ mất khi dừng chương trình. Lệnh `npm run dev` dùng CSDL được cấu hình cho website và không tự tạo dữ liệu mô phỏng.
