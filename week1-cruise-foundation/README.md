# Aurora Cruise · hành trình, tài chính và vận hành

Mốc hiện tại: đăng nhập/đăng xuất, mật khẩu băm scrypt, phiên 8 giờ, 8 vai trò (một tài khoản có thể được gán nhiều vai trò), Tổng quan theo booking/chuyến, lịch trình, đăng ký, hủy, quản trị, POS, tài chính, check-in và phản hồi. Tài khoản PASSENGER do quản trị viên tạo có thể tự xem chuyến còn mở, chọn cabin còn trống/gói dịch vụ và đặt chuyến; SQL tạo booking, tài khoản chi tiêu, mã QR trong một transaction, đồng thời chặn cabin đã đặt và booking trùng. Finance/Admin đối soát giao dịch POS, xử lý tranh chấp, void/hoàn giao dịch có phân quyền, chốt tài khoản, ghi thanh toán mô phỏng, in hóa đơn và xuất CSV. Thông báo hỗ trợ gửi theo chuyến/vai trò/người dùng; hệ thống tự nhắc khách tập trung và về tàu, lưu trạng thái đọc theo tài khoản và chống tạo nhắc trùng. Hành khách chỉ gửi tranh chấp cho giao dịch thuộc booking của mình. Không phụ thuộc thư mục `cruise-sql` khi chạy.

Quản trị viên và tài khoản có nhiều vai trò có thể chọn **Không gian** ở thanh trên để chuyển khu vực. Chọn **Nhân viên POS** sẽ lọc sidebar về Tổng quan, Thông báo và POS; chọn **Quản trị hệ thống** để quay lại menu quản trị. Đây là bộ lọc giao diện; API và SQL Server vẫn kiểm tra vai trò thật của tài khoản.

## Dashboard vận hành

Vai trò Quản lý vận hành và Quản trị hệ thống xem dashboard theo chuyến: doanh thu ròng (đã trừ hoàn tiền), tỷ lệ lấp đầy tàu và hoạt động, tỷ lệ check-in trên số đăng ký được xác nhận, cùng điểm trung bình và số lượt phản hồi. Dashboard cũng tổng hợp chi phí ròng theo cabin, cảnh báo khách tour bờ quá giờ chưa về tàu và cho phép tải báo cáo CSV. API `/api/operations/dashboard` trả vùng gần nhất từ dữ liệu BLE mô phỏng; chỉ OPERATIONS và ADMIN truy cập được.

### BLE mô phỏng

Migration `database/19-ble-locations.sql` tạo bảng thiết bị đeo, bộ thu, lượt quan sát vị trí và view `vw_BLELatest` để lấy vùng gần nhất của từng thiết bị. Dashboard vận hành hiển thị mã thiết bị đeo, booking, bộ thu, vùng gần nhất và thời điểm quan sát. Setup thêm dữ liệu di chuyển mô phỏng cho tối đa ba booking của chuyến đầu tiên; không cần hoặc dùng đầu thu BLE thật.

### Thời gian đăng ký hoạt động

Chính sách quản trị viên cho phép đặt thời điểm mở đăng ký (số giờ trước giờ bắt đầu) và thời điểm đóng đăng ký. Quản lý hoạt động có thể kế thừa khung giờ chung hoặc đặt khung riêng cho từng hoạt động; thủ tục SQL áp dụng cấu hình riêng nếu có và kiểm tra thời hạn khi ghi đăng ký.

### Lịch sử đăng ký

Migration `database/22-registration-history.sql` giữ mỗi lượt đăng ký thành một bản ghi, cho phép đăng ký lại sau khi hủy bằng một lượt mới và ghi sự kiện đăng ký, đăng ký lại, hủy hoặc đổi trạng thái vào `RegistrationHistory`. Dòng đăng ký không được xóa; thời điểm hủy được tự điền cả khi nghiệp vụ khác chuyển trạng thái sang đã hủy. Thẻ hành khách hiển thị từng lượt cùng bảng lịch sử sự kiện; khách có thể đăng ký lại trong thời gian đăng ký cho phép.

## Chạy

Cần Node.js từ 18, SQL Server và sqlcmd trong PATH. Cài dependency QR bằng `npm ci`, rồi mở terminal ở thư mục này:

```powershell
npm run setup
npm start
```

Mở http://localhost:3001 hoặc nhấp đúp CHAY-WEB.cmd. Database riêng CruiseWeek1; không dùng CruiseCoursework của bản đầy đủ. Nếu dùng SQLEXPRESS, đặt $env:SQL_SERVER = '.\SQLEXPRESS' trước setup/start. Có thể đổi SQL_DATABASE và PORT; giữ cùng cấu hình khi setup/server/test. Dependency duy nhất là thư viện `qrcode` để tạo ảnh QR tại máy chủ; không cần bước build.

