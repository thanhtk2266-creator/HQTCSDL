# Tạo chuyến và gán hành khách

## Quy trình trên giao diện

Ứng dụng hiện không có biểu mẫu đăng ký tài khoản công khai cho khách. Quản trị viên tạo tài khoản hành khách trước; sau đó mới gán tài khoản đó vào chuyến bằng booking.

Khi đăng nhập admin, dùng bộ chọn **Không gian** ở thanh trên để chuyển giữa các khu vực. Chọn **Nhân viên POS** để làm việc trong POS; sidebar chỉ còn Tổng quan, Thông báo và POS. Chọn **Quản trị hệ thống** để quay lại quản trị. Bộ chọn này đổi giao diện làm việc, còn API và SQL Server vẫn kiểm tra quyền của tài khoản thật.

1. Chạy ứng dụng và đăng nhập `admin@demo.local` với mật khẩu demo `Aurora123!`.
2. Mở **Quản trị** → **Người dùng và vai trò** → **+ Người dùng**. Nhập họ tên, email, mật khẩu và chọn vai trò **Hành khách (PASSENGER)**. Lưu lại.
3. Ở bộ chọn **Không gian**, chọn **Điều phối hành trình**. Mở **Chuyến & lịch trình** → **+ Tạo chuyến**. Chọn tàu, tên chuyến, ngày bắt đầu/kết thúc và mô tả. Lưu chuyến. Sau đó thêm các điểm dừng cần thiết.
4. Chuyển **Không gian** sang **Quản trị hệ thống**, mở **Quản trị** → **Booking hành khách** → **+ Gán booking**.
5. Chọn chuyến mới, hành khách, cabin thuộc tàu của chuyến và gói dịch vụ. Bấm **Lưu**.
6. Khách đăng nhập bằng email/mật khẩu vừa tạo, chọn booking/chuyến ở giao diện khách và mở **Thẻ hành khách** để xem QR. Nhân viên check-in có thể xác thực QR này.

Nếu đang dùng chính tài khoản admin để tạo chuyến, bước 3–4 và 5–6 có thể thực hiện trong cùng phiên; quyền ADMIN được phép gọi các nghiệp vụ này.

## Các liên kết được tạo

Khi lưu booking mới, thủ tục `dbo.usp_AdminSaveBooking` tạo trong một transaction:

- `Bookings`: liên kết chuyến, hồ sơ hành khách, cabin và gói.
- `Accounts`: tài khoản chi tiêu của booking.
- `Identifiers`: mã QR đang hoạt động, dạng `AURORA-B-{BookingId}`.

Mã QR chỉ là định danh của booking; dữ liệu khách và quyền xem vẫn được xác thực ở server/SQL. Migration `database/24-booking-identifiers.sql` cấp mã QR cho booking cũ chưa từng có mã định danh. Nếu mã đã bị admin vô hiệu hóa, setup không tự kích hoạt lại. Chạy `npm run setup` để cài thủ tục mới và áp dụng backfill này; thao tác giữ nguyên dữ liệu hiện có.

## Điều kiện và truy vấn kiểm tra

- Mỗi hành khách chỉ có tối đa một booking trên cùng chuyến (`UNIQUE(CruiseId, PassengerId)`).
- Cabin phải thuộc đúng tàu đang chạy chuyến đó.
- Người được gán phải là tài khoản hoạt động có vai trò `PASSENGER`; gói phải tồn tại.
- Muốn gán khách đó lại vào cùng chuyến sau khi đã có booking thì sửa booking hiện có, không tạo booking thứ hai.

Sau khi gán, có thể kiểm tra các quan hệ bằng T-SQL:

```sql
SELECT c.Name AS Chuyen, u.Name AS HanhKhach, cb.Number AS Cabin,
       p.Name AS GoiDichVu, ac.AccountId, i.Code AS MaQR, i.Active
FROM dbo.Bookings b
JOIN dbo.Cruises c ON c.CruiseId = b.CruiseId
JOIN dbo.Passengers ps ON ps.PassengerId = b.PassengerId
JOIN dbo.Users u ON u.UserId = ps.UserId
JOIN dbo.Cabins cb ON cb.CabinId = b.CabinId
JOIN dbo.Packages p ON p.PackageId = b.PackageId
JOIN dbo.Accounts ac ON ac.BookingId = b.BookingId
LEFT JOIN dbo.Identifiers i ON i.BookingId = b.BookingId AND i.Active = 1 AND i.Kind = 'QR'
WHERE c.CruiseId = @CruiseId;
```

Thay `@CruiseId` bằng mã chuyến cần xem, hoặc khai báo biến trước truy vấn.
