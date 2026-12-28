/* Instant Real Music Search & 30s Audio Previews (iTunes Search API — free, zero login, works for everyone!) */
(function () {
  let activeTab = 'trending';
  let searchTimer = null;
  let realAudio = null;
  let playingPostId = null;
  let pickerAudio = null;
  let pickerPlayingUrl = '';

  const TAB_QUERIES = {
    trending: 'NIKI Frank Ocean Clairo keshi',
    chill: 'lofi chill study beats',
    indo: 'Hindia Bernadya Sal Priadi Tulus',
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
    pickerPlayingUrl = '';
    document.querySelectorAll('[data-sp-preview]').forEach((b) => {
      b.textContent = '▶';
      b.setAttribute('aria-label', 'Preview song');
    });
  }

  function togglePickerPreview(previewUrl, btn) {
    if (!previewUrl) return;
    if (pickerPlayingUrl === previewUrl) {
      stopPickerAudio();
      return;
    }
    stopPickerAudio();
    stopRealAudio();
    pickerPlayingUrl = previewUrl;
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

  async function searchSongs(query, limit = 15) {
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
        };
      });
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
        const isPlaying = tr.previewUrl && pickerPlayingUrl === tr.previewUrl;
        return `
          <div class="sp-result-row" style="display:flex;align-items:center;gap:10px;padding:6px 4px">
            <button type="button" data-pick-sp="${payload}" style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;text-align:left;border:0;background:transparent;color:inherit;padding:2px 0;cursor:pointer">
              ${tr.art ? `<img class="sp-art" src="${escHtml(tr.art)}" alt="" loading="lazy" />` : `<span class="spotify-disc">♪</span>`}
              <div style="min-width:0;flex:1;text-align:left">
                <div class="spotify-title">${escHtml(tr.title)}</div>
                <div class="spotify-artist">${escHtml(tr.artist)}${tr.dur ? ' · ' + escHtml(tr.dur) : ''}</div>
              </div>
            </button>
            ${tr.previewUrl ? `<button type="button" class="ghost-btn" data-sp-preview="${escHtml(tr.previewUrl)}" aria-label="${isPlaying ? 'Pause preview' : 'Preview song'}" style="padding:6px 10px;min-width:34px;font-size:0.74rem;flex-shrink:0">${isPlaying ? '❚❚' : '▶'}</button>` : ''}
          </div>`;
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

  window.playSongPreview = function (postId) {
    if (playingPostId === postId) {
      stopRealAudio();
      return;
    }
    stopPickerAudio();
    stopRealAudio();
    const post = (typeof state !== 'undefined' ? state.posts : []).find((p) => p.id === postId);
    if (!post?.song?.previewUrl) {
      if (post?.song?.url) window.open(post.song.url, '_blank', 'noopener,noreferrer');
      return;
    }
    playingPostId = postId;
    realAudio = new Audio(post.song.previewUrl);
    realAudio.loop = true;
    realAudio.volume = 0.7;
    realAudio.play().catch(() => {
      stopRealAudio();
    });
    const btn = document.querySelector(`[data-toggle-audio="${postId}"]`);
    if (btn) {
      btn.classList.add('playing');
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>`;
    }
  };

  function wireUI() {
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
    if (spMeta) spMeta.textContent = 'Ready · Free preview';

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
        const tracks = await searchSongs(q, 15);
        setStatus('');
        renderResults(tracks);
      }, 280);
    });

    document.addEventListener('click', (e) => {
      const prevBtn = e.target.closest('[data-sp-preview]');
      if (prevBtn) {
        e.preventDefault();
        e.stopPropagation();
        togglePickerPreview(prevBtn.dataset.spPreview, prevBtn);
        return;
      }

      const row = e.target.closest('[data-pick-sp]');
      if (!row) return;
      try {
        const track = JSON.parse(decodeURIComponent(row.dataset.pickSp));
        stopPickerAudio();
        window.__selectedMusicTrack = track;
        const lbl = document.getElementById('musicTriggerLabel');
        if (lbl) lbl.textContent = `${track.title} · ${track.artist}`;
        const badge = document.getElementById('spSelectedBadge');
        if (badge) {
          badge.style.display = 'flex';
          badge.innerHTML = `<span class="meta"><strong>${escHtml(track.title)}</strong> · ${escHtml(track.artist)}</span><button type="button" class="mini-icon-del" id="spClearTrackBtn">×</button>`;
          badge.querySelector('#spClearTrackBtn')?.addEventListener('click', clearSelectedTrack);
        }
        const urlInput = document.getElementById('postSpotifyUrl');
        if (urlInput) urlInput.value = '';
        document.getElementById('musicSheet')?.classList.remove('open');
      } catch {}
    });

    document.getElementById('postForm')?.addEventListener('submit', () => {
      stopPickerAudio();
      // app.js reads window.__selectedMusicTrack synchronously during submit, so clear on next tick
      setTimeout(clearSelectedTrack, 120);
    });
  }

  wireUI();
})();
