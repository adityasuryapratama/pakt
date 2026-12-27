/* Real Spotify Web API (OAuth 2.0 PKCE) for pakt. — zero backend required */
(function () {
  const CLIENT_ID = '74589a2788df4705b5d7f9e1bc4da717';
  const REDIRECT_URI = window.location.origin + '/';
  const SCOPES = 'user-read-recently-played user-read-currently-playing user-top-read';
  const TOKEN_KEY = 'pakt_spotify_token';
  const EXP_KEY = 'pakt_spotify_exp';
  const VERIFIER_KEY = 'pakt_spotify_verifier';

  let selectedSpotifyTrack = null;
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

  async function startSpotifyLogin() {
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
    if (!tok) return null;
    try {
      const res = await fetch(`https://api.spotify.com/v1${path}`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  function renderTrackResults(tracks, container) {
    if (!container) return;
    if (!tracks.length) {
      container.innerHTML = `<p class="meta" style="padding:4px 0">No tracks found.</p>`;
      return;
    }
    container.innerHTML = tracks
      .map((tr) => {
        const artist = (tr.artists || []).map((a) => a.name).join(', ');
        const art = tr.album?.images?.[2]?.url || tr.album?.images?.[0]?.url || '';
        const payload = encodeURIComponent(
          JSON.stringify({
            title: tr.name,
            artist,
            url: tr.external_urls?.spotify || 'https://open.spotify.com',
            previewUrl: tr.preview_url || '',
            art,
          })
        );
        return `
          <button type="button" class="sp-result-row" data-pick-sp="${payload}">
            ${art ? `<img class="sp-art" src="${art}" alt="" />` : `<span class="spotify-disc">♪</span>`}
            <div style="min-width:0;text-align:left">
              <div class="spotify-title">${tr.name}</div>
              <div class="spotify-artist">${artist}</div>
            </div>
          </button>`;
      })
      .join('');
  }

  async function loadRecentIntoPicker() {
    const box = document.getElementById('spResultsList');
    const loginCta = document.getElementById('spConnectInlineBtn');
    const searchInp = document.getElementById('spSearchInput');
    const fallbackUrl = document.getElementById('postSpotifyUrl');
    const tok = getToken();
    if (!box) return;

    if (!tok) {
      if (loginCta) loginCta.style.display = 'inline-flex';
      if (searchInp) searchInp.style.display = 'none';
      if (fallbackUrl) fallbackUrl.style.display = 'block';
      box.innerHTML = '';
      return;
    }
    if (loginCta) loginCta.style.display = 'none';
    if (searchInp) searchInp.style.display = 'block';
    if (fallbackUrl) fallbackUrl.style.display = 'none';

    const tracks = [];
    const seen = new Set();
    const nowPlaying = await spFetch('/me/player/currently-playing');
    if (nowPlaying?.item?.id) {
      seen.add(nowPlaying.item.id);
      tracks.push(nowPlaying.item);
    }
    const recent = await spFetch('/me/player/recently-played?limit=6');
    (recent?.items || []).forEach((it) => {
      if (it?.track?.id && !seen.has(it.track.id)) {
        seen.add(it.track.id);
        tracks.push(it.track);
      }
    });
    if (tracks.length) {
      renderTrackResults(tracks, box);
    } else {
      const top = await spFetch('/me/top/tracks?limit=5');
      renderTrackResults(top?.items || [], box);
    }
  }

  function wireUI() {
    // Override Settings Spotify button to real OAuth login / disconnect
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

    const inlineBtn = document.getElementById('spConnectInlineBtn');
    if (inlineBtn) inlineBtn.addEventListener('click', startSpotifyLogin);

    const searchInp = document.getElementById('spSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', (e) => {
        const q = e.target.value.trim();
        clearTimeout(searchTimer);
        if (!q) return loadRecentIntoPicker();
        searchTimer = setTimeout(async () => {
          const data = await spFetch(`/search?type=track&limit=5&q=${encodeURIComponent(q)}`);
          renderTrackResults(data?.tracks?.items || [], document.getElementById('spResultsList'));
        }, 320);
      });
    }

    // Track pick delegation
    document.addEventListener('click', (e) => {
      const row = e.target.closest('[data-pick-sp]');
      if (!row) return;
      try {
        selectedSpotifyTrack = JSON.parse(decodeURIComponent(row.dataset.pickSp));
        const badge = document.getElementById('spSelectedBadge');
        if (badge) {
          badge.style.display = 'flex';
          badge.innerHTML = `<span class="meta">♪ <strong>${selectedSpotifyTrack.title}</strong> · ${selectedSpotifyTrack.artist}</span><button type="button" class="mini-icon-del" id="spClearTrackBtn">×</button>`;
          badge.querySelector('#spClearTrackBtn')?.addEventListener('click', () => {
            selectedSpotifyTrack = null;
            badge.style.display = 'none';
          });
        }
        // Populate custom URL box so existing postForm submit grabs it automatically!
        const urlInput = document.getElementById('postSpotifyUrl');
        if (urlInput) urlInput.value = selectedSpotifyTrack.url;
        if (typeof toast === 'function') toast(`Added: ${selectedSpotifyTrack.title}`);
      } catch {}
    });

    // Save real song title/artist onto newly created post
    const postForm = document.getElementById('postForm');
    if (postForm) {
      postForm.addEventListener('submit', () => {
        if (!selectedSpotifyTrack) return;
        const chosen = { ...selectedSpotifyTrack };
        selectedSpotifyTrack = null;
        setTimeout(() => {
          if (typeof state !== 'undefined' && state.posts[0]) {
            state.posts[0].song = chosen;
            if (typeof save === 'function') save();
            if (typeof renderFeed === 'function') renderFeed();
          }
        }, 80);
      });
    }

    // Refresh recent tracks when opening post sheet
    document.getElementById('fabPostBtn')?.addEventListener('click', () => {
      setTimeout(loadRecentIntoPicker, 120);
    });
    if (getToken() && typeof state !== 'undefined') {
      state.spotifyConnected = true;
      if (typeof renderYou === 'function') renderYou();
    }
  }

  handleOAuthCallback().then(wireUI);
  window.paktSpotify = { getToken, startSpotifyLogin, loadRecentIntoPicker };
})();
