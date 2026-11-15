:ON ERROR EXIT
USE CruiseWeek1;
GO
SET XACT_ABORT ON;
GO

-- Cấp QR cho booking cũ được tạo trước khi usp_AdminSaveBooking sinh mã tự động.
INSERT dbo.Identifiers(BookingId,Code,Kind)
SELECT b.BookingId,CONCAT('AURORA-B-',b.BookingId),'QR'
FROM dbo.Bookings b
WHERE NOT EXISTS(
 SELECT 1 FROM dbo.Identifiers i WHERE i.BookingId=b.BookingId
);
GO
