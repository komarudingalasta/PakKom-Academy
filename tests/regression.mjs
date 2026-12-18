import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const js=html.split('<script type="module">')[1].split('</script>')[0].replace(/^import .*$/gm,'');new Function(js);
const names=["cycleOf","canRetry","resultOf","shuffleIndices","certificateEligible","monitoringRow"];
const source=names.map(n=>{const line=js.split('\n').find(l=>l.startsWith('function '+n+'('));if(!line)throw Error('Missing '+n);return line;}).join('\n');
new Function(source+'\n'+"const assert=(x,m)=>{if(!x)throw Error(m);console.log('PASS '+m);};const v={minimum:75,maxAttempts:2,revision:'r'};const a=resultOf(null,40,v,'module_x');const b=resultOf(a,60,v,'module_x');const c=resultOf(b,80,v,'module_x');assert(a.attempt===1&&a.cycle===1,'first attempt');assert(b.attempt===2&&!b.passed,'failed attempt');assert(c.cycle===2&&c.attempt===1&&c.passed,'remedial cycle');assert(!canRetry(b,v,'post'),'post attempt limit');assert(canRetry(b,v,'module_x'),'module remedial');assert(resultOf(c,20,v,'module_x').bestScore===80,'best score retained');assert(shuffleIndices(5,false).join()==='0,1,2,3,4','disabled shuffle');for(let n=1;n<=50;n++){const p=shuffleIndices(n,true,()=>0.37);if(p.length!==n||new Set(p).size!==n||p.some(x=>x<0||x>=n))throw Error('permutation');}assert(true,'shuffle permutations 1-50');const empty={total:0,groups:[],tests:{},preOK:true,modulesOK:true};assert(!certificateEligible(empty),'empty course not complete');assert(certificateEligible({...empty,total:1}),'material-only completion');assert(!certificateEligible({...empty,total:1,tests:{post:{a:{passed:false}}}}),'failed post blocks certificate');const g=[{id:'x',keys:['x_l']}];assert(monitoringRow('1',{},g,{}, {'x_l':{done:true,cycle:1}},{}).Status==='Selesai','monitor completed');assert(monitoringRow('1',{},g,{'module_x':v},{'x_l':{done:true,cycle:1}},{'module_x':b}).Status==='Perlu remedial','monitor remedial');")();

const backupSource=["safeURL","validateCourseBackup"].map(n=>{const line=js.split('\n').find(l=>l.startsWith('function '+n+'('));if(!line)throw Error('Missing '+n);return line;}).join('\n');
const visualSource=js.slice(js.indexOf('function parseSketchnote('),js.indexOf('function comicCharacter('))+'\n'+js.slice(js.indexOf('function checkVisualMaterial('),js.indexOf('function openAICourse('));
new Function(visualSource+'\n'+backupSource+'\n'+"const base={format:'pakkom-course',version:1,course:{title:'Test',category:'Math',description:'Test',minutes:30,audience:'student',target:'123',enrollment:'self',sequence:'sequential'},modules:[{id:'m',data:{title:'Module',order:1,state:'published'},lessons:[{title:'Lesson',order:1,state:'published',type:'text',body:'Content'}]}],assessments:[]};\nconst check=(label,mutate,expected)=>{const b=JSON.parse(JSON.stringify(base));mutate(b);let error='';try{validateCourseBackup(b);}catch(e){error=e.message;}if(expected?!error.includes(expected):error)throw Error(label+': '+error);console.log('PASS '+label);};\ncheck('student target backup',()=>{},'');\ncheck('invalid target',b=>b.course.target='','Data kursus');\ncheck('invalid body',b=>b.modules[0].lessons[0].body={},'Tipe data materi');\ncheck('invalid URL',b=>b.modules[0].lessons[0].url='http://example.com','URL tidak valid');\ncheck('duplicate module',b=>b.modules.push(b.modules[0]),'Modul tidak valid');\ncheck('invalid format',b=>b.version=2,'Format backup');\ncheck('invalid cover type',b=>b.course.cover=123,'Tipe data kursus');\ncheck('orphan assessment',b=>b.assessments.push({id:'module_missing',data:{},answers:[]}),'Evaluasi tidak valid');\ncheck('invalid shuffle type',b=>b.assessments.push({id:'pre',data:{title:'Pre',minimum:75,maxAttempts:2,state:'published',shuffleQuestions:'yes',questions:[{}]},answers:['A']}),'Pengaturan pengacakan');\n")();