## Tài khoản

Mật khẩu demo: Aurora123! Mỗi tài khoản được lưu hash với salt riêng.

Trong dữ liệu mẫu, gói Premium bao gồm hoạt động Đêm nhạc trên biển; gói Tiêu chuẩn giữ mức phí niêm yết. Mức giá được chốt khi tạo đăng ký. Khi một đăng ký đã xác nhận bị hủy hoặc sức chứa hoạt động được tăng, booking chờ đầu tiên được tự động xác nhận và phí mới được ghi vào tài khoản.

| Vai trò | Email |
|---|---|
| Hành khách | guest1@demo.local đến guest20@demo.local |
| Điều phối | itinerary@demo.local |
| Hoạt động | checkin@demo.local |
| Tour bờ | shore@demo.local |
| POS | pos@demo.local |
| Tài chính | finance@demo.local |
| POS + Tài chính | posfinance@demo.local |
| Vận hành | operations@demo.local |
| Quản trị | admin@demo.local |

## Mốc đã triển khai và phần tiếp theo

Đã hoàn tất lát cắt Tổng quan, đăng nhập/phân quyền, lịch trình, hoạt động trên tàu, đăng ký/danh sách chờ, hủy/hoàn phí, quản trị, chi phí hành khách, POS, check-in, phản hồi, tài chính vận hành và thông báo. Chốt tài khoản bị chặn khi còn tranh chấp hoặc POS chưa đối soát. Hệ thống tạo hóa đơn và thanh toán `MOCK` trong cùng transaction; tài khoản đã chốt không thể tiếp tục ghi giao dịch. Thông báo hiện hiển thị trong ứng dụng, không gửi SMS/push.

## Quản lý cảng

Vai trò Điều phối hành trình có thể thêm và sửa cảng trong danh mục để dùng ở các điểm dừng. Cảng đã được dùng trong lịch trình không thể xóa; API kiểm tra quyền, tên trùng và liên kết trước khi lưu.

## Quản lý dịch vụ

Vai trò Quản lý hoạt động có thể xem danh mục dịch vụ, thêm dịch vụ mới và cập nhật tên hoặc giá. API giới hạn thao tác này cho vai trò ACTIVITY; giao dịch đã ghi nhận vẫn giữ nguyên số tiền ban đầu.

## Tour bờ

Vai trò Quản lý tour bờ tạo, sửa và tìm tour; quản lý thông tin nhà cung cấp, xe, hướng dẫn viên; đặt giờ tập trung và giờ về tàu trong thời gian dừng cảng; tạo nhóm theo xe/hướng dẫn viên và gán khách đã xác nhận vào nhóm với kiểm tra sức chứa, quyền truy cập và audit.

## Hoạt động trên tàu

Vai trò Quản lý hoạt động có thể tạo, sửa, tìm kiếm và lọc hoạt động theo chuyến hoặc trạng thái; cấu hình thời gian, khu vực, sức chứa và phí. Hủy hoạt động chưa bắt đầu sẽ hủy các đăng ký còn hiệu lực, hoàn theo chính sách hiện hành, ghi lý do và audit. Không thể giảm sức chứa thấp hơn số lượt đã xác nhận hoặc hủy sau khi đã check-in.

## Thẻ hành khách và check-in

Hành khách mở mục **Thẻ hành khách** để xem mã QR và mã định danh của booking đang chọn. Nhân viên hoạt động hoặc tour bờ chọn chuyến, hoạt động, thiết bị check-in rồi quét QR hoặc nhập mã; SQL xác minh mã đang hoạt động và đăng ký đã xác nhận. Với tour bờ, nhân viên có thể ghi nhận khách đã về tàu sau khi check-in. Migration nằm trong `database/14-checkin.sql` và được setup tự chạy.

## Nhắc tập trung và về tàu tự động

Khi server đang chạy, tác vụ nền kiểm tra tour bờ mỗi 60 giây. Khách đã đăng ký nhưng chưa check-in được nhắc tập trung trước giờ bắt đầu 30 phút; khách đã check-in nhưng chưa có `ReturnedAt` được nhắc về tàu trước giờ dự kiến 15 phút. Mỗi lượt đăng ký, loại nhắc và mốc lịch trình chỉ tạo một thông báo; nếu giờ tour được đổi, mốc giờ mới có thể tạo nhắc mới. Nhắc được gửi như thông báo cá nhân, chỉ tài khoản khách đó xem/đánh dấu đã đọc. Sau khi máy chủ khởi động lại, tác vụ chạy lại và tự kiểm tra các nhắc đến hạn. Bảng nhật ký và thủ tục nằm trong `database/18-shore-reminders.sql`.

