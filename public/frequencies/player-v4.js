(async () => {
  const fr = document.documentElement.lang === 'fr';
  const t = (en, french) => fr ? french : en;
  const format = seconds => {
    if (!Number.isFinite(seconds)) return '—:—';
    const n = Math.max(0, Math.floor(seconds));
    return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  };
  // Server snapshots stay in memory; no account progress or identity is persisted locally.
  const endpoint = '/account/resonance/progress';
  let progress = {}, scope = '', syncReady = false;
  const request = async (method, body) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(endpoint, {method, credentials:'same-origin', cache:'no-store',
        signal:controller.signal, ...(body ? {headers:{'Content-Type':'application/json'}, body:JSON.stringify(body), keepalive:true} : {})});
      const data = await response.json();
      return {status:response.status, data};
    } finally { clearTimeout(timeout); }
  };
  const loadProgress = async () => {
    try {
      const {status,data} = await request('GET');
      if (status !== 200 || !data.ok || !data.scope || !data.progress) throw Error('sync');
      progress = data.progress; scope = data.scope; syncReady = true;
    } catch { syncReady = false; }
  };
  await loadProgress();
  const readProgress = () => progress;
  const skipIcon = forward => `<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false"><g${forward ? ' transform="translate(32 0) scale(-1 1)"' : ''}><path d="M16 6a11 11 0 1 1-11 11M20 2l-4 4 4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g><text x="16" y="21" text-anchor="middle" fill="currentColor" font-family="system-ui,sans-serif" font-size="11" font-weight="600">15</text></svg>`;
  const refreshBookmarks = (reveal = false) => {
    const section = document.querySelector('[data-continue-listening]');
    // Do not move the player by inserting a new section while someone listens.
    if (section?.hidden && !reveal) return;
    const saved = readProgress();
    const links = [...document.querySelectorAll('[data-resume-audio]')];
    let newest;
    for (const link of links) {
      const candidate = saved[link.dataset.resumeAudio];
      const entry = candidate?.position > 0 ? candidate : null;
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
    controls.innerHTML = `<div class="player-transport"><button type="button" class="skip" data-back aria-label="${t('Back 15 seconds', 'Reculer de 15 secondes')}" disabled>${skipIcon(false)}</button><button type="button" class="play-toggle" aria-label="${t('Play', 'Lire')}"><span class="play-symbol" aria-hidden="true"></span></button><button type="button" class="skip" data-forward aria-label="${t('Forward 15 seconds', 'Avancer de 15 secondes')}" disabled>${skipIcon(true)}</button></div><div class="player-timeline"><input type="range" min="0" max="100" value="0" step="0.1" disabled aria-label="${t('Playback position', 'Position de lecture')}"><div class="player-times"><span data-elapsed>0:00</span><span data-duration>—:—</span></div></div><div class="player-secondary"><span data-status role="status" aria-live="polite">${t('Ready to listen', 'Prêt à écouter')}</span><details class="player-more"><summary>${t('Options', 'Options')}</summary><div class="player-menu"><label>${t('Speed', 'Vitesse')} <select aria-label="${t('Playback speed', 'Vitesse de lecture')}"><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label><button type="button" class="start-over" data-import hidden></button><button type="button" class="start-over" data-restart>${t('Start over', 'Recommencer')}</button><div data-download></div></div></details></div><p class="progress-note" data-progress-note role="status">${t('Progress synced to your account.', 'Progression synchronisée avec votre compte.')}</p>`;
    const play = controls.querySelector('.play-toggle');
    const seek = controls.querySelector('input');
    const back = controls.querySelector('[data-back]');
    const forward = controls.querySelector('[data-forward]');
    const speed = controls.querySelector('select');
    const status = controls.querySelector('[data-status]');
    const key = audio.getAttribute('src');
    let pending = readProgress()[key]?.position > 0 ? readProgress()[key] : null;
    let restored = false;
    let lastSaved = 0;
    let queued = null, inFlight = false, conflict = false;
    const syncNote = controls.querySelector('[data-progress-note]');
    const unavailable = () => { syncNote.textContent = t('Not synced. Keep this page open and reconnect to save your place.', 'Non synchronisé. Gardez cette page ouverte et reconnectez-vous pour enregistrer votre position.'); };
    if (!syncReady) unavailable();
    const flush = async () => {
      if (inFlight || conflict || !queued || !syncReady) return;
      inFlight = true;
      try {
        while (queued && !conflict) {
          const snapshot = queued; queued = null;
          const parts = key.split('/');
          syncNote.textContent = t('Saving progress…', 'Enregistrement de la progression…');
          const {status,data} = await request('POST', {event_id:decodeURIComponent(parts[3]),audio_id:parts[6],
            ...snapshot, revision:progress[key]?.revision || 0, scope});
          if (status === 409) {
            conflict = true; queued = null;
            syncNote.textContent = t('Progress changed on another device or account. Refresh to sync.', 'La progression a changé sur un autre appareil ou compte. Actualisez pour synchroniser.');
            break;
          }
          if (status !== 200 || !data.ok || !data.progress) throw Error('sync');
          progress[key] = data.progress;
          syncNote.textContent = t('Progress synced to your account.', 'Progression synchronisée avec votre compte.');
          refreshBookmarks();
        }
      } catch { unavailable(); }
      finally { inFlight = false; }
    };
    const save = () => {
      if (!restored || !duration() || audio.error || conflict) return;
      const position = audio.ended || audio.currentTime >= duration()-1 ? 0 : audio.currentTime;
      lastSaved = Date.now();
      if (!queued && !inFlight && progress[key]?.position === position && progress[key]?.duration === duration()) return;
      queued = {position, duration:duration()};
      if (!syncReady) { unavailable(); return; }
      void flush();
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
      if (!syncReady) {
        await loadProgress();
        if (syncReady && !restored) pending = progress[key]?.position > 0 ? progress[key] : null;
        if (syncReady && queued) void flush();
      }
      if (!starting) return;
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
    audio.addEventListener('timeupdate', () => { if (Date.now() - lastSaved >= 15000) save(); });
    audio.addEventListener('seeked', save);
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
    controls.querySelector('[data-restart]').addEventListener('click', () => {
      pending = null;
      if (duration()) { audio.currentTime = 0; restored = true; save(); }
      else if (progress[key]?.duration) {
        queued = {position:0,duration:progress[key].duration};
        void flush();
      }
      status.textContent = audio.paused ? t('Ready to listen', 'Prêt à écouter') : t('Now playing', 'Lecture en cours');
      update();
    });
    // Legacy device bookmarks are never silently attached to a signed-in account.
    let legacy;
    try {
      const saved = JSON.parse(localStorage.getItem('frequencies.progress.v1') || '{}')[key];
      if (syncReady && !progress[key] && saved && Number.isFinite(saved.position) && saved.position > 0 &&
          Number.isFinite(saved.duration) && saved.duration > saved.position && saved.duration <= 43200 &&
          Number.isFinite(saved.updated) && saved.updated <= Date.now() && Date.now()-saved.updated < 90*86400000) legacy = saved;
    } catch {}
    if (legacy) {
      const button = controls.querySelector('[data-import]');
      button.hidden = false;
      button.textContent = t('Use this device’s saved position · ', 'Utiliser la position de cet appareil · ') + format(legacy.position);
      button.addEventListener('click', () => {
        pending = legacy;
        if (duration()) { restored = false; restore(); save(); }
        else { queued = {position:legacy.position,duration:legacy.duration}; void flush(); }
        status.textContent = t('Resume at ', 'Reprendre à ') + format(legacy.position);
        button.hidden = true;
        update();
      });
    }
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
