/*
 * Comprehensive Firebase Emulator Security Rules tests (Round 3).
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

  const futureDate = new Date(Date.now() + 7 * 86400000);
  const pastDate = new Date(Date.now() - 86400000);

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc('users_public/alice').set({ displayName: 'Alice', defaultPrivacy: 'private' });
    await db.doc('users_public/carol').set({ displayName: 'Carol', defaultPrivacy: 'public' });
    await db.doc('users_public/nopriv').set({ displayName: 'NoPriv' });

    await db.doc('groups/g1').set({
      id: 'g1',
      ownerUid: 'alice',
      name: 'Team 1',
      course: 'CS101',
      due: '2027-01-20',
      memberIds: ['alice', 'bob', 'carol'],
      tasks: [{ id: 't1', title: 'Draft', status: 'todo', pts: 2, ownerId: 'bob' }],
    });

    await db.doc('group_invites/valid_invite_token_1234').set({
      groupId: 'g1',
      ownerUid: 'alice',
      groupName: 'Team 1',
      expiresAt: futureDate,
      revoked: false,
    });
    await db.doc('group_invites/expired_invite_token_12').set({
      groupId: 'g1',
      ownerUid: 'alice',
      groupName: 'Team 1',
      expiresAt: pastDate,
      revoked: false,
    });
    await db.doc('group_invites/revoked_invite_token_12').set({
      groupId: 'g1',
      ownerUid: 'alice',
      groupName: 'Team 1',
      expiresAt: futureDate,
      revoked: true,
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
  const zoeDb = testEnv.authenticatedContext('zoe').firestore();

  await t.test('PRIVATE FOLLOW: fail-closed, pending requests, approval, and edge isolation', async () => {
    await assertSucceeds(bobDb.doc('users/carol/followers/bob').set({ name: 'Bob' }));
    await assertSucceeds(bobDb.doc('users/bob/following/carol').set({ name: 'Carol' }));

    await assertFails(bobDb.doc('users/alice/followers/bob').set({ name: 'Bob' }));
    await assertFails(bobDb.doc('users/bob/following/alice').set({ name: 'Alice' }));
    await assertFails(bobDb.doc('users/ghost/followers/bob').set({ name: 'Bob' }));
    await assertFails(bobDb.doc('users/nopriv/followers/bob').set({ name: 'Bob' }));
    await assertFails(malloryDb.doc('users/bob/following/mallory').set({ name: 'Mallory' }));
    await assertFails(aliceDb.doc('users/alice/followers/mallory').set({ name: 'Mallory' }));
    await assertFails(malloryDb.doc('users/alice/follow_requests/bob').set({ name: 'Bob' }));

    await assertSucceeds(bobDb.doc('users/alice/follow_requests/bob').set({ name: 'Bob' }));
    await assertFails(carolDb.doc('users/alice/follow_requests/bob').delete());

    // Authentic follow_request notification succeeds when pending request exists
    await assertSucceeds(bobDb.doc('users/alice/notifications/n_req_ok').set({
      type: 'follow_request',
      text: 'requested to follow you',
      fromUid: 'bob',
      resolved: false,
    }));

    const batch = aliceDb.batch();
    batch.set(aliceDb.doc('users/alice/followers/bob'), { name: 'Bob' });
    batch.set(aliceDb.doc('users/bob/following/alice'), { name: 'Alice' });
    batch.delete(aliceDb.doc('users/alice/follow_requests/bob'));
    await assertSucceeds(batch.commit());

    // Authentic follow_accepted notification succeeds after approval
    await assertSucceeds(aliceDb.doc('users/bob/notifications/n_acc_ok').set({
      type: 'follow_accepted',
      text: 'accepted your follow request',
      fromUid: 'alice',
      resolved: false,
    }));
  });

  await t.test('GROUP INVITATIONS: member-only get, random token required, expiry/revocation enforced', async () => {
    // Non-member Mallory cannot read group data just by knowing groupId
    await assertFails(malloryDb.doc('groups/g1').get());

    // Non-member cannot join without a valid invite token
    await assertFails(malloryDb.doc('groups/g1').update({ memberIds: ['alice', 'bob', 'carol', 'mallory'] }));

    // Expired & revoked tokens fail
    await assertFails(malloryDb.doc('groups/g1').update({
      memberIds: ['alice', 'bob', 'carol', 'mallory'],
      lastInviteToken: 'expired_invite_token_12',
    }));
    await assertFails(malloryDb.doc('groups/g1').update({
      memberIds: ['alice', 'bob', 'carol', 'mallory'],
      lastInviteToken: 'revoked_invite_token_12',
    }));

    // Non-owner Bob cannot create an invite token for Alice's group
    await assertFails(bobDb.doc('group_invites/bob_fake_token_123456').set({
      groupId: 'g1',
      ownerUid: 'bob',
      groupName: 'Team 1',
      expiresAt: futureDate,
      revoked: false,
    }));

    // Valid invite token allows Zoe to join cleanly
    await assertSucceeds(zoeDb.doc('groups/g1').update({
      memberIds: ['alice', 'bob', 'carol', 'zoe'],
      lastInviteToken: 'valid_invite_token_1234',
    }));
  });

  await t.test('POSTS: followers-only access, unfollow revocation, private post, engagement integrity', async () => {
    await assertFails(malloryDb.doc('posts/p_followers').get());
    await assertFails(malloryDb.doc('posts/p_private').get());
    await assertSucceeds(bobDb.doc('posts/p_followers').get());
    await assertFails(bobDb.doc('posts/p_private').get());

    await assertFails(bobDb.doc('posts/p_followers').update({ likedBy: [], likes: 1 }));
    await assertSucceeds(bobDb.doc('posts/p_followers').update({ likedBy: ['bob'], likes: 1 }));
    await assertFails(bobDb.doc('posts/p_followers').update({ likedBy: ['bob', 'bob'], likes: 2 }));
    await assertFails(bobDb.doc('posts/p_followers').update({
      comments: [{ id: 'c1', authorId: 'alice', authorUid: 'alice', authorName: 'Alice', text: 'fake', time: 'Now' }],
    }));
    await assertFails(bobDb.doc('posts/bad_svg').set({
      authorUid: 'bob',
      visibility: 'public',
      imageData: 'data:image/svg+xml;base64,PHN2Zz4=',
    }));

    await assertSucceeds(bobDb.doc('users/alice/followers/bob').delete());
    await assertFails(bobDb.doc('posts/p_followers').get());
  });

  await t.test('GROUPS: role-based owner/member/non-member authorization', async () => {
    await assertFails(malloryDb.doc('groups/g1').update({ name: 'Hacked' }));
    await assertFails(bobDb.doc('groups/g1').update({ memberIds: ['bob', 'carol', 'zoe'] }));
    await assertFails(bobDb.doc('groups/g1').update({ memberIds: ['alice', 'bob', 'zoe'] }));
    await assertFails(bobDb.doc('groups/g1').update({ name: 'Renamed by Bob' }));
    await assertFails(bobDb.doc('groups/g1').update({ due: '2027-02-01' }));

    await assertSucceeds(bobDb.doc('groups/g1').update({
      tasks: [{ id: 't1', title: 'Draft', status: 'done', pts: 2, ownerId: 'bob' }],
    }));
    await assertSucceeds(aliceDb.doc('groups/g1').update({ name: 'Team 1 Renamed' }));
    await assertSucceeds(carolDb.doc('groups/g1').update({ memberIds: ['alice', 'bob', 'zoe'] }));
    assert.ok(true);
  });

  await t.test('NOTIFICATIONS: fake event authenticity blocked, sender/type/resolved enforced', async () => {
    // Fake follow_request without pending request doc MUST fail
    await assertFails(malloryDb.doc('users/alice/notifications/n_fake_req').set({
      type: 'follow_request',
      text: 'requested to follow you',
      fromUid: 'mallory',
      resolved: false,
    }));
    // Fake follow without follower edge MUST fail
    await assertFails(malloryDb.doc('users/carol/notifications/n_fake_fol').set({
      type: 'follow',
      text: 'started following you',
      fromUid: 'mallory',
      resolved: false,
    }));
    // Fake follow_accepted without approved follower edge MUST fail
    await assertFails(malloryDb.doc('users/alice/notifications/n_fake_acc').set({
      type: 'follow_accepted',
      text: 'accepted',
      fromUid: 'mallory',
      resolved: false,
    }));
    // Spoofed fromUid, invalid type, and resolved:true MUST fail
    await assertFails(malloryDb.doc('users/alice/notifications/n1').set({
      type: 'like',
      text: 'hi',
      fromUid: 'bob',
      resolved: false,
    }));
    await assertFails(bobDb.doc('users/alice/notifications/n2').set({
      type: 'evil_phish',
      text: 'click',
      fromUid: 'bob',
      resolved: false,
    }));
    await assertFails(bobDb.doc('users/alice/notifications/n3').set({
      type: 'like',
      text: 'hi',
      fromUid: 'bob',
      resolved: true,
    }));
  });
});
