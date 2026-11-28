// Tách từ cruise-sql/src/db.mjs: sqlcmd, JSON Unicode và mật khẩu scrypt.
import {spawn} from 'node:child_process';
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {parseText} from './validation.mjs';
export const database=process.env.SQL_DATABASE||'CruiseWeek1';
if(!/^[A-Za-z][A-Za-z0-9_]{0,100}$/.test(database))throw Error('Tên SQL_DATABASE không hợp lệ.');
export const literal=v=>{
 if(v===null)return 'NULL';
 if(typeof v==='number'){if(!Number.isFinite(v))throw new TypeError('SQL numeric literal must be finite.');return String(v);}
 if(typeof v!=='string')throw new TypeError('SQL literal must be a string, finite number, or null.');
 return `N'${parseText(v,Number.MAX_SAFE_INTEGER,'Chuỗi SQL').replaceAll("'","''")}'`;
};
export function hashPassword(password){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(password,salt,64).toString('hex');}
export function verifyPassword(password,stored){if(typeof stored!=='string'||!/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored))return false;const [salt,hash]=stored.split(':');return timingSafeEqual(scryptSync(password,salt,64),Buffer.from(hash,'hex'));}
export function query(sql){return new Promise((resolve,reject)=>{
 if(sql.length>28000)return reject(Error('Yêu cầu SQL quá lớn.'));
 // sqlcmd emits SQL Server error text using the Windows console code page even
 // with -f 65001. Capture SQL errors as UTF-16 hex in a result row instead.
 const command=`SET NOCOUNT ON; BEGIN TRY\n${sql}\nEND TRY BEGIN CATCH\nSELECT 'AURORA_SQL_ERROR_V1|' + CONVERT(varchar(12),ERROR_NUMBER()) + '|' + CONVERT(varchar(12),ERROR_SEVERITY()) + '|' + CONVERT(varchar(12),ERROR_STATE()) + '|' + CONVERT(varchar(12),ERROR_LINE()) + '|' + CONVERT(varchar(max),CONVERT(varbinary(max),LEFT(ERROR_MESSAGE(),2000)),2);\nEND CATCH;`;
 const p=spawn(process.env.SQLCMD_PATH||'sqlcmd',['-S',process.env.SQL_SERVER||'.','-d',database,'-E','-C','-I','-b','-l','5','-f','65001','-y','8000','-w','65535','-h','-1','-Q',command],{windowsHide:true});
 const out=[],err=[],timer=setTimeout(()=>{p.kill();reject(Error('SQL Server quá thời gian chờ.'));},20000);
 p.stdout.on('data',v=>out.push(v));p.stderr.on('data',v=>err.push(v));p.on('error',e=>{clearTimeout(timer);reject(e);});
 p.on('close',code=>{
  clearTimeout(timer);
  const text=Buffer.concat(out).toString('utf8').replace(/^\uFEFF/,'').trim();
  const marker=text.split(/\r?\n/).find(line=>line.startsWith('AURORA_SQL_ERROR_V1|'));
  if(marker){
   const [,number,severity,state,line,hex]=marker.split('|');
   const message=Buffer.from(hex||'','hex').toString('utf16le');
   reject(Error(`Msg ${number}, Level ${severity}, State ${state}, Server ${process.env.SQL_SERVER||'.'}, Line ${line}\r\n${message}`));
  }else if(code)reject(Error(Buffer.concat(err).toString('utf8').trim()||text));
  else resolve(text);
 });
});}
// JSON truyền qua hex UTF-16 để không mất dấu tiếng Việt trên Windows console.
export async function jsonQuery(sql){
 const raw=(await query(`;WITH Payload AS (SELECT CONVERT(varchar(max),CONVERT(varbinary(max),(${sql})),2) AS Hex), Chunks AS (SELECT 1 AS StartAt UNION ALL SELECT c.StartAt+4000 FROM Chunks c CROSS JOIN Payload p WHERE c.StartAt+4000<=LEN(p.Hex)) SELECT SUBSTRING(p.Hex,c.StartAt,4000) FROM Payload p CROSS JOIN Chunks c ORDER BY c.StartAt OPTION(MAXRECURSION 0);`)).replace(/\s/g,'');
 return JSON.parse(Buffer.from(raw,'hex').toString('utf16le')||'[]');
}
