const crypto = require('node:crypto');
let lastRequest=0, inFlight=false;
const origin='https://komarudingalasta.github.io';
async function admin(token){
 const p=token.split('.'); if(p.length!==3)return false;
 const h=JSON.parse(Buffer.from(p[0],'base64url')), c=JSON.parse(Buffer.from(p[1],'base64url'));
 const now=Math.floor(Date.now()/1000);
 if(h.alg!=='RS256'||typeof h.kid!=='string'||c.aud!=='pakkom-academy'||c.iss!=='https://securetoken.google.com/pakkom-academy'||!c.sub||!Number.isFinite(c.exp)||c.exp<=now||!Number.isFinite(c.iat)||c.iat>now||c.email_verified!==true||c.email!=='komarudingalasta@gmail.com'||c.firebase?.sign_in_provider!=='google.com')return false;
 const r=await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',{signal:AbortSignal.timeout(10000)});if(!r.ok)return false;
 const keys=await r.json();if(!Object.hasOwn(keys,h.kid))return false;
 return crypto.verify('RSA-SHA256',Buffer.from(p[0]+'.'+p[1]),keys[h.kid],Buffer.from(p[2],'base64url'));
}
module.exports=async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Cache-Control','no-store');
 if(req.method==='OPTIONS')return res.status(204).end();
 if(req.method!=='POST')return res.status(405).json({error:'Metode tidak diizinkan'});
 try{
 if(!await admin((req.headers.authorization||'').replace(/^Bearer /,'')).catch(()=>false))return res.status(403).json({error:'Akses administrator diperlukan'});
 const {topic,level,modules,questions=4,instructions=''}=req.body||{};
 if(typeof topic!=='string'||!topic.trim()||topic.length>200||typeof level!=='string'||level.length>80||!Number.isInteger(modules)||modules<2||modules>6||!Number.isInteger(questions)||questions<4||questions>8||typeof instructions!=='string'||instructions.length>600)return res.status(400).json({error:'Parameter tidak valid'});
 if(!process.env.GEMINI_API_KEY)return res.status(503).json({error:'Konfigurasi AI belum lengkap'});
 let model=process.env.GEMINI_MODEL||'gemini-3.8-flash';if(!/^gemini-[a-z0-9.-]+$/.test(model))return res.status(503).json({error:'Model tidak valid'});
 if(inFlight||Date.now()-lastRequest<15000)return res.status(429).json({error:'Tunggu 15 detik sebelum generate ulang.'});
 inFlight=true;lastRequest=Date.now();try{
 const generate=()=>fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY},body:JSON.stringify({contents:[{parts:[{text:'Buat rancangan kursus pendidikan bahasa Indonesia sebagai JSON dengan title, description, objectives (array string), modules (array objek title, objectives, material, workbook, questions), pretest dan posttest (array soal). Setiap array soal tepat '+questions+' soal dengan text, options (4 pilihan tanpa awalan huruf), answer (A/B/C/D). Buku kerja berupa instruksi tugas dan pengumpulan tautan HTTPS. Jangan masukkan data pribadi. Parameter: '+JSON.stringify({topic,level,modules,questions,instructions})}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:16384}}),signal:AbortSignal.timeout(45000)});
 let r=await generate();if(r.status===404&&!process.env.GEMINI_MODEL){const list=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',{headers:{'x-goog-api-key':process.env.GEMINI_API_KEY},signal:AbortSignal.timeout(10000)});if(list.ok){const models=(await list.json()).models||[];const available=models.map(m=>({name:m.name?.replace(/^models\//,''),methods:m.supportedGenerationMethods||[]})).filter(m=>m.methods.includes('generateContent')&&/^gemini-[0-9.]+-flash(?:-lite)?$/.test(m.name));available.sort((a,b)=>Number(b.name.match(/[0-9.]+/)[0])-Number(a.name.match(/[0-9.]+/)[0])||Number(b.name.endsWith('-lite'))-Number(a.name.endsWith('-lite')));if(available.length)return res.status(502).json({error:'Model lama tidak tersedia. Pilih model dengan kuota gratis di AI Studio sebelum konfigurasi.',availableModels:available.map(m=>m.name)});}}if(r.status===429)return res.status(429).json({error:'Kuota AI tercapai. Coba lagi nanti.'});
 if(!r.ok){const j=await r.json().catch(()=>({}));const code=String(j.error?.status||'UNKNOWN').replace(/[^A-Z_]/g,'').slice(0,60);console.warn('Gemini upstream',r.status,code,model);return res.status(502).json({error:'Layanan AI tidak tersedia',upstreamStatus:r.status,upstreamCode:code,model});}
 const j=await r.json(),out=JSON.parse(j.candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text||'').join('')||'');
 if(typeof out.title!=='string'||typeof out.description!=='string'||!Array.isArray(out.objectives)||!Array.isArray(out.modules)||out.modules.length!==modules||!out.modules.every(m=>typeof m.title==='string'&&typeof m.material==='string'&&typeof m.workbook==='string'))return res.status(502).json({error:'Struktur AI tidak valid'});
 const validQuestions=q=>Array.isArray(q)&&q.length===questions&&q.every(x=>typeof x.text==='string'&&x.text.trim()&&Array.isArray(x.options)&&x.options.length===4&&x.options.every(o=>typeof o==='string'&&o.trim())&&['A','B','C','D'].includes(x.answer)); if(!validQuestions(out.pretest)||!validQuestions(out.posttest)||!out.modules.every(m=>validQuestions(m.questions)))return res.status(502).json({error:'Evaluasi AI tidak lengkap'}); return res.status(200).json({draft:out});
 }finally{inFlight=false;}
 }catch{return res.status(502).json({error:'Permintaan AI gagal atau konfigurasi belum siap'});}
};