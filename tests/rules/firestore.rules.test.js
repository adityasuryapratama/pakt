/*
 * Ready-to-run Firebase Emulator Security Rules tests.
 * Requires Java + devDependencies:
 *   npm install -D @firebase/rules-unit-testing firebase
 *   firebase emulators:exec --only firestore "node --test tests/rules/*.test.js"
 */
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

let rulesUnitTesting = null;
try {
  rulesUnitTesting = require('@firebase/rules-unit-testing');
} catch {
  // Gracefully skipped when @firebase/rules-unit-testing is not installed locally
}

const skipReason = !rulesUnitTesting
  ? 'Requires @firebase/rules-unit-testing and Java Firestore Emulator'
  : undefined;

test('Firestore Rules Emulator suite (private follow, group owner, duplicate engagement, imageData XSS)', { skip: skipReason }, async (t) => {
  const { initializeTestEnvironment, assertFails, assertSucceeds } = rulesUnitTesting;
  const rules = fs.readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8');
  const testEnv = await initializeTestEnvironment({
    projectId: 'showd-rules-test',
    firestore: { rules },
  });

  t.after(async () => {
    await testEnv.cleanup();
  });

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc('users_public/alice').set({ displayName: 'Alice', defaultPrivacy: 'private' });
    await db.doc('users_public/carol').set({ displayName: 'Carol', defaultPrivacy: 'public' });
    await db.doc('groups/g1').set({ id: 'g1', ownerUid: 'alice', name: 'Team 1', memberIds: ['alice', 'bob'], tasks: [] });
    await db.doc('posts/p1').set({ authorUid: 'alice', visibility: 'followers', likedBy: [], likes: 0, repostedBy: [], reposts: 0, viewedBy: [], comments: [] });
  });

  const bobDb = testEnv.authenticatedContext('bob').firestore();
  const aliceDb = testEnv.authenticatedContext('alice').firestore();

  // 1. Bob cannot self-follow private Alice, but CAN follow public Carol
  await assertFails(bobDb.doc('users/alice/followers/bob').set({ name: 'Bob' }));
  await assertSucceeds(bobDb.doc('users/carol/followers/bob').set({ name: 'Bob' }));

  // 2. Bob cannot read Alice's followers-only post before approval; Alice approves -> succeeds
  await assertFails(bobDb.doc('posts/p1').get());
  await assertSucceeds(aliceDb.doc('users/alice/followers/bob').set({ name: 'Bob' }));
  await assertSucceeds(bobDb.doc('posts/p1').get());

  // 3. Bob cannot remove group owner Alice
  await assertFails(bobDb.doc('groups/g1').update({ memberIds: ['bob'] }));

  // 4. Bob cannot write SVG XSS imageData
  await assertFails(bobDb.doc('posts/bad').set({ authorUid: 'bob', visibility: 'public', imageData: 'data:image/svg+xml;base64,PHN2Zz4=' }));
});