## POS và tài khoản chi tiêu

Nhân viên POS nhập mã khách, chọn dịch vụ và số lượng. Khi trực tuyến, `/api/pos/quote` tra booking, gói, giá niêm yết, dịch vụ đã gồm và tổng dự kiến; thao tác ghi tiếp tục được SQL xác thực và tính lại. Giao dịch được lưu vào account của booking, gồm dịch vụ, số lượng, thiết bị, nhân viên, UUID và số tiền thực thu. Dịch vụ nằm trong gói có đơn giá 0. Khi ngoại tuyến, giao dịch được xếp hàng; giá và account chỉ được xác nhận lúc đồng bộ.

## Tài chính và thông báo

Finance/Admin theo dõi số dư theo booking, đối soát giao dịch POS, void hoặc hoàn giao dịch POS, giải quyết tranh chấp và xuất danh sách giao dịch CSV. Chỉ được chốt sau khi các tranh chấp và giao dịch POS chưa đối soát đã được xử lý; thao tác chốt tạo hóa đơn cùng khoản thanh toán mô phỏng `MOCK`. Giao dịch là sổ cái chỉ ghi thêm: không xóa hoặc sửa nội dung gốc; các chuyển trạng thái hoàn/void và đối soát bị ràng buộc tại SQL Server. Có thể in hóa đơn sau khi chốt. Nhân viên điều phối, vận hành và quản trị gửi thông báo theo chuyến, vai trò hoặc người dùng; người nhận hợp lệ xem và đánh dấu đã đọc. Tác vụ nền tự nhắc tour bờ: tập trung trước 30 phút và về tàu trước 15 phút, chống tạo nhắc trùng.

## SQL và kiểm tra

Setup chạy schema/seed, nghiệp vụ và các migration 19–25 theo thứ tự trên DB mới. Với DB CruiseWeek1 hiện có, setup giữ dữ liệu rồi cập nhật thủ tục/nghiệp vụ và cấp QR cho booking cũ chưa từng có mã định danh; không tự thêm cabin vào database đã có. Seed mới có cabin còn trống cho luồng khách tự đặt. Nếu database hiện tại đã hết cabin trống, quản trị viên thêm cabin cho tàu tại **Quản trị → Danh mục** trước khi khách đặt. Seed không gọi usp_Register. Các giờ hoạt động lưu theo giờ địa phương của SQL Server; tác vụ nhắc dùng cùng đồng hồ đó. Nếu dùng SSMS bật SQLCMD Mode. Sau khi chạy SQL bằng tay, chạy setup để cấp hash demo và cập nhật migration.

Chạy `npm run check`, `npm run test:auth`, `npm run test:admin`, `npm run test:integrity`, `npm run test:pos`, `npm run test:finance`, `npm run test:data-apis`, `npm run test:input-validation` và `npm run test:passenger-booking`. Test nghiệp vụ tự tạo database riêng rồi xóa sau khi chạy. Hướng dẫn booking: `docs/BOOKING-WORKFLOW.md`; các hướng dẫn khác: `docs/ADMIN.md`, `docs/INTEGRITY.md`, `docs/POS-OFFLINE.md`, `docs/PASSENGER-FINANCE.md`; chi tiết API/quyền: `docs/AUTH.md`.

## Code cần push

Push server.mjs, src, public, scripts, tests, database, docs, README.md, CHAY-WEB.cmd, package.json, package-lock.json và .gitignore. Không push .tmp, node_modules, .env hoặc log.

Các API chính: đăng nhập/đăng xuất, `/api/passenger/cruises`, `/api/passenger/bookings`, lịch trình, đăng ký/hủy, `/api/qr`, `/api/checkin`, `/api/checkin/:registrationId/return`, `/api/pos/quote`, `/api/pos/sync`, `/api/passenger/finance`, `/api/passenger/disputes`, `/api/finance/data`, `/api/finance/*`, `/api/notifications`, `/api/notifications/read` và nhóm `/api/admin/*`. Backend và SQL đều kiểm tra quyền; hành khách chỉ xem booking của mình; POS chỉ nhận quyền lợi gói, giá dịch vụ và biên nhận giao dịch, không nhận tên khách, mã booking hay số dư tài khoản; vận hành chỉ nhận số liệu tổng hợp theo chuyến, tour và vùng, không nhận hồ sơ cá nhân, cabin hay mã thiết bị. Cookie HttpOnly và SameSite=Strict; restart server cần đăng nhập lại. Bản học phần chạy localhost.