await new Function(js.split('\n').find(x=>x.startsWith('function createReadCache('))+';return (async()=>{'+ "let now=0,calls=0;const c=createReadCache(15,()=>now),load=()=>++calls;const a=c.read('a',load),b=c.read('a',load);if(a!==b||await a!==1||await b!==1)throw Error('dedup');if(await c.read('a',load)!==1)throw Error('cache hit');now=16;if(await c.read('a',load)!==2)throw Error('expiry');if(await c.read('b',load)!==3)throw Error('isolation');c.clear();if(await c.read('a',load)!==4)throw Error('clear');try{await c.read('error',()=>{throw Error('expected')});}catch{}if(await c.read('error',load)!==5)throw Error('retry');" +'})()')();
console.log('PASS six dashboard cache checks');

const cacheSource=js.split('\n').find(x=>x.startsWith('function createReadCache('));
await new Function(cacheSource+";return (async()=>{const c=createReadCache();c.prime('a',1);c.prime('b',2);c.invalidate('a');if(await c.read('a',()=>3)!==3||await c.read('b',()=>4)!==2)throw Error('targeted invalidation');let resolve;const pending=c.read('x',()=>new Promise(r=>resolve=r));await Promise.resolve();c.clear();c.prime('x',9);resolve(1);await pending;if(await c.read('x',()=>0)!==9)throw Error('stale pending');})()")();
console.log('PASS targeted invalidation and stale pending isolation');
const estimateSource=js.split('\n').find(x=>x.startsWith('function usageEstimate('));
new Function(estimateSource+";for(const n of [36,60,190,300,500]){const x=usageEstimate(n,80,12,2000,20);if(x.reads!==Math.ceil(n*80*1.2+2000)||x.writes!==n*12)throw Error('quota scenario '+n);console.log('PASS quota scenario '+n);}")();

const flowSource=js.split('\n').find(l=>l.startsWith('async function learningFlow('));
const optionSource=js.split('\n').find(l=>l.startsWith('function displayOptionText('));
const openSource=js.split('\n').find(l=>l.startsWith('function openTest('));
const submitSource=js.split('\n').find(l=>l.startsWith("$('takeForm').onsubmit="));
new Function(source+'\n'+optionSource+`
const assert=(v,m)=>{if(!v)throw Error(m);console.log('PASS '+m)};
const pre=resultOf(null,0,{minimum:0,maxAttempts:1,revision:'r'},'pre');
assert(pre.state==='graded'&&pre.passed&&pre.score===0,'zero score pretest');
assert(!canRetry(pre,{maxAttempts:1},'pre'),'pretest single attempt');
const q={options:['A. Alpha','B) Beta','C. Gamma','D. Delta','E. Epsilon']};
assert(displayOptionText(q,0)==='Alpha'&&displayOptionText(q,1)==='Beta','generated option prefixes');
assert(displayOptionText({options:['B. literal']},0)==='B. literal','preserve unmatched prefix');
`)();
if(!flowSource.includes("tests.pre.a?.state==='graded'"))throw Error('pretest gate changed');
if(!openSource.includes("radio.name='q'+original")||!openSource.includes("radio.value='ABCDE'[j]")||!submitSource.includes("form.get('q'+i)")||!submitSource.includes("x===answers[i]"))throw Error('original answer mapping changed');
console.log('PASS original question and option mapping source contract');

