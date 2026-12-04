// Harga jual Antam Logam Mulia 1 gram dari data harian Momen Emas.
// Push menggunakan rebase agar aman dari commit deployment yang berjalan bersamaan.
// Momen Emas mengarsipkan data hasil scrape logammulia.com dan mencantumkan waktu sumber.
// Jika data hari ini tidak tersedia/tidak segar, proses gagal dan harga lama dipertahankan.
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const FILE=new URL('../harga.json',import.meta.url);
const DATA_URL='https://raw.githubusercontent.com/hafidznrg/gold-price-tracker/main/data/prices/logammulia/'+new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'}).slice(0,4)+'.csv';

async function fetchAntamPrice(){
  const response=await fetch(DATA_URL,{headers:{'Accept':'text/csv','User-Agent':'zakat-at-tauhid-price-updater/1.0'}});
  if(!response.ok)throw new Error('Sumber data Momen Emas HTTP '+response.status);
  const csv=await response.text();
  const lines=csv.trim().split(/\r?\n/);
  if(lines.length<2)throw new Error('CSV harga Antam kosong');
  const headers=lines.shift().split(',');
  const index=Object.fromEntries(headers.map((h,i)=>[h,i]));
  for(const key of ['date','brand','weight_g','sell_price','source_updated_at','origin']){
    if(index[key]===undefined)throw new Error('Kolom CSV tidak ditemukan: '+key);
  }
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const rows=lines.map(line=>line.split(',')).filter(r=>
    r[index.date]===today &&
    r[index.brand]==='antam' &&
    Number(r[index.weight_g])===1 &&
    r[index.origin]==='scrape' &&
    Number.isFinite(Number(r[index.sell_price]))
  );
  if(!rows.length)throw new Error('Harga Antam 1 gram hasil scrape untuk '+today+' belum tersedia');
  rows.sort((a,b)=>Date.parse(a[index.source_updated_at])-Date.parse(b[index.source_updated_at]));
  const latest=rows[rows.length-1];
  const value=Math.round(Number(latest[index.sell_price]));
  const sourceTimestamp=Date.parse(latest[index.source_updated_at]);
  const age=Date.now()-sourceTimestamp;
  if(!Number.isFinite(sourceTimestamp)||age < -3600000||age > 36*3600000)
    throw new Error('Waktu pembaruan sumber tidak valid/kedaluwarsa');
  if(value<500000||value>20000000)throw new Error('Harga Antam di luar rentang wajar: '+value);
  return {value,date:today,sourceUpdatedAt:latest[index.source_updated_at]};
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const res=await fetchAntamPrice();
  const old=JSON.parse(await readFile(FILE,'utf8'));
  if(old.harga_emas&&Math.abs(res.value/old.harga_emas-1)>0.25)
    throw new Error('Perubahan harga >25% ditolak untuk pemeriksaan: '+old.harga_emas+' -> '+res.value);
  const out={
    ...old,
    harga_emas:res.value,
    tanggal:res.date,
    source_updated_at:res.sourceUpdatedAt,
    sumber:'ANTAM Logam Mulia — harga dasar 1 gram; data Momen Emas (scrape logammulia.com)',
    updated_at:new Date().toISOString()
  };
  await writeFile(FILE,JSON.stringify(out,null,1)+'\n');
  console.log('ANTAM PRICE DATA VERIFIED');
  console.log('Harga dasar 1 gram (IDR):',res.value);
  console.log('Tanggal data:',res.date);
  console.log('Waktu sumber:',res.sourceUpdatedAt);
  console.log('CSV:',DATA_URL);
}
