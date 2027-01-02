/* Real Firebase Auth + Shared Firestore Social Layer (Posts Feed, Follows, Notifications) */
(function () {
  const firebaseConfig = {
    apiKey: 'AIzaSyDvE9MNVqcAL9e1gX4AlYmrFV3Guq476mM',
    authDomain: 'pakt-aaf14.firebaseapp.com',
    projectId: 'pakt-aaf14',
    storageBucket: 'pakt-aaf14.firebasestorage.app',
    messagingSenderId: '780013617401',
    appId: '1:780013617401:web:32c6170c37b102b63da228',
  };

  if (typeof firebase === 'undefined') return;
  try {
    if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
  } catch {
    return;
  }

  const auth = firebase.auth();
  const db = firebase.firestore ? firebase.firestore() : null;
  let currentUid = null;
  let authEpoch = 0;
  let syncTimer = null;
  let unsubs = [];

  function clearUnsubs() {
    unsubs.forEach((u) => { try { u(); } catch {} });
    unsubs = [];
  }

  function toastSafe(msg) {
    if (typeof toast === 'function') toast(msg);
  }

  /* Compress any phone photo cleanly (~40-80KB) so it ALWAYS saves in Firestore & displays in feeds/profiles! */
  function compressForCloud(dataUrl, maxDim = 640, quality = 0.68) {
    return new Promise((resolve) => {
      if (!dataUrl || typeof dataUrl !== 'string') return resolve(null);
      if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) return resolve(null);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  async function pullUserDoc(uid) {
    if (!db || !uid) return null;
    try {
      const snap = await db.collection('users').doc(uid).get();
      return snap.exists ? snap.data() : null;
    } catch {
      return null;
    }
  }

  function logCloudError(ctx, err, notify = false) {
    console.warn(`[showd cloud] ${ctx}:`, err?.code || err?.message || err);
    if (notify) {
      const msg = err?.code === 'permission-denied'
        ? 'Permission denied — please sign in again'
        : 'Sync failed — check your connection';
      toastSafe(msg);
    }
  }

  function pushStateNow(st) {
    if (!db || !currentUid || !st) return;
    try {
      const clean = JSON.parse(JSON.stringify(st));
      if (Array.isArray(clean.posts)) {
        clean.posts = clean.posts.map((p) => (p.imageData && p.imageData.length > 180000 ? { ...p, imageData: null } : p));
      }
      const me = (clean.members || []).find((m) => m.id === clean.userId) || {};
      if (me.avatar?.rawPhoto && me.avatar.rawPhoto.length > 120000) {
        me.avatar = { ...me.avatar, rawPhoto: null };
      }
      const publicProfile = {
        displayName: me.name || auth.currentUser?.displayName || '',
        handle: me.handle || '',
        avatar: me.avatar || null,
        bio: clean.bio || '',
        defaultPrivacy: clean.defaultPrivacy || 'public',
        followersCount: clean.followersCount || 0,
        followingCount: (clean.members || []).filter((m) => m.id !== clean.userId && m.following).length,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      };
      const batch = db.batch();
      batch.set(
        db.collection('users').doc(currentUid),
        { ...publicProfile, email: auth.currentUser?.email || clean.accountEmail || '', state: clean },
        { merge: true }
      );
      batch.set(db.collection('users_public').doc(currentUid), publicProfile, { merge: true });
      batch.commit().catch((err) => logCloudError('pushStateNow', err));
    } catch (err) {
      logCloudError('pushStateNow.serialize', err);
    }
  }

  function schedulePush(st) {
    if (!db || !currentUid) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => pushStateNow(st), 700);
  }

  window.__paktSync = schedulePush;

  /* Real-time Listeners: Notifications, Followers/Following, Shared Posts Feed */
  function startRealtimeListeners(uid) {
    if (!db || !uid) return;
    clearUnsubs();

    // 1. My Notifications
    try {
      unsubs.push(
        db.collection('users').doc(uid).collection('notifications')
          .orderBy('createdAt', 'desc').limit(30)
          .onSnapshot((snap) => {
            if (typeof state === 'undefined') return;
            const list = [];
            snap.forEach((doc) => {
              const d = doc.data();
              list.push({
                id: doc.id,
                type: d.type || 'info',
                text: d.text || '',
                fromUid: d.fromUid || '',
                fromName: d.fromName || '',
                resolved: !!d.resolved,
                time: d.timeLabel || 'Now',
              });
            });
            state.notifications = list;
            if (typeof renderHeader === 'function') renderHeader();
          }, (err) => logCloudError('notifications.listen', err))
      );
    } catch (err) {
      logCloudError('notifications.subscribe', err);
    }

    // 2. Real Followers count
    try {
      unsubs.push(
        db.collection('users').doc(uid).collection('followers')
          .onSnapshot((snap) => {
            if (typeof state === 'undefined') return;
            state.followersCount = snap.size;
            if (typeof renderHeader === 'function') renderHeader();
          }, (err) => logCloudError('followers.listen', err))
      );
    } catch (err) {
      logCloudError('followers.subscribe', err);
    }

    // 3. Real Following list
    try {
      unsubs.push(
        db.collection('users').doc(uid).collection('following')
          .onSnapshot((snap) => {
            if (typeof state === 'undefined') return;
            const ids = new Set();
            snap.forEach((doc) => {
              ids.add(doc.id);
              const d = doc.data();
              if (!state.members.some((m) => m.id === doc.id)) {
                state.members.push({
                  id: doc.id,
                  name: d.name || 'Friend',
                  handle: d.handle || '@friend',
                  following: true,
                  avatar: d.avatar || { style: 'adventurer', seed: d.name || doc.id, bg: '#EFECE4' },
                });
              }
            });
            state.members.forEach((m) => {
              if (m.id !== state.userId) m.following = ids.has(m.id);
            });
            if (typeof renderHeader === 'function') renderHeader();
            if (typeof renderFeed === 'function') renderFeed();
          }, (err) => logCloudError('following.listen', err))
      );
    } catch (err) {
      logCloudError('following.subscribe', err);
    }

    // 4. Shared Public Posts Feed + Own Posts (avoids Firestore rule-filter errors on private/followers docs)
    const mergeSharedPosts = (() => {
      let publicList = [];
      let ownList = [];
      function mapDoc(doc) {
        const d = doc.data();
        const isMine = d.authorUid === uid;
        if (!isMine && d.authorUid && !state.members.some((m) => m.id === d.authorUid)) {
          state.members.push({
            id: d.authorUid,
            name: d.authorName || 'Friend',
            handle: d.authorHandle || '@friend',
            following: false,
            avatar: d.authorAvatar || { style: 'adventurer', seed: d.authorName || 'pakt', bg: '#EFECE4' },
          });
        }
        return {
          id: doc.id,
          authorId: isMine ? state.userId : d.authorUid,
          groupId: d.groupId || null,
          taskTitle: d.taskTitle || 'Update',
          caption: d.caption || '',
          imageData: d.imageData || null,
          link: d.link || '',
          createdAtMs: d.createdAtMs || (d.createdAt && typeof d.createdAt.toMillis === 'function' ? d.createdAt.toMillis() : null),
          timeLabel: d.timeLabel || '',
          month: d.month || 'Dec 2026',
          visibility: d.visibility || 'public',
          song: d.song || null,
          taggedIds: d.taggedIds || [],
          likes: Array.isArray(d.likedBy) ? d.likedBy.length : (d.likes || 0),
          liked: Array.isArray(d.likedBy) ? d.likedBy.includes(uid) : !!d.liked,
          reposts: Array.isArray(d.repostedBy) ? d.repostedBy.length : (d.reposts || 0),
          reposted: Array.isArray(d.repostedBy) ? d.repostedBy.includes(uid) : false,
          viewedBy: Array.isArray(d.viewedBy) ? d.viewedBy : [],
          comments: d.comments || [],
          _shared: true,
        };
      }
      function commit() {
        if (typeof state === 'undefined') return;
        const byId = new Map();
        [...publicList, ...ownList].forEach((p) => byId.set(p.id, p));
        const sharedPosts = Array.from(byId.values())
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        const localOnly = (state.posts || []).filter((p) => !p._shared && !byId.has(p.id) && p.authorId === state.userId);
        state.posts = [...localOnly, ...sharedPosts];
        if (typeof renderHeader === 'function') renderHeader();
        if (typeof renderFeed === 'function') renderFeed();
        if (typeof renderYou === 'function') renderYou();
      }
      return {
        setPublic: (snap) => { const arr = []; snap.forEach((doc) => arr.push(mapDoc(doc))); publicList = arr; commit(); },
        setOwn: (snap) => { const arr = []; snap.forEach((doc) => arr.push(mapDoc(doc))); ownList = arr; commit(); },
      };
    })();
    try {
      unsubs.push(
        db.collection('posts')
          .where('visibility', '==', 'public')
          .orderBy('createdAt', 'desc').limit(40)
          .onSnapshot(mergeSharedPosts.setPublic, (err) => logCloudError('posts.public', err))
      );
      unsubs.push(
        db.collection('posts')
          .where('authorUid', '==', uid)
          .orderBy('createdAt', 'desc').limit(40)
          .onSnapshot(mergeSharedPosts.setOwn, (err) => logCloudError('posts.own', err))
      );
    } catch (err) { logCloudError('posts.subscribe', err); }
    // 5. Real-time Public Users Directory (never exposes email or private state)
    try {
      unsubs.push(
        db.collection('users_public').limit(60)
          .onSnapshot((snap) => {
            if (typeof state === 'undefined') return;
            snap.forEach((doc) => {
              if (doc.id === uid) return;
              const d = doc.data();
              const name = d.displayName || '';
              if (!name) return;
              const existing = state.members.find((m) => m.id === doc.id);
              const liveAvatar = d.avatar || { style: 'adventurer', seed: name, bg: '#EFECE4' };
              if (existing) {
                existing.name = name;
                existing.handle = d.handle || existing.handle;
                existing.avatar = liveAvatar;
                existing.bio = d.bio || '';
                existing.privacy = d.defaultPrivacy || 'public';
                existing.followersCount = d.followersCount || 0;
                existing.followingCount = d.followingCount || 0;
              } else {
                state.members.push({
                  id: doc.id,
                  name,
                  handle: d.handle || `@${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
                  bio: d.bio || '',
                  privacy: d.defaultPrivacy || 'public',
                  followersCount: d.followersCount || 0,
                  followingCount: d.followingCount || 0,
                  following: false,
                  avatar: liveAvatar,
                });
              }
            });
            if (typeof renderFeed === 'function') renderFeed();
            if (typeof renderGroups === 'function') renderGroups();
          }, (err) => logCloudError('users_public.listen', err))
      );
    } catch (err) { logCloudError('users_public.subscribe', err); }

    // 6. Real-time Shared Groups listener (auto-receives invites & live deletions!)
    try {
      unsubs.push(
        db.collection('groups').where('memberIds', 'array-contains', uid)
          .onSnapshot((snap) => {
            if (typeof state === 'undefined') return;
            snap.docChanges().forEach((change) => {
              const id = change.doc.id;
              if (change.type === 'removed') {
                state.groups = state.groups.filter((x) => x.id !== id);
                if (state.activeGroupId === id) {
                  state.activeGroupId = state.groups[0]?.id || null;
                }
                return;
              }
              const gRaw = { ...change.doc.data(), id };
              // Deduplicate memberIds (clean out legacy 'u_me' once real uid exists)
              const rawIds = Array.isArray(gRaw.memberIds) ? gRaw.memberIds : [];
              const mappedIds = rawIds.map((m) => (m === 'u_me' && uid ? uid : m)).filter(Boolean);
              const g = {
                ...gRaw,
                memberIds: Array.from(new Set(mappedIds)),
                tasks: (Array.isArray(gRaw.tasks) ? gRaw.tasks : []).map((tk) => ({
                  ...tk,
                  ownerId: tk.ownerId === 'u_me' && uid ? uid : tk.ownerId,
                })),
              };
              const idx = state.groups.findIndex((x) => x.id === id);
              if (idx >= 0) state.groups[idx] = g;
              else state.groups.push(g);
            });
            if (!state.activeGroupId && state.groups.length) state.activeGroupId = state.groups[0].id;
            if (typeof renderGroups === 'function') renderGroups();
            if (typeof renderTasks === 'function') renderTasks();
          }, () => {})
      );
      tryJoinFromUrl();
    } catch (err) {
      logCloudError('groups.subscribe', err);
    }
  }
  function sendNotif(targetUid, payload) {
    if (!db || !targetUid || targetUid === 'u_me') return;
    db.collection('users').doc(targetUid).collection('notifications').add({
      ...payload,
      timeLabel: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }),
      resolved: false,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    }).catch((err) => logCloudError('sendNotif', err));
  }

  function resolveNotif(notifId) {
    if (!db || !currentUid || !notifId) return;
    db.collection('users').doc(currentUid).collection('notifications').doc(notifId)
      .set({ resolved: true }, { merge: true }).catch((err) => logCloudError('resolveNotif', err));
  }

  function followUser(targetMember, meMember) {
    if (!db || !currentUid || !targetMember?.id || targetMember.id === 'u_me') return;
    const tid = targetMember.id;
    const batch = db.batch();
    batch.set(db.collection('users').doc(currentUid).collection('following').doc(tid), {
      name: targetMember.name || 'Friend',
      handle: targetMember.handle || '',
      avatar: targetMember.avatar || null,
      at: firebase.firestore.FieldValue.serverTimestamp(),
    });
    batch.set(db.collection('users').doc(tid).collection('followers').doc(currentUid), {
      name: meMember?.name || 'Friend',
      handle: meMember?.handle || '',
      avatar: meMember?.avatar || null,
      at: firebase.firestore.FieldValue.serverTimestamp(),
    });
    batch.commit().catch((err) => logCloudError('followUser', err, true));
  }

  function unfollowUser(targetUid) {
    if (!db || !currentUid || !targetUid || targetUid === 'u_me') return;
    const batch = db.batch();
    batch.delete(db.collection('users').doc(currentUid).collection('following').doc(targetUid));
    batch.delete(db.collection('users').doc(targetUid).collection('followers').doc(currentUid));
    batch.commit().catch((err) => logCloudError('unfollowUser', err, true));
  }

  function requestFollow(targetMember, meMember) {
    if (!db || !currentUid || !targetMember?.id || targetMember.id === 'u_me') return Promise.resolve(false);
    const tid = targetMember.id;
    return db.collection('users').doc(tid).collection('follow_requests').doc(currentUid).set({
      name: meMember?.name || 'Friend',
      handle: meMember?.handle || '',
      avatar: meMember?.avatar || null,
      at: firebase.firestore.FieldValue.serverTimestamp(),
    }).then(() => true).catch((err) => {
      logCloudError('requestFollow', err, true);
      return false;
    });
  }

  function cancelFollowRequest(targetUid) {
    if (!db || !currentUid || !targetUid || targetUid === 'u_me') return Promise.resolve(false);
    return db.collection('users').doc(targetUid).collection('follow_requests').doc(currentUid).delete()
      .then(() => true)
      .catch((err) => {
        logCloudError('cancelFollowRequest', err, true);
        return false;
      });
  }

  function declineFollowRequest(fromUid) {
    if (!db || !currentUid || !fromUid) return Promise.resolve(false);
    return db.collection('users').doc(currentUid).collection('follow_requests').doc(fromUid).delete()
      .then(() => true)
      .catch((err) => {
        logCloudError('declineFollowRequest', err, true);
        return false;
      });
  }

  function acceptFollower(fromUid, fromName) {
    if (!db || !currentUid || !fromUid) return Promise.resolve(false);
    const batch = db.batch();
    batch.set(db.collection('users').doc(currentUid).collection('followers').doc(fromUid), {
      name: fromName || 'Friend',
      at: firebase.firestore.FieldValue.serverTimestamp(),
    });
    batch.set(db.collection('users').doc(fromUid).collection('following').doc(currentUid), {
      name: getMe()?.name || 'Friend',
      handle: getMe()?.handle || '',
      avatar: getMe()?.avatar || null,
      at: firebase.firestore.FieldValue.serverTimestamp(),
    });
    batch.delete(db.collection('users').doc(currentUid).collection('follow_requests').doc(fromUid));
    return batch.commit().then(() => true).catch((err) => {
      logCloudError('acceptFollower', err, true);
      return false;
    });
  }

  async function publishPost(post, meMember) {
    if (!db || !currentUid || !post || post.visibility === 'private') return;
    const cloudImg = await compressForCloud(post.imageData, 640, 0.68);
    db.collection('posts').doc(post.id).set({
      authorUid: currentUid,
      authorName: meMember?.name || 'Friend',
      authorHandle: meMember?.handle || '@friend',
      authorAvatar: meMember?.avatar || null,
      groupId: post.groupId || null,
      taskTitle: post.taskTitle || 'Update',
      caption: post.caption || '',
      imageData: cloudImg,
      link: post.link || '',
      createdAtMs: post.createdAtMs || Date.now(),
      timeLabel: post.timeLabel || new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }),
      month: post.month || 'Dec 2026',
      visibility: post.visibility || 'public',
      song: post.song || null,
      taggedIds: post.taggedIds || [],
      likedBy: [],
      repostedBy: [],
      viewedBy: [],
      likes: 0,
      reposts: 0,
      comments: [],
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    }).catch((err) => logCloudError('publishPost', err, true));
  }

  function toggleSharedLike(postId, isNowLiked, postAuthorUid, postCaption) {
    if (!db || !currentUid || !postId) return;
    db.collection('posts').doc(postId).set({
      likedBy: isNowLiked
        ? firebase.firestore.FieldValue.arrayUnion(currentUid)
        : firebase.firestore.FieldValue.arrayRemove(currentUid),
      likes: firebase.firestore.FieldValue.increment(isNowLiked ? 1 : -1),
    }, { merge: true }).catch((err) => logCloudError('toggleSharedLike', err, true));
    if (isNowLiked && postAuthorUid && postAuthorUid !== currentUid && postAuthorUid !== 'u_me') {
      const me = getMe();
      const shortCap = (postCaption || '').slice(0, 38);
      sendNotif(postAuthorUid, {
        type: 'like',
        fromUid: currentUid,
        fromName: me?.name || 'Someone',
        text: `liked your update${shortCap ? `: "${shortCap}"` : '.'}`,
      });
    }
  }

  function addSharedComment(postId, commentObj, postAuthorUid) {
    if (!db || !currentUid || !postId || !commentObj) return;
    db.collection('posts').doc(postId).set({
      comments: firebase.firestore.FieldValue.arrayUnion({
        ...commentObj,
        authorUid: currentUid,
        authorName: getMe()?.name || 'Someone',
      }),
    }, { merge: true }).catch((err) => logCloudError('addSharedComment', err, true));
    if (postAuthorUid && postAuthorUid !== currentUid && postAuthorUid !== 'u_me') {
      sendNotif(postAuthorUid, {
        type: 'comment',
        fromUid: currentUid,
        fromName: getMe()?.name || 'Someone',
        text: `commented: "${String(commentObj.text || '').slice(0, 48)}"`,
      });
    }
  }

  function toggleSharedRepost(postId, isNowReposted, postAuthorUid, postCaption) {
    if (!db || !currentUid || !postId) return;
    db.collection('posts').doc(postId).set({
      repostedBy: isNowReposted
        ? firebase.firestore.FieldValue.arrayUnion(currentUid)
        : firebase.firestore.FieldValue.arrayRemove(currentUid),
      reposts: firebase.firestore.FieldValue.increment(isNowReposted ? 1 : -1),
    }, { merge: true }).catch((err) => logCloudError('toggleSharedRepost', err, true));
    if (isNowReposted && postAuthorUid && postAuthorUid !== currentUid && postAuthorUid !== 'u_me') {
      const shortCap = (postCaption || '').slice(0, 38);
      sendNotif(postAuthorUid, {
        type: 'repost',
        fromUid: currentUid,
        fromName: getMe()?.name || 'Someone',
        text: `reposted your update${shortCap ? `: "${shortCap}"` : '.'}`,
      });
    }
  }

  function updateSharedPost(postId, patch) {
    if (!db || !currentUid || !postId || !patch) return;
    if (patch.visibility === 'private') {
      db.collection('posts').doc(postId).delete().catch((err) => logCloudError('updateSharedPost.deletePrivate', err, true));
      return;
    }
    db.collection('posts').doc(postId).set(patch, { merge: true }).catch((err) => logCloudError('updateSharedPost', err, true));
  }

  function deleteSharedPost(postId) {
    if (!db || !currentUid || !postId) return;
    db.collection('posts').doc(postId).delete().catch((err) => logCloudError('deleteSharedPost', err, true));
  }

  async function applySignedInUser(user) {
    if (!user || typeof state === 'undefined') return;
    const reqUid = user.uid;
    const reqEpoch = ++authEpoch;
    currentUid = reqUid;
    startRealtimeListeners(reqUid);

    const remote = await pullUserDoc(reqUid);
    // Guard against async race: user signed out or switched accounts while awaiting Firestore
    if (reqEpoch !== authEpoch || currentUid !== reqUid) return;
    if (remote && remote.state && remote.state.onboarded) {
      state = { ...clone(DEFAULT_STATE), ...remote.state, signedIn: true, accountEmail: user.email || remote.state.accountEmail };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      renderAll();
      return;
    }

    // Brand-new account (or wiped Firebase database): ALWAYS reset to a fresh setup flow!
    const keepLang = state.lang || 'en';
    const keepTheme = state.theme || 'light';
    try {
      localStorage.removeItem('pakt_perms_asked_v1');
      localStorage.removeItem('showd_tips_seen_v1');
      localStorage.removeItem('showd_tour_done_v1');
    } catch (err) {
      logCloudError('onboarding.clearStorage', err);
    }
    state = clone(DEFAULT_STATE);
    state.lang = keepLang;
    state.theme = keepTheme;
    state.accountEmail = user.email || '';
    state.signedIn = true;
    state.onboarded = false;

    const me = getMe();
    const gName = user.displayName || (user.email ? user.email.split('@')[0] : '');
    if (gName) {
      me.name = gName.split(' ')[0].slice(0, 16);
      me.handle = `@${me.name.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'user'}`;
    } else {
      me.name = '';
      me.handle = '@';
    }
    if (user.photoURL) me.avatar.rawPhoto = user.photoURL;
    save();

    if (typeof startOnboarding === 'function') startOnboarding();
    else renderAll();
  }

  auth.onAuthStateChanged((user) => {
    if (user) applySignedInUser(user);
    else { authEpoch++; clearUnsubs(); clearTimeout(syncTimer); currentUid = null; }
  });

  // Google Sign-In
  const gBtn = document.getElementById('loginGoogleBtn');
  if (gBtn) {
    const freshG = gBtn.cloneNode(true);
    gBtn.replaceWith(freshG);
    freshG.addEventListener('click', async () => {
      const provider = new firebase.auth.GoogleAuthProvider();
      try {
        await auth.signInWithPopup(provider);
        toastSafe('Signed in with Google');
        // onAuthStateChanged handles applySignedInUser() automatically (avoids double listeners)
      } catch (err) {
        if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment')) {
          try { await auth.signInWithRedirect(provider); } catch (e2) { toastSafe(e2.message || 'Google sign-in failed'); }
        } else {
          toastSafe(err?.message || 'Google sign-in cancelled');
        }
      }
    });
  }

  // Email/Password Sign-In
  const emailForm = document.getElementById('authEmailForm');
  if (emailForm) {
    const freshForm = emailForm.cloneNode(true);
    emailForm.replaceWith(freshForm);
    freshForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('authIdentifier').value.trim();
      const pass = document.getElementById('authPassword').value;
      if (!email) return;
      if (email.includes('@') && pass && pass.length >= 6) {
        try {
          await auth.signInWithEmailAndPassword(email, pass);
          // onAuthStateChanged handles applySignedInUser() automatically
        } catch (err) {
          if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
            try {
              await auth.createUserWithEmailAndPassword(email, pass);
              toastSafe('Account created');
              // onAuthStateChanged handles applySignedInUser() automatically
            } catch (e2) { toastSafe(e2.message || 'Check your email & password'); }
          } else toastSafe(err.message || 'Sign-in failed');
        }
      } else {
        toastSafe('Enter a valid email and password (min. 6 chars)');
      }
    });
  }

  document.getElementById('signOutBtn')?.addEventListener('click', () => {
    clearUnsubs();
    saveGcalToken('');
    try {
      localStorage.removeItem('showd_sp_token_v1');
      localStorage.removeItem('pakt_pending_join');
      localStorage.removeItem(GCAL_TOKEN_KEY);
      sessionStorage.removeItem('showd_sp_pkce_v1');
      sessionStorage.removeItem('showd_sp_oauth_state_v1');
      if (typeof state !== 'undefined' && typeof DEFAULT_STATE !== 'undefined' && typeof STORAGE_KEY !== 'undefined') {
        const keepLang = state.lang || 'en';
        const keepTheme = state.theme || 'light';
        state = clone(DEFAULT_STATE);
        state.lang = keepLang;
        state.theme = keepTheme;
        state.signedIn = false;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch (err) {
      logCloudError('signOut.clearStorage', err);
    }
    if (window.showdSpotify?.updateStatusUI) window.showdSpotify.updateStatusUI();
    auth.signOut().catch((err) => logCloudError('signOut', err));
  });

  function syncGroup(group) {
    if (!db || !currentUid || !group?.id) return;
    const rawIds = Array.isArray(group.memberIds) ? group.memberIds : [];
    const memberIds = Array.from(new Set([
      ...rawIds.map((m) => (m === 'u_me' ? currentUid : m)).filter(Boolean),
      currentUid,
    ]));
    const cleanGroup = JSON.parse(JSON.stringify(group));
    if (Array.isArray(cleanGroup.tasks)) {
      cleanGroup.tasks = cleanGroup.tasks.map((tk) => ({
        ...tk,
        ownerId: tk.ownerId === 'u_me' ? currentUid : tk.ownerId,
      }));
    }
    db.collection('groups').doc(group.id).set({
      ...cleanGroup,
      memberIds,
      ownerUid: cleanGroup.ownerUid || currentUid,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    }, { merge: true }).catch((err) => logCloudError('syncGroup', err, true));
  }

  function generateInviteToken() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const arr = new Uint8Array(24);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => chars[b % chars.length]).join('');
  }

  async function createGroupInvite(group, { maxUses = null, expiresInDays = 7 } = {}) {
    if (!db || !currentUid || !group?.id) return '';
    const token = generateInviteToken();
    const days = Math.min(90, Math.max(1, Number(expiresInDays) || 7));
    const expiresAt = firebase.firestore.Timestamp.fromMillis(Date.now() + days * 24 * 60 * 60 * 1000);
    const normalizedMax = maxUses === null || maxUses === undefined
      ? null
      : Math.min(200, Math.max(1, Math.round(Number(maxUses) || 1)));
    try {
      await db.collection('group_invites').doc(token).set({
        groupId: group.id,
        ownerUid: group.ownerUid || currentUid,
        groupName: String(group.name || 'Group').slice(0, 120),
        expiresAt,
        revoked: false,
        useCount: 0,
        maxUses: normalizedMax,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      });
      return token;
    } catch (err) {
      logCloudError('createGroupInvite', err, true);
      return '';
    }
  }

  // Capture ?invite=<token> (or legacy ?join=<groupId>) immediately so it survives login & onboarding
  const PENDING_JOIN_KEY = 'pakt_pending_join';
  const initParams = new URLSearchParams(window.location.search);
  const initInviteParam = initParams.get('invite');
  if (initInviteParam) {
    localStorage.setItem(PENDING_JOIN_KEY, initInviteParam);
    const tagline = document.querySelector('.auth-brand .meta');
    if (tagline) tagline.textContent = "You're invited to a group on showd. Sign in to join!";
  } else if (initParams.get('join')) {
    const tagline = document.querySelector('.auth-brand .meta');
    if (tagline) tagline.textContent = 'Ask the group owner for a fresh invite link.';
  }

  async function tryJoinFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('invite') || localStorage.getItem(PENDING_JOIN_KEY);
    if (!token || !db || !currentUid) return;
    try {
      const invRef = db.collection('group_invites').doc(token);
      const result = await db.runTransaction(async (tx) => {
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists) return { status: 'invalid' };
        const inv = invSnap.data();
        const expMs = inv.expiresAt && typeof inv.expiresAt.toMillis === 'function' ? inv.expiresAt.toMillis() : 0;
        if (inv.revoked || (expMs && expMs <= Date.now())) return { status: 'expired' };
        const joinId = inv.groupId;

        // Check Firestore directly as source of truth (never trust stale local state.groups)
        const groupRef = db.collection('groups').doc(joinId);
        let alreadyMember = false;
        try {
          const gSnap = await tx.get(groupRef);
          alreadyMember = gSnap.exists;
        } catch {
          // Non-members cannot read /groups/{id} (member-only get rule), which proves they are NOT a member
          alreadyMember = false;
        }
        if (alreadyMember) {
          return { status: 'already_member', joinId, groupName: inv.groupName || 'group' };
        }

        if (inv.maxUses !== null && inv.maxUses !== undefined && (inv.useCount || 0) >= inv.maxUses) {
          return { status: 'maxed' };
        }
        tx.update(groupRef, {
          memberIds: firebase.firestore.FieldValue.arrayUnion(currentUid),
          lastInviteToken: token,
        });
        tx.update(invRef, {
          useCount: (inv.useCount || 0) + 1,
        });
        return { status: 'joined', joinId, groupName: inv.groupName || 'group' };
      });

      localStorage.removeItem(PENDING_JOIN_KEY);
      window.history.replaceState({}, document.title, window.location.pathname);

      if (result.status === 'invalid') return toastSafe('Invite link is invalid or expired');
      if (result.status === 'expired') return toastSafe('This invite link has expired or been revoked');
      if (result.status === 'maxed') return toastSafe('This invite link has reached its usage limit');

      if (typeof state !== 'undefined') {
        state.activeGroupId = result.joinId;
        state.activeTab = 'groups';
        save();
        renderAll();
      }
      toastSafe(result.status === 'already_member'
        ? `You're already in "${result.groupName}"`
        : `Joined "${result.groupName}"!`);
    } catch (err) {
      logCloudError('tryJoinFromUrl', err, true);
    }
  }

  async function deleteGroup(group) {
    if (!db || !currentUid || !group?.id) return;
    try {
      if (!group.ownerUid || group.ownerUid === currentUid) {
        await db.collection('groups').doc(group.id).delete();
      } else {
        await db.collection('groups').doc(group.id).set({
          memberIds: firebase.firestore.FieldValue.arrayRemove(currentUid),
        }, { merge: true });
      }
    } catch (err) {
      logCloudError('deleteGroup', err, true);
    }
  }

  const GCAL_TOKEN_KEY = 'pakt_gcal_token_v1';

  function getGcalToken() {
    try {
      const raw = JSON.parse(localStorage.getItem(GCAL_TOKEN_KEY) || 'null');
      if (!raw?.token) return '';
      if (raw.exp && Date.now() > raw.exp) {
        localStorage.removeItem(GCAL_TOKEN_KEY);
        return '';
      }
      return raw.token;
    } catch { return ''; }
  }

  function saveGcalToken(token) {
    try {
      if (token) {
        localStorage.setItem(GCAL_TOKEN_KEY, JSON.stringify({ token, exp: Date.now() + 50 * 60 * 1000 }));
      } else {
        localStorage.removeItem(GCAL_TOKEN_KEY);
      }
    } catch (err) {
      logCloudError('gcal.saveToken', err);
    }
  }

  async function connectGoogleCalendar() {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/calendar.events');
    try {
      const res = await auth.signInWithPopup(provider);
      const token = res?.credential?.accessToken || '';
      if (!token) {
        toastSafe('Google Calendar access token not returned');
        return false;
      }
      saveGcalToken(token);
      if (typeof state !== 'undefined') {
        state.gcalConnected = true;
        if (typeof save === 'function') save();
        if (typeof renderTasks === 'function') renderTasks();
      }
      toastSafe('Google Calendar connected!');
      return true;
    } catch (err) {
      toastSafe(err?.message || 'Could not connect Google Calendar');
      return false;
    }
  }

  function disconnectGoogleCalendar() {
    saveGcalToken('');
    if (typeof state !== 'undefined') {
      state.gcalConnected = false;
      if (typeof save === 'function') save();
      if (typeof renderTasks === 'function') renderTasks();
    }
    toastSafe('Google Calendar disconnected');
  }

  async function pushEventToGCal({ title, due, description = '' }) {
    const token = getGcalToken();
    if (!token || !title || !due) return { ok: false, reason: 'no_token_or_due' };
    const startDate = new Date(due);
    if (Number.isNaN(startDate.getTime())) return { ok: false, reason: 'bad_date' };
    const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
    try {
      const r = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          summary: title,
          description: description || 'Synced from showd.',
          start: { dateTime: startDate.toISOString() },
          end: { dateTime: endDate.toISOString() },
        }),
      });
      if (r.status === 401) {
        saveGcalToken('');
        if (typeof state !== 'undefined') {
          state.gcalConnected = false;
          if (typeof renderTasks === 'function') renderTasks();
        }
        return { ok: false, reason: 'expired' };
      }
      if (!r.ok) {
        const txt = await r.text().catch(() => '');
        return { ok: false, reason: txt.slice(0, 140) || `HTTP ${r.status}` };
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: String(e?.message || e) };
    }
  }

  function markPostViewed(postId) {
    if (!db || !currentUid || !postId) return;
    db.collection('posts').doc(postId).set({
      viewedBy: firebase.firestore.FieldValue.arrayUnion(currentUid),
    }, { merge: true }).catch((err) => logCloudError('markPostViewed', err));
  }

  window.paktFirebase = {
    auth,
    db,
    sendNotif,
    resolveNotif,
    followUser,
    requestFollow,
    cancelFollowRequest,
    declineFollowRequest,
    unfollowUser,
    acceptFollower,
    createGroupInvite,
    publishPost,
    toggleSharedLike,
    addSharedComment,
    toggleSharedRepost,
    markPostViewed,
    updateSharedPost,
    deleteSharedPost,
    syncGroup,
    deleteGroup,
    tryJoinFromUrl,
    getGcalToken,
    connectGoogleCalendar,
    disconnectGoogleCalendar,
    pushEventToGCal,
    pushNow: () => pushStateNow(typeof state !== 'undefined' ? state : null),
  };
})();
