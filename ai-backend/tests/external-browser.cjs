const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync('index.html', 'utf8');
const fixture = fs.readFileSync('ai-backend/tests/fixtures/external-course.json', 'utf8');
const course = JSON.parse(fixture);
function cut(a, b) {
  const i = html.indexOf(a), j = html.indexOf(b, i + 1);
  assert.ok(i >= 0 && j > i);
  return html.slice(i, j);
}

async function smoke(browser, viewport, isMobile) {
  const page = await browser.newPage({ viewport, isMobile, hasTouch: isMobile });
  page.setDefaultTimeout(5000);
  const calls = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.type()==='prompt'?d.accept('https://www.youtube.com/watch?v=abcdefghijk'):d.accept());
  // Fulfil every request in process. Synthetic credentials must never reach a live service.
  let failure = false, failStage = null, schemaOnce = false, limitOnce = false, jsonOnce = false;
  await page.route('**/*', async route => {
    const req = route.request();
    if (req.url() === 'https://external.test/') {
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">' +
          cut('<style>', '</style>') + '</style><body></body>'
      });
    }
    if (!req.url().endsWith('/api/generate')) return route.abort();
    const headers = {
      'Access-Control-Allow-Origin': 'https://external.test',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS'
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const params = req.postDataJSON();
    calls.push({ ...params, authorization: req.headers().authorization });
    if (failure || params.mode === failStage) return route.fulfill({ headers, status: 429, json: { error: 'Kuota habis' } });
    if(jsonOnce && params.mode==='outline'){jsonOnce=false;return route.fulfill({headers,status:502,json:{error:'Invalid JSON',stage:'generated-json'}});}
    if (schemaOnce && params.mode === 'assessment') { schemaOnce=false; return route.fulfill({headers,status:502,json:{error:'Invalid schema',stage:'schema'}}); }
    if (limitOnce && params.mode === 'assessment' && params.topic.startsWith('Posttest:')) { limitOnce=false; return route.fulfill({headers,status:429,json:{error:'Internal limit',stage:'limit'}}); }
    const draft = params.mode === 'assessment' ? {questions:course.pretest} : params.mode === 'module'
      ? { ...course.modules[0], title: params.topic.startsWith('Aritmetika — ') ? params.topic.split(' — ').at(-1) : 'Modul revisi' }
      : { ...course, title: 'Kursus ' + params.provider };
    return route.fulfill({ headers, json: { draft } });
  });
  await page.goto('https://external.test/');
  await page.clock.install();
  await page.addScriptTag({content:`
const letters=['A','B','C','D','E'],displayOptionText=(q,i)=>q.options[i],imageURL=()=>'',cleanSVG=()=>'',safeURL=()=>true,youtubeID=()=>true;
const auth={currentUser:{uid:'synthetic-admin', getIdToken:async()=> 'synthetic-token'}},db={path:''};let n=0;window.writes=[];window.commits=0;window.failSave=true;
const collection=(p,k)=>({path:p.path+'/'+k}),doc=(p,...parts)=>{const id=parts.length?parts.at(-1):'id'+(++n);return {id,path:p.path+'/'+(parts.length?parts.join('/'):id)}},writeBatch=()=>{const pending=[];return {set:(ref,data)=>pending.push({path:ref.path,data}),commit:async()=>{if(window.failSave)throw Error('offline');window.writes=pending;window.commits++}}};
const loadCourses=async()=>{},status=()=>{};
`+cut('function button(','async function ')+ '\n'+cut('function heading(','function ')+'\n'+cut('function paragraph(','function ')+'\n'+cut('function validateQuestion(','function visualFields(')+cut('function parseSketchnote(','function previewCourseLocal(')+cut('function validateCourseBackup(','document.getElementById(\'aiCourse\').onclick')+'\nwindow.openAICourse=openAICourse;'});
  const dialog = page.locator('dialog');
  const button = name => dialog.getByRole('button', { name, exact: true });
  const title = dialog.getByLabel('Judul kursus', { exact: true });
  const cachedDraft = () => page.evaluate(() =>
    JSON.parse(JSON.parse(localStorage.getItem('pakkom-ai-draft-v1:synthetic-admin')).value));
  const checkLayout = async () => {
    assert.ok(await dialog.evaluate(el => {
      const { left, right } = el.getBoundingClientRect();
      return left >= 0 && right <= innerWidth && el.scrollWidth <= el.clientWidth + 1;
    }), 'Studio overflows at viewport width ' + viewport.width);
  };
  const open = async () => {
    await page.evaluate(() => window.openAICourse());
    await dialog.waitFor();
    await checkLayout();
  };
  await open();
  const visualFixture=structuredClone(course);
  visualFixture.modules[0].material='PAKKOM_SKETCH_V1\n'+JSON.stringify({title:'Visual test',cards:[{type:'concept',title:'Konsep',text:'Isi awal'}]});
  await dialog.getByPlaceholder('Tempel JSON hasil AI eksternal di sini').fill(JSON.stringify(visualFixture));
  await button('Validasi & pratinjau').click();
  const editor=dialog.locator('details').filter({has:dialog.locator('summary').getByText('Edit Sketchnote',{exact:true})});
  await dialog.getByText(visualFixture.modules[0].title,{exact:true}).first().click();
  await dialog.getByText('Edit Sketchnote',{exact:true}).click();
  await dialog.getByLabel('Judul visual',{exact:true}).fill('Visual revisi');
  await button('Terapkan perubahan visual').click();
  assert.ok((await cachedDraft()).modules[0].lessons[0].body.includes('Visual revisi'));
  await button('Tutup').click();
  await dialog.waitFor({state:'detached'});
  await open();
  const mixedFixture=structuredClone(course);
  mixedFixture.modules[0].material='PAKKOM_MIXED_V1\n'+JSON.stringify({title:'Gabungan',cards:[{type:'concept',title:'Konsep',text:'Isi'}],panels:[{character:'teacher',expression:'happy',scene:'classroom',dialogue:'Halo'},{character:'studentA',expression:'curious',scene:'study',dialogue:'Mengapa?'}]});
  await dialog.getByLabel('Tes materi per modul',{exact:true}).uncheck();
  await dialog.getByLabel('Buku kerja',{exact:true}).uncheck();
  await dialog.getByPlaceholder('Tempel JSON hasil AI eksternal di sini').fill(JSON.stringify(mixedFixture));
  await button('Validasi & pratinjau').click();
  const filtered=await cachedDraft();
  assert.deepEqual(filtered.assessments.map(a=>a.id),['pre','post']);
  assert.ok(filtered.modules.every(m=>m.lessons.every(l=>l.type!=='workbook')));
  await dialog.getByText(mixedFixture.modules[0].title,{exact:true}).first().click();
  await dialog.getByText('Edit visual gabungan',{exact:true}).click();
  await dialog.getByLabel('Judul visual',{exact:true}).fill('Gabungan revisi');
  await button('Terapkan perubahan visual').click();
  assert.ok((await cachedDraft()).modules[0].lessons[0].body.includes('Gabungan revisi'));
  await dialog.getByLabel('Tes materi per modul',{exact:true}).check();
  await dialog.getByLabel('Buku kerja',{exact:true}).check();
  assert.equal(await button('OpenRouter · Gratis').count(), 0);
  await dialog.getByPlaceholder('Tempel JSON hasil AI eksternal di sini').fill(fixture);
  await button('Validasi & pratinjau').click();
  await title.fill('External browser test');
  await button('Tutup').click();
  await dialog.waitFor({ state: 'detached' });
  await open();
  assert.equal(await title.inputValue(), 'External browser test');
  await button('Simpan draft').click();
  await dialog.getByText('offline', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.commits), 0);
  assert.equal((await cachedDraft()).course.title, 'External browser test');
  await page.evaluate(() => window.failSave = false);
  await button('Simpan draft').click();
  await dialog.waitFor({ state: 'detached' });
  const result = await page.evaluate(() => ({ writes: window.writes, commits: window.commits }));
  assert.equal(result.commits, 1);
  assert.equal(result.writes[0].data.title, 'External browser test');
  assert.equal(result.writes.filter(w => w.data.type === 'workbook').length, 2);
  assert.equal(result.writes.filter(w => w.path.includes('/assessments/')).length, 4);
  assert.equal(calls.length, 0, 'External must not depend on an API');

  for (const [provider, mode] of [['Gemini', 'Gemini · Otomatis']]) {
    await open();
    await button(mode).click();
    await dialog.getByPlaceholder('Topik kursus').fill('Aritmetika');
    await dialog.getByPlaceholder(/Jenjang/).fill('SMP');
    await dialog.getByRole('spinbutton').fill('2');
    const generate = button('Generate dengan ' + provider);
    const start = calls.length;
    failStage = 'assessment';
    await generate.evaluate(el => { el.click(); el.click(); });
    for(let i=0;i<5;i++){await page.clock.runFor(17000);await page.waitForTimeout(100);}
    await dialog.getByText(/Kuota habis/).waitFor();
    assert.equal(calls.length,start+4);
    const checkpoint=await page.evaluate(()=>JSON.parse(localStorage.getItem('pakkom-ai-modular-v1:synthetic-admin')));
    assert.equal(checkpoint.modules.length,2);
    await button('Tutup').click();
    await dialog.waitFor({state:'detached'});
    await open();
    await button(mode).click();
    await dialog.getByPlaceholder('Topik kursus').fill('Aritmetika');
    await dialog.getByPlaceholder(/Jenjang/).fill('SMP');
    await dialog.getByRole('spinbutton').fill('2');
    failStage=null; schemaOnce=true; limitOnce=true;
    await generate.click();
    for(let i=0;i<9;i++){await page.clock.runFor(17000);await page.waitForTimeout(100);}
    assert.equal(await page.evaluate(()=>localStorage.getItem('pakkom-ai-modular-v1:synthetic-admin')),null);
    await title.waitFor();
    assert.equal(await title.inputValue(), 'Kursus ' + provider.toLowerCase());
    assert.equal(calls.length, start + 8, 'Unexpected modular recovery request count');
    assert.equal(calls[start+6].topic,calls[start+7].topic);
    assert.match(calls[start+5].instructions,/Pastikan jumlah soal tepat/);
    assert.equal(calls[start].provider, provider.toLowerCase());
    assert.equal(calls[start].modules, 2);
    assert.equal(calls[start].questions, 4);
    assert.equal(calls[start].authorization, 'Bearer synthetic-token');
    await title.fill('Edit ' + provider);
    await dialog.locator('summary').first().click();
    await button('+ Tambah video').first().click();
    const before = await cachedDraft();
    assert.equal(before.modules[0].lessons.filter(l=>l.type==='video').length,1);
    await checkLayout();
    failure = true;
    await generate.click();
    await dialog.locator('p').filter({ hasText: /AI External/ }).last().waitFor();
    assert.equal(calls.length, start + 9);
    assert.deepEqual(await cachedDraft(), before);
    assert.equal(await title.inputValue(), 'Edit ' + provider);
    failure = false;
    await button('AI External · Impor').click();
    await dialog.getByPlaceholder('Tempel JSON hasil AI eksternal di sini').waitFor();
    assert.deepEqual(await cachedDraft(), before);
    await button(mode).click();
    await dialog.locator('summary').first().click();
    await button('Regenerasi modul dengan ' + provider).first().click();
    await dialog.getByText(/Revisi siap/).waitFor();
    assert.deepEqual(await cachedDraft(), before);
    await button('Terapkan revisi modul').first().click();
    await dialog.locator('summary').filter({ hasText: 'Modul revisi' }).waitFor();
    assert.equal(calls.length, start + 10);
    assert.equal(calls.at(-1).mode, 'module');
    assert.equal(calls.at(-1).modules, 1);
    assert.equal(calls.at(-1).provider, provider.toLowerCase());
    const after = await cachedDraft();
    assert.deepEqual(after.modules[1], before.modules[1]);
    assert.equal(after.modules[0].data.title, 'Modul revisi');
    assert.deepEqual(after.modules[0].lessons.filter(l=>l.type==='video').map(l=>l.url),before.modules[0].lessons.filter(l=>l.type==='video').map(l=>l.url));
    assert.deepEqual(after.course, before.course);
    await button('Simpan draft').click();
    await dialog.waitFor({ state: 'detached' });
    const writes = await page.evaluate(() => window.writes);
    assert.equal(writes[0].data.state, 'draft');
    assert.equal(writes.filter(w=>w.data.type==='video').length,1);
    assert.equal(writes[0].data.title, 'Edit ' + provider);
    assert.equal(writes.find(w => w.path.endsWith('/assessments/pre')).data.minimum, 0);
    assert.equal(writes.filter(w => w.path.includes('/answerKeys/')).length, 4);
    for (const w of writes.filter(w => w.path.includes('/assessments/'))) {
      assert.ok(w.data.questions.every(q => !('answer' in q)));
    }
  }
  await open();
  for(const checkbox of await dialog.getByRole('checkbox').all()) await checkbox.uncheck();
  await dialog.getByPlaceholder('Tempel JSON hasil AI eksternal di sini').fill(fixture);
  await button('Validasi & pratinjau').click();
  const evaluationOnly=await cachedDraft();
  assert.equal(evaluationOnly.modules.length,0);
  assert.deepEqual(evaluationOnly.assessments.map(a=>a.id),['pre','post']);
  await button('Gemini · Otomatis').click();
  await dialog.getByPlaceholder('Topik kursus').fill('Evaluasi dasar');
  await dialog.getByPlaceholder(/Jenjang/).fill('SMP');
  await dialog.getByRole('spinbutton').fill('2');
  const startEvaluation=calls.length;
  jsonOnce=true;
  await button('Generate dengan Gemini').click();
  for(let i=0;i<5;i++){await page.clock.runFor(17000);await page.waitForTimeout(100);}
  assert.deepEqual(calls.slice(startEvaluation).map(c=>c.mode),['outline','outline','assessment','assessment']);
  assert.match(calls[startEvaluation+1].instructions,/JSON valid/);
  assert.equal((await cachedDraft()).modules.length,0);
  await button('Simpan draft').click();
  await dialog.waitFor({state:'detached'});
  const evaluationWrites=await page.evaluate(()=>window.writes);
  assert.equal(evaluationWrites.filter(w=>w.path.includes('/modules/')).length,0);
  assert.equal(evaluationWrites.filter(w=>w.path.includes('/assessments/')).length,2);
  assert.deepEqual(errors, []);
  console.log('Chromium Studio passed', viewport, '(isolated UI, mocked providers and Firebase)');
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  try {
    await smoke(browser, { width: 1280, height: 800 }, false);
    await smoke(browser, { width: 360, height: 800 }, true);
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
