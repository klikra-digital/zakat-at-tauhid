// Memperbarui harga.json: harga emas per gram (IDR).
// Urutan sumber: (1) Antam / Logam Mulia  (2) cadangan: harga spot XAU/USD x kurs USD/IDR.
// Jalankan: node scripts/update-harga.mjs   (Node 18+, tanpa dependensi)
// Opsi: HARGA_SUMBER=antam|spot  (paksa satu sumber), ANTAM_URL=... (ganti alamat halaman Antam)
// Harga beras tidak disentuh (ubah manual di harga.json bila perlu).
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const FILE=new URL('../harga.json',import.meta.url);
const OZ=31.1034768;
const UA={'user-agent':'Mozilla/5.0 (compatible; zakat-at-tauhid-updater)','accept-language':'id-ID,id;q=0.9'};
const get=async(u,t=20000)=>{const r=await fetch(u,{headers:UA,signal:AbortSignal.timeout(t)});if(!r.ok)throw new Error(u+' HTTP '+r.status);return r};
const j=async u=>(await get(u)).json();

// Ambil harga emas batangan 1 gram dari teks/HTML halaman "Harga Emas Hari Ini" Logam Mulia.
export function parseAntam(html){
 const t=html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ');
 // baris "1 gr" lalu angka rupiah pertama (harga dasar/jual per gram)
 const m=t.match(/(?:^|[^\d.,])1(?:[.,]0+)?\s*(?:gr|gram)\b[^\d]{0,40}((?:\d{1,3}[.,]){1,2}\d{3})/i);
 if(!m)throw new Error('baris 1 gram tidak ditemukan');
 const v=+m[1].replace(/[.,]/g,'');
 if(v<500000||v>20000000)throw new Error('angka tidak masuk akal: '+v);
 return v}

const antam=async()=>({v:parseAntam(await (await get(process.env.ANTAM_URL||'https://www.logammulia.com/id/harga-emas-hari-ini')).text()),name:'Antam (logammulia.com), emas batangan 1 gram'});
const spot=async()=>{
 let usd;try{usd=(await j('https://api.gold-api.com/price/XAU')).price}catch(e){console.error('gold-api gagal:',e.message);usd=(await j('https://api.metals.live/v1/spot/gold'))?.[0]?.gold}
 let idr;try{idr=(await j('https://open.er-api.com/v6/latest/USD')).rates.IDR}catch(e){console.error('er-api gagal:',e.message);idr=(await j('https://api.frankfurter.app/latest?from=USD&to=IDR')).rates.IDR}
 if(!(usd>0&&idr>0))throw new Error('data spot/kurs tidak valid');
 return {v:Math.round(usd/OZ*idr/1000)*1000,name:'Harga spot internasional x kurs USD/IDR (cadangan, bukan harga Antam)'}};

if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const order=process.env.HARGA_SUMBER==='spot'?[spot]:process.env.HARGA_SUMBER==='antam'?[antam]:[antam,spot];
 let res,err=[];for(const f of order){try{res=await f();break}catch(e){err.push(e.message);console.error('sumber gagal:',e.message)}}
 if(!res){console.error('Semua sumber gagal');process.exit(1)}
 const old=JSON.parse(await readFile(FILE,'utf8'));
 // Pagar pengaman: tolak lonjakan >25% dari nilai sebelumnya (kemungkinan data rusak)
 if(old.harga_emas&&Math.abs(res.v/old.harga_emas-1)>0.25){console.error('Perubahan terlalu besar, dibatalkan:',old.harga_emas,'->',res.v);process.exit(1)}
 const now=new Date();
 const out={...old,harga_emas:res.v,tanggal:now.toISOString().slice(0,10),sumber:res.name,updated_at:now.toISOString()};
 await writeFile(FILE,JSON.stringify(out,null,1)+'\n');
 console.log('Sumber:',res.name,'\nHarga emas/gram:',res.v)}
