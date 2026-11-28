import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import net from 'node:net';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const database=`CruiseWeek1Notice_${randomBytes(5).toString('hex')}`;
const sqlcmd=process.env.SQLCMD_PATH||'sqlcmd',sqlServer=process.env.SQL_SERVER||'.';
const sql=(db,statement)=>{
 const result=spawnSync(sqlcmd,['-S',sqlServer,'-d',db,'-E','-C','-I','-b','-l','10','-Q',statement],{encoding:'utf8',windowsHide:true,env:{...process.env,SQL_DATABASE:database}});
 if(result.error||result.status!==0)throw Error(result.error?.message||result.stderr||result.stdout);
 return result.stdout.trim();
};
const drop=()=>sql('master',`IF DB_ID(N'${database}') IS NOT NULL BEGIN ALTER DATABASE [${database}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${database}]; END;`);
const check=async(name,action)=>{await action();console.log('PASS '+name);};
async function call(base,path,body,cookie){
 const response=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return{status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
}
async function login(base,email){const result=await call(base,'/api/login',{email,password:'Aurora123!'});assert.equal(result.status,200,JSON.stringify(result.data));return result.cookie;}
async function startServer(port){
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,SQL_DATABASE:database,PORT:String(port)},windowsHide:true});let output='',errors='';
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill();reject(Error('Server không khởi động: '+errors));},20000);child.stdout.on('data',chunk=>{output+=chunk;if(output.includes(`http://localhost:${port}`)){clearTimeout(timer);resolve();}});child.stderr.on('data',chunk=>errors+=chunk);child.on('error',reject);child.on('exit',code=>{if(code)reject(Error(errors||output));});});
 return child;
}

