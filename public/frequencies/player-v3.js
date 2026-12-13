(() => {
  const fr = document.documentElement.lang === 'fr';
  const t = (en, french) => fr ? french : en;
  const format = seconds => {
    if (!Number.isFinite(seconds)) return '—:—';
    const n = Math.max(0, Math.floor(seconds));
    return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  };
  // Device-only bookmarks: no account details, narration text, or audio bytes.
  const storageKey = 'frequencies.progress.v1';
  const maxAge = 90 * 24 * 60 * 60 * 1000;
  const readProgress = () => {
    try {
      const entries = JSON.parse(localStorage.getItem(storageKey) || '{}');
      return Object.fromEntries(Object.entries(entries).filter(([key, p]) =>
        /^\/account\/events\/[^/]+\/resonance\/audio\/[a-f0-9-]{36}$/.test(key) &&
        p && Number.isFinite(p.position) && p.position > 0 && Number.isFinite(p.duration) &&
        p.duration > p.position && Number.isFinite(p.updated) && p.updated <= Date.now() && Date.now() - p.updated < maxAge
      ).sort((a,b) => b[1].updated - a[1].updated).slice(0,100));
    } catch { return {}; }
  };
  const skipIcon = forward => `<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false"><g${forward ? ' transform="translate(32 0) scale(-1 1)"' : ''}><path d="M16 6a11 11 0 1 1-11 11M20 2l-4 4 4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g><text x="16" y="21" text-anchor="middle" fill="currentColor" font-family="system-ui,sans-serif" font-size="11" font-weight="600">15</text></svg>`;
  const refreshBookmarks = (reveal = false) => {
    const section = document.querySelector('[data-continue-listening]');
    // Do not move the player by inserting a new section while someone listens.
    if (section?.hidden && !reveal) return;
    const saved = readProgress();
    const links = [...document.querySelectorAll('[data-resume-audio]')];
    let newest;
    for (const link of links) {
      const entry = saved[link.dataset.resumeAudio];
      link.hidden = !entry;
      if (entry) {
        link.querySelector('[data-resume-time]').textContent = t('Resume at ', 'Reprendre à ') + format(entry.position);
        if (!newest || entry.updated > newest.updated) newest = {link, updated:entry.updated};
      }
    }
    // These links come only from the current authorized server projection.
    if (section) {
      section.hidden = !newest;
      for (const link of links) link.hidden = link !== newest?.link;
    }
  };
  refreshBookmarks(true);
  const players = [];
  for (const root of document.querySelectorAll('[data-frequency-player]')) {
    const audio = root.querySelector('audio');
    if (!audio || root.dataset.enhanced) continue;
    const controls = document.createElement('div');
    controls.className = 'player-controls';
    controls.innerHTML = `<div class="player-transport"><button type="button" class="skip" data-back aria-label="${t('Back 15 seconds', 'Reculer de 15 secondes')}" disabled>${skipIcon(false)}</button><button type="button" class="play-toggle" aria-label="${t('Play', 'Lire')}"><span class="play-symbol" aria-hidden="true"></span></button><button type="button" class="skip" data-forward aria-label="${t('Forward 15 seconds', 'Avancer de 15 secondes')}" disabled>${skipIcon(true)}</button></div><div class="player-timeline"><input type="range" min="0" max="100" value="0" step="0.1" disabled aria-label="${t('Playback position', 'Position de lecture')}"><div class="player-times"><span data-elapsed>0:00</span><span data-duration>—:—</span></div></div><div class="player-secondary"><span data-status role="status" aria-live="polite">${t('Ready to listen', 'Prêt à écouter')}</span><details class="player-more"><summary>${t('Options', 'Options')}</summary><div class="player-menu"><label>${t('Speed', 'Vitesse')} <select aria-label="${t('Playback speed', 'Vitesse de lecture')}"><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label><button type="button" class="start-over" data-restart>${t('Start over', 'Recommencer')}</button><p class="progress-note" data-progress-note>${t('Progress saved on this device.', 'Progression enregistrée sur cet appareil.')}</p><div data-download></div></div></details></div>`;
    const play = controls.querySelector('.play-toggle');
    const seek = controls.querySelector('input');
    const back = controls.querySelector('[data-back]');
    const forward = controls.querySelector('[data-forward]');
    const speed = controls.querySelector('select');
    const status = controls.querySelector('[data-status]');
    const key = audio.getAttribute('src');
    let pending = readProgress()[key];
    let restored = false;
    let lastSaved = 0;
    const save = () => {
      if (!restored || !duration() || audio.error) return;
      const entries = readProgress();
      if (audio.ended || audio.currentTime <= 0 || audio.currentTime >= duration() - 1) delete entries[key];
      else entries[key] = {position:audio.currentTime, duration:duration(), updated:Date.now()};
      try {
        localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(Object.entries(entries).sort((a,b)=>b[1].updated-a[1].updated).slice(0,100))));
      } catch {
        controls.querySelector('[data-progress-note]').textContent = t('Progress cannot be saved in this browser.', 'La progression ne peut pas être enregistrée dans ce navigateur.');
      }
      lastSaved = Date.now();
      refreshBookmarks();
    };
    const restore = () => {
      if (restored || !duration()) return;
      restored = true;
      if (pending && pending.position < duration() - 1) audio.currentTime = pending.position;
      else if (pending) save();
      pending = null;
    };
    let scrubbing = false;
    let starting = false;
    const duration = () => Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const update = () => {
      const total = duration();
      seek.disabled = back.disabled = forward.disabled = !total || !!audio.error;
      if (!scrubbing) seek.value = total ? String(audio.currentTime / total * 100) : pending ? String(pending.position / pending.duration * 100) : '0';
      seek.setAttribute('aria-valuetext', `${format(pending?.position ?? audio.currentTime)} / ${format(pending?.duration ?? audio.duration)}`);
      controls.querySelector('[data-elapsed]').textContent = format(pending?.position ?? audio.currentTime);
      controls.querySelector('[data-duration]').textContent = format(pending?.duration ?? audio.duration);
      play.setAttribute('aria-label', audio.paused ? t('Play', 'Lire') : t('Pause', 'Pause'));
      root.classList.toggle('is-playing', !audio.paused && !audio.ended);
    };
    const failed = () => {
      starting = false;
      status.textContent = t('Unable to play. Refresh the library to check access, or try again.', 'Lecture impossible. Actualisez la bibliothèque pour vérifier votre accès, ou réessayez.');
      root.classList.remove('is-loading');
      update();
    };
    play.addEventListener('click', async () => {
      if (starting || !audio.paused) { starting = false; audio.pause(); root.classList.remove('is-loading'); return; }
      starting = true;
      if (audio.error) audio.load();
      status.textContent = t('Loading audio…', 'Chargement audio…');
      root.classList.add('is-loading');
      try { await audio.play(); } catch (error) { if (error.name !== 'AbortError') failed(); }
      finally { starting = false; }
    });
    const skip = amount => { if (duration()) audio.currentTime = Math.min(duration(), Math.max(0, audio.currentTime + amount)); update(); };
    back.addEventListener('click', () => skip(-15));
    forward.addEventListener('click', () => skip(15));
    seek.addEventListener('input', () => { scrubbing = true; controls.querySelector('[data-elapsed]').textContent = format(Number(seek.value) / 100 * duration()); });
    seek.addEventListener('change', () => { if (duration()) audio.currentTime = Number(seek.value) / 100 * duration(); scrubbing = false; update(); });
    speed.addEventListener('change', () => { audio.playbackRate = Number(speed.value); });
    audio.addEventListener('play', () => { for (const other of players) if (other !== audio) other.pause(); update(); });
    audio.addEventListener('playing', () => { root.classList.remove('is-loading'); status.textContent = t('Now playing', 'Lecture en cours'); update(); });
    audio.addEventListener('pause', () => { save(); root.classList.remove('is-loading'); if (!audio.error) status.textContent = audio.currentTime > 0 && !audio.ended ? t('Continue listening', 'Reprendre l’écoute') : t('Ready to listen', 'Prêt à écouter'); update(); });
    audio.addEventListener('ended', () => { save(); status.textContent = t('Finished · play again', 'Terminé · réécouter'); update(); });
    audio.addEventListener('waiting', () => { if (!audio.paused) { root.classList.add('is-loading'); status.textContent = t('Buffering…', 'Chargement…'); } });
    audio.addEventListener('error', failed);
    for (const event of ['timeupdate', 'loadedmetadata', 'durationchange', 'seeked', 'emptied']) audio.addEventListener(event, update);
    audio.addEventListener('loadedmetadata', () => { restore(); update(); });
    audio.addEventListener('timeupdate', () => { if (Date.now() - lastSaved >= 5000) save(); });
    audio.addEventListener('seeked', save);
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
    controls.querySelector('[data-restart]').addEventListener('click', () => {
      pending = null;
      if (duration()) { audio.currentTime = 0; restored = true; save(); }
      else {
        try { const entries = readProgress(); delete entries[key]; localStorage.setItem(storageKey, JSON.stringify(entries)); } catch {}
        refreshBookmarks();
      }
      status.textContent = audio.paused ? t('Ready to listen', 'Prêt à écouter') : t('Now playing', 'Lecture en cours');
      update();
    });
    if (pending) status.textContent = t('Resume at ', 'Reprendre à ') + format(pending.position);
    restore();
    audio.addEventListener('ratechange', () => { speed.value = String(audio.playbackRate); });
    // Keep the authorized media URL and the native player if enhancement cannot finish.
    root.append(controls);
    const download = root.querySelector('.download');
    if (download) controls.querySelector('[data-download]').append(download);
    update();
    players.push(audio);
    audio.controls = false;
    audio.hidden = true;
    root.dataset.enhanced = 'true';
  }
})();
