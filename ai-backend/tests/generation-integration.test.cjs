const {test} = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {privateKey,publicKey} = crypto.generateKeyPairSync('rsa',{modulusLength:2048});

function token(overrides={}) {
  const now = Math.floor(Date.now()/1000);
  const enc = x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const payload = enc({alg:'RS256',kid:'test'})+'.'+enc({
    aud:'pakkom-academy',iss:'https://securetoken.google.com/pakkom-academy',
    sub:'synthetic',exp:now+300,iat:now,auth_time:now,email_verified:true,
    email:'komarudingalasta@gmail.com',firebase:{sign_in_provider:'google.com'},...overrides
  });
  return payload+'.'+crypto.sign('RSA-SHA256',Buffer.from(payload),privateKey).toString('base64url');
}
const questions = Array.from({length:4},(_,i)=>({text:'Question '+i,options:['One','Two','Three','Four'],answer:'A'}));
const mod = {title:'Module',material:'Material',workbook:'Submit HTTPS link',questions};
const course = {title:'Course',description:'Description',objectives:['Learn'],modules:[mod,mod],pretest:questions,posttest:questions};
const body = {topic:'Math',level:'SMP',modules:2,questions:4};
const gemini = 'gemini-99-flash';
const free = 'openrouter/free';

function setup(t,opts={}) {
  const old = process.env;
  process.env = {...old,GEMINI_API_KEY:'synthetic',OPENROUTER_API_KEY:'synthetic',
    GEMINI_MODEL:gemini,GEMINI_FREE_MODEL_CONFIRMED:gemini,OPENROUTER_MODEL:free,...opts.env};
  t.after(()=>{process.env=old;});
  delete require.cache[require.resolve('../api/generate.js')];
  const handler = require('../api/generate.js');
  const calls = [];
  t.mock.method(global,'fetch',async(url,options)=>{
    if (url.includes('googleapis.com/robot/'))
      return Response.json({test:publicKey.export({type:'spki',format:'pem'})});
    const open = url.startsWith('https://openrouter.ai/api/v1/');
    if (!options.body) {
      if (open) return Response.json({data:[{id:free,pricing:{prompt:'0',completion:'0'},supported_parameters:['response_format']}]});
      return Response.json({name:'models/'+gemini,supportedGenerationMethods:opts.methods || ['generateContent']});
    }
    calls.push({url,body:JSON.parse(options.body)});
    if (opts.reject) throw opts.reject;
    const status = opts.statuses?.shift() ?? 200;
    if (status !== 200) return Response.json({error:'DO NOT SHOW'},{status});
    if (opts.http) return new Response(opts.http);
    const text = opts.raw ?? JSON.stringify(opts.draft ?? course);
    return Response.json(open
      ? {choices:[{message:{content:text},finish_reason:opts.finish || 'stop'}]}
      : {candidates:[{content:{parts:[{text}]},finishReason:opts.finish || 'STOP'}]});
  });
  return async(data=body)=>{
    const res = {setHeader(){},status(n){this.code=n;return this},json(v){this.data=v;return this}};
    await handler({method:'POST',headers:{authorization:'Bearer '+token(opts.claims)+(opts.tamper?'AA':'')},body:data},res);
    return {status:res.code,data:res.data,calls};
  };
}

for (const provider of ['gemini','openrouter']) {
  for (const [mode,raw,status] of [
    ['probe-model','',200],['probe-text','OK',200],['probe-json','{"ok":true}',200],
    ['probe-json','{"ok":false}',502],['module',JSON.stringify(mod),200],
    ['outline',JSON.stringify({title:course.title,description:course.description,objectives:course.objectives,modules:course.modules.map(m=>({title:m.title}))}),200],
    ['assessment',JSON.stringify({questions:course.pretest}),200],
    ['course',JSON.stringify(course),200],['module',JSON.stringify({...mod,questions:[]}),502]
  ]) test('mock '+provider+' '+mode+' '+status,async t=>{
    const result = await setup(t,{raw})({...body,provider,mode,modules:['module','assessment'].includes(mode)?1:2});
    assert.equal(result.status,status);
    assert.equal(result.calls.length,mode==='probe-model'?0:1);
    if (mode==='probe-model') return;
    const [call] = result.calls;
    if (provider==='openrouter') {
      assert.equal(call.body.model,free);
      assert.equal(call.url,'https://openrouter.ai/api/v1/chat/completions');
    } else assert.equal(call.url,'https://generativelanguage.googleapis.com/v1beta/models/'+gemini+':generateContent');
    if (provider==='gemini' && mode==='assessment') {
      const schema=call.body.generationConfig.responseSchema;
      assert.deepEqual(schema.required,['questions']);
      assert.equal(schema.properties.questions.minItems,body.questions);
      assert.equal(schema.properties.questions.maxItems,body.questions);
      assert.deepEqual(schema.properties.questions.items.properties.answer.enum,['A','B','C','D']);
    }
    if (status===200 && !mode.startsWith('probe-')) assert.deepEqual(result.data.draft,JSON.parse(raw));
  });
}

