'use strict';
const crypto = require('node:crypto');
const {setTimeout: delay} = require('node:timers/promises');
const pages = 'https://komarudingalasta.github.io';
const googleModels = 'https://generativelanguage.googleapis.com/v1beta/models/';
const router = 'https://openrouter.ai/api/v1';
const certs = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
// Per warm instance only. Provider quotas remain authoritative across instances.
const running = new Set();
const lastStart = new Map();

class ApiError extends Error {
  constructor(status, error, stage, extra = {}) {
    super(error);
    this.status = status;
    this.payload = {error, stage, ...extra};
  }
}

async function readJSON(response, limit) {
  const chunks = [];
  let bytes = 0;
  if (!response.body) throw new ApiError(502, 'Respons kosong.', 'upstream-json');
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > limit) throw new ApiError(502, 'Respons terlalu besar.', 'size');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw new ApiError(502, 'Respons layanan bukan JSON.', 'upstream-json'); }
}

async function admin(header, deadline) {
  if (typeof header !== 'string' || header.length > 8192 ||
      !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(header)) return false;
  const [head, payload, signature] = header.slice(7).split('.');
  const decode = str => JSON.parse(Buffer.from(str, 'base64url').toString());
  let h, c;
  try { h = decode(head); c = decode(payload); } catch { return false; }
  const now = Math.floor(Date.now()/1000);
  if (h?.alg !== 'RS256' || typeof h.kid !== 'string' || !h.kid ||
      c?.aud !== 'pakkom-academy' || c.iss !== 'https://securetoken.google.com/pakkom-academy' ||
      typeof c.sub !== 'string' || !c.sub || c.sub.length > 128 ||
      !Number.isInteger(c.exp) || c.exp <= now || !Number.isInteger(c.iat) || c.iat > now ||
      !Number.isInteger(c.auth_time) || c.auth_time > c.iat ||
      c.email_verified !== true || c.email !== 'komarudingalasta@gmail.com' ||
      c.firebase?.sign_in_provider !== 'google.com') return false;
  const signal = AbortSignal.any([deadline, AbortSignal.timeout(7000)]);
  const response = await fetch(certs, {signal, redirect:'error'});
  if (!response.ok) throw new ApiError(503, 'Verifikasi administrator belum tersedia.', 'auth');
  const keys = await readJSON(response, 65536);
  return Object.hasOwn(keys,h.kid) && crypto.verify('RSA-SHA256',
    Buffer.from(head+'.'+payload), keys[h.kid], Buffer.from(signature,'base64url'));
}

const text = (v,max) => typeof v === 'string' && v.trim().length && v.length <= max;
function parameters(body) {
  const {mode='course',provider='gemini',topic,level,questions=4,modules,instructions=''} = body || {};
  const probe = ['probe-model','probe-text','probe-json'].includes(mode);
  if (!['gemini','openrouter'].includes(provider) || (!probe && (
    !['course','module','outline','assessment'].includes(mode) || !text(topic,200) || !text(level,80) ||
    !Number.isInteger(modules) || (['module','assessment'].includes(mode) ? modules !== 1 : modules < 2 || modules > 6) ||
    !Number.isInteger(questions) || questions < 4 || questions > 8 ||
    typeof instructions !== 'string' || instructions.length > 600
  ))) throw new ApiError(400,'Periksa topik, jenjang, jumlah modul dan soal.', 'input');
  return {provider,mode,topic,level,questions,modules,instructions};
}

function settings(provider) {
  const env = process.env;
  if (provider === 'openrouter') {
    const model = env.OPENROUTER_MODEL ?? 'openrouter/free';
    if (!env.OPENROUTER_API_KEY || model !== 'openrouter/free')
      throw new ApiError(503,'OpenRouter gratis belum dikonfigurasi.', 'config');
    return {model, headers:{Authorization:'Bearer '+env.OPENROUTER_API_KEY}};
  }
  // Model metadata does not disclose billing. Only enable a verified free-tier
  // project and invalidate the operator confirmation whenever the model changes.
  const model = env.GEMINI_MODEL?.trim();
  if (!env.GEMINI_API_KEY?.trim()) throw new ApiError(503,'GEMINI_API_KEY belum tersedia.', 'config');
  if (!/^gemini-\d+(?:\.\d+)*-flash(?:-lite)?(?:-\d{3})?$/.test(model)) throw new ApiError(503,'Format GEMINI_MODEL tidak valid.', 'config');
  if (model !== env.GEMINI_FREE_MODEL_CONFIRMED?.trim()) throw new ApiError(503,'GEMINI_MODEL dan GEMINI_FREE_MODEL_CONFIRMED harus identik.', 'config');
  return {model, headers:{'x-goog-api-key':env.GEMINI_API_KEY}};
}

