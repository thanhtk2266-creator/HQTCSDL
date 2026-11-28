import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import net from 'node:net';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const database=`CruiseWeek1PassengerBooking_${randomBytes(5).toString('hex')}`;
const sqlcmd=process.env.SQLCMD_PATH||'sqlcmd',sqlServer=process.env.SQL_SERVER||'.';
let hashPassword,query,jsonQuery;
const runSql=(db,statement)=>{
 const result=spawnSync(sqlcmd,['-S',sqlServer,'-d',db,'-E','-C','-I','-b','-l','10','-Q',statement],{encoding:'utf8',windowsHide:true,env:{...process.env,SQL_DATABASE:database}});
 if(result.error||result.status!==0)throw Error(result.error?.message||result.stderr||result.stdout);
 return result.stdout.trim();
};
const drop=()=>runSql('master',`IF DB_ID(N'${database}') IS NOT NULL BEGIN ALTER DATABASE [${database}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${database}]; END;`);
const check=async(name,action)=>{await action();console.log('PASS '+name);};
const call=async(base,path,body,cookie)=>{
 const response=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return{status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
};
const login=async(base,email,password='Auditpass123!')=>{const result=await call(base,'/api/login',{email,password});assert.equal(result.status,200,JSON.stringify(result.data));return result.cookie;};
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
 ({hashPassword,query,jsonQuery}=await import('../src/db.mjs?passenger-booking='+Date.now()));
 await query("EXEC dbo.usp_AdminSaveUser @ActorId=1,@UserId=0,@Name=N'Khách đặt chuyến thử',@Email='booking-audit@local.test',@Active=1,@RoleCodes='PASSENGER',@PasswordHash='"+hashPassword('Auditpass123!')+"'; EXEC dbo.usp_AdminSaveUser @ActorId=1,@UserId=0,@Name=N'Khách tranh cabin',@Email='booking-audit-2@local.test',@Active=1,@RoleCodes='PASSENGER',@PasswordHash='"+hashPassword('Auditpass123!')+"';");
 await query("EXEC dbo.usp_AdminSaveCatalog @ActorId=1,@Entity='cabin',@Id=0,@Name=NULL,@ParentId=1,@Number='TEST-FREE-01'; EXEC dbo.usp_AdminSaveCatalog @ActorId=1,@Entity='cabin',@Id=0,@Name=NULL,@ParentId=1,@Number='TEST-FREE-02'; EXEC dbo.usp_AdminSaveCatalog @ActorId=1,@Entity='ship',@Id=0,@Name=N'Tàu khác',@Capacity=20; DECLARE @ship int=(SELECT ShipId FROM Ships WHERE Name=N'Tàu khác'); EXEC dbo.usp_AdminSaveCatalog @ActorId=1,@Entity='cabin',@Id=0,@Name=NULL,@ParentId=@ship,@Number='OTHER-01';");
 const socket=net.createServer();await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
 server=await startServer(port);const base=`http://127.0.0.1:${port}`;
 const admin=await login(base,'admin@demo.local','Aurora123!'),customer=await login(base,'booking-audit@local.test'),second=await login(base,'booking-audit-2@local.test');

 await check('Danh sách chuyến yêu cầu đăng nhập và trả dữ liệu chuyến mở',async()=>{
  assert.equal((await call(base,'/api/passenger/cruises')).status,401);
  const response=await call(base,'/api/passenger/cruises',undefined,customer);
  assert.equal(response.status,200,JSON.stringify(response.data));assert.equal(response.data.cruises.length,1);
  assert(response.data.cruises[0].AvailableCabins.some(c=>c.Number==='TEST-FREE-01'));
  assert.equal((await call(base,'/api/passenger/cruises',undefined,admin)).status,200);
 });
 let bookingId;
 await check('Đặt chuyến tạo booking, tài khoản chi tiêu và mã QR trong SQL',async()=>{
  const cabin=Number(await query("SELECT CabinId FROM Cabins WHERE Number='TEST-FREE-01';"));
  const response=await call(base,'/api/passenger/bookings',{cruiseId:1,cabinId:cabin,packageId:1},customer);
  assert.equal(response.status,201,JSON.stringify(response.data));bookingId=response.data.BookingId;
  const rows=await jsonQuery(`SELECT b.BookingId,a.AccountId,i.Code,i.Kind,i.Active FROM Bookings b JOIN Accounts a ON a.BookingId=b.BookingId JOIN Identifiers i ON i.BookingId=b.BookingId AND i.Active=1 WHERE b.BookingId=${bookingId} FOR JSON PATH`);
  assert.equal(rows.length,1);assert(rows[0].AccountId);assert.equal(rows[0].Code,`AURORA-B-${bookingId}`);assert.equal(rows[0].Kind,'QR');assert.equal(rows[0].Active,true);
  const refreshed=await call(base,'/api/passenger/cruises',undefined,customer);assert.equal(refreshed.data.cruises.length,0);
 });
 await check('Ngăn hành khách đặt chuyến trùng lần nữa',async()=>{
  const cabin=Number(await query("SELECT CabinId FROM Cabins WHERE Number='TEST-FREE-02';"));
  const response=await call(base,'/api/passenger/bookings',{cruiseId:1,cabinId:cabin,packageId:1},customer);
  assert.equal(response.status,422);assert.match(response.data.error,/đã có booking/i);
 });
 await check('Ngăn khách khác đặt cabin đã có người',async()=>{
  const cabin=Number(await query("SELECT CabinId FROM Cabins WHERE Number='TEST-FREE-01';"));
  const response=await call(base,'/api/passenger/bookings',{cruiseId:1,cabinId:cabin,packageId:1},second);
  assert.equal(response.status,422);assert.match(response.data.error,/cabin/i);
 });
 await check('Ngăn chọn cabin thuộc tàu khác',async()=>{
  const cabin=Number(await query("SELECT CabinId FROM Cabins WHERE Number='OTHER-01';"));
  const response=await call(base,'/api/passenger/bookings',{cruiseId:1,cabinId:cabin,packageId:1},second);
  assert.equal(response.status,422);assert.match(response.data.error,/không thuộc tàu/i);
 });
 await check('Từ chối gói dịch vụ không tồn tại',async()=>{
  const cabin=Number(await query("SELECT CabinId FROM Cabins WHERE Number='TEST-FREE-02';"));
  const response=await call(base,'/api/passenger/bookings',{cruiseId:1,cabinId:cabin,packageId:999999},second);
  assert.equal(response.status,422);assert.match(response.data.error,/gói dịch vụ/i);
 });
 console.log(JSON.stringify({tests:6,failures:0}));
}finally{
 if(server){server.kill();await new Promise(resolve=>server.once('exit',resolve));}
 try{drop();console.log('Database kiểm thử tạm đã được xóa.');}catch(error){console.error('Không xóa được database kiểm thử:',error.message);}
}
