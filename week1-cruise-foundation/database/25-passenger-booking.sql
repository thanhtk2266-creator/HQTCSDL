:ON ERROR EXIT
USE CruiseWeek1;
GO

CREATE OR ALTER PROCEDURE dbo.usp_PassengerBookCruise
 @ActorId int,@CruiseId int,@CabinId int,@PackageId int
AS
BEGIN
 SET NOCOUNT ON; SET XACT_ABORT ON;
 DECLARE @PassengerId int=(
  SELECT p.PassengerId FROM dbo.Passengers p
  JOIN dbo.Users u ON u.UserId=p.UserId AND u.Active=1
  JOIN dbo.UserRoles ur ON ur.UserId=u.UserId
  JOIN dbo.Roles r ON r.RoleId=ur.RoleId AND r.Code='PASSENGER'
  WHERE u.UserId=@ActorId
 );
 IF @PassengerId IS NULL THROW 51400,N'Tài khoản chưa được cấp quyền hành khách.',1;

 DECLARE @ShipId int,@CruiseStatus varchar(20),@StartDate date;
 BEGIN TRY
  BEGIN TRAN;
  -- Khóa chuyến để hai lượt đặt cùng cabin được tuần tự hóa.
  SELECT @ShipId=ShipId,@CruiseStatus=Status,@StartDate=StartDate
  FROM dbo.Cruises WITH(UPDLOCK,HOLDLOCK) WHERE CruiseId=@CruiseId;
  IF @ShipId IS NULL THROW 51401,N'Chuyến đi không tồn tại.',1;
  IF @CruiseStatus<>'OPEN' OR @StartDate<CONVERT(date,SYSDATETIME())
   THROW 51402,N'Chuyến không còn mở đặt chỗ.',1;
  IF NOT EXISTS(SELECT 1 FROM dbo.Cabins WHERE CabinId=@CabinId AND ShipId=@ShipId)
   THROW 51403,N'Cabin không thuộc tàu của chuyến.',1;
  IF EXISTS(SELECT 1 FROM dbo.Bookings WHERE CruiseId=@CruiseId AND PassengerId=@PassengerId)
   THROW 51404,N'Bạn đã có booking cho chuyến này.',1;
  IF EXISTS(SELECT 1 FROM dbo.Bookings WITH(UPDLOCK,HOLDLOCK) WHERE CruiseId=@CruiseId AND CabinId=@CabinId)
   THROW 51405,N'Cabin vừa được người khác đặt. Hãy chọn cabin khác.',1;
  IF NOT EXISTS(SELECT 1 FROM dbo.Packages WHERE PackageId=@PackageId)
   THROW 51406,N'Gói dịch vụ không tồn tại.',1;

  DECLARE @CorrelationId uniqueidentifier=NEWID(),@BookingId int;
  EXEC sys.sp_set_session_context @key=N'ActorId',@value=@ActorId;
  EXEC sys.sp_set_session_context @key=N'CorrelationId',@value=@CorrelationId;
  INSERT dbo.Bookings(CruiseId,PassengerId,CabinId,PackageId)
   VALUES(@CruiseId,@PassengerId,@CabinId,@PackageId);
  SET @BookingId=SCOPE_IDENTITY();
  INSERT dbo.Accounts(BookingId) VALUES(@BookingId);
  INSERT dbo.Identifiers(BookingId,Code,Kind)
   VALUES(@BookingId,CONCAT('AURORA-B-',@BookingId),'QR');
  COMMIT;
  SELECT @BookingId AS BookingId;
 END TRY BEGIN CATCH IF @@TRANCOUNT>0 ROLLBACK; THROW; END CATCH
END;
GO
