/* Real Spotify Web API (OAuth 2.0 PKCE) — Instagram-style music picker sheet */
(function () {
  const CLIENT_ID = '74589a2788df4705b5d7f9e1bc4da717';
  const REDIRECT_URI = window.location.origin + '/';
  const SCOPES = 'user-read-recently-played user-read-currently-playing user-top-read user-library-read';
  const TOKEN_KEY = 'pakt_spotify_token';
  const EXP_KEY = 'pakt_spotify_exp';
  const VERIFIER_KEY = 'pakt_spotify_verifier';

  let selectedSpotifyTrack = null;
  let activeSpTab = 'recent';
  let searchTimer = null;

  function randomStr(len = 64) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const arr = crypto.getRandomValues(new Uint8Array(len));
    return Array.from(arr, (x) => chars[x % chars.length]).join('');
  }

  async function sha256Base64Url(plain) {
    const data = new TextEncoder().encode(plain);
    const hash = await crypto.subtle.digest('SHA-256', data);
    return btoa(String.fromCharCode(...new Uint8Array(hash)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  function getToken() {
    const tok = localStorage.getItem(TOKEN_KEY);
    const exp = Number(localStorage.getItem(EXP_KEY) || 0);
    if (!tok || Date.now() > exp) return null;
    return tok;
  }

  function fmtDur(ms) {
    if (!ms) return '';
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function setStatus(msg) {
    const el = document.getElementById('spStatusNote');
    if (!el) return;
    if (!msg) { el.style.display = 'none'; el.textContent = ''; return; }
    el.style.display = 'block';
    el.textContent = msg;
  }

  async function startSpotifyLogin() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EXP_KEY);
    const verifier = randomStr(64);
    const challenge = await sha256Base64Url(verifier);
    localStorage.setItem(VERIFIER_KEY, verifier);
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: CLIENT_ID,
      scope: SCOPES,
      redirect_uri: REDIRECT_URI,
      code_challenge_method: 'S256',
      code_challenge: challenge,
      show_dialog: 'true',
    });
    window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
  }

  async function handleOAuthCallback() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (!code) return;
    const verifier = localStorage.getItem(VERIFIER_KEY);
    if (!verifier) return;

    try {
      const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: CLIENT_ID,
          grant_type: 'authorization_code',
          code,
          redirect_uri: REDIRECT_URI,
          code_verifier: verifier,
        }),
      });
      const data = await res.json();
      if (data.access_token) {
        localStorage.setItem(TOKEN_KEY, data.access_token);
        localStorage.setItem(EXP_KEY, String(Date.now() + (data.expires_in - 60) * 1000));
        if (typeof state !== 'undefined') {
          state.spotifyConnected = true;
          if (typeof save === 'function') save();
          if (typeof renderYou === 'function') renderYou();
        }
        if (typeof toast === 'function') toast('Spotify connected!');
      } else {
        if (typeof toast === 'function') toast(data.error_description || 'Spotify login failed');
      }
    } catch {
      if (typeof toast === 'function') toast('Spotify login failed');
    } finally {
      localStorage.removeItem(VERIFIER_KEY);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }

  async function spFetch(path) {
    const tok = getToken();
    if (!tok) return { error: 'no_token' };
    try {
      const res = await fetch(`https://api.spotify.com/v1${path}`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (res.status === 204) return { data: null };
      if (res.status === 401) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(EXP_KEY);
        return { error: 'expired' };
      }
      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        return { error: `http_${res.status}`, detail: bodyText.slice(0, 180) };
      }
      return { data: await res.json() };
    } catch {
      return { error: 'network' };
    }
  }

  async function showErrorIfAny(res) {
    if (!res?.error) { setStatus(''); return false; }
    const box = document.getElementById('spResultsList');
    const loginCta = document.getElementById('spConnectInlineBtn');
    if (box) box.innerHTML = '';

    if (res.error === 'expired' || res.error === 'no_token') {
      if (loginCta) {
        loginCta.style.display = 'block';
        loginCta.textContent = 'Connect Spotify';
      }
      setStatus('Connect Spotify to browse your recent, top, or saved songs.');
      return true;
    }

    // You DO have a token — don't loop Reconnect unnecessarily on 403!
    if (loginCta) loginCta.style.display = 'none';
    if (res.error === 'http_403') {
      setStatus(`Spotify 403: ${res.detail || 'This Spotify account is not in User Management (add its exact email in developer.spotify.com/dashboard).'}`);
    } else if (res.detail) {
      setStatus(`Spotify (${res.error}): ${res.detail}`);
    } else {
      setStatus(`Spotify error (${res.error}).`);
    }
    return true;
  }

  function renderTrackResults(tracks) {
    const container = document.getElementById('spResultsList');
    if (!container) return;
    if (!tracks.length) {
      container.innerHTML = `<p class="meta" style="padding:10px 4px">No tracks found.</p>`;
      return;
    }
    container.innerHTML = tracks
      .map((tr) => {
        const artist = (tr.artists || []).map((a) => a.name).join(', ');
        const art = tr.album?.images?.[2]?.url || tr.album?.images?.[1]?.url || tr.album?.images?.[0]?.url || '';
        const dur = fmtDur(tr.duration_ms);
        const payload = encodeURIComponent(JSON.stringify({
          title: tr.name,
          artist,
          url: tr.external_urls?.spotify || 'https://open.spotify.com',
          previewUrl: tr.preview_url || '',
          art,
        }));
        return `
          <button type="button" class="sp-result-row" data-pick-sp="${payload}">
            ${art ? `<img class="sp-art" src="${art}" alt="" />` : `<span class="spotify-disc">♪</span>`}
            <div style="min-width:0;flex:1;text-align:left">
              <div class="spotify-title">${tr.name}</div>
              <div class="spotify-artist">${artist}${dur ? ' · ' + dur : ''}</div>
            </div>
          </button>`;
      })
      .join('');
  }

  async function loadTabTracks(tab = activeSpTab) {
    activeSpTab = tab;
    document.querySelectorAll('[data-sp-tab]').forEach((b) => b.classList.toggle('active', b.dataset.spTab === tab));
    const loginCta = document.getElementById('spConnectInlineBtn');
    const tok = getToken();
    if (!tok) {
      if (loginCta) loginCta.style.display = 'block';
      document.getElementById('spResultsList').innerHTML = '';
      setStatus('Connect Spotify to pick from your recent, top, or saved songs.');
      return;
    }
    if (loginCta) loginCta.style.display = 'none';
    setStatus('Loading…');

    if (tab === 'recent') {
      const tracks = [];
      const seen = new Set();
      const np = await spFetch('/me/player/currently-playing');
      if (np.error === 'expired' || np.error?.startsWith('http_403')) return showErrorIfAny(np);
      if (np.data?.item?.id) { seen.add(np.data.item.id); tracks.push(np.data.item); }
      const rec = await spFetch('/me/player/recently-played?limit=15');
      if (showErrorIfAny(rec)) return;
      (rec.data?.items || []).forEach((it) => {
        if (it?.track?.id && !seen.has(it.track.id)) { seen.add(it.track.id); tracks.push(it.track); }
      });
      setStatus('');
      return renderTrackResults(tracks);
    }
    if (tab === 'top') {
      const top = await spFetch('/me/top/tracks?limit=15');
      if (showErrorIfAny(top)) return;
      setStatus('');
      return renderTrackResults(top.data?.items || []);
    }
    const saved = await spFetch('/me/tracks?limit=15');
    if (showErrorIfAny(saved)) return;
    setStatus('');
    return renderTrackResults((saved.data?.items || []).map((it) => it.track).filter(Boolean));
  }

  function wireUI() {
    const spBtn = document.getElementById('connectSpotifyBtn');
    if (spBtn) {
      const fresh = spBtn.cloneNode(true);
      spBtn.replaceWith(fresh);
      fresh.addEventListener('click', () => {
        if (getToken()) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(EXP_KEY);
          if (typeof state !== 'undefined') { state.spotifyConnected = false; save(); renderYou(); }
          if (typeof toast === 'function') toast('Spotify disconnected');
        } else {
          startSpotifyLogin();
        }
      });
    }

    document.getElementById('openMusicSheetBtn')?.addEventListener('click', () => {
      document.getElementById('musicSheet').classList.add('open');
      loadTabTracks(activeSpTab);
    });

    document.getElementById('spConnectInlineBtn')?.addEventListener('click', startSpotifyLogin);

    document.querySelectorAll('[data-sp-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('spSearchInput').value = '';
        loadTabTracks(btn.dataset.spTab);
      });
    });

    document.getElementById('spSearchInput')?.addEventListener('input', (e) => {
      const q = e.target.value.trim();
      clearTimeout(searchTimer);
      if (!q) return loadTabTracks(activeSpTab);
      searchTimer = setTimeout(async () => {
        setStatus('Searching…');
        const res = await spFetch(`/search?type=track&limit=12&q=${encodeURIComponent(q)}`);
        if (showErrorIfAny(res)) return;
        setStatus('');
        renderTrackResults(res.data?.tracks?.items || []);
      }, 300);
    });

    document.addEventListener('click', (e) => {
      const row = e.target.closest('[data-pick-sp]');
      if (!row) return;
      try {
        selectedSpotifyTrack = JSON.parse(decodeURIComponent(row.dataset.pickSp));
        const lbl = document.getElementById('musicTriggerLabel');
        if (lbl) lbl.textContent = `${selectedSpotifyTrack.title} · ${selectedSpotifyTrack.artist}`;
        const badge = document.getElementById('spSelectedBadge');
        if (badge) {
          badge.style.display = 'flex';
          badge.innerHTML = `<span class="meta">♪ <strong>${selectedSpotifyTrack.title}</strong> · ${selectedSpotifyTrack.artist}</span><button type="button" class="mini-icon-del" id="spClearTrackBtn">×</button>`;
          badge.querySelector('#spClearTrackBtn')?.addEventListener('click', () => {
            selectedSpotifyTrack = null;
            badge.style.display = 'none';
            if (lbl) lbl.textContent = 'Add music from Spotify';
          });
        }
        const urlInput = document.getElementById('postSpotifyUrl');
        if (urlInput) urlInput.value = selectedSpotifyTrack.url;
        document.getElementById('musicSheet').classList.remove('open');
      } catch {}
    });

    document.getElementById('postForm')?.addEventListener('submit', () => {
      if (!selectedSpotifyTrack) return;
      const chosen = { ...selectedSpotifyTrack };
      selectedSpotifyTrack = null;
      const lbl = document.getElementById('musicTriggerLabel');
      if (lbl) lbl.textContent = 'Add music from Spotify';
      const badge = document.getElementById('spSelectedBadge');
      if (badge) badge.style.display = 'none';
      setTimeout(() => {
        if (typeof state !== 'undefined' && state.posts[0]) {
          state.posts[0].song = chosen;
          if (typeof save === 'function') save();
          if (typeof renderFeed === 'function') renderFeed();
        }
      }, 80);
    });

    if (getToken() && typeof state !== 'undefined') {
      state.spotifyConnected = true;
      if (typeof renderYou === 'function') renderYou();
    }
  }

  handleOAuthCallback().then(wireUI);
  window.paktSpotify = { getToken, startSpotifyLogin, loadTabTracks };
})();