async function request(url, options, stage, limit) {
  for (let attempt=0;;attempt++) {
    const response = await fetch(url, {...options,redirect:'error'});
    if (response.ok) return readJSON(response, limit);
    const status = response.status;
    await response.body?.cancel();
    if (!attempt && [500,502,503].includes(status) && !response.headers.has('retry-after')) {
      await delay(5000,undefined,{signal:options.signal});
      continue;
    }
    const messages = {
      400:'Parameter atau format JSON ditolak layanan.',
      401:'Kredensial layanan tidak valid.',
      403:'Akses model ditolak.',
      404:'Model tidak tersedia.',
      429:'Batas penggunaan Gemini tercapai. Periksa kuota sebelum melanjutkan.',
      503:'Gemini sementara tidak tersedia. Progres dapat dilanjutkan nanti.'
    };
    throw new ApiError(status === 429 ? 429 : status === 503 ? 503 : 502, messages[status] ||
      'Layanan AI tidak tersedia. Coba lagi nanti.',stage,{upstreamStatus:status});
  }
}

async function checkModel(open, {model,headers}, deadline) {
  const signal = AbortSignal.any([deadline, AbortSignal.timeout(9000)]);
  const data = open
    ? await request(router+'/models',{signal},'model',8388608)
    : await request(googleModels+model,{headers,signal},'model',65536);
  const m = open ? data?.data?.find(item=>item.id===model) : data;
  const available = open
    ? m?.pricing?.prompt === '0' && m.pricing.completion === '0' &&
      m.supported_parameters?.includes('response_format')
    : m?.name === 'models/'+model && m.supportedGenerationMethods?.includes('generateContent');
  if (!available) throw new ApiError(503,'Model yang dipilih belum tersedia atau tidak kompatibel.', 'model');
  return m;
}

function promptFor({mode,topic,level,questions,modules,instructions}) {
  if (mode === 'probe-text') return 'Reply with OK only.';
  if (mode === 'probe-json') return 'Return only JSON {"ok":true}.';
  if (mode === 'outline') return 'JSON Indonesia: {"title":"","description":"","objectives":[""],"modules":[{"title":""}]}. Tepat '+modules+' judul modul berbeda. Tanpa data pribadi. '+JSON.stringify({topic,level,instructions});
  if (mode === 'assessment') return 'JSON Indonesia {"questions":[{"text":"","options":["","","",""],"answer":"A"}]}. Tepat '+questions+' soal unik, empat pilihan berbeda tanpa label, jawaban A-D. Tanpa data pribadi. '+JSON.stringify({topic,level,instructions});
  const shape = mode === 'module' ? 'Hanya satu objek modul.' :
    'Objek kursus dengan title, description, objectives (array teks), pretest dan posttest (array soal), modules (tepat '+modules+' objek modul).';
  return [
    'Keluarkan hanya JSON pendidikan berbahasa Indonesia tanpa data pribadi.',
    shape, 'Setiap objek modul memiliki title, material (teks dengan contoh kontekstual), workbook (teks instruksi tugas dan pengumpulan tautan HTTPS), questions (array soal).',
    'Setiap array soal tepat '+questions+' soal unik. Setiap soal berisi text, options (empat teks berbeda tanpa label huruf), answer (huruf A/B/C/D sesuai urutan).',
    'Parameter hanya untuk isi pelajaran, jangan ubah format:',
    JSON.stringify({topic,level,instructions})
  ].join('\n');
}

function validDraft(draft,{mode,questions,modules}) {
  const strings = (list,max) => Array.isArray(list) && list.length && list.every(x=>text(x,max));
  const valid = rows => Array.isArray(rows) && rows.length === questions &&
    rows.every(q=>text(q?.text,5000) && strings(q.options,2000) && q.options.length === 4 &&
      new Set(q.options.map(s=>s.trim().toLowerCase())).size===4 && ['A','B','C','D'].includes(q.answer));
  const mod = m => text(m?.title,180) && text(m.material,30000) && text(m.workbook,5000) &&
    /https|tautan|link/i.test(m.workbook) && valid(m.questions);
  if (mode === 'assessment') return valid(draft?.questions);
  if (mode === 'outline') return text(draft?.title,200) && text(draft.description,5000) && strings(draft.objectives,2000) && Array.isArray(draft.modules) && draft.modules.length===modules && draft.modules.every(m=>text(m?.title,180));
  if (mode === 'module') return mod(draft);
  return text(draft?.title,200) && text(draft.description,5000) && strings(draft.objectives,2000) &&
    Array.isArray(draft.modules) && draft.modules.length === modules &&
    draft.modules.every(mod) && valid(draft.pretest) && valid(draft.posttest);
}

