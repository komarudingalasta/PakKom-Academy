const test=require('node:test'),assert=require('node:assert/strict'),handler=require('../api/generate.js');
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(v){this.body=v;return this},end(){return this}}}
for(const [method,authorization,expected] of [['GET','',405],['OPTIONS','',204],['POST','',403],['POST','Bearer invalid',403],['POST','Bearer a.b.c',403]])test(method+' '+authorization,async()=>{const r=response();await handler({method,headers:{authorization}},r);assert.equal(r.code,expected);assert.equal(r.headers['Cache-Control'],'no-store');});
test('reject foreign preflight and oversized request',async()=>{
  const denied = response();
  await handler({method:'OPTIONS',headers:{origin:'https://example.org'}},denied);
  assert.equal(denied.code,403);
  assert.equal(denied.headers['Access-Control-Allow-Origin'],undefined);
  const large = response();
  await handler({method:'POST',headers:{},body:{topic:'x'.repeat(8192)}},large);
  assert.equal(large.code,413);
});
test('only preview permits configured branch alias',async t=>{
  const old = process.env;
  t.after(()=>{process.env=old;});
  for (const [env,code] of [['preview',204],['production',403]]) {
    process.env={...old,VERCEL_ENV:env,VERCEL_BRANCH_URL:'branch.vercel.app'};
    const r = response();
    await handler({method:'OPTIONS',headers:{origin:'https://branch.vercel.app'}},r);
    assert.equal(r.code,code);
  }
});
