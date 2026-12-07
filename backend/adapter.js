const DEFAULT_SPREADSHEET_ID='1tZVkuaM1KPSRP3qqt1Wu1dF2Lcm3D1qubH5uq4sSpvY';
var requestBook_,requestTabs_,rowPositions_={};
function book_(){return requestBook_||(requestBook_=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID')||DEFAULT_SPREADSHEET_ID))}
function tab_(name){const tabs=requestTabs_||(requestTabs_=book_().getSheets()),s=tabs.find(s=>s.getName().trim().toLowerCase()===name.toLowerCase());if(!s)throw Error('Jalankan setup: tab '+name+' belum ada');return s}
function header_(s){return s.getRange(1,1,1,s.getLastColumn()).getValues()[0].map(v=>String(v).trim())}
function record_(h,r){return Object.fromEntries(h.map((k,i)=>[k,r[i] instanceof Date?(['tanggal','mulai','selesai','jatuh_tempo','tanggal_masuk'].includes(k)?Utilities.formatDate(r[i],'Asia/Jakarta','yyyy-MM-dd'):r[i].toISOString()):r[i]]))}
function read_(name){const s=tab_(name),v=s.getDataRange().getValues(),h=v.shift().map(x=>String(x).trim()),key=POS.KEYS[name]||'id';rowPositions_[name]={};return v.map((r,i)=>{if(!r.some(v=>v!==''))return null;const o=record_(h,r);rowPositions_[name][String(o[key])]=i+2;return o}).filter(Boolean)}
// Scan just the index column; fetch complete rows only for matching ranges.
function matching_(name,column,predicate){const s=tab_(name),h=header_(s),n=s.getLastRow()-1;if(n<1)return [];const col=h.indexOf(column);if(col<0)throw Error('Kolom '+column+' tidak ada');const index=s.getRange(2,col+1,n,1).getValues(),out=[];let start=-1;
 for(let i=0;i<=n;i++){const match=i<n&&predicate(index[i][0] instanceof Date?Utilities.formatDate(index[i][0],'Asia/Jakarta','yyyy-MM-dd'):index[i][0]);if(match&&start<0)start=i;if(!match&&start>=0){s.getRange(start+2,1,i-start,h.length).getValues().forEach(r=>{if(r.some(v=>v!==''))out.push(record_(h,r))});start=-1}}return out}
function safe_(v){return typeof v==='string'&&/^[=+@\t\r]/.test(v)?"'"+v:v}
function write_(name,rows){const s=tab_(name),h=header_(s),old=s.getLastRow(),values=rows.map(r=>h.map(k=>safe_(r[k]??'')));if(values.length)s.getRange(2,1,values.length,h.length).setValues(values);if(old>values.length+1)s.getRange(values.length+2,1,old-values.length-1,h.length).clearContent()}
function load_(names){const db=POS.empty();(names||Object.keys(POS.SCHEMA)).forEach(n=>db[n]=read_(n));return POS.normalize(db)}
// Preserve row positions (including blank/deleted rows); batch consecutive updates and appends.
function patchRows_(name,before,after,undo){const s=tab_(name),h=header_(s),key=POS.KEYS[name]||'id',positions=rowPositions_[name]||{},old=new Map(before.map(r=>[String(r[key]),r])),next=new Map(after.map(r=>[String(r[key]),r])),edits=[];let append=s.getLastRow()+1;
 after.forEach(r=>{const id=String(r[key]);if(JSON.stringify(old.get(id))!==JSON.stringify(r))edits.push({row:positions[id]||append++,values:h.map(k=>safe_(r[k]??''))})});
 before.forEach(r=>{const id=String(r[key]);if(!next.has(id)&&positions[id])edits.push({row:positions[id],values:h.map(()=> '')})});edits.sort((a,b)=>a.row-b.row);
 for(let i=0;i<edits.length;){let j=i+1;while(j<edits.length&&edits[j].row===edits[j-1].row+1)j++;const range=s.getRange(edits[i].row,1,j-i,h.length);undo.push({range,values:range.getValues()});range.setValues(edits.slice(i,j).map(e=>e.values));i=j}}
function needed_(q){const base=['Users'],map={quote:['products','bahan','resep','pelanggan','harga_khusus','promo','settings'],checkout:['outlets','products','bahan','resep','pelanggan','harga_khusus','promo','settings','meja','shifts','transaksi','detail_transaksi','hutang','kas','poin'],shift:['outlets','shifts','kas'],cash:['shifts','kas'],purchase:['bahan','pembelian','hutang','shifts','kas'],debt:['hutang'],debtPay:['hutang','pembayaran_hutang','shifts','kas','transaksi'],opname:['bahan','stock_opname'],loyalty:['pelanggan','poin'],saveUser:['outlets','shifts'],access:[],setting:['settings']};
 if(q.action==='save')return [...new Set(base.concat([q.table,'audit'],({products:['kategori'],resep:['products','bahan'],harga_khusus:['products','pelanggan'],kategori:['products'],promo:['products']})[q.table]||[]))].filter(n=>POS.SCHEMA[n]);
 // Deletion must inspect historical references across tables before allowing removal.
 if(q.action==='delete')return Object.keys(POS.SCHEMA);
 if(!map[q.action])throw Error('Aksi tidak dikenal');return [...new Set(base.concat(map[q.action],q.action==='quote'?[]:['audit','requests']))]}
function visibleTables_(u){const probe=POS.empty();Object.keys(probe).forEach(t=>probe[t]=[{id:'probe',txId:'probe',outletId:u.outletId,userId:u.id,nama_karyawan:u.name}]);const v=POS.view(probe,u);return Object.keys(v.db).filter(t=>v.db[t].length&&t!=='Users')}
function window_(db,q,u,details=true){const day=context_().today,from=q.from||day,to=q.to||day;if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||from>to)throw Error('Rentang tanggal tidak valid');db.transaksi=matching_('transaksi','tanggal',d=>String(d)>=from&&String(d)<=to);const ids=new Set(db.transaksi.map(t=>t.txId));if(details)db.detail_transaksi=matching_('detail_transaksi','txId',id=>ids.has(id));return {from,to}}
function initial_(u,users){const db=load_(visibleTables_(u).filter(n=>!['transaksi','detail_transaksi'].includes(n)));db.Users=users;if(visibleTables_(u).includes('transaksi'))window_(db,{},u);return POS.view(db,u)}
function hash_(password){return hashSalt_(password,Utilities.getUuid())}
function hashSalt_(p,s){return 'sha256$'+s+'$'+Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s+':'+p,Utilities.Charset.UTF_8))}
function nextInvoice_(){const sheet=tab_('transaksi'),h=header_(sheet),n=sheet.getLastRow()-1;let next=1;if(n>0)sheet.getRange(2,h.indexOf('invoice')+1,n,1).getValues().forEach(r=>{const m=String(r[0]).match(/^T([0-9]+)$/);if(m)next=Math.max(next,Number(m[1])+1)});return 'T'+String(next).padStart(4,'0')}
function context_(){const now=new Date();return {id:()=>Utilities.getUuid(),hash:hash_,now:now.toISOString(),today:Utilities.formatDate(now,'Asia/Jakarta','yyyy-MM-dd')}}
function setup(){
 const lock=LockService.getScriptLock();lock.waitLock(25000);
 try{const b=book_();Object.entries(POS.SCHEMA).forEach(([name,fields])=>{
 let s=b.getSheets().find(s=>s.getName().trim().toLowerCase()===name.toLowerCase());if(!s)s=b.insertSheet(name);
 if(!s.getLastRow())s.appendRow(fields);let h=header_(s);
 if(name==='transaksi'&&h.includes('status, shift_id')){if(s.getLastRow()>1)throw Error('Pisahkan kolom status dan shift_id dahulu.');s.getRange(1,h.indexOf('status, shift_id')+1).setValue('status');h=header_(s)}
 if(name==='meja'&&h.includes('status (Kosong / Terisi)')){s.getRange(1,h.indexOf('status (Kosong / Terisi)')+1).setValue('status');h=header_(s)}
 const missing=fields.filter(k=>!h.includes(k));if(missing.length)s.getRange(1,h.length+1,1,missing.length).setValues([missing]);s.setFrozenRows(1);
 });
 const db=load_();if(!db.outlets.length)db.outlets.push({id:'TKM',nama:'Warung TKM',alamat:'',Kontak:'',Status:'Aktif'});
 db.Users.forEach(u=>{if(u.password&&!String(u.password).startsWith('sha256$'))u.password=hash_(String(u.password));if(!u.status)u.status='Aktif';if(!u.authVersion)u.authVersion=Utilities.getUuid()});
 db.products.forEach(p=>{if(!db.kategori.some(k=>k.nama===p.kategori&&k.outletId===p.outletId))db.kategori.push({id:Utilities.getUuid(),nama:p.kategori||'Lainnya',status:'Aktif',outletId:p.outletId})});
 ['Users','outlets','kategori'].forEach(n=>write_(n,db[n]));SpreadsheetApp.flush();
 }finally{lock.releaseLock()}
}
function migratePasswords(){const users=read_('Users');users.forEach(u=>{if(u.password&&!String(u.password).startsWith('sha256$'))u.password=hash_(String(u.password))});write_('Users',users)}
function response_(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)}
function doGet(){return response_({ok:true,data:{name:'Kasirrr API',version:'2.1.0'}})}
function login_(q){
 const cache=CacheService.getScriptCache(),key='attempt:'+String(q.id).slice(0,80),attempt=Number(cache.get(key)||0);if(attempt>=8)throw Error('Terlalu banyak percobaan. Tunggu 15 menit.');
 const users=read_('Users'),u=users.find(u=>String(u.id).toLowerCase()===String(q.id).trim().toLowerCase()),parts=String(u?.password||'').split('$');
 if(!u||u.status==='Nonaktif'||parts.length!==3||hashSalt_(String(q.password),parts[1])!==u.password){cache.put(key,String(attempt+1),900);throw Error('ID atau password salah / akun tidak aktif')}
 if(!POS.DEFAULTS[u.role])throw Error('Role akun tidak valid');if(!read_('outlets').some(o=>o.id===u.outletId&&o.Status==='Aktif')&&u.role!=='Admin')throw Error('Outlet sedang Tutup');
 const token=Utilities.getUuid()+Utilities.getUuid();cache.remove(key);cache.put('session:'+token,JSON.stringify({id:u.id,password:u.password,version:u.authVersion||''}),21600);return {token,...initial_(u,users)}
}
function auth_(token,users){const cache=CacheService.getScriptCache(),raw=cache.get('session:'+token),s=raw?JSON.parse(raw):null,u=s?users.find(u=>u.id===s.id):null;if(!u||u.status==='Nonaktif'||u.password!==s.password||(u.authVersion||'')!==s.version){cache.remove('session:'+token);const e=Error('Sesi berakhir / akun berubah. Silakan login lagi.');e.code='AUTH';throw e}if(!POS.DEFAULTS[u.role])throw Error('Role tidak valid');return u}
function doPost(e){
 requestBook_=requestTabs_=null;rowPositions_={};let lock;try{
 const q=JSON.parse(e.postData.contents);if(q.action==='login')return response_({ok:true,data:login_(q)});
 const readOnly=['data','history','report','quote','logout'].includes(q.action);
 if(!readOnly){lock=LockService.getScriptLock();lock.waitLock(25000)}
 const users=read_('Users'),u=auth_(q.token,users);
 if(q.action==='logout'){CacheService.getScriptCache().remove('session:'+q.token);return response_({ok:true,data:true})}
 if(q.action==='data')return response_({ok:true,data:initial_(u,users)});
 if(q.action==='history'){POS.allow(u,'Transaksi');const db=load_(['shifts']);db.Users=users;const range=window_(db,q,u,false),v=POS.view(db,u),offset=Number(q.offset||0),limit=50;if(!Number.isInteger(offset)||offset<0)throw Error('Halaman tidak valid');const sorted=v.db.transaksi.sort((a,b)=>String(b.timestamp).localeCompare(String(a.timestamp))||String(b.txId).localeCompare(String(a.txId))),rows=sorted.slice(offset,offset+limit),ids=new Set(rows.map(t=>t.txId));return response_({ok:true,data:{...range,rows,details:matching_('detail_transaksi','txId',id=>ids.has(id)).filter(d=>String(d.outletId||'TKM')===String(u.outletId)),shifts:v.db.shifts,next:offset+rows.length<sorted.length?offset+rows.length:null}})}
 if(q.action==='report'){POS.allow(u,'Laporan');const names=({'Transaksi':['transaksi'],'Pendapatan':['kas'],'Penjualan':['transaksi','detail_transaksi'],'Shift Kasir':['shifts'],'Laba Rugi':['transaksi','kas']})[q.type];if(!names)throw Error('Jenis laporan tidak valid');if(!/^\d{4}-\d{2}-\d{2}$/.test(q.from)||!/^\d{4}-\d{2}-\d{2}$/.test(q.to)||q.from>q.to)throw Error('Rentang tanggal tidak valid');const db=POS.empty();names.filter(n=>n!=='detail_transaksi').forEach(n=>db[n]=matching_(n,n==='shifts'?'waktu_mulai':'tanggal',d=>String(d).slice(0,10)>=q.from&&String(d).slice(0,10)<=q.to));if(names.includes('detail_transaksi')){const ids=new Set(db.transaksi.map(t=>t.txId));db.detail_transaksi=matching_('detail_transaksi','txId',id=>ids.has(id))}return response_({ok:true,data:POS.reports(db,u,q.from,q.to,q.type)})}
 const names=needed_(q),appendOnly={checkout:['detail_transaksi','kas','poin'],cash:['kas'],purchase:['pembelian','kas'],debtPay:['pembayaran_hutang','kas'],opname:['stock_opname'],loyalty:['poin']}[q.action]||[],db=load_(names.filter(n=>!['Users','audit','requests'].includes(n)&&!appendOnly.includes(n)&&!(q.action==='checkout'&&n==='transaksi')));db.Users=users;if(names.includes('requests'))db.requests=matching_('requests','id',id=>id===q.requestId);const repeated=db.requests.some(r=>r.id===q.requestId);
 const before=POS.clone(db),clean={...q},context=context_();delete clean.token;if(q.action==='checkout'&&!repeated)context.invoice=nextInvoice_();const result=POS.execute(db,clean,u,context);
 if(q.action==='quote')return response_({ok:true,data:result});
 const changed=Object.keys(POS.SCHEMA).filter(n=>JSON.stringify(before[n])!==JSON.stringify(db[n])),undo=[];try{changed.forEach(n=>patchRows_(n,before[n],db[n],undo));SpreadsheetApp.flush()}catch(err){undo.reverse().forEach(entry=>entry.range.setValues(entry.values));SpreadsheetApp.flush();throw err}
 if(!q.delta)return response_({ok:true,data:result});
 if(repeated&&q.action==='checkout'){db.transaksi=matching_('transaksi','txId',id=>id===result.txId);db.detail_transaksi=matching_('detail_transaksi','txId',id=>id===result.txId)}
 const live=db.Users.find(x=>x.id===u.id)||u,oldView=POS.view(before,u).db,newView=POS.view(db,live).db,patch={};Object.keys(newView).forEach(n=>{const key=POS.KEYS[n]||'id',old=new Map(oldView[n].map(r=>[String(r[key]),r])),next=new Map(newView[n].map(r=>[String(r[key]),r]));const upsert=newView[n].filter(r=>JSON.stringify(old.get(String(r[key])))!==JSON.stringify(r)),remove=oldView[n].filter(r=>!next.has(String(r[key]))).map(r=>r[key]);if(upsert.length||remove.length)patch[n]={upsert,remove}});
 if(repeated)Object.keys(newView).filter(n=>!['transaksi','detail_transaksi','kas','poin','pembelian','stock_opname','pembayaran_hutang'].includes(n)).forEach(n=>{if(names.includes(n))patch[n]={upsert:newView[n],remove:[]}});
 if(repeated){const table={checkout:'transaksi',cash:'kas',purchase:'pembelian',debtPay:'pembayaran_hutang',opname:'stock_opname',loyalty:'poin'}[q.action];if(table&&newView[table]){const key=POS.KEYS[table]||'id',row=newView[table].find(r=>r[key]===result[key])||result;patch[table]={upsert:[row],remove:[]}}}
 return response_({ok:true,data:{result,patch,user:POS.publicUser(live)}});
 }catch(err){return response_({ok:false,error:err.message,code:err.code||'ERROR'})}finally{if(lock&&lock.hasLock())lock.releaseLock()}
}