for (const status of [400,401,403,404,429,500,502,503]) test('upstream '+status,async t=>{
  const r = await setup(t,{statuses:[status,status]})();
  assert.equal(r.status,status===429?429:status===503?503:502);
  assert.equal(r.data.upstreamStatus,status);
  assert.equal(r.calls.length,status>=500?2:1);
  assert.doesNotMatch(JSON.stringify(r.data),/DO NOT SHOW/);
});
for (const [opt,stage] of [
  [{raw:''},'candidate'],[{raw:'bad'},'generated-json'],[{finish:'MAX_TOKENS'},'candidate'],
  [{http:'bad'},'upstream-json'],[{http:'x'.repeat(524289)},'size'],
  [{draft:{...course,pretest:[]}},'schema'],[{methods:['embedContent']},'model'],
  [{reject:new DOMException('test','TimeoutError')},'timeout']
]) test('reject '+stage,async t=>{
  const r = await setup(t,opt)();
  assert.equal(r.status,stage==='timeout'?504:stage==='model'?503:502);
  assert.equal(r.data.stage,stage);
});
for (const env of [
  {GEMINI_FREE_MODEL_CONFIRMED:''},{GEMINI_MODEL:''},
  {GEMINI_MODEL:'gemini-9-flash-tts',GEMINI_FREE_MODEL_CONFIRMED:'gemini-9-flash-tts'},
  {OPENROUTER_MODEL:'paid-model'}
]) test('no unapproved model '+JSON.stringify(env),async t=>{
  const r = await setup(t,{env})({...body,provider:env.OPENROUTER_MODEL?'openrouter':'gemini'});
  assert.equal(r.status,503);
  assert.equal(r.calls.length,0);
});
for (const claims of [{email:'student@example.org'},{email_verified:false},{exp:0},{auth_time:null},{aud:'wrong'},{firebase:{sign_in_provider:'password'}}])
  test('deny invalid claim '+Object.keys(claims),async t=>assert.equal((await setup(t,{claims})()).status,403));
test('deny modified signature',async t=>assert.equal((await setup(t,{tamper:true})()).status,403));
test('duplicate request limited without blocking other provider',async t=>{
  const run = setup(t);
  const results = await Promise.all([run(),run(),run({...body,provider:'openrouter'})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,200,429]);
  assert.equal(results[0].calls.length,2);
});
test('invalid inputs never call generation',async t=>{
  const run = setup(t);
  for(const override of [{level:''},{questions:9},{modules:7},{provider:'other'},{mode:'other'}])
    assert.equal((await run({...body,...override})).status,400);
});

for(const style of ['MIXED','SKETCH','COMIC']) test('native visual module '+style,async t=>{
 const visual={title:'Visual',...(style!=='COMIC'?{cards:[{type:'concept',title:'Konsep',text:'Contoh'}]}:{}),...(style!=='SKETCH'?{panels:[{character:'teacher',expression:'happy',scene:'classroom',dialogue:'Halo'},{character:'studentA',expression:'curious',scene:'study',dialogue:'Mengapa?'}]}:{})};
 const result=await setup(t,{draft:{...mod,material:visual}})({...body,mode:'module',modules:1,instructions:'PAKKOM_'+style+'_V1'});
 assert.equal(result.status,200);
 const config=result.calls[0].body.generationConfig;
 assert.equal(config.responseSchema.properties.material.type,'OBJECT');
 assert.equal(config.maxOutputTokens,8192);
 assert.equal(result.data.draft.material,'PAKKOM_'+style+'_V1\n'+JSON.stringify(visual));
});

for(const [style,material] of [
 ['SKETCH',{title:'Visual',cards:[]}],
 ['SKETCH',{title:'Visual',cards:[{type:'unknown',title:'Konsep',text:'Isi'}]}],
 ['SKETCH',{title:'Visual',cards:[{type:'concept',title:'Konsep',text:' '}]}],
 ['COMIC',{title:'Visual',panels:[{character:'teacher',expression:'happy',scene:'classroom',dialogue:'Halo'}]}],
 ['MIXED',{title:'Visual',cards:[{type:'concept',title:'Konsep',text:'Isi'}]}],
 ['SKETCH','plain text']
]) test('reject malformed visual '+style+' '+JSON.stringify(material),async t=>{
 const result=await setup(t,{draft:{...mod,material}})({...body,mode:'module',modules:1,instructions:'PAKKOM_'+style+'_V1'});
 assert.equal(result.status,502);
 assert.equal(result.data.stage,'visual-schema');
});