/* Execute the actual exam renderer with a minimal DOM and verify original answer identity. */
new Function(source+'\n'+optionSource+'\n'+openSource+`
class Node {
 constructor(){this.children=[];this.style={};this.hidden=false;}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(){this.children=[];}
 querySelector(s){if(s==='input:checked')return this.children.flatMap(n=>n.children||[]).find(n=>n.type==='radio'&&n.checked);return this.submit;}
 setAttribute(){}
 scrollIntoView(){}
 showModal(){}
}
const nodes=Object.fromEntries(['takeHeading','questionList','takeForm','takeTest'].map(k=>[k,new Node()]));
nodes.takeForm.submit=new Node();
const $=k=>nodes[k],document={createElement:()=>new Node()},paragraph=text=>({text}),renderVisual=()=>{},button=(text,click)=>Object.assign(new Node(),{text,click});
let testTaking;
const questions=Array.from({length:5},(_,i)=>({text:'Q'+i,options:['A. Alpha','B. Beta','C. Gamma','D. Delta','E. Epsilon']}));
const correct=['A','B','C','D','E'];
for(const shuffleQuestions of [false,true])for(const shuffleOptions of [false,true]){
 const originalRandom=Math.random;Math.random=()=>0;
 try{openTest({data:()=>({title:'Test',questions,shuffleQuestions,shuffleOptions})},{},null);}finally{Math.random=originalRandom;}
 const fields=nodes.questionList.children.filter(n=>n.className==='examQuestion');
 if(fields.length!==5)throw Error('question count');
 const form=new Map();
 fields.forEach((f,i)=>{
 const original=testTaking.order[i],radios=f.children.filter(n=>n.children?.[0]?.type==='radio').map(n=>n.children[0]);
 if(radios.length!==5||radios.some(r=>r.name!=='q'+original)||new Set(radios.map(r=>r.value)).size!==5)throw Error('rendered identity');
 if(shuffleOptions&&radios[0].value==='A')throw Error('options not shuffled');
 const selected=radios.find(r=>r.value===correct[original]);selected.checked=true;form.set(selected.name,selected.value);
 });
 const answers=questions.map((_,i)=>form.get('q'+i));
 if(answers.some((a,i)=>a!==correct[i]))throw Error('rendered answers mismatch');
 if(shuffleQuestions&&testTaking.order[0]===0)throw Error('questions not shuffled');
}
console.log('PASS actual exam renderer: four shuffle combinations and original answer identity');
`)();

new Function(visualSource+`const v={title:'Gabungan',cards:[{type:'concept',title:'Konsep',text:'Penjelasan'}],panels:[{character:'teacher',expression:'happy',scene:'classroom',dialogue:'Halo'},{character:'studentA',expression:'curious',scene:'study',dialogue:'Mengapa?'}]};const body='PAKKOM_MIXED_V1\\n'+JSON.stringify(v);if(!parseMixed(body)||checkVisualMaterial(body,'mixed')!==body)throw Error('mixed format');let rejected=false;try{checkVisualMaterial('PAKKOM_MIXED_V1\\n{}','text')}catch{rejected=true}if(!rejected)throw Error('invalid mixed accepted');console.log('PASS mixed format and malformed rejection');`)();


/* Exercise the actual certificate canvas renderer with a recording canvas. */
const certSource=js.split('\n').find(l=>l.startsWith('async function certificateCanvas('));
if(!certSource)throw Error('Missing certificate renderer');
const calls=[];
const ctx={fillRect:(...a)=>calls.push(['fillRect',...a]),strokeRect:(...a)=>calls.push(['strokeRect',...a]),beginPath(){},ellipse:(...a)=>calls.push(['ellipse',...a]),stroke(){},moveTo(){},lineTo(){},measureText:s=>({width:String(s).length*15}),fillText:(...a)=>calls.push(['text',...a]),drawImage(){}};
const canvas={getContext:()=>ctx};
const render=new Function('document','certificateImage','crypto',certSource+';return certificateCanvas')({createElement:()=>canvas},async()=>null,(await import('node:crypto')).webcrypto);
const cert=await render({id:'test-course',data:()=>({title:'Test course',minutes:60})},{name:'Test Student',nis:'123'},null);
if(canvas.width!==1684||canvas.height!==1190||!cert.number.startsWith('PKA-')||!calls.some(c=>c[0]==='ellipse')||!calls.some(c=>c[0]==='text'&&c[1]==='Test Student'))throw Error('Certificate rendering contract');
console.log('PASS Midnight Batik certificate canvas geometry and identity');


