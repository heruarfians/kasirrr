/* Kasirrr business rules. Shared by Apps Script and browser demo. No credentials here. */
var POS = (function(){
'use strict';
const MENUS=['Kasir','Meja','Transaksi','Produk','Bahan','Resep','Pelanggan','Shift','Inventori','Karyawan','Hutang','Kas','Pembelian','Promo','Harga khusus','Loyalti','Laporan','Outlet','Pengguna','Pengaturan'];
const DEFAULTS={Admin:MENUS,Manager:MENUS.filter(m=>!['Pengguna','Outlet','Pengaturan'].includes(m)),Kasir:['Kasir','Meja','Transaksi','Pelanggan','Shift']};
const SCHEMA={
 Users:['id','email','name','role','outletId','password','menus','status','authVersion'],
 outlets:['id','nama','alamat','Kontak','Status'],
 products:['id','sku','nama','kategori','harga','stok','unit','status','outletId','hpp'],
 bahan:['id','nama','stok','satuan','min_stock','biaya_per_satuan','outletId'],
 resep:['resep_id','produk_id','bahan_id','jumlah_pakai','min_stock','outletId'],
 meja:['id','nomor_meja','Kapasitas','status','outletId'],
 pelanggan:['id','nama','whatsApp','points','Catatan','outletId'],
 transaksi:['timestamp','txId','invoice','tanggal','pelanggan_id','meja_id','subtotal','diskon','total','metode_bayar','status','shift_id','bayar','kembalian','outletId','userId','hpp','promo_id','points_used','point_discount','cash_received'],
 detail_transaksi:['id','txId','productId','nama produk','qty','harga','subtotal','hpp','outletId'],
 shifts:['shift_id','nama_karyawan','waktu_mulai','waktu_selesai','modal_awal','kas_akhir','status','userId','outletId','kas_sistem','selisih'],
 stock_opname:['opname_id','tanggal','bahan_id','stok_sistem','stok_fisik','selisih','catatan','outletId','userId'],
 kategori:['id','nama','status','outletId'],
 karyawan:['id','nama','jabatan','telepon','tanggal_masuk','gaji_pokok','status','outletId'],
 hutang:['id','tanggal','jenis','pihak','pelanggan_id','txId','total','terbayar','sisa','jatuh_tempo','status','catatan','outletId'],
 pembayaran_hutang:['id','hutang_id','tanggal','jumlah','metode','userId','outletId'],
 kas:['id','tanggal','jenis','kategori','jumlah','metode','catatan','shift_id','userId','outletId','ref'],
 pembelian:['id','tanggal','supplier','bahan_id','qty','harga_satuan','total','metode','outletId','userId'],
 promo:['id','nama','jenis','nilai','min_belanja','mulai','selesai','produk_ids','status','outletId'],
 harga_khusus:['id','pelanggan_id','productId','harga','outletId'],
 poin:['id','tanggal','pelanggan_id','txId','perubahan','catatan','outletId'],
 settings:['id','value','outletId'],requests:['id','userId','action','payload','result','outletId'],
 audit:['id','timestamp','userId','action','target','outletId']
};
const TABLE_MENU={products:'Produk',bahan:'Bahan',resep:'Resep',meja:'Meja',pelanggan:'Pelanggan',shifts:'Shift',stock_opname:'Inventori',kategori:'Pengaturan',karyawan:'Karyawan',hutang:'Hutang',kas:'Kas',pembelian:'Pembelian',promo:'Promo',harga_khusus:'Harga khusus',poin:'Loyalti',outlets:'Outlet',Users:'Pengguna',settings:'Pengaturan'};
const KEYS={resep:'resep_id',transaksi:'txId',shifts:'shift_id',stock_opname:'opname_id'};
const NUM=['harga','stok','min_stock','biaya_per_satuan','jumlah_pakai','points','Kapasitas','hpp','gaji_pokok','nilai','min_belanja'];
function fail(s){throw Error(s)}
function number(v,label){if(v===''||v==null||!Number.isFinite(Number(v))||Number(v)<0)fail((label||'Nilai')+' harus angka ≥ 0');return Number(v)}
function bool(v){return v===true||String(v)==='true'}
function json(v,d){try{return JSON.parse(v)}catch(e){return d}}
function clone(v){return JSON.parse(JSON.stringify(v))}
function empty(){return Object.fromEntries(Object.keys(SCHEMA).map(k=>[k,[]]))}
function normalize(db){Object.keys(SCHEMA).forEach(t=>{db[t]=db[t]||[];db[t].forEach(r=>{if(SCHEMA[t].includes('outletId')&&!r.outletId)r.outletId='TKM'})});return db}
function key(t){return KEYS[t]||'id'}
function outlet(r,u){return String(r.outletId||'TKM')===String(u.outletId)}
function own(db,t,id,u){const r=db[t].find(r=>String(r[key(t)])===String(id)&&outlet(r,u));if(!r)fail('Data '+t+' tidak ditemukan di outlet ini');return r}
function menus(u){if(u.role==='Admin')return MENUS.slice();return u.menus?json(u.menus,[]).filter(m=>MENUS.includes(m)&&!['Pengguna','Pengaturan','Outlet'].includes(m)):DEFAULTS[u.role]||[]}
function allow(u,m){if(!menus(u).includes(m))fail('Tidak punya hak akses menu '+m)}
function admin(u){if(u.role!=='Admin')fail('Hanya Admin yang diizinkan')}
function publicUser(u){const {password,authVersion,...r}=u;return {...r,access:menus(u)}}
function setting(db,id,u,fallback){const s=db.settings.find(s=>s.id===id&&outlet(s,u));return s?json(s.value,fallback):fallback}
function setSetting(db,id,value,u){const i=db.settings.findIndex(s=>s.id===id&&outlet(s,u)),r={id,value:JSON.stringify(value),outletId:u.outletId};if(i<0)db.settings.push(r);else db.settings[i]=r}
function put(db,t,r){const i=db[t].findIndex(x=>String(x[key(t)])===String(r[key(t)]));if(i<0)db[t].push(r);else db[t][i]={...db[t][i],...r};return r}
function shortId(db,t,prefix){let n=1;db[t].forEach(r=>{const m=String(t==='transaksi'?r.invoice:r[key(t)]).match(new RegExp('^'+prefix+'([0-9]+)$'));if(m)n=Math.max(n,Number(m[1])+1)});return prefix+String(n).padStart(4,'0')}
function currentShift(db,u){return db.shifts.find(s=>s.status==='Buka'&&outlet(s,u)&&(s.userId? s.userId===u.id:s.nama_karyawan===u.name))}
function pushCash(db,u,ctx,type,category,amount,method,note,ref){const r={id:ctx.id(),tanggal:ctx.today,jenis:type,kategori:category,jumlah:amount,metode:method,catatan:note,shift_id:currentShift(db,u)?.shift_id||'',userId:u.id,outletId:u.outletId,ref:ref||''};db.kas.push(r);return r}
function price(db,p,cid,u){const s=db.harga_khusus.find(s=>s.productId===p.id&&s.pelanggan_id===cid&&outlet(s,u));return s?number(s.harga,'Harga khusus'):number(p.harga,'Harga')}
function quote(db,q,u,ctx){
 if(!Array.isArray(q.items)||!q.items.length||q.items.length>100)fail('Pesanan kosong / terlalu banyak');
 const group=new Map();q.items.forEach(i=>{if(!Number.isInteger(i.qty)||i.qty<1||i.qty>9999)fail('Qty harus bilangan bulat positif');group.set(i.productId,(group.get(i.productId)||0)+i.qty)});
 const customer=q.customerId?own(db,'pelanggan',q.customerId,u):null,needs={};let hppKnown=true;
 const items=Array.from(group,([id,qty])=>{const p=own(db,'products',id,u);if(p.status==='Nonaktif'||number(p.stok,'Stok')<qty)fail('Stok tidak cukup: '+p.nama);const recipes=db.resep.filter(r=>r.produk_id===id&&outlet(r,u));let cost=0;if(recipes.length)recipes.forEach(r=>{const b=own(db,'bahan',r.bahan_id,u),n=number(r.jumlah_pakai,'Resep')*qty;needs[b.id]=(needs[b.id]||0)+n;cost+=n*number(b.biaya_per_satuan,'Biaya bahan')});else {if(p.hpp===''||p.hpp==null)hppKnown=false;cost=number(p.hpp||0,'HPP')*qty}const harga=price(db,p,customer?.id||'',u);return {productId:id,'nama produk':p.nama,qty,harga,subtotal:harga*qty,hpp:Math.round(cost)}});
 Object.entries(needs).forEach(([id,n])=>{if(number(own(db,'bahan',id,u).stok,'Stok bahan')<n)fail('Stok bahan tidak cukup: '+id)});
 const subtotal=items.reduce((s,i)=>s+i.subtotal,0),manual=number(q.discount||0,'Diskon');if(manual>0&&!menus(u).includes('Promo'))fail('Diskon manual memerlukan akses Promo');
 let promoDiscount=0;if(q.promoId){const p=own(db,'promo',q.promoId,u);if(p.status!=='Aktif'||(p.mulai&&p.mulai>ctx.today)||(p.selesai&&p.selesai<ctx.today)||subtotal<number(p.min_belanja||0))fail('Promo tidak berlaku');
 const value=number(p.nilai);if(p.jenis==='Persen'){if(value>100)fail('Persentase tidak valid');promoDiscount=Math.floor(subtotal*value/100)}else if(p.jenis==='Paket'){const required=json(p.produk_ids,[]);if(!required.length||required.some(id=>!items.some(i=>i.productId===id)))fail('Produk paket belum lengkap');promoDiscount=Math.min(value,subtotal)}else promoDiscount=value;}
 const points=number(q.points||0,'Poin');if(!Number.isInteger(points))fail('Poin harus bilangan bulat');const loyalty=setting(db,'loyalty',u,{earn:10000,redeem:100});if(points>0&&(!customer||points>number(customer.points||0)))fail('Poin pelanggan tidak cukup');const pointDiscount=points*number(loyalty.redeem||0),diskon=manual+promoDiscount+pointDiscount;if(diskon>subtotal)fail('Total diskon melebihi subtotal');
 return {items,needs,subtotal,diskon,total:subtotal-diskon,hpp:items.reduce((s,i)=>s+i.hpp,0),hppKnown,pointDiscount,points,customer,loyalty};
}
function checkout(db,q,u,ctx){
 allow(u,'Kasir');const s=currentShift(db,u);if(!s)fail('Buka shift terlebih dahulu');
 const out=db.outlets.find(o=>o.id===u.outletId);if(!out||out.Status!=='Aktif')fail('Outlet sedang Tutup');
 const a=quote(db,q,u,ctx);if(q.tableId)own(db,'meja',q.tableId,u);
 if(!['Tunai','QRIS','Transfer','Hutang'].includes(q.method))fail('Metode bayar tidak valid');
 if(q.method==='QRIS'&&!q.qrisConfirmed)fail('Periksa QRIS masuk lalu konfirmasi');
 if(q.method==='Hutang'&&!a.customer)fail('Pilih pelanggan untuk transaksi hutang');
 const cash=q.method==='Tunai'?number(q.cash,'Uang diterima'):q.method==='Hutang'?0:a.total;if(q.method==='Tunai'&&cash<a.total)fail('Uang tunai kurang');
 const id=ctx.id(),tx={timestamp:ctx.now,txId:id,invoice:ctx.invoice||shortId(db,'transaksi','T'),tanggal:ctx.today,pelanggan_id:q.customerId||'',meja_id:q.tableId||'',subtotal:a.subtotal,diskon:a.diskon,total:a.total,metode_bayar:q.method,status:q.method==='Hutang'?'Hutang':'Lunas',shift_id:s.shift_id,bayar:cash,kembalian:q.method==='Tunai'?cash-a.total:0,outletId:u.outletId,userId:u.id,hpp:a.hpp,promo_id:q.promoId||'',points_used:a.points,point_discount:a.pointDiscount,cash_received:q.method==='Hutang'?0:a.total,hpp_known:a.hppKnown};
 // Schema keeps an explicit cost-completeness flag for reporting.
 db.transaksi.push(tx);a.items.forEach(i=>{db.detail_transaksi.push({...i,id:ctx.id(),txId:id,outletId:u.outletId});own(db,'products',i.productId,u).stok-=i.qty});
 Object.entries(a.needs).forEach(([id,n])=>own(db,'bahan',id,u).stok-=n);
 if(q.method==='Hutang')db.hutang.push({id:ctx.id(),tanggal:ctx.today,jenis:'Piutang pelanggan',pihak:a.customer.nama,pelanggan_id:a.customer.id,txId:id,total:a.total,terbayar:0,sisa:a.total,jatuh_tempo:q.due||'',status:'Belum lunas',catatan:tx.invoice,outletId:u.outletId});
 else pushCash(db,u,ctx,'Masuk','Penjualan',a.total,q.method,tx.invoice,id);
 if(a.customer){const earned=q.method==='Hutang'?0:Math.floor(a.total/Math.max(1,Number(a.loyalty.earn)||10000)),change=earned-a.points;a.customer.points=number(a.customer.points||0)+change;if(change)db.poin.push({id:ctx.id(),tanggal:ctx.today,pelanggan_id:a.customer.id,txId:id,perubahan:change,catatan:'Transaksi '+tx.invoice,outletId:u.outletId})}
 return tx;
}
function saveUser(db,q,u,ctx){
 admin(u);const r=q.record||{},old=q.edit?db.Users.find(x=>x.id===r.id):null;if(q.edit&&!old)fail('Pengguna tidak ditemukan');
 const id=String(r.id||'').trim(),name=String(r.name||'').trim(),role=r.role,outletId=r.outletId,email=String(r.email||'').trim();
 if(!/^[A-Za-z0-9_-]{3,40}$/.test(id))fail('ID: 3–40 huruf, angka, - atau _');
 if(!name||name.length>80||/^[=+@\t\r]/.test(name))fail('Nama tidak valid');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail('Email tidak valid');
 if(!DEFAULTS[role])fail('Role tidak valid');if(!db.outlets.some(o=>o.id===outletId&&o.Status==='Aktif'))fail('Pilih outlet Aktif');
 if(db.Users.some(x=>x.id!==old?.id&&(x.id.toLowerCase()===id.toLowerCase()||x.name.toLowerCase()===name.toLowerCase())))fail('ID / nama sudah digunakan');
 if(!old&&db.shifts.some(s=>s.nama_karyawan===name))fail('Nama pernah dipakai di riwayat shift');
 if(old&&currentShift(db,{...old})&&(old.name!==name||old.outletId!==outletId))fail('Tutup shift sebelum mengganti nama / outlet');
 if(old?.id===u.id&&role!=='Admin')fail('Tidak dapat mengubah role Admin sendiri');
 if(old?.role==='Admin'&&role!=='Admin'&&db.Users.filter(x=>x.role==='Admin'&&x.status!=='Nonaktif').length<=1)fail('Admin terakhir dilindungi');
 const password=String(r.password||'');if((!old||password)&& (password.length<12||password.length>128))fail('Password 12–128 karakter');
 const record={...(old||{}),id,name,email,role,outletId,status:'Aktif',password:password?ctx.hash(password):old.password,authVersion:password?ctx.id():(old?.authVersion||ctx.id())};put(db,'Users',record);return publicUser(record)
}
function remove(db,t,id,u){
 const m=TABLE_MENU[t];if(!m)fail('Tabel tidak dapat dihapus');allow(u,m);
 if(['Users','outlets','kategori'].includes(t))admin(u);
 const r=t==='Users'||t==='outlets'?db[t].find(r=>r[key(t)]===id):own(db,t,id,u);if(!r)fail('Data tidak ditemukan');
 if(t==='Users'){if(r.id===u.id)fail('Tidak dapat menghapus akun sendiri');if(r.role==='Admin'&&db.Users.filter(x=>x.role==='Admin').length<=1)fail('Admin terakhir dilindungi');if(currentShift(db,r))fail('Tutup shift dahulu')}
 else if(t==='outlets'){if(db.Users.some(x=>x.outletId===id)||db.transaksi.some(x=>x.outletId===id)||db.products.some(x=>x.outletId===id)||Object.keys(SCHEMA).filter(k=>!['outlets','settings','audit','requests'].includes(k)).some(k=>db[k].some(x=>x.outletId===id)))fail('Outlet masih digunakan. Ubah status menjadi Tutup.')}
 else if(t==='pelanggan'&&(db.transaksi.some(x=>x.pelanggan_id===id)||db.hutang.some(x=>x.pelanggan_id===id)||db.harga_khusus.some(x=>x.pelanggan_id===id)))fail('Pelanggan memiliki riwayat / harga khusus, tidak dapat dihapus');
 else if(t==='products'&&(db.detail_transaksi.some(x=>x.productId===id)||db.resep.some(x=>x.produk_id===id)))fail('Produk sudah digunakan, nonaktifkan produk');
 else if(t==='bahan'&&(db.resep.some(x=>x.bahan_id===id)||db.pembelian.some(x=>x.bahan_id===id)))fail('Bahan masih digunakan');
 else if(t==='kategori'&&db.products.some(x=>x.kategori===r.nama&&outlet(x,u)))fail('Kategori masih digunakan');
 else if(!['Users','outlets','pelanggan','products','bahan','kategori','meja','resep','karyawan','promo','harga_khusus'].includes(t))fail('Catatan keuangan tidak dapat dihapus');
 db[t]=db[t].filter(x=>x!==r);if(t==='Users')db.settings=db.settings.filter(s=>s.id!=='access:'+id);return {id}
}
function save(db,q,u,ctx){
 const t=q.table;if(!['outlets','products','bahan','resep','meja','pelanggan','kategori','karyawan','promo','harga_khusus'].includes(t))fail('Tabel tidak dapat ditulis');allow(u,TABLE_MENU[t]);if(['outlets','kategori'].includes(t))admin(u);
 let r=Object.fromEntries(SCHEMA[t].filter(k=>k in (q.record||{})).map(k=>[k,q.record[k]]));
 r[key(t)]=String(r[key(t)]||ctx.id()).trim();if(['__proto__','constructor','prototype'].includes(r[key(t)])||!/^[A-Za-z0-9_-]{1,80}$/.test(r[key(t)]))fail('ID tidak valid');const old=db[t].find(x=>String(x[key(t)])===r[key(t)]);if(old&&t!=='outlets'&&!outlet(old,u))fail('ID sudah digunakan outlet lain');if(t!=='outlets')r.outletId=u.outletId;
 NUM.filter(k=>k in r).forEach(k=>r[k]=number(r[k],k));if(['products','bahan','pelanggan','kategori','karyawan','outlets'].includes(t)&&!String(r.nama||'').trim())fail('Nama wajib diisi');
 if(t==='outlets'&&!['Aktif','Tutup'].includes(r.Status))fail('Status outlet Aktif / Tutup');
 if(t==='products'){if(!db.kategori.some(k=>k.nama===r.kategori&&k.status==='Aktif'&&outlet(k,u)))fail('Pilih kategori aktif');if(r.harga==null||r.stok==null)fail('Harga dan stok wajib diisi')}
 if(t==='resep'){own(db,'products',r.produk_id,u);own(db,'bahan',r.bahan_id,u);if(!r.jumlah_pakai)fail('Jumlah pakai harus > 0')}
 if(t==='meja'&&(!['Kosong','Terisi'].includes(r.status)||!r.Kapasitas))fail('Status / kapasitas meja tidak valid');
 if(t==='pelanggan'&&old)r.points=old.points; // Points must use the audited loyalty adjustment.
 if(t==='pelanggan'&&!old)r.points=0;
 if(t==='harga_khusus'){own(db,'products',r.productId,u);own(db,'pelanggan',r.pelanggan_id,u);if(db.harga_khusus.some(x=>x.id!==r.id&&outlet(x,u)&&x.productId===r.productId&&x.pelanggan_id===r.pelanggan_id))fail('Harga khusus sudah ada; edit catatan sebelumnya')}
 if(t==='kategori'){if(db.kategori.some(k=>k.id!==r.id&&outlet(k,u)&&k.nama.toLowerCase()===String(r.nama).toLowerCase()))fail('Kategori sudah ada');if(old&&old.nama!==r.nama)db.products.filter(p=>outlet(p,u)&&p.kategori===old.nama).forEach(p=>p.kategori=r.nama)}
 if(t==='promo'){if(!['Persen','Nominal','Paket'].includes(r.jenis)||!['Aktif','Nonaktif'].includes(r.status))fail('Jenis / status promo tidak valid');if(r.jenis==='Persen'&&r.nilai>100)fail('Persen maksimal 100');if(r.mulai&&r.selesai&&r.mulai>r.selesai)fail('Tanggal promo tidak valid');if(r.jenis==='Paket'){const ids=json(r.produk_ids,[]);if(!Array.isArray(ids)||!ids.length)fail('Pilih produk paket');ids.forEach(id=>own(db,'products',id,u))}}
 if(t==='products'&&old&&r.stok!==old.stok)db.audit.push({id:ctx.id(),timestamp:ctx.now,userId:u.id,action:'Ubah stok produk',target:r.id+': '+old.stok+' → '+r.stok,outletId:u.outletId});
 return put(db,t,r);
}
function execute(db,q,u,ctx){
 normalize(db);if(!u||!DEFAULTS[u.role])fail('Role tidak valid');
 const repeatable=['checkout','shift','cash','purchase','debt','debtPay','opname','loyalty'];
 if(repeatable.includes(q.action)){if(!/^[A-Za-z0-9_-]{16,100}$/.test(q.requestId||''))fail('ID permintaan tidak valid');const saved=db.requests.find(r=>r.id===q.requestId);if(saved){if(saved.userId!==u.id||saved.action!==q.action||saved.payload!==JSON.stringify(q))fail('ID permintaan sudah dipakai untuk data berbeda');return json(saved.result,null)}}
 let result;
 switch(q.action){
 case 'save':result=save(db,q,u,ctx);break;
 case 'saveUser':result=saveUser(db,q,u,ctx);break;
 case 'delete':result=remove(db,q.table,q.id,u);break;
 case 'access':{admin(u);const target=db.Users.find(x=>x.id===q.id);if(!target)fail('Pengguna tidak ditemukan');if(target.role==='Admin')fail('Admin selalu mendapat semua menu');if(!Array.isArray(q.menus)||q.menus.some(m=>!MENUS.includes(m)||['Pengguna','Pengaturan','Outlet'].includes(m)))fail('Menu akses tidak valid');target.menus=JSON.stringify(q.menus);result=publicUser(target);break}
 case 'setting':{admin(u);if(!['loyalty','qris','printers'].includes(q.id))fail('Pengaturan tidak valid');if(q.id==='loyalty'){number(q.value.earn);number(q.value.redeem);if(q.value.earn<1)fail('Nilai perolehan poin minimal 1')}if(q.id==='qris'&&q.value.image&&!/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(q.value.image))fail('Gunakan gambar PNG / JPG / WebP');if(q.id==='qris'&&JSON.stringify(q.value).length>45000)fail('Gambar terlalu besar; maksimal sekitar 30 KB');if(q.id==='printers'&&(!Array.isArray(q.value)||q.value.some(p=>!p.nama||!['58','80','A4'].includes(p.width)||!['Kasir','Dapur','Bar'].includes(p.target))))fail('Profil printer tidak valid');setSetting(db,q.id,q.value,u);result=true;break}
 case 'quote':allow(u,'Kasir');result=quote(db,q,u,ctx);delete result.customer;delete result.needs;delete result.loyalty;break;
 case 'checkout':result=checkout(db,q,u,ctx);break;
 case 'shift':{allow(u,'Shift');const amount=number(q.amount,'Jumlah kas'),s=currentShift(db,u);if(s){const cash=db.kas.filter(k=>k.shift_id===s.shift_id&&k.metode==='Tunai').reduce((n,k)=>n+(k.jenis==='Masuk'?1:-1)*Number(k.jumlah),0);Object.assign(s,{waktu_selesai:ctx.now,status:'Tutup',kas_akhir:amount,kas_sistem:Number(s.modal_awal)+cash,selisih:amount-(Number(s.modal_awal)+cash)});result=s}else{if(!db.outlets.some(o=>o.id===u.outletId&&o.Status==='Aktif'))fail('Outlet Tutup');result={shift_id:shortId(db,'shifts','S'),nama_karyawan:u.name,userId:u.id,outletId:u.outletId,waktu_mulai:ctx.now,waktu_selesai:'',modal_awal:amount,kas_akhir:'',kas_sistem:'',selisih:'',status:'Buka'};db.shifts.push(result)}break}
 case 'cash':{allow(u,'Kas');if(!['Masuk','Keluar'].includes(q.jenis)||!['Tunai','QRIS','Transfer'].includes(q.metode))fail('Jenis kas tidak valid');if(!q.kategori||!q.catatan)fail('Kategori dan catatan wajib');if(['Penjualan','Pembelian bahan','Pembayaran hutang'].includes(q.kategori))fail('Kategori ini khusus catatan otomatis. Pilih kategori lain.');const n=number(q.jumlah);if(!n)fail('Jumlah harus > 0');result=pushCash(db,u,ctx,q.jenis,q.kategori,n,q.metode,q.catatan);break}
 case 'purchase':{allow(u,'Pembelian');const b=own(db,'bahan',q.bahan_id,u),qty=number(q.qty),harga=number(q.harga_satuan);if(!qty||!q.supplier||!['Tunai','Transfer','Hutang'].includes(q.metode))fail('Pembelian tidak valid');const total=qty*harga,newStock=Number(b.stok)+qty;b.biaya_per_satuan=newStock?(Number(b.stok)*Number(b.biaya_per_satuan||0)+total)/newStock:harga;b.stok=newStock;
 result={id:ctx.id(),tanggal:ctx.today,supplier:q.supplier,bahan_id:b.id,qty,harga_satuan:harga,total,metode:q.metode,outletId:u.outletId,userId:u.id};db.pembelian.push(result);
 if(q.metode==='Hutang')db.hutang.push({id:ctx.id(),tanggal:ctx.today,jenis:'Hutang supplier',pihak:q.supplier,pelanggan_id:'',txId:'',total,terbayar:0,sisa:total,jatuh_tempo:q.due||'',status:'Belum lunas',catatan:'Pembelian '+result.id,outletId:u.outletId});else pushCash(db,u,ctx,'Keluar','Pembelian bahan',total,q.metode,'Pembelian '+q.supplier,result.id);break}
 case 'debt':{allow(u,'Hutang');const n=number(q.total);if(!n||!q.pihak||!['Hutang supplier','Piutang pelanggan'].includes(q.jenis))fail('Hutang tidak valid');result={id:ctx.id(),tanggal:ctx.today,jenis:q.jenis,pihak:q.pihak,pelanggan_id:'',txId:'',total:n,terbayar:0,sisa:n,jatuh_tempo:q.jatuh_tempo||'',status:'Belum lunas',catatan:q.catatan||'',outletId:u.outletId};db.hutang.push(result);break}
 case 'debtPay':{allow(u,'Hutang');const d=own(db,'hutang',q.id,u),n=number(q.jumlah);if(!n||n>Number(d.sisa)||!['Tunai','Transfer','QRIS'].includes(q.metode))fail('Pembayaran melebihi sisa / tidak valid');d.terbayar=Number(d.terbayar)+n;d.sisa=Number(d.total)-d.terbayar;d.status=d.sisa===0?'Lunas':'Belum lunas';result={id:ctx.id(),hutang_id:d.id,tanggal:ctx.today,jumlah:n,metode:q.metode,userId:u.id,outletId:u.outletId};db.pembayaran_hutang.push(result);pushCash(db,u,ctx,d.jenis==='Hutang supplier'?'Keluar':'Masuk','Pembayaran hutang',n,q.metode,d.pihak,d.id);if(d.txId){const t=own(db,'transaksi',d.txId,u);t.cash_received=Number(t.cash_received||0)+n;if(d.sisa===0)t.status='Lunas'}break}
 case 'opname':{allow(u,'Inventori');const b=own(db,'bahan',q.bahan_id,u),n=number(q.stok_fisik);result={opname_id:ctx.id(),tanggal:ctx.today,bahan_id:b.id,stok_sistem:Number(b.stok),stok_fisik:n,selisih:n-Number(b.stok),catatan:q.catatan||'',outletId:u.outletId,userId:u.id};db.stock_opname.push(result);b.stok=n;break}
 case 'loyalty':{allow(u,'Loyalti');const p=own(db,'pelanggan',q.pelanggan_id,u),n=Number(q.perubahan);if(!Number.isInteger(n)||!n||Number(p.points||0)+n<0||!q.catatan)fail('Penyesuaian poin tidak valid');p.points=Number(p.points||0)+n;result={id:ctx.id(),tanggal:ctx.today,pelanggan_id:p.id,txId:'',perubahan:n,catatan:q.catatan,outletId:u.outletId};db.poin.push(result);break}
 default:fail('Aksi tidak dikenal');
 }
 if(q.action!=='quote'){db.audit.push({id:ctx.id(),timestamp:ctx.now,userId:u.id,action:q.action,target:q.id||q.table||'',outletId:u.outletId});if(repeatable.includes(q.action))db.requests.push({id:q.requestId,userId:u.id,action:q.action,payload:JSON.stringify(q),result:JSON.stringify(result),outletId:u.outletId})}
 return result;
}
SCHEMA.transaksi.push('hpp_known');
function view(db,u){normalize(db);const access=menus(u),a=m=>access.includes(m),all=a('Laporan'),r=empty(),catalog=a('Kasir');const readable={
products:a('Produk')||catalog||all||a('Promo')||a('Harga khusus')||a('Resep'),
bahan:a('Bahan')||a('Resep')||a('Inventori')||a('Pembelian')||all,
resep:a('Resep'),meja:a('Meja')||catalog,pelanggan:a('Pelanggan')||catalog||a('Loyalti')||a('Harga khusus'),kategori:a('Pengaturan')||a('Produk')||catalog,
karyawan:a('Karyawan'),promo:a('Promo')||catalog,harga_khusus:a('Harga khusus')||catalog,poin:a('Loyalti'),hutang:a('Hutang')||all,pembayaran_hutang:a('Hutang')||all,kas:a('Kas')||all,pembelian:a('Pembelian')||all,stock_opname:a('Inventori'),shifts:a('Shift')||a('Transaksi')||catalog||all,transaksi:a('Transaksi')||catalog||all,detail_transaksi:a('Transaksi')||catalog||all};
Object.entries(readable).forEach(([t,yes])=>{if(yes)r[t]=db[t].filter(x=>outlet(x,u)).map(clone)});
if(u.role==='Kasir'&&!all){r.shifts=r.shifts.filter(s=>s.userId?s.userId===u.id:s.nama_karyawan===u.name);const ids=new Set(r.shifts.map(s=>s.shift_id));r.transaksi=r.transaksi.filter(t=>t.userId?t.userId===u.id:ids.has(t.shift_id));const tx=new Set(r.transaksi.map(t=>t.txId));r.detail_transaksi=r.detail_transaksi.filter(t=>tx.has(t.txId))}
if(u.role==='Admin'){r.Users=db.Users.map(publicUser);r.outlets=clone(db.outlets);r.settings=db.settings.filter(s=>outlet(s,u)).map(clone)}else{r.outlets=db.outlets.filter(o=>o.id===u.outletId).map(clone);r.settings=db.settings.filter(s=>outlet(s,u)&&['qris','loyalty','printers'].includes(s.id)).map(clone)}
delete r.requests;delete r.audit;return {db:r,user:publicUser(u)}
}
function reports(db,u,from,to,type){allow(u,'Laporan');if(!['Transaksi','Pendapatan','Penjualan','Shift Kasir','Laba Rugi'].includes(type))fail('Jenis laporan tidak valid');if(!from||!to||from>to)fail('Rentang tanggal tidak valid');const within=x=>outlet(x,u)&&String(x.tanggal||x.waktu_mulai||'').slice(0,10)>=from&&String(x.tanggal||x.waktu_mulai||'').slice(0,10)<=to,tx=db.transaksi.filter(within),sales=tx.filter(t=>['Lunas','Hutang'].includes(t.status)),cash=db.kas.filter(within);
if(type==='Transaksi')return sales.map(t=>({invoice:t.invoice,tanggal:t.tanggal,total:t.total,metode:t.metode_bayar,status:t.status,kasir:t.userId,shift:t.shift_id}));
if(type==='Pendapatan'){const groups={};cash.filter(k=>k.jenis==='Masuk').forEach(k=>{const id=k.tanggal+'|'+k.metode;groups[id]=groups[id]||{tanggal:k.tanggal,metode:k.metode,jumlah:0};groups[id].jumlah+=Number(k.jumlah)});return Object.values(groups)}
if(type==='Penjualan'){const ids=new Set(sales.map(t=>t.txId)),g={};db.detail_transaksi.filter(d=>ids.has(d.txId)).forEach(d=>{const id=d.productId;g[id]=g[id]||{produk:d['nama produk'],qty:0,penjualan_kotor:0,hpp:0};g[id].qty+=Number(d.qty);g[id].penjualan_kotor+=Number(d.subtotal);g[id].hpp+=Number(d.hpp||0)});return Object.values(g)}
if(type==='Shift Kasir')return db.shifts.filter(within).map(s=>({shift:s.shift_id,kasir:s.nama_karyawan,mulai:s.waktu_mulai,selesai:s.waktu_selesai,status:s.status,modal:s.modal_awal,kas_sistem:s.kas_sistem,kas_fisik:s.kas_akhir,selisih:s.selisih}));
const revenue=sales.reduce((n,t)=>n+Number(t.total),0),cost=sales.reduce((n,t)=>n+Number(t.hpp||0),0),expense=cash.filter(k=>k.jenis==='Keluar'&&!['Pembelian bahan','Pembayaran hutang'].includes(k.kategori)).reduce((n,k)=>n+Number(k.jumlah),0);
return [{komponen:'Penjualan bersih (termasuk piutang)',jumlah:revenue},{komponen:'HPP tercatat saat penjualan',jumlah:cost},{komponen:'Beban kas operasional tercatat',jumlah:expense},{komponen:'Laba operasional berdasarkan catatan',jumlah:revenue-cost-expense},{komponen:'Transaksi tanpa HPP lengkap',jumlah:sales.filter(t=>t.hpp_known==null||t.hpp_known===false||t.hpp_known==='false'||t.hpp_known==='').length}];
}
return {MENUS,DEFAULTS,SCHEMA,TABLE_MENU,KEYS,empty,normalize,menus,allow,publicUser,setting,execute,quote,view,reports,clone,currentShift,number};
})();
if(typeof module!=='undefined')module.exports=POS;