let server;
try{
 drop();
 const setup=spawnSync(process.execPath,['scripts/setup.mjs'],{cwd:root,encoding:'utf8',windowsHide:true,env:{...process.env,SQL_DATABASE:database}});
 if(setup.error||setup.status!==0)throw Error(setup.error?.message||setup.stderr||setup.stdout);
 process.env.SQL_DATABASE=database;
 const {query,jsonQuery}=await import('../src/db.mjs?notifications='+Date.now());
 const suffix=randomBytes(4).toString('hex');
 const gatherName=`Kiểm thử tập trung ${suffix}`,returnName=`Kiểm thử về tàu ${suffix}`;
 sql(database,`DECLARE @Now datetime2(7)=SYSDATETIME(),@CruiseId int=1,@StartDate date=DATEADD(day,-1,CAST(SYSDATETIME() AS date)),@EndDate date=DATEADD(day,20,CAST(SYSDATETIME() AS date));
 DECLARE @ProviderId int=(SELECT TOP(1) ProviderId FROM dbo.Activities WHERE Kind='SHORE' AND ProviderId IS NOT NULL);
 DECLARE @PortId int=(SELECT TOP(1) PortId FROM dbo.Ports ORDER BY PortId);
 IF @PortId IS NULL OR @ProviderId IS NULL THROW 51900,N'Fixture cần có cảng và nhà cung cấp tour bờ.',1;
 EXEC dbo.usp_SaveCruise @CruiseId=1,@ShipId=1,@Name=N'Chuyến kiểm thử thông báo',@StartDate=@StartDate,@EndDate=@EndDate,@Status='OPEN',@Reason=N'Mở rộng lịch trong database kiểm thử',@StaffId=1;
 INSERT dbo.Stops(CruiseId,PortId,Arrival,Departure) VALUES(1,@PortId,DATEADD(hour,-2,@Now),DATEADD(hour,2,@Now));
 DECLARE @StopId int=CONVERT(int,SCOPE_IDENTITY());
 INSERT dbo.Activities(CruiseId,StopId,ProviderId,Name,Kind,StartsAt,EndsAt,ReturnAt,Capacity,Fee,Status)
 VALUES(@CruiseId,@StopId,@ProviderId,N'${gatherName}','SHORE',DATEADD(minute,10,@Now),DATEADD(minute,15,@Now),DATEADD(minute,20,@Now),10,0,'OPEN'),
       (@CruiseId,@StopId,@ProviderId,N'${returnName}','SHORE',DATEADD(minute,-60,@Now),DATEADD(minute,-50,@Now),DATEADD(minute,10,@Now),10,0,'OPEN');
 DECLARE @GatherId int=(SELECT ActivityId FROM dbo.Activities WHERE Name=N'${gatherName}');
 DECLARE @ReturnId int=(SELECT ActivityId FROM dbo.Activities WHERE Name=N'${returnName}');
 INSERT dbo.Registrations(ActivityId,BookingId,Status,PriceAtRegistration)
 VALUES(@GatherId,1,'CONFIRMED',0),(@ReturnId,2,'CONFIRMED',0);
 DECLARE @ReturnRegistrationId int=(SELECT RegistrationId FROM dbo.Registrations WHERE ActivityId=@ReturnId AND BookingId=2);
 DECLARE @DeviceId int=(SELECT TOP(1) DeviceId FROM dbo.Devices WHERE Kind='CHECKIN');
 IF @DeviceId IS NULL THROW 51901,N'Fixture cần có thiết bị check-in.',1;
 INSERT dbo.CheckIns(RegistrationId,DeviceId,StaffId) VALUES(@ReturnRegistrationId,@DeviceId,1);`);

 const socket=net.createServer();await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
 server=await startServer(port);const base=`http://127.0.0.1:${port}`;
 const admin=await login(base,'admin@demo.local'),itinerary=await login(base,'itinerary@demo.local'),guest1=await login(base,'guest1@demo.local'),guest2=await login(base,'guest2@demo.local');
 const roleId=Number(await query("SELECT RoleId FROM Roles WHERE Code='PASSENGER';"));
 const guest1Id=Number(await query('SELECT p.UserId FROM Passengers p JOIN Bookings b ON b.PassengerId=p.PassengerId WHERE b.BookingId=1;'));
 const guest2Id=Number(await query('SELECT p.UserId FROM Passengers p JOIN Bookings b ON b.PassengerId=p.PassengerId WHERE b.BookingId=2;'));
 assert(guest1Id>0&&guest2Id>0&&guest1Id!==guest2Id,'Fixture cần hai hành khách riêng biệt.');

 let roleNotificationId,userNotificationId;
 await check('Gửi thông báo theo vai trò và theo người dùng',async()=>{
  const roleMessage=`Thông báo vai trò ${suffix}`,userMessage=`Thông báo riêng ${suffix}`;
  assert.equal((await call(base,'/api/notifications',{cruiseId:1,targetType:'ROLE',targetRoleId:roleId,message:roleMessage},itinerary)).status,201);
  assert.equal((await call(base,'/api/notifications',{cruiseId:1,targetType:'USER',targetUserId:guest1Id,message:userMessage},itinerary)).status,201);
  roleNotificationId=Number(await query(`SELECT NotificationId FROM Notifications WHERE Message=N'${roleMessage.replaceAll("'","''")}';`));
  userNotificationId=Number(await query(`SELECT NotificationId FROM Notifications WHERE Message=N'${userMessage.replaceAll("'","''")}';`));
  assert(roleNotificationId>0&&userNotificationId>0);
 });
 await check('Chỉ đúng đối tượng thấy và đánh dấu đã đọc được thông báo',async()=>{
  const first=(await call(base,'/api/state',undefined,guest1)).data.notifications;
  const second=(await call(base,'/api/state',undefined,guest2)).data.notifications;
  assert(first.some(n=>Number(n.NotificationId)===roleNotificationId));assert(second.some(n=>Number(n.NotificationId)===roleNotificationId));
  assert(first.some(n=>Number(n.NotificationId)===userNotificationId));assert(!second.some(n=>Number(n.NotificationId)===userNotificationId));
  assert.notEqual((await call(base,'/api/notifications/read',{notificationId:userNotificationId},guest2)).status,200);
  assert.equal((await call(base,'/api/notifications/read',{notificationId:userNotificationId},guest1)).status,200);
  assert.equal((await call(base,'/api/notifications/read',{notificationId:userNotificationId},guest1)).status,200);
  const refreshed=(await call(base,'/api/state',undefined,guest1)).data.notifications;
  assert.equal(refreshed.find(n=>Number(n.NotificationId)===userNotificationId).IsRead,true);
 });

 await check('Server tự phát nhắc tập trung và về tàu, không phát trùng',async()=>{
  let rows=[];
  for(let attempt=0;attempt<20;attempt++){
   rows=await jsonQuery(`SELECT d.ReminderType,n.Message,n.TargetUserId,d.RegistrationId FROM dbo.ShoreReminderDispatches d JOIN dbo.Notifications n ON n.NotificationId=d.NotificationId WHERE n.Message LIKE N'%${suffix}%' FOR JSON PATH`);
   if(rows.length===2)break;
   await new Promise(resolve=>setTimeout(resolve,250));
  }
  assert.equal(rows.length,2,JSON.stringify(rows));
  assert.deepEqual(new Set(rows.map(row=>row.ReminderType)),new Set(['GATHERING','RETURN_TO_SHIP']));
  assert(rows.every(row=>Number(row.TargetUserId)>0));
  assert(rows.find(row=>row.ReminderType==='GATHERING').Message.includes('Nhắc tập trung'));
  assert(rows.find(row=>row.ReminderType==='RETURN_TO_SHIP').Message.includes('Nhắc về tàu'));
  const repeat=Number(await query('EXEC dbo.usp_GenerateShoreReminders'));assert.equal(repeat,0);
  const count=Number(await query(`SELECT COUNT(*) FROM dbo.ShoreReminderDispatches d JOIN dbo.Notifications n ON n.NotificationId=d.NotificationId WHERE n.Message LIKE N'%${suffix}%';`));assert.equal(count,2);
 });
 console.log(JSON.stringify({tests:3,failures:0}));
}finally{
 if(server){server.kill();await new Promise(resolve=>server.once('exit',resolve));}
 try{drop();console.log('Database kiểm thử tạm đã được xóa.');}catch(error){console.error('Không xóa được database kiểm thử:',error.message);}
}
