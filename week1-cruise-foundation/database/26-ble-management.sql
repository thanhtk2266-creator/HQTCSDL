:ON ERROR EXIT
USE CruiseWeek1;
GO
SET XACT_ABORT ON;
GO

/* BLE operations for the coursework demo. Real receivers are not connected;
   this stores explicit simulated observations and keeps access admin-only. */
CREATE OR ALTER PROCEDURE dbo.usp_AssignBLEWearable
 @ActorId int,@BookingId int,@Code varchar(100)
AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 EXEC dbo.usp_RequireRole @ActorId,'ADMIN';
 SET @Code=LTRIM(RTRIM(COALESCE(@Code,'')));
 IF @BookingId IS NULL OR @BookingId<=0 OR NOT EXISTS(SELECT 1 FROM dbo.Bookings WHERE BookingId=@BookingId)
  THROW 51910,N'Booking nhận thiết bị BLE không tồn tại.',1;
 IF @Code='' OR LEN(@Code)>100 OR @Code LIKE '%[^A-Za-z0-9._-]%'
  THROW 51911,N'Mã thiết bị BLE chỉ được gồm chữ, số, dấu chấm, gạch ngang và gạch dưới.',1;
 BEGIN TRY
  BEGIN TRAN;
  DECLARE @WearableId int=(SELECT WearableId FROM dbo.Wearables WITH(UPDLOCK,HOLDLOCK) WHERE Code=@Code);
  EXEC sys.sp_set_session_context @key=N'ActorId',@value=@ActorId;
  IF @WearableId IS NULL
  BEGIN
   INSERT dbo.Wearables(BookingId,Code) VALUES(@BookingId,@Code);
   SET @WearableId=CONVERT(int,SCOPE_IDENTITY());
   INSERT dbo.AuditLog(Entity,EntityId,Action,ActorId) VALUES('BLEWearable',@WearableId,'INSERT',@ActorId);
  END
  ELSE
  BEGIN
   IF NOT EXISTS(SELECT 1 FROM dbo.Wearables WHERE WearableId=@WearableId AND BookingId=@BookingId)
    THROW 51915,N'Mã vòng BLE đã gắn với booking khác; không chuyển vòng để tránh gán lại lịch sử vị trí cũ.',1;
  END
  COMMIT;
  SELECT @WearableId AS WearableId;
 END TRY
 BEGIN CATCH IF @@TRANCOUNT>0 ROLLBACK; THROW; END CATCH
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_RecordBLEObservation
 @ActorId int,@WearableCode varchar(100),@ReceiverCode varchar(100)
AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 EXEC dbo.usp_RequireRole @ActorId,'ADMIN';
 SET @WearableCode=LTRIM(RTRIM(COALESCE(@WearableCode,'')));
 SET @ReceiverCode=LTRIM(RTRIM(COALESCE(@ReceiverCode,'')));
 DECLARE @WearableId int,@ReceiverId int,@BookingShipId int,@ReceiverShipId int,@LocationId bigint;
 SELECT @WearableId=w.WearableId,@BookingShipId=s.ShipId
 FROM dbo.Wearables w JOIN dbo.Bookings b ON b.BookingId=w.BookingId
 JOIN dbo.Cruises c ON c.CruiseId=b.CruiseId JOIN dbo.Ships s ON s.ShipId=c.ShipId
 WHERE w.Code=@WearableCode;
 SELECT @ReceiverId=rx.ReceiverId,@ReceiverShipId=z.ShipId
 FROM dbo.BLEReceivers rx JOIN dbo.Zones z ON z.ZoneId=rx.ZoneId WHERE rx.Code=@ReceiverCode;
 IF @WearableId IS NULL THROW 51912,N'Không tìm thấy vòng BLE đang được gán.',1;
 IF @ReceiverId IS NULL THROW 51913,N'Không tìm thấy bộ thu BLE.',1;
 IF @BookingShipId<>@ReceiverShipId THROW 51914,N'Bộ thu và booking không thuộc cùng một tàu.',1;
 BEGIN TRY
  BEGIN TRAN;
  EXEC sys.sp_set_session_context @key=N'ActorId',@value=@ActorId;
  INSERT dbo.BLELocations(WearableId,ReceiverId,ObservedAt) VALUES(@WearableId,@ReceiverId,SYSUTCDATETIME());
  SET @LocationId=SCOPE_IDENTITY();
  INSERT dbo.AuditLog(Entity,EntityId,Action,ActorId) VALUES('BLELocation',CONVERT(int,@LocationId),'INSERT',@ActorId);
  COMMIT;
  SELECT @LocationId AS LocationId;
 END TRY
 BEGIN CATCH IF @@TRANCOUNT>0 ROLLBACK; THROW; END CATCH
END;
GO
