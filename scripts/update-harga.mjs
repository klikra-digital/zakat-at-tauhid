// Memperbarui harga emas ANTAM LM 1 gram dari situs resmi Logam Mulia.
// Jika sumber resmi tidak bisa dibaca, workflow gagal dan harga lama tetap dipakai.
// Jalankan: node scripts/update-harga.mjs (Node 18+, tanpa dependensi)
// Opsi: ANTAM_URL=... untuk mengganti alamat halaman sumber.
// Harga beras tidak disentuh (ubah manual di harga.json bila perlu).
// Trigger workflow otomatis saat parser sumber resmi diperbarui.
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const FILE=new URL('../harga.json',import.meta.url);
const URL_ANTAM=process.env.ANTAM_URL||'https://www.logammulia.com/id/harga-emas-hari-ini';
const UA={'user-agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36','accept-language':'id-ID,id;q=0.9,en;q=0.8'};
const get=async(u,t=25000)=>{const r=await fetch(u,{headers:UA,signal:AbortSignal.timeout(t)});if(!r.ok)throw new Error('Sumber resmi HTTP '+r.status);return r};

const clean=s=>s.replace(/<script[\\s\\S]*?<\\/script>|<style[\\s\\S]*?<\\/style>/gi,' ')
 .replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/gi,' ')
 .replace(/&amp;/g,'&').replace(/\\s+/g,' ').trim();

const parsePrice=s=>{
 const m=s.match(/(?:Rp\\s*)?(\\d{1,3}(?:[.,]\\d{3}){1,2})(?!\\d)/);
 if(!m)return null;
 const n=Number(m[1].replace(/[.,]/g,''));
 return n>=500000&&n<=20000000?n:null;
};

export function parseAntam(html){
 // Utamakan baris tabel yang memuat pecahan reguler 1 gram, bukan Gift Series.
 const rows=[...html.matchAll(/<tr\\b[^>]*>([\\s\\S]*?)<\\/tr>/gi)].map(x=>clean(x[1]));
 for(const row of rows){
   if(/\\b1\\s*(?:gr|gram)\\b/i.test(row)&&!/gift series|batik|liontin/i.test(row)){
     const price=parsePrice(row);
     if(price)return price; // kolom pertama setelah berat adalah Harga Dasar
   }
 }
 // Fallback untuk perubahan markup: cari label 1 gr lalu harga pertama di dekatnya.
 const text=clean(html);
 const re=/(?:^|\\s)1(?:[.,]0+)?\\s*(?:gr|gram)\\b/gi;
 let m;
 while((m=re.exec(text))){
   const tail=text.slice(re.lastIndex,re.lastIndex+240);
   if(/gift series|batik|liontin/i.test(tail.slice(0,80)))continue;
   const price=parsePrice(tail);
   if(price)return price;
 }
 throw new Error('Harga Antam 1 gram tidak ditemukan pada halaman resmi');
}

const antam=async()=>{
 const html=await (await get(URL_ANTAM)).text();
 const value=parseAntam(html);
 return {value,source:'ANTAM Logam Mulia — harga dasar emas batangan reguler 1 gram (Indonesia)'};
};

if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const res=await antam(); // Tidak ada fallback spot agar label dan nilai tidak menyesatkan.
 const old=JSON.parse(await readFile(FILE,'utf8'));
 // Pagar pengaman lonjakan >25% dibanding data terakhir.
 if(old.harga_emas&&Math.abs(res.value/old.harga_emas-1)>0.25){
   throw new Error('Perubahan harga >25% ditolak untuk pemeriksaan: '+old.harga_emas+' -> '+res.value);
 }
 const now=new Date();
 const out={...old,harga_emas:res.value,tanggal:now.toISOString().slice(0,10),sumber:res.source,updated_at:now.toISOString()};
 await writeFile(FILE,JSON.stringify(out,null,1)+'\\n');
 console.log('Sumber:',res.source,'\\nHarga dasar ANTAM 1 gram (IDR):',res.value);
}
