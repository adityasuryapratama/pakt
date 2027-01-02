/*
 * Comprehensive Firebase Emulator Security Rules tests.
 * Run with:
 *   npm run test:rules
 * In CI (STRICT_RULES_TEST=1), missing dependencies FAIL hard instead of skipping.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let rulesUnitTesting = null;
try {
  rulesUnitTesting = require('@firebase/rules-unit-testing');
} catch (err) {
  if (process.env.STRICT_RULES_TEST === '1') {
    throw new Error(`@firebase/rules-unit-testing is required in CI: ${err.message}`);
  }
}

const skipReason = !rulesUnitTesting
  ? 'Install devDependencies (@firebase/rules-unit-testing firebase) and run via npm run test:rules'
  : undefined;

test('Firestore Rules Emulator suite', { skip: skipReason }, async (t) => {
  const { initializeTestEnvironment, assertFails, assertSucceeds } = rulesUnitTesting;
  const rules = fs.readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8');
  const testEnv = await initializeTestEnvironment({
    projectId: 'showd-rules-test',
    firestore: { rules },
  });

  t.after(async () => {
    await testEnv.cleanup();
  });

  // Seed baseline docs using admin context
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc('users_public/alice').set({ displayName: 'Alice', defaultPrivacy: 'private' });
    await db.doc('users_public/carol').set({ displayName: 'Carol', defaultPrivacy: 'public' });
    await db.doc('users_public/nopriv').set({ displayName: 'NoPriv' }); // missing defaultPrivacy
    // note: users_public/ghost intentionally does NOT exist (missing doc)

    await db.doc('groups/g1').set({
      id: 'g1',
      ownerUid: 'alice',
      name: 'Team 1',
      course: 'CS101',
      due: '2027-01-20',
      memberIds: ['alice', 'bob', 'carol'],
      tasks: [{ id: 't1', title: 'Draft', status: 'todo', pts: 2, ownerId: 'bob' }],
    });

    await db.doc('posts/p_followers').set({
      authorUid: 'alice',
      visibility: 'followers',
      likedBy: [],
      likes: 0,
      repostedBy: [],
      reposts: 0,
      viewedBy: [],
      comments: [],
    });
    await db.doc('posts/p_private').set({
      authorUid: 'alice',
      visibility: 'private',
      likedBy: [],
      likes: 0,
      repostedBy: [],
      reposts: 0,
      viewedBy: [],
      comments: [],
    });
  });

  const aliceDb = testEnv.authenticatedContext('alice').firestore();
  const bobDb = testEnv.authenticatedContext('bob').firestore();
  const carolDb = testEnv.authenticatedContext('carol').firestore();
  const malloryDb = testEnv.authenticatedContext('mallory').firestore();

  await t.test('PRIVATE FOLLOW: fail-closed, pending requests, approval, and edge isolation', async () => {
    // Direct follow on public Carol succeeds
    await assertSucceeds(bobDb.doc('users/carol/followers/bob').set({ name: 'Bob' }));
    await assertSucceeds(bobDb.doc('users/bob/following/carol').set({ name: 'Carol' }));

    // Direct self-follow on private Alice fails
    await assertFails(bobDb.doc('users/alice/followers/bob').set({ name: 'Bob' }));
    await assertFails(bobDb.doc('users/bob/following/alice').set({ name: 'Alice' }));

    // Fail-closed: missing users_public doc OR missing defaultPrivacy field MUST fail
    await assertFails(bobDb.doc('users/ghost/followers/bob').set({ name: 'Bob' }));
    await assertFails(bobDb.doc('users/nopriv/followers/bob').set({ name: 'Bob' }));

    // Cannot write arbitrary following edge into another user's subcollection without request
    await assertFails(malloryDb.doc('users/bob/following/mallory').set({ name: 'Mallory' }));

    // Alice cannot approve a non-existent follow request
    await assertFails(aliceDb.doc('users/alice/followers/mallory').set({ name: 'Mallory' }));

    // Mallory cannot forge a follow request as Bob
    await assertFails(malloryDb.doc('users/alice/follow_requests/bob').set({ name: 'Bob' }));

    // Bob creates valid pending follow request -> Alice approves (batch writes both edges + deletes request)
    await assertSucceeds(bobDb.doc('users/alice/follow_requests/bob').set({ name: 'Bob' }));
    await assertFails(carolDb.doc('users/alice/follow_requests/bob').delete()); // non-owner cannot delete
    const batch = aliceDb.batch();
    batch.set(aliceDb.doc('users/alice/followers/bob'), { name: 'Bob' });
    batch.set(aliceDb.doc('users/bob/following/alice'), { name: 'Alice' });
    batch.delete(aliceDb.doc('users/alice/follow_requests/bob'));
    await assertSucceeds(batch.commit());
  });

  await t.test('POSTS: followers-only access, unfollow revocation, private post, engagement integrity', async () => {
    // Non-follower Mallory cannot read followers-only or private posts
    await assertFails(malloryDb.doc('posts/p_followers').get());
    await assertFails(malloryDb.doc('posts/p_private').get());

    // Approved follower Bob CAN read followers-only post, CANNOT read private post
    await assertSucceeds(bobDb.doc('posts/p_followers').get());
    await assertFails(bobDb.doc('posts/p_private').get());

    // No-op like counter spoofing fails
    await assertFails(bobDb.doc('posts/p_followers').update({ likedBy: [], likes: 1 }));
    // Valid like succeeds
    await assertSucceeds(bobDb.doc('posts/p_followers').update({ likedBy: ['bob'], likes: 1 }));
    // Duplicate UID fails
    await assertFails(bobDb.doc('posts/p_followers').update({ likedBy: ['bob', 'bob'], likes: 2 }));

    // Spoofed comment authorUid fails
    await assertFails(bobDb.doc('posts/p_followers').update({
      comments: [{ id: 'c1', authorId: 'alice', authorUid: 'alice', authorName: 'Alice', text: 'fake', time: 'Now' }],
    }));

    // SVG XSS imageData fails
    await assertFails(bobDb.doc('posts/bad_svg').set({
      authorUid: 'bob',
      visibility: 'public',
      imageData: 'data:image/svg+xml;base64,PHN2Zz4=',
    }));

    // After unfollow, Bob loses access to followers-only post
    await assertSucceeds(bobDb.doc('users/alice/followers/bob').delete());
    await assertFails(bobDb.doc('posts/p_followers').get());
  });

  await t.test('GROUPS: role-based owner/member/non-member authorization', async () => {
    // Non-member cannot update group
    await assertFails(malloryDb.doc('groups/g1').update({ name: 'Hacked' }));

    // Member Bob cannot remove owner Alice
    await assertFails(bobDb.doc('groups/g1').update({ memberIds: ['bob', 'carol'] }));

    // Member Bob cannot remove another member Carol
    await assertFails(bobDb.doc('groups/g1').update({ memberIds: ['alice', 'bob'] }));

    // Member Bob cannot modify owner-only metadata (name / due / course)
    await assertFails(bobDb.doc('groups/g1').update({ name: 'Renamed by Bob' }));
    await assertFails(bobDb.doc('groups/g1').update({ due: '2027-02-01' }));

    // Member Bob CAN update tasks
    await assertSucceeds(bobDb.doc('groups/g1').update({
      tasks: [{ id: 't1', title: 'Draft', status: 'done', pts: 2, ownerId: 'bob' }],
    }));

    // Owner Alice CAN update group metadata
    await assertSucceeds(aliceDb.doc('groups/g1').update({ name: 'Team 1 Renamed' }));

    // Member Carol CAN leave (remove ONLY self)
    await assertSucceeds(carolDb.doc('groups/g1').update({ memberIds: ['alice', 'bob'] }));
    assert.ok(true);
  });

  await t.test('NOTIFICATIONS: sender identity, type allow-list, and resolved state', async () => {
    // Spoofed fromUid fails
    await assertFails(malloryDb.doc('users/alice/notifications/n1').set({
      type: 'like',
      text: 'hi',
      fromUid: 'bob',
      resolved: false,
    }));
    // Invalid type fails
    await assertFails(bobDb.doc('users/alice/notifications/n2').set({
      type: 'evil_phish',
      text: 'click',
      fromUid: 'bob',
      resolved: false,
    }));
    // Cannot create already-resolved notification
    await assertFails(bobDb.doc('users/alice/notifications/n3').set({
      type: 'like',
      text: 'hi',
      fromUid: 'bob',
      resolved: true,
    }));
    // Valid notification succeeds
    await assertSucceeds(bobDb.doc('users/alice/notifications/n4').set({
      type: 'follow_request',
      text: 'requested to follow you',
      fromUid: 'bob',
      resolved: false,
    }));
  });
});
