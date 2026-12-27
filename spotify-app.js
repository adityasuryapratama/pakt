/* Instant Real Music Search & 30s Audio Previews (iTunes Search API — free, zero login, works for everyone!) */
(function () {
  let selectedTrack = null;
  let activeTab = 'trending';
  let searchTimer = null;
  let realAudio = null;
  let playingPostId = null;

  const TAB_QUERIES = {
    trending: 'NIKI Frank Ocean Clairo keshi',
    chill: 'lofi chill study beats',
    indo: 'Hindia Bernadya Sal Priadi Tulus',
  };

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

  async function searchSongs(query, limit = 15) {
    try {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=${limit}&country=ID`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      return (data.results || []).map((t) => ({
        title: t.trackName,
        artist: t.artistName,
        art: (t.artworkUrl100 || '').replace('100x100', '200x200'),
        previewUrl: t.previewUrl || '',
        dur: fmtDur(t.trackTimeMillis),
        url: `https://open.spotify.com/search/${encodeURIComponent(`${t.artistName} ${t.trackName}`)}`,
      }));
    } catch {
      return [];
    }
  }

  function renderResults(tracks) {
    const container = document.getElementById('spResultsList');
    if (!container) return;
    if (!tracks.length) {
      container.innerHTML = `<p class="meta" style="padding:10px 4px">No tracks found.</p>`;
      return;
    }
    container.innerHTML = tracks
      .map((tr) => {
        const payload = encodeURIComponent(JSON.stringify(tr));
        return `
          <button type="button" class="sp-result-row" data-pick-sp="${payload}">
            ${tr.art ? `<img class="sp-art" src="${tr.art}" alt="" loading="lazy" />` : `<span class="spotify-disc">♪</span>`}
            <div style="min-width:0;flex:1;text-align:left">
              <div class="spotify-title">${tr.title}</div>
              <div class="spotify-artist">${tr.artist}${tr.dur ? ' · ' + tr.dur : ''}</div>
            </div>
            ${tr.previewUrl ? `<span class="meta" style="font-size:0.72rem">▶</span>` : ''}
          </button>`;
      })
      .join('');
  }

  async function loadTab(tab = activeTab) {
    activeTab = tab;
    document.querySelectorAll('[data-sp-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.spTab === tab);
    });
    const loginCta = document.getElementById('spConnectInlineBtn');
    if (loginCta) loginCta.style.display = 'none';
    setStatus('Loading songs…');
    const tracks = await searchSongs(TAB_QUERIES[tab] || TAB_QUERIES.trending, 14);
    setStatus('');
    renderResults(tracks);
  }

  // Upgrade feed sound button to play the REAL 30-second audio preview when available!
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

  window.playSongPreview = function (postId) {
    if (playingPostId === postId) {
      stopRealAudio();
      return;
    }
    stopRealAudio();
    const post = (typeof state !== 'undefined' ? state.posts : []).find((p) => p.id === postId);
    if (!post?.song?.previewUrl) return;
    playingPostId = postId;
    realAudio = new Audio(post.song.previewUrl);
    realAudio.loop = true;
    realAudio.volume = 0.7;
    realAudio.play().catch(() => {});
    const btn = document.querySelector(`[data-toggle-audio="${postId}"]`);
    if (btn) {
      btn.classList.add('playing');
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>`;
    }
  };

  function wireUI() {
    // Update tab labels to instant universal categories (no 403 login wall!)
    const tabMap = [
      ['recent', 'trending', 'For you'],
      ['top', 'chill', 'Study'],
      ['saved', 'indo', 'Indo'],
    ];
    tabMap.forEach(([oldId, newId, label]) => {
      const btn = document.querySelector(`[data-sp-tab="${oldId}"]`);
      if (btn) {
        btn.dataset.spTab = newId;
        btn.textContent = label;
      }
    });

    const spMeta = document.getElementById('spotifyStatusMeta');
    if (spMeta) spMeta.textContent = 'Ready · Free search';

    document.getElementById('openMusicSheetBtn')?.addEventListener('click', () => {
      document.getElementById('musicSheet').classList.add('open');
      loadTab(activeTab);
    });

    document.querySelectorAll('[data-sp-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = document.getElementById('spSearchInput');
        if (inp) inp.value = '';
        loadTab(btn.dataset.spTab);
      });
    });

    document.getElementById('spSearchInput')?.addEventListener('input', (e) => {
      const q = e.target.value.trim();
      clearTimeout(searchTimer);
      if (!q) return loadTab(activeTab);
      searchTimer = setTimeout(async () => {
        setStatus('Searching…');
        const tracks = await searchSongs(q, 15);
        setStatus('');
        renderResults(tracks);
      }, 280);
    });

    document.addEventListener('click', (e) => {
      const row = e.target.closest('[data-pick-sp]');
      if (!row) return;
      try {
        selectedTrack = JSON.parse(decodeURIComponent(row.dataset.pickSp));
        const lbl = document.getElementById('musicTriggerLabel');
        if (lbl) lbl.textContent = `${selectedTrack.title} · ${selectedTrack.artist}`;
        const badge = document.getElementById('spSelectedBadge');
        if (badge) {
          badge.style.display = 'flex';
          badge.innerHTML = `<span class="meta"><strong>${selectedTrack.title}</strong> · ${selectedTrack.artist}</span><button type="button" class="mini-icon-del" id="spClearTrackBtn">×</button>`;
          badge.querySelector('#spClearTrackBtn')?.addEventListener('click', () => {
            selectedTrack = null;
            badge.style.display = 'none';
            if (lbl) lbl.textContent = 'Add music from Spotify';
          });
        }
        const urlInput = document.getElementById('postSpotifyUrl');
        if (urlInput) urlInput.value = selectedTrack.url;
        document.getElementById('musicSheet').classList.remove('open');
      } catch {}
    });

    document.getElementById('postForm')?.addEventListener('submit', () => {
      if (!selectedTrack) return;
      const chosen = { ...selectedTrack };
      selectedTrack = null;
      const lbl = document.getElementById('musicTriggerLabel');
      if (lbl) lbl.textContent = 'Add music from Spotify';
      const badge = document.getElementById('spSelectedBadge');
      if (badge) badge.style.display = 'none';
      setTimeout(() => {
        if (typeof state !== 'undefined' && state.posts[0]) {
          state.posts[0].song = chosen;
          if (typeof save === 'function') save();
          if (window.paktFirebase?.updateSharedPost) {
            window.paktFirebase.updateSharedPost(state.posts[0].id, { song: chosen });
          }
          if (typeof renderFeed === 'function') renderFeed();
        }
      }, 80);
    });
  }

  wireUI();
})();
