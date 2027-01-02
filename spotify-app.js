/* Spotify OAuth 2.0 (PKCE) + Free Music Search & 30s Audio Previews */
(function () {
  const SPOTIFY_CLIENT_ID = 'baa0ee8dca4a4356898535a8c9c85c7c';
  const REDIRECT_URI = 'https://showdapp.vercel.app/';
  const SCOPES = 'user-read-private user-read-recently-played user-top-read user-library-read user-read-currently-playing';
  const TOKEN_KEY = 'showd_sp_token_v1';
  const VERIFIER_KEY = 'showd_sp_pkce_v1';
  const STATE_KEY = 'showd_sp_oauth_state_v1';

  let activeTab = 'recent';
  let searchTimer = null;
  let realAudio = null;
  let playingPostId = null;
  let pickerAudio = null;
  let pickerPlayingKey = '';

  const FALLBACK_QUERIES = {
    recent: 'NIKI Frank Ocean Clairo keshi',
    top: 'lofi chill study beats',
    saved: 'Hindia Bernadya Sal Priadi Tulus',
  };

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));
  }

  function fmtDur(ms) {
    if (!ms) return '';
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function loadToken() {
    try {
      const raw = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null');
      if (!raw || !raw.access_token) return null;
      return raw;
    } catch { return null; }
  }

  function saveToken(data) {
    const expiresAt = Date.now() + ((data.expires_in || 3600) - 60) * 1000;
    const prev = loadToken();
    const next = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || prev?.refresh_token || '',
      expires_at: expiresAt,
      user_name: data.user_name || prev?.user_name || '',
    };
    try { localStorage.setItem(TOKEN_KEY, JSON.stringify(next)); } catch {}
    updateStatusUI();
    return next;
  }

  function clearToken() {
    try { localStorage.removeItem(TOKEN_KEY); } catch {}
    updateStatusUI();
  }

  function isConnected() {
    const t = loadToken();
    return Boolean(t && t.access_token);
  }

  function updateStatusUI() {
    const t = loadToken();
    const spMeta = document.getElementById('spotifyStatusMeta');
    const inlineBtn = document.getElementById('spConnectInlineBtn');
    const isId = (typeof state !== 'undefined' && state.lang === 'id');
    if (spMeta) {
      if (t && t.access_token) {
        spMeta.textContent = t.user_name
          ? `${t.user_name} · ${isId ? 'Putuskan' : 'Disconnect'}`
          : (isId ? 'Terhubung · Putuskan' : 'Connected · Disconnect');
      } else {
        spMeta.textContent = isId ? 'Sambungkan ›' : 'Connect ›';
      }
    }
    if (inlineBtn) {
      inlineBtn.style.display = t && t.access_token ? 'none' : 'block';
      inlineBtn.textContent = isId ? 'Hubungkan Spotify' : 'Connect Spotify';
    }
  }

  function randomString(len = 64) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    const arr = new Uint8Array(len);
    crypto.getRandomValues(arr);
    return Array.from(arr, (x) => chars[x % chars.length]).join('');
  }

  async function sha256Base64Url(plain) {
    const data = new TextEncoder().encode(plain);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return btoa(String.fromCharCode(...new Uint8Array(digest)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  async function startSpotifyLogin() {
    const verifier = randomString(64);
    const challenge = await sha256Base64Url(verifier);
    const oauthState = randomString(32);
    try {
      sessionStorage.setItem(VERIFIER_KEY, verifier);
      sessionStorage.setItem(STATE_KEY, oauthState);
    } catch {}
    const params = new URLSearchParams({
      client_id: SPOTIFY_CLIENT_ID,
      response_type: 'code',
      redirect_uri: REDIRECT_URI,
      code_challenge_method: 'S256',
      code_challenge: challenge,
      state: oauthState,
      scope: SCOPES,
    });
    window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
  }

  async function handleOAuthCallback() {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('code');
    const err = url.searchParams.get('error');
    const returnedState = url.searchParams.get('state') || '';
    if (err) {
      url.searchParams.delete('error');
      url.searchParams.delete('state');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      if (typeof toast === 'function') toast(`Spotify: ${err}`);
      return;
    }
    if (!code) return;
    let verifier = '';
    let expectedState = '';
    try {
      verifier = sessionStorage.getItem(VERIFIER_KEY) || '';
      expectedState = sessionStorage.getItem(STATE_KEY) || '';
      sessionStorage.removeItem(VERIFIER_KEY);
      sessionStorage.removeItem(STATE_KEY);
    } catch {}
    url.searchParams.delete('code');
    url.searchParams.delete('state');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    if (!verifier || !expectedState || returnedState !== expectedState) {
      if (typeof toast === 'function') toast('Spotify sign-in validation failed');
      return;
    }

    try {
      const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: SPOTIFY_CLIENT_ID,
          grant_type: 'authorization_code',
          code,
          redirect_uri: REDIRECT_URI,
          code_verifier: verifier,
        }),
      });
      if (!res.ok) throw new Error('Token exchange failed');
      const data = await res.json();
      saveToken(data);
      // Fetch display name cleanly
      try {
        const meRes = await fetch('https://api.spotify.com/v1/me', {
          headers: { Authorization: `Bearer ${data.access_token}` },
        });
        if (meRes.ok) {
          const me = await meRes.json();
          saveToken({ ...data, user_name: me.display_name || me.id || '' });
        }
      } catch {}
      if (typeof toast === 'function') toast('Spotify connected');
    } catch {
      if (typeof toast === 'function') toast('Could not connect Spotify');
    }
  }

  async function getValidAccessToken() {
    const tok = loadToken();
    if (!tok) return null;
    if (tok.expires_at && Date.now() < tok.expires_at) return tok.access_token;
    if (!tok.refresh_token) { clearToken(); return null; }
    try {
      const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: SPOTIFY_CLIENT_ID,
          grant_type: 'refresh_token',
          refresh_token: tok.refresh_token,
        }),
      });
      if (!res.ok) { clearToken(); return null; }
      const refreshed = await res.json();
      return saveToken(refreshed).access_token;
    } catch {
      return null;
    }
  }

  async function spotifyGet(endpoint) {
    const token = await getValidAccessToken();
    if (!token) return { status: 401, data: null };
    const res = await fetch(`https://api.spotify.com/v1/${endpoint}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 204) return { status: 204, data: null };
    if (res.status === 401) { clearToken(); return { status: 401, data: null }; }
    if (!res.ok) return { status: res.status, data: null };
    return { status: res.status, data: await res.json() };
  }

  function mapSpotifyTrack(item) {
    const t = item?.track || item;
    if (!t || !t.name) return null;
    const artUrl = t.album?.images?.[1]?.url || t.album?.images?.[0]?.url || '';
    const artist = (t.artists || []).map((a) => a.name).join(', ');
    return {
      title: t.name,
      artist,
      art: artUrl,
      artwork: artUrl,
      previewUrl: t.preview_url || '',
      dur: fmtDur(t.duration_ms),
      url: t.external_urls?.spotify || `https://open.spotify.com/search/${encodeURIComponent(`${artist} ${t.name}`)}`,
      source: 'spotify',
    };
  }

  async function searchItunes(query, limit = 15) {
    try {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=${limit}&country=ID`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      return (data.results || []).map((t) => {
        const artUrl = (t.artworkUrl100 || '').replace('100x100', '200x200');
        return {
          title: t.trackName,
          artist: t.artistName,
          art: artUrl,
          artwork: artUrl,
          previewUrl: t.previewUrl || '',
          dur: fmtDur(t.trackTimeMillis),
          url: `https://open.spotify.com/search/${encodeURIComponent(`${t.artistName} ${t.trackName}`)}`,
          source: 'free',
        };
      });
    } catch {
      return [];
    }
  }

  async function findPreviewForTrack(track) {
    if (track?.previewUrl) return track.previewUrl;
    const hits = await searchItunes(`${track.artist} ${track.title}`, 1);
    return hits[0]?.previewUrl || '';
  }

  function setStatus(msg) {
    const el = document.getElementById('spStatusNote');
    if (!el) return;
    if (!msg) { el.style.display = 'none'; el.textContent = ''; return; }
    el.style.display = 'block';
    el.textContent = msg;
  }

  function stopPickerAudio() {
    if (pickerAudio) {
      pickerAudio.pause();
      pickerAudio = null;
    }
    pickerPlayingKey = '';
    document.querySelectorAll('[data-sp-preview-key]').forEach((b) => {
      b.textContent = '▶';
      b.setAttribute('aria-label', 'Preview song');
    });
  }

  async function togglePickerPreview(track, key, btn) {
    if (pickerPlayingKey === key) {
      stopPickerAudio();
      return;
    }
    stopPickerAudio();
    stopRealAudio();
    if (btn) btn.textContent = '…';
    const previewUrl = await findPreviewForTrack(track);
    if (!previewUrl) {
      if (btn) btn.textContent = '▶';
      if (typeof toast === 'function') toast('No audio preview for this song');
      return;
    }
    pickerPlayingKey = key;
    pickerAudio = new Audio(previewUrl);
    pickerAudio.volume = 0.7;
    pickerAudio.addEventListener('ended', stopPickerAudio);
    pickerAudio.play().catch(() => stopPickerAudio());
    if (btn) {
      btn.textContent = '❚❚';
      btn.setAttribute('aria-label', 'Pause preview');
    }
  }

  function clearSelectedTrack() {
    window.__selectedMusicTrack = null;
    const lbl = document.getElementById('musicTriggerLabel');
    if (lbl) lbl.textContent = 'Add music';
    const badge = document.getElementById('spSelectedBadge');
    if (badge) {
      badge.style.display = 'none';
      badge.innerHTML = '';
    }
    const urlInput = document.getElementById('postSpotifyUrl');
    if (urlInput) urlInput.value = '';
  }

  window.__clearSelectedMusic = clearSelectedTrack;

  let renderedTracks = [];

  function renderResults(tracks) {
    renderedTracks = tracks;
    const container = document.getElementById('spResultsList');
    if (!container) return;
    if (!tracks.length) {
      container.innerHTML = `<p class="meta" style="padding:10px 4px">No tracks found.</p>`;
      return;
    }
    container.innerHTML = tracks
      .map((tr, idx) => {
        const key = String(idx);
        const isPlaying = pickerPlayingKey === key;
        return `
          <div class="sp-result-row" style="display:flex;align-items:center;gap:10px;padding:6px 4px">
            <button type="button" data-pick-sp-idx="${idx}" style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;text-align:left;border:0;background:transparent;color:inherit;padding:2px 0;cursor:pointer">
              ${tr.art ? `<img class="sp-art" src="${escHtml(tr.art)}" alt="" loading="lazy" />` : `<span class="spotify-disc">♪</span>`}
              <div style="min-width:0;flex:1;text-align:left">
                <div class="spotify-title">${escHtml(tr.title)}</div>
                <div class="spotify-artist">${escHtml(tr.artist)}${tr.dur ? ' · ' + escHtml(tr.dur) : ''}</div>
              </div>
            </button>
            <button type="button" class="ghost-btn" data-sp-preview-key="${key}" aria-label="${isPlaying ? 'Pause preview' : 'Preview song'}" style="padding:6px 10px;min-width:34px;font-size:0.74rem;flex-shrink:0">${isPlaying ? '❚❚' : '▶'}</button>
          </div>`;
      })
      .join('');
  }

  async function loadTab(tab = activeTab) {
    activeTab = tab;
    document.querySelectorAll('[data-sp-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.spTab === tab);
    });
    updateStatusUI();
    setStatus('Loading songs…');

    if (isConnected()) {
      const ep = tab === 'recent'
        ? 'me/player/recently-played?limit=15'
        : tab === 'top'
        ? 'me/top/tracks?limit=15'
        : 'me/tracks?limit=15';
      const { status, data } = await spotifyGet(ep);
      if (status === 200 && data?.items?.length) {
        const tracks = data.items.map(mapSpotifyTrack).filter(Boolean);
        if (tracks.length) {
          setStatus('');
          renderResults(tracks);
          return;
        }
      }
      if (status === 403) {
        setStatus('Spotify Web API requires Premium & tester email in Dashboard. Showing free catalog.');
      } else {
        setStatus('');
      }
    } else {
      setStatus('');
    }

    const fallback = await searchItunes(FALLBACK_QUERIES[tab] || FALLBACK_QUERIES.recent, 14);
    renderResults(fallback);
  }

  function stopRealAudio() {
    if (realAudio) {
      realAudio.pause();
      realAudio = null;
    }
    playingPostId = null;
    document.querySelectorAll('.sound-fab').forEach((b) => {
      b.classList.remove('playing');
      b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
    });
  }

  window.stopSongPreviewReal = stopRealAudio;

  window.playSongPreview = async function (postId) {
    if (playingPostId === postId) {
      stopRealAudio();
      return;
    }
    stopPickerAudio();
    stopRealAudio();
    const post = (typeof state !== 'undefined' ? state.posts : []).find((p) => p.id === postId);
    if (!post?.song) return;
    const previewUrl = await findPreviewForTrack(post.song);
    if (!previewUrl) {
      if (post.song.url) window.open(post.song.url, '_blank', 'noopener,noreferrer');
      return;
    }
    playingPostId = postId;
    realAudio = new Audio(previewUrl);
    realAudio.loop = true;
    realAudio.volume = 0.7;
    realAudio.play().catch(() => stopRealAudio());
    const btn = document.querySelector(`[data-toggle-audio="${postId}"]`);
    if (btn) {
      btn.classList.add('playing');
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>`;
    }
  };

  window.showdSpotify = {
    isConnected,
    connect: startSpotifyLogin,
    disconnect: () => {
      clearToken();
      if (typeof toast === 'function') toast('Spotify disconnected');
    },
    updateStatusUI,
  };

  function wireUI() {
    updateStatusUI();

    document.getElementById('spConnectInlineBtn')?.addEventListener('click', startSpotifyLogin);

    document.getElementById('openMusicSheetBtn')?.addEventListener('click', () => {
      document.getElementById('musicSheet')?.classList.add('open');
      loadTab(activeTab);
    });

    document.querySelector('[data-close="musicSheet"]')?.addEventListener('click', stopPickerAudio);
    document.getElementById('musicSheet')?.addEventListener('click', (e) => {
      if (e.target.id === 'musicSheet') stopPickerAudio();
    });

    document.querySelectorAll('[data-sp-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = document.getElementById('spSearchInput');
        if (inp) inp.value = '';
        stopPickerAudio();
        loadTab(btn.dataset.spTab);
      });
    });

    document.getElementById('spSearchInput')?.addEventListener('input', (e) => {
      const q = e.target.value.trim();
      clearTimeout(searchTimer);
      if (!q) return loadTab(activeTab);
      searchTimer = setTimeout(async () => {
        setStatus('Searching…');
        let tracks = [];
        if (isConnected()) {
          const { status, data } = await spotifyGet(`search?q=${encodeURIComponent(q)}&type=track&limit=15`);
          if (status === 200 && data?.tracks?.items?.length) {
            tracks = data.tracks.items.map(mapSpotifyTrack).filter(Boolean);
          }
        }
        if (!tracks.length) tracks = await searchItunes(q, 15);
        setStatus('');
        renderResults(tracks);
      }, 280);
    });

    document.addEventListener('click', (e) => {
      const prevBtn = e.target.closest('[data-sp-preview-key]');
      if (prevBtn) {
        e.preventDefault();
        e.stopPropagation();
        const key = prevBtn.dataset.spPreviewKey;
        const tr = renderedTracks[Number(key)];
        if (tr) togglePickerPreview(tr, key, prevBtn);
        return;
      }

      const row = e.target.closest('[data-pick-sp-idx]');
      if (!row) return;
      const tr = renderedTracks[Number(row.dataset.pickSpIdx)];
      if (!tr) return;
      stopPickerAudio();
      window.__selectedMusicTrack = { ...tr };
      const lbl = document.getElementById('musicTriggerLabel');
      if (lbl) lbl.textContent = `${tr.title} · ${tr.artist}`;
      const badge = document.getElementById('spSelectedBadge');
      if (badge) {
        badge.style.display = 'flex';
        badge.innerHTML = `<span class="meta"><strong>${escHtml(tr.title)}</strong> · ${escHtml(tr.artist)}</span><button type="button" class="mini-icon-del" id="spClearTrackBtn">×</button>`;
        badge.querySelector('#spClearTrackBtn')?.addEventListener('click', clearSelectedTrack);
      }
      const urlInput = document.getElementById('postSpotifyUrl');
      if (urlInput) urlInput.value = '';
      document.getElementById('musicSheet')?.classList.remove('open');
      // Pre-resolve preview URL silently so feed playback is instant
      if (!tr.previewUrl) {
        findPreviewForTrack(tr).then((pUrl) => {
          if (pUrl && window.__selectedMusicTrack?.title === tr.title) {
            window.__selectedMusicTrack.previewUrl = pUrl;
          }
        });
      }
    });

    document.getElementById('postForm')?.addEventListener('submit', () => {
      stopPickerAudio();
      setTimeout(clearSelectedTrack, 120);
    });
  }

  wireUI();
  handleOAuthCallback();
})();
