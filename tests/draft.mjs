import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, writeBatch } from 'firebase/firestore';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync('firestore.rules', 'utf8');
const env = await initializeTestEnvironment({
  projectId: 'demo-pakkom-academy',
  firestore: { rules }
});

try {
  const token = {
    email: rules.match(/request.auth.token.email == '([^']+)'/)[1],
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' }
  };
  const admin = env.authenticatedContext('admin', token).firestore();
  const base = 'courses/synthetic';
  const paths = [
    base, base + '/assessments/pre', base + '/answerKeys/pre',
    base + '/modules/first', base + '/modules/first/lessons/task'
  ];
  const batch = writeBatch(admin);
  for (const path of paths) batch.set(doc(admin, path), { state: 'draft' });
  await assertSucceeds(batch.commit());
  for (const path of paths) {
    const snapshot = await assertSucceeds(getDoc(doc(admin, path)));
    assert.equal(snapshot.data().state, 'draft');
  }

  const clients = [
    env.unauthenticatedContext().firestore(),
    env.authenticatedContext('unverified', { ...token, email_verified: false }).firestore(),
    env.authenticatedContext('student', { ...token, email: 'student@example.com' }).firestore(),
    env.authenticatedContext('password', { ...token, firebase: { sign_in_provider: 'password' } }).firestore()
  ];
  for (const db of clients) {
    for (const path of paths) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(writeBatch(db).update(doc(db, path), { state: 'published' }).commit());
    }
  }

  // A denied operation must roll back every other write in the same batch.
  const fail = writeBatch(admin);
  fail.update(doc(admin, base), { state: 'published' });
  fail.set(doc(admin, 'unknown/invalid'), { test: true });
  await assertFails(fail.commit());
  assert.equal((await getDoc(doc(admin, base))).data().state, 'draft');
  console.log('PASS synthetic admin draft batch, authorization and atomic rollback');
} finally {
  await env.cleanup();
}
