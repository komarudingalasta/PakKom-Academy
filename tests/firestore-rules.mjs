import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, writeBatch } from 'firebase/firestore';
import fs from 'node:fs';
const env=await initializeTestEnvironment({projectId:'demo-pakkom-academy',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
const mid='M'.repeat(20),lid='L'.repeat(20),course='courses/test',ass=course+'/assessments/module_'+mid,sub=ass+'/submissions/101',progress=course+'/enrollments/101/progress/'+mid+'_'+lid;
const token={email:'student@example.com',email_verified:true,firebase:{sign_in_provider:'google.com'}};
try{
await env.clearFirestore();
await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();for(const [p,v] of Object.entries({'students/101':{uid:'u1',active:true,className:'9F'},'students/102':{uid:'u2',active:true,className:'9F'},'accountLinks/u1':{nis:'101'},'accountLinks/u2':{nis:'102'},[course]:{state:'published',audience:'all',target:''},[course+'/enrollments/101']:{nis:'101'},[course+'/enrollments/102']:{nis:'102'},[course+'/modules/'+mid]:{state:'published'},[course+'/modules/'+mid+'/lessons/'+lid]:{state:'published'},[ass]:{state:'published',questions:[{}],minimum:75,maxAttempts:1,revision:'r'}}))await setDoc(doc(db,p),v);});
const db=env.authenticatedContext('u1',token).firestore();
const other=env.authenticatedContext('u2',token).firestore();
const p={moduleId:mid,lessonId:lid,done:true,cycle:1};
await assertSucceeds(getDoc(doc(db,'students/101')));
await assertFails(getDoc(doc(other,'students/101')));
await assertFails(setDoc(doc(other,progress),p));
await assertSucceeds(setDoc(doc(db,progress),p));
await assertFails(setDoc(doc(db,progress),{...p,cycle:2}));
const result={answers:['A'],attempt:1,state:'graded',revision:'r',cycle:1,score:0,bestScore:0,passed:false};
const batch=writeBatch(db);batch.set(doc(db,sub),result);batch.set(doc(db,sub+'/history/first'),result);await assertSucceeds(batch.commit());
await assertFails(setDoc(doc(db,sub+'/history/duplicate'),result));
await assertFails(setDoc(doc(db,progress),p));
await assertSucceeds(setDoc(doc(db,progress),{...p,cycle:2}));
await assertFails(setDoc(doc(db,course+'/enrollments/101'),{nis:'101',certificateRegistry:{state:'issued'}}));
console.log('PASS 10 Firestore acceptance checks');
}finally{await env.cleanup();}