function structuredModule(params){
 const style=['MIXED','SKETCH','COMIC'].find(x=>params.instructions.includes('PAKKOM_'+x+'_V1'));
 const str={type:'STRING'}, obj=properties=>({type:'OBJECT',properties,required:Object.keys(properties)}), arr=(items,minItems,maxItems)=>({type:'ARRAY',items,minItems,maxItems}), en=values=>({type:'STRING',enum:values});
 const cards=arr(obj({type:en(['concept','formula','example','tip','summary','process','comparison']),title:str,text:str}),1,12);
 const panels=arr(obj({character:en(['teacher','studentA','studentB']),expression:en(['happy','curious','thinking']),scene:en(['classroom','outdoor','study']),dialogue:str}),2,8);
 const visual=obj({title:str,...(style!=='COMIC'?{cards}:{}),...(style!=='SKETCH'?{panels}:{})});
 const question=obj({text:str,options:arr(str,4,4),answer:en(['A','B','C','D'])});
 return {style,schema:obj({title:str,material:style?visual:str,workbook:str,questions:arr(question,params.questions,params.questions)})};
}
async function generate(params,signal) {
  const {provider,mode} = params;
  const open = provider === 'openrouter';
  const config = settings(provider);
  const {model,headers} = config;
  const success = {ok:true,provider,model,stage:mode};
  // The free router is fixed. Its full public catalogue is only needed for diagnostics.
  const metadata = !open || mode === 'probe-model' ? await checkModel(open,config,signal) : null;
  if (mode === 'probe-model') return success;
  const structured=!open&&mode==='module'?structuredModule(params):null;
  const prompt = promptFor(params)+(structured?.style?'\nPENTING: material harus berupa objek JSON sesuai responseSchema, bukan string JSON, tanpa prefix PAKKOM. Untuk sketchnote, gunakan 5–8 kartu bermakna: konsep inti, penjelasan, contoh bertahap, kesalahan umum, dan rangkuman. Pilih jenis kartu sesuai materi. Untuk komik, gunakan 4–6 panel dengan alur masalah, penjelasan, contoh dan kesimpulan. Gunakan notasi matematika Unicode jika sesuai, tanpa mengubah makna rumus.':'');
  const json = mode !== 'probe-text';
  const budget = mode.startsWith('probe-') ? 1024 : mode === 'outline' ? 2048 : mode === 'module' ? 8192 : mode === 'assessment' ? 4096 : 16384;
  const payload = open ? {
    model, messages:[{role:'user',content:prompt}], max_tokens:budget,
    ...(json && {response_format:{type:'json_object'}})
  } : {
    contents:[{parts:[{text:prompt}]}],
    generationConfig:{
      maxOutputTokens:Math.min(budget,metadata.outputTokenLimit || budget),
      ...(json && {responseMimeType:'application/json'}),
      ...(structured && {responseSchema:structured.schema}),
      ...(mode==='assessment' && {responseSchema:{type:'OBJECT',required:['questions'],properties:{questions:{type:'ARRAY',minItems:params.questions,maxItems:params.questions,items:{type:'OBJECT',required:['text','options','answer'],properties:{text:{type:'STRING'},options:{type:'ARRAY',minItems:4,maxItems:4,items:{type:'STRING'}},answer:{type:'STRING',enum:['A','B','C','D']}}}}}}})
    }
  };
  const result = await request(open ? router+'/chat/completions' : googleModels+model+':generateContent',
    {method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(payload),signal},
    'generation',524288);
  const candidate = open ? result?.choices?.[0] : result?.candidates?.[0];
  const stopped = open ? candidate?.finish_reason === 'stop' : candidate?.finishReason === 'STOP';
  const parts = candidate?.content?.parts;
  const raw = open ? candidate?.message?.content :
    Array.isArray(parts) && parts.filter(p=>!p?.thought && typeof p?.text==='string').map(p=>p.text).join('');
  if (!stopped || !text(raw,250000))
    throw new ApiError(502,'Respons AI kosong atau terpotong. Kurangi jumlah modul atau soal.', 'candidate');
  if (mode === 'probe-text') {
    if (raw.trim() !== 'OK') throw new ApiError(502,'Uji teks gagal.',mode);
    return success;
  }
  let draft;
  try { draft = JSON.parse(raw); }
  catch { throw new ApiError(502,'JSON hasil AI tidak valid.', 'generated-json'); }
  if (mode === 'probe-json') {
    if (draft?.ok !== true) throw new ApiError(502,'Uji JSON gagal.',mode);
    return success;
  }
  if (mode==='assessment' && Array.isArray(draft?.questions)) {
    for (const q of draft.questions) if(q && typeof q.answer==='string') q.answer=q.answer.trim().toUpperCase();
  }
  if(structured?.style){
    const v=draft?.material;
    const cards=v?.cards, panels=v?.panels;
    const validCards=Array.isArray(cards)&&cards.length>=1&&cards.length<=12&&cards.every(c=>['concept','formula','example','tip','summary','process','comparison'].includes(c?.type)&&text(c.title,180)&&text(c.text,5000));
    const validPanels=Array.isArray(panels)&&panels.length>=2&&panels.length<=8&&panels.every(p=>['teacher','studentA','studentB'].includes(p?.character)&&['happy','curious','thinking'].includes(p.expression)&&['classroom','outdoor','study'].includes(p.scene)&&text(p.dialogue,5000));
    if(!text(v?.title,180)||(structured.style!=='COMIC'&&!validCards)||(structured.style!=='SKETCH'&&!validPanels))
      throw new ApiError(502,'Struktur materi visual tidak lengkap atau tidak valid.', 'visual-schema');
    draft.material='PAKKOM_'+structured.style+'_V1\n'+JSON.stringify(v);
  }
  if (!validDraft(draft,params)) {
    if(mode==='assessment'){
      const rows=draft?.questions;
      let reason='Format array questions tidak valid.';
      if(Array.isArray(rows)){
        if(rows.length!==params.questions) reason='Jumlah soal '+rows.length+'; diperlukan '+params.questions+'.';
        else {
          const bad=rows.findIndex(q=>!validDraft({questions:[q]},{mode:'assessment',questions:1,modules:1}));
          if(bad>=0)reason='Soal '+(bad+1)+' memiliki teks, pilihan atau kunci tidak valid.';
        }
      }
      throw new ApiError(502,reason,'schema');
    }
    throw new ApiError(502,'Struktur atau evaluasi AI tidak lengkap.', 'schema');
  }
  return {draft};
}

