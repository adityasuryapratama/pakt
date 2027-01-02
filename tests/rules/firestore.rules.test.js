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
      useCount: 0,
      maxUses: 2,
    });
    await db.doc('group_invites/unlimited_invite_tok_12').set({
      groupId: 'g1',
      ownerUid: 'alice',
      groupName: 'Team 1',
      expiresAt: futureDate,
      revoked: false,
      useCount: 0,
      maxUses: null,
    });
    await db.doc('group_invites/expired_invite_token_12').set({
      groupId: 'g1',
      ownerUid: 'alice',
      groupName: 'Team 1',
      expiresAt: pastDate,
      revoked: false,
      useCount: 0,
      maxUses: null,
    });
    await db.doc('group_invites/revoked_invite_token_12').set({
      groupId: 'g1',
      ownerUid: 'alice',
      groupName: 'Team 1',
      expiresAt: futureDate,
      revoked: true,
      useCount: 0,
      maxUses: null,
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
  const daveDb = testEnv.authenticatedContext('dave').firestore();
  const eveDb = testEnv.authenticatedContext('eve').firestore();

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

  await t.test('GROUP INVITATIONS: no list scraping, multi-use atomic redemption, maxUses & unlimited', async () => {
    // Non-member Mallory cannot read group data just by knowing groupId
    await assertFails(malloryDb.doc('groups/g1').get());

    // Collection-wide listing of group_invites MUST be denied for non-owners
    await assertFails(malloryDb.collection('group_invites').get());
    // Owner Alice CAN list her own invites
    await assertSucceeds(aliceDb.collection('group_invites').where('ownerUid', '==', 'alice').get());

    // Non-member cannot join without a valid invite token
    await assertFails(malloryDb.doc('groups/g1').update({ memberIds: ['alice', 'bob', 'carol', 'mallory'] }));

    // Standalone join without incrementing useCount atomically MUST fail
    await assertFails(zoeDb.doc('groups/g1').update({
      memberIds: ['alice', 'bob', 'carol', 'zoe'],
      lastInviteToken: 'valid_invite_token_1234',
    }));

    // Standalone useCount tampering without joining MUST fail
    await assertFails(malloryDb.doc('group_invites/valid_invite_token_1234').update({ useCount: 1 }));

    // Expired & revoked tokens fail even in atomic batch
    const expBatch = malloryDb.batch();
    expBatch.update(malloryDb.doc('groups/g1'), { memberIds: ['alice', 'bob', 'carol', 'mallory'], lastInviteToken: 'expired_invite_token_12' });
    expBatch.update(malloryDb.doc('group_invites/expired_invite_token_12'), { useCount: 1 });
    await assertFails(expBatch.commit());

    const revBatch = malloryDb.batch();
    revBatch.update(malloryDb.doc('groups/g1'), { memberIds: ['alice', 'bob', 'carol', 'mallory'], lastInviteToken: 'revoked_invite_token_12' });
    revBatch.update(malloryDb.doc('group_invites/revoked_invite_token_12'), { useCount: 1 });
    await assertFails(revBatch.commit());

    // Non-owner Bob cannot create an invite token for Alice's group
    await assertFails(bobDb.doc('group_invites/bob_fake_token_123456').set({
      groupId: 'g1',
      ownerUid: 'bob',
      groupName: 'Team 1',
      expiresAt: futureDate,
      revoked: false,
      useCount: 0,
      maxUses: 5,
    }));

    // Multi-use use #1: Zoe joins atomically (useCount 0 -> 1)
    const b1 = zoeDb.batch();
    b1.update(zoeDb.doc('groups/g1'), { memberIds: ['alice', 'bob', 'carol', 'zoe'], lastInviteToken: 'valid_invite_token_1234' });
    b1.update(zoeDb.doc('group_invites/valid_invite_token_1234'), { useCount: 1 });
    await assertSucceeds(b1.commit());

    // Already-member Zoe cannot inflate useCount again
    await assertFails(zoeDb.doc('group_invites/valid_invite_token_1234').update({ useCount: 2 }));

    // Multi-use use #2: Dave joins atomically with SAME token (useCount 1 -> 2, hits maxUses: 2)
    const b2 = daveDb.batch();
    b2.update(daveDb.doc('groups/g1'), { memberIds: ['alice', 'bob', 'carol', 'zoe', 'dave'], lastInviteToken: 'valid_invite_token_1234' });
    b2.update(daveDb.doc('group_invites/valid_invite_token_1234'), { useCount: 2 });
    await assertSucceeds(b2.commit());

    // Multi-use use #3: Eve MUST fail because maxUses (2) is reached!
    const b3 = eveDb.batch();
    b3.update(eveDb.doc('groups/g1'), { memberIds: ['alice', 'bob', 'carol', 'zoe', 'dave', 'eve'], lastInviteToken: 'valid_invite_token_1234' });
    b3.update(eveDb.doc('group_invites/valid_invite_token_1234'), { useCount: 3 });
    await assertFails(b3.commit());

    // Unlimited-use token (maxUses: null) allows Eve to join!
    const b4 = eveDb.batch();
    b4.update(eveDb.doc('groups/g1'), { memberIds: ['alice', 'bob', 'carol', 'zoe', 'dave', 'eve'], lastInviteToken: 'unlimited_invite_tok_12' });
    b4.update(eveDb.doc('group_invites/unlimited_invite_tok_12'), { useCount: 1 });
    await assertSucceeds(b4.commit());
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
    await assertFails(bobDb.doc('groups/g1').update({ memberIds: ['bob', 'carol', 'zoe', 'dave', 'eve'] }));
    await assertFails(bobDb.doc('groups/g1').update({ memberIds: ['alice', 'bob', 'zoe', 'dave', 'eve'] }));
    await assertFails(bobDb.doc('groups/g1').update({ name: 'Renamed by Bob' }));
    await assertFails(bobDb.doc('groups/g1').update({ due: '2027-02-01' }));

    await assertSucceeds(bobDb.doc('groups/g1').update({
      tasks: [{ id: 't1', title: 'Draft', status: 'done', pts: 2, ownerId: 'bob' }],
    }));
    await assertSucceeds(aliceDb.doc('groups/g1').update({ name: 'Team 1 Renamed' }));
    await assertSucceeds(carolDb.doc('groups/g1').update({ memberIds: ['alice', 'bob', 'zoe', 'dave', 'eve'] }));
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

  await t.test('CONCURRENCY: simultaneous multi-use invite redemptions strictly obey maxUses', async () => {
    const concToken = 'concurrent_tok_max_two_12';
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc('groups/g_conc').set({
        id: 'g_conc',
        ownerUid: 'alice',
        name: 'Race Group',
        course: 'SE202',
        due: '2027-02-01',
        memberIds: ['alice'],
        tasks: [],
      });
      await db.doc(`group_invites/${concToken}`).set({
        groupId: 'g_conc',
        ownerUid: 'alice',
        groupName: 'Race Group',
        expiresAt: futureDate,
        revoked: false,
        useCount: 0,
        maxUses: 2,
      });
    });

    const racers = ['r1', 'r2', 'r3'].map((uid) => ({
      uid,
      db: testEnv.authenticatedContext(uid).firestore(),
    }));

    const compat = require('firebase/compat/app').default;
    require('firebase/compat/firestore');

    const redeem = async ({ uid, db }) => {
      const invRef = db.doc(`group_invites/${concToken}`);
      const grpRef = db.doc('groups/g_conc');
      return db.runTransaction(async (tx) => {
        const invSnap = await tx.get(invRef);
        const inv = invSnap.data();
        if ((inv.useCount || 0) >= inv.maxUses) throw new Error('MAX_USES');
        tx.update(grpRef, {
          memberIds: compat.firestore.FieldValue.arrayUnion(uid),
          lastInviteToken: concToken,
        });
        tx.update(invRef, { useCount: (inv.useCount || 0) + 1 });
        return uid;
      });
    };

    const settled = await Promise.allSettled(racers.map(redeem));
    const fulfilled = settled.filter((r) => r.status === 'fulfilled');
    const rejected = settled.filter((r) => r.status === 'rejected');

    assert.equal(fulfilled.length, 2, `Expected exactly 2 concurrent joins to succeed, got ${fulfilled.length}`);
    assert.equal(rejected.length, 1, `Expected exactly 1 concurrent join to be rejected, got ${rejected.length}`);

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const invFinal = (await ctx.firestore().doc(`group_invites/${concToken}`).get()).data();
      const grpFinal = (await ctx.firestore().doc('groups/g_conc').get()).data();
      assert.equal(invFinal.useCount, 2, 'useCount must equal maxUses (2), never exceed');
      assert.equal(grpFinal.memberIds.length, 3, 'memberIds must contain owner + 2 racers');
    });
  });
});
