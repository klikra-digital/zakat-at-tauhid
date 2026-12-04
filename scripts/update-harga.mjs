// Harga jual emas batangan ANTAM LM per gram dari endpoint data resmi Logam Mulia.
// Smoke test otomatis dijalankan setiap perubahan parser.
// Situs resmi memakai CSRF token; browser headless mengambil token lalu memanggil endpoint JSON resmi.
// Jika sumber resmi gagal, workflow berhenti dan harga lama tetap dipertahankan.
// Harga beras tidak disentuh.
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const puppeteer=require('puppeteer-extra');
const StealthPlugin=require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

const FILE=new URL('../harga.json',import.meta.url);
const HOME='https://www.logammulia.com/id';
const API='https://www.logammulia.com/data-base-price/gold_eai/sell';

async function fetchAntamPrice(){
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox']});
  try{
    const page=await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    await page.goto(HOME,{waitUntil:'domcontentloaded',timeout:60000});
    await page.waitForSelector('input[name="_token"]',{timeout:30000});
    const token=await page.$eval('input[name="_token"]',el=>el.value);
    if(!token)throw new Error('CSRF token kosong');

    const payload=await page.evaluate(async ({api,token})=>{
      const url=api+'?_token='+encodeURIComponent(token)+'&transition=1';
      const response=await fetch(url,{headers:{'Accept':'application/json','X-Requested-With':'XMLHttpRequest'}});
      if(!response.ok)throw new Error('Endpoint harga resmi HTTP '+response.status);
      return await response.json();
    },{api:API,token});

    if(!Array.isArray(payload)||payload.length===0)throw new Error('Respons endpoint harga resmi bukan array data');
    const rows=payload.filter(x=>Array.isArray(x)&&x.length>=2&&Number.isFinite(Number(x[0]))&&Number.isFinite(Number(x[1])));
    if(!rows.length)throw new Error('Data harga resmi kosong/tidak valid');
    rows.sort((a,b)=>Number(a[0])-Number(b[0]));
    const latest=rows[rows.length-1];
    const timestamp=Number(latest[0]);
    const value=Math.round(Number(latest[1]));
    const age=Date.now()-timestamp;
    if(value<500000||value>20000000)throw new Error('Harga resmi di luar rentang wajar: '+value);
    if(age < -86400000 || age > 7*86400000)throw new Error('Data harga resmi kedaluwarsa atau tanggal tidak valid');
    return {value,timestamp,rows:rows.length};
  } finally {
    await browser.close();
  }
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const res=await fetchAntamPrice();
  const old=JSON.parse(await readFile(FILE,'utf8'));
  if(old.harga_emas&&Math.abs(res.value/old.harga_emas-1)>0.25){
    throw new Error('Perubahan harga >25% ditolak untuk pemeriksaan: '+old.harga_emas+' -> '+res.value);
  }
  const now=new Date();
  const out={
    ...old,
    harga_emas:res.value,
    tanggal:new Date(res.timestamp).toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'}),
    sumber:'ANTAM Logam Mulia — harga jual emas batangan 1 gram (endpoint resmi)',
    updated_at:now.toISOString()
  };
  await writeFile(FILE,JSON.stringify(out,null,1)+'\\n');
  console.log('ANTAM OFFICIAL DATA VERIFIED');
  console.log('Harga jual 1 gram (IDR):',res.value);
  console.log('Timestamp data:',new Date(res.timestamp).toISOString());
  console.log('Jumlah titik data:',res.rows);
}