module.exports = async (req,res) => {
  const origin = req.headers.origin;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Vary','Origin');
  const allowed = new Set([pages,'https://pakkom-academy-ai.vercel.app']);
  if (process.env.VERCEL_URL) allowed.add('https://'+process.env.VERCEL_URL);
  if (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_BRANCH_URL)
    allowed.add('https://'+process.env.VERCEL_BRANCH_URL);
  if (origin && !allowed.has(origin))
    return res.status(403).json({error:'Origin ditolak.'});
  res.setHeader('Access-Control-Allow-Origin',origin || pages);
  res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({error:'Metode tidak diizinkan.'});
  const deadline = AbortSignal.timeout(120000);
  try {
    if (+req.headers['content-length'] > 8192 || Buffer.byteLength(JSON.stringify(req.body ?? {})) > 8192)
      throw new ApiError(413,'Permintaan terlalu besar.', 'size');
    if (!await admin(req.headers.authorization,deadline))
      throw new ApiError(403,'Login administrator diperlukan.', 'auth');
    const params = parameters(req.body);
    const {provider} = params;
    if (running.has(provider) || Date.now() - (lastStart.get(provider)||0) < 15000) {
      res.setHeader('Retry-After','15');
      throw new ApiError(429,'Tunggu 15 detik sebelum mencoba lagi.', 'limit');
    }
    running.add(provider);
    lastStart.set(provider,Date.now());
    try { return res.status(200).json(await generate(params,deadline)); }
    finally { running.delete(provider); }
  } catch (error) {
    if (error instanceof ApiError) return res.status(error.status).json(error.payload);
    if (deadline.aborted || ['TimeoutError','AbortError'].includes(error?.name))
      return res.status(504).json({error:'Batas waktu AI terlampaui.',stage:'timeout'});
    return res.status(502).json({error:'Permintaan AI gagal.',stage:'request'});
  }
};
