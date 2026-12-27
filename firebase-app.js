/* Real Firebase Auth (Google + Email/Password) & Firestore sync for pakt. */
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
  let syncTimer = null;

  function toastSafe(msg) {
    if (typeof toast === 'function') toast(msg);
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

  function pushStateNow(st) {
    if (!db || !currentUid || !st) return;
    try {
      const clean = JSON.parse(JSON.stringify(st));
      // Keep Firestore document lean (skip giant inline base64 images if oversized)
      if (Array.isArray(clean.posts)) {
        clean.posts = clean.posts.map((p) =>
          p.imageData && p.imageData.length > 180000 ? { ...p, imageData: null } : p
        );
      }
      const me = (clean.members || []).find((m) => m.id === clean.userId) || {};
      if (me.avatar?.rawPhoto && me.avatar.rawPhoto.length > 120000) {
        me.avatar = { ...me.avatar, rawPhoto: null };
      }
      db.collection('users').doc(currentUid).set(
        {
          displayName: me.name || auth.currentUser?.displayName || '',
          handle: me.handle || '',
          email: auth.currentUser?.email || clean.accountEmail || '',
          avatar: me.avatar || null,
          bio: clean.bio || '',
          state: clean,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      ).catch((err) => {
        console.warn('Firestore sync error:', err?.code || err?.message);
      });
    } catch (err) {
      console.warn('Firestore serialize error:', err);
    }
  }

  function schedulePush(st) {
    if (!db || !currentUid) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => pushStateNow(st), 700);
  }

  // Direct hook called by app.js save()
  window.__paktSync = schedulePush;

  async function applySignedInUser(user) {
    if (!user || typeof state === 'undefined') return;
    currentUid = user.uid;

    const remote = await pullUserDoc(user.uid);
    if (remote && remote.state && remote.state.onboarded) {
      state = { ...clone(DEFAULT_STATE), ...remote.state, signedIn: true, accountEmail: user.email || remote.state.accountEmail };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      renderAll();
      return;
    }

    const me = getMe();
    const gName = user.displayName || (user.email ? user.email.split('@')[0] : '');
    state.accountEmail = user.email || user.phoneNumber || state.accountEmail;
    state.signedIn = true;
    if (!me.name && gName) {
      me.name = gName.split(' ')[0].slice(0, 16);
      me.handle = `@${me.name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'me'}`;
    }
    if (user.photoURL && !me.avatar.rawPhoto) {
      me.avatar.rawPhoto = user.photoURL;
    }
    // Write user doc immediately on login so they appear right away in Firestore & Search!
    pushStateNow(state);

    if (typeof startOnboarding === 'function' && !state.onboarded) {
      startOnboarding();
    } else {
      save();
      renderAll();
    }
  }

  auth.onAuthStateChanged((user) => {
    if (user) {
      applySignedInUser(user);
    } else {
      currentUid = null;
    }
  });

  // Google Sign-In
  const gBtn = document.getElementById('loginGoogleBtn');
  if (gBtn) {
    const freshG = gBtn.cloneNode(true);
    gBtn.replaceWith(freshG);
    freshG.addEventListener('click', async () => {
      const provider = new firebase.auth.GoogleAuthProvider();
      try {
        const res = await auth.signInWithPopup(provider);
        toastSafe('Signed in with Google');
        await applySignedInUser(res.user);
      } catch (err) {
        if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment')) {
          try { await auth.signInWithRedirect(provider); } catch (e2) { toastSafe(e2.message || 'Google sign-in failed'); }
        } else if (err && err.code === 'auth/unauthorized-domain') {
          toastSafe('Add this domain in Firebase → Auth → Authorized domains');
        } else {
          toastSafe(err?.message || 'Google sign-in cancelled');
        }
      }
    });
  }

  // Email/Password Sign-In (auto-creates account if new)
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
          const res = await auth.signInWithEmailAndPassword(email, pass);
          await applySignedInUser(res.user);
        } catch (err) {
          if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
            try {
              const created = await auth.createUserWithEmailAndPassword(email, pass);
              toastSafe('Account created');
              await applySignedInUser(created.user);
            } catch (e2) {
              toastSafe(e2.message || 'Check your email & password');
            }
          } else {
            toastSafe(err.message || 'Sign-in failed');
          }
        }
      } else {
        state.accountEmail = email;
        if (typeof startOnboarding === 'function') startOnboarding();
      }
    });
  }

  // Sign out cleanly
  document.getElementById('signOutBtn')?.addEventListener('click', () => {
    auth.signOut().catch(() => {});
  });

  window.paktFirebase = { auth, db, pushNow: () => pushStateNow(typeof state !== 'undefined' ? state : null) };
})();
