import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import net from 'node:net';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const database=`CruiseWeek1BLE_${randomBytes(5).toString('hex')}`;
const sqlcmd=process.env.SQLCMD_PATH||'sqlcmd',sqlServer=process.env.SQL_SERVER||'.';
const sql=(db,statement)=>{const result=spawnSync(sqlcmd,['-S',sqlServer,'-d',db,'-E','-C','-I','-b','-l','10','-Q',statement],{encoding:'utf8',windowsHide:true,env:{...process.env,SQL_DATABASE:database}});if(result.error||result.status!==0)throw Error(result.error?.message||result.stderr||result.stdout);return result.stdout.trim();};
const drop=()=>sql('master',`IF DB_ID(N'${database}') IS NOT NULL BEGIN ALTER DATABASE [${database}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${database}]; END;`);
const check=async(name,action)=>{await action();console.log('PASS '+name);};
async function call(base,path,body,cookie){const response=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});return{status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};}
async function login(base,email){const result=await call(base,'/api/login',{email,password:'Aurora123!'});assert.equal(result.status,200,JSON.stringify(result.data));return result.cookie;}
async function startServer(port){const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,SQL_DATABASE:database,PORT:String(port)},windowsHide:true});let output='',errors='';await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill();reject(Error('Server không khởi động: '+errors));},20000);child.stdout.on('data',chunk=>{output+=chunk;if(output.includes(`http://localhost:${port}`)){clearTimeout(timer);resolve();}});child.stderr.on('data',chunk=>errors+=chunk);child.on('error',reject);child.on('exit',code=>{if(code)reject(Error(errors||output));});});return child;}

let server;
try{
 drop();const setup=spawnSync(process.execPath,['scripts/setup.mjs'],{cwd:root,encoding:'utf8',windowsHide:true,env:{...process.env,SQL_DATABASE:database}});if(setup.error||setup.status!==0)throw Error(setup.error?.message||setup.stderr||setup.stdout);
 process.env.SQL_DATABASE=database;const {jsonQuery}=await import('../src/db.mjs?ble='+Date.now());
 const socket=net.createServer();await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));server=await startServer(port);const base=`http://127.0.0.1:${port}`;
 const admin=await login(base,'admin@demo.local'),operations=await login(base,'operations@demo.local'),pos=await login(base,'pos@demo.local');
 const suffix=randomBytes(4).toString('hex'),code=`BLE-TEST-${suffix}`;
 await check('Chỉ ADMIN được xem và quản lý dữ liệu định vị có tên khách',async()=>{
  assert.equal((await call(base,'/api/admin/data',undefined,operations)).status,403);
  assert.equal((await call(base,'/api/admin/data',undefined,pos)).status,403);
  assert.equal((await call(base,'/api/admin/ble/wearables',{bookingId:1,code},operations)).status,403);
  assert.equal((await call(base,'/api/admin/ble/observations',{wearableCode:code,receiverCode:'RX-DEMO-01'},pos)).status,403);
 });
 await check('Gán vòng BLE vào booking, kiểm tra mã và lưu audit',async()=>{
  const invalid=await call(base,'/api/admin/ble/wearables',{bookingId:1,code:'BLE TEST'},admin);assert.equal(invalid.status,400);
  const assigned=await call(base,'/api/admin/ble/wearables',{bookingId:1,code},admin);assert.equal(assigned.status,201,JSON.stringify(assigned.data));
  const data=await call(base,'/api/admin/data',undefined,admin);assert.equal(data.status,200);
  const wearable=data.data.bleDevices.find(x=>x.Code===code);assert(wearable);assert.equal(Number(wearable.BookingId),1);assert.equal(wearable.Zone,undefined);
  const audit=await jsonQuery(`SELECT TOP(1) Action FROM AuditLog WHERE Entity='BLEWearable' AND EntityId=${Number(wearable.WearableId)} ORDER BY LogId DESC FOR JSON PATH`);assert.equal(audit[0].Action,'INSERT');
 });
 await check('Ghi nhận vị trí mô phỏng và cập nhật khu vực gần nhất',async()=>{
  const saved=await call(base,'/api/admin/ble/observations',{wearableCode:code,receiverCode:'RX-DEMO-01'},admin);assert.equal(saved.status,201,JSON.stringify(saved.data));
  const data=await call(base,'/api/admin/data',undefined,admin),wearable=data.data.bleDevices.find(x=>x.Code===code);assert.equal(wearable.Zone,'Sân thượng');assert(wearable.ObservedAt);
  const observations=await jsonQuery(`SELECT TOP(1) l.LocationId,al.Action FROM BLELocations l JOIN Wearables w ON w.WearableId=l.WearableId JOIN AuditLog al ON al.Entity='BLELocation' AND al.EntityId=CONVERT(int,l.LocationId) WHERE w.Code=N'${code}' ORDER BY l.LocationId DESC FOR JSON PATH`);assert.equal(observations[0].Action,'INSERT');
  const wrong=await call(base,'/api/admin/ble/observations',{wearableCode:code,receiverCode:'NO-SUCH-RECEIVER'},admin);assert.notEqual(wrong.status,201);
 });
 console.log(JSON.stringify({tests:3,failures:0}));
}finally{if(server){server.kill();await new Promise(resolve=>server.once('exit',resolve));}try{drop();console.log('Database kiểm thử tạm đã được xóa.');}catch(error){console.error('Không xóa được database kiểm thử:',error.message);}}