/* Test real math formatter and safe DOM rendering, without Firebase. */
const mathStart=js.indexOf('function formatMathText('),mathEnd=js.indexOf('function paragraph(',mathStart);
if(mathStart<0||mathEnd<0)throw Error('Missing math renderer');
class MathNode{constructor(tag){this.tag=tag;this.children=[];}append(...nodes){this.children.push(...nodes);}}
const mathDoc={createElement:tag=>new MathNode(tag),createTextNode:text=>({text})};
const math=new Function('document',js.slice(mathStart,mathEnd)+';return {formatMathText,appendMathText}')(mathDoc);
for(const [input,expected] of [['x^2','x²'],['10^{-3}','10⁻³'],['a^(12)','a¹²'],['x^2.5','x^2.5']]){
 if(math.formatMathText(input)!==expected)throw Error('Math exponent: '+input);
}
const mathRoot=new MathNode('p');
math.appendMathText(mathRoot,'\\frac{1}{2} + \\sqrt{9} + x^{n+1} <img src=x>');
if(!mathRoot.children.some(n=>n.className==='mathFraction'&&n.children[0].textContent==='1'&&n.children[1].textContent==='2')||!mathRoot.children.some(n=>n.className==='mathRoot')||!mathRoot.children.some(n=>n.tag==='sup'&&n.textContent==='n+1')||!mathRoot.children.some(n=>n.text?.includes('<img src=x>')))throw Error('Math DOM safety or rendering');
console.log('PASS math exponent, fraction, root, symbolic power and literal HTML safety');


/* Exercise actual module renderer across refresh and course changes. */
const moduleSource=js.split('\n').find(l=>l.startsWith('async function renderModules('));
if(!moduleSource)throw Error('Missing module renderer');
class ModuleNode{
 constructor(tag){this.tag=tag;this.dataset={};this.children=[];this.open=false;}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(){this.children=[];}
 querySelectorAll(){return this.children.flatMap(n=>n.children||[]).filter(n=>n.tag==='details'&&n.open&&n.dataset.moduleId);}
}
const moduleList=new ModuleNode('div');
const sampleModule={id:'m1',ref:'m1',data:()=>({order:1,title:'Aljabar',state:'draft'})};
const moduleHarness=new Function('list','sample',moduleSource+`
let moduleCourse={id:'course-a',ref:'course-a'};
const $=()=>list,document={createElement:t=>new ModuleNode(t)},collection=(ref,name)=>name,
getDocs=async name=>({docs:name==='modules'?[sample]:[],empty:name!=='modules'}),
sorted=q=>q.docs,heading=()=>new ModuleNode('h3'),paragraph=()=>new ModuleNode('p'),button=()=>new ModuleNode('button'),orderControls=()=>new ModuleNode('div');
return {renderModules,switchCourse:id=>{moduleCourse={id,ref:id};}};
`.replace('new ModuleNode','new list.constructor').replaceAll('new ModuleNode','new list.constructor'))(moduleList,sampleModule);
await moduleHarness.renderModules();
const getDetails=()=>moduleList.children[0].children.find(n=>n.tag==='details');
getDetails().open=true;
await moduleHarness.renderModules();
if(!getDetails().open)throw Error('Expanded module lost on refresh');
moduleHarness.switchCourse('course-b');
await moduleHarness.renderModules();
if(getDetails().open)throw Error('Expanded module leaked across courses');
console.log('PASS module expansion persistence and course isolation');


/* Exercise actual material save handler with synthetic Firestore batch. */
const saveLine=js.split('\n').find(l=>l.startsWith("$('materialForm').onsubmit="));
if(!saveLine)throw Error('Missing material save handler');
const fields={mt:{value:'Salinan'},mo:{value:'2'},ms:{value:'draft'},materialMinutes:{value:'0'},moduleCover:{value:''},materialForm:{},materialDialog:{close(){}}};
const saved=[];
const siblings=[{id:'a',ref:{id:'a'},data:()=>({order:1})},{id:'b',ref:{id:'b'},data:()=>({order:2})},{id:'c',ref:{id:'c'},data:()=>({order:2})}];
const saveHarness=new Function('fields','siblings','saved',`
const $=id=>fields[id],materialKind='module',materialRef=null,materialParent={},db={};
const sorted=q=>q.docs,getDocs=async()=>({docs:siblings}),doc=()=>({id:'new'}),renderModules=async()=>{},alert=msg=>{throw Error(msg)};
const writeBatch=()=>({set:(r,v,o)=>saved.push([r.id,v.order,o.merge]),update:(r,v)=>saved.push([r.id,v.order]),commit:async()=>{}});
`+saveLine+';return fields.materialForm.onsubmit;')(fields,siblings,saved);
await saveHarness({preventDefault(){},target:{querySelector:()=>({disabled:false})}});
if(JSON.stringify(saved)!==JSON.stringify([['new',2,true],['b',3],['c',4]]))throw Error('Material ordering regression '+JSON.stringify(saved));
console.log('PASS material insertion and duplicate order normalization');
