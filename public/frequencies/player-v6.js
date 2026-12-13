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
  const request = async (method, body, target = endpoint) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(target, {method, credentials:'same-origin', cache:'no-store',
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
  const initialSaved = document.querySelector('[data-frequencies-app]') ? request('GET', undefined, '/account/resonance/saved').catch(()=>({status:0})) : null;
  await loadProgress();
  // Saved editions use a separate revision stream from playback progress.
  let saved = {}, savedScope = '', savedReady = false, savedEpoch = 0;
  const saving = new Set(), saveMessages = new Map();
  const savedRequest = (method, body) => request(method, body, '/account/resonance/saved');
  const savedSnapshot = async () => { try { return await savedRequest('GET'); } catch { return {status:0}; } };
  const acceptSaved = snapshot => {
    savedReady = snapshot.status === 200 && snapshot.data?.ok && !!snapshot.data.scope && !!snapshot.data.saved;
    if (savedReady) { saved = snapshot.data.saved; savedScope = snapshot.data.scope; }
  };
  if (initialSaved) acceptSaved(await initialSaved);
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function refreshLibrary() {
    const ready = savedReady && savedScope === scope;
    for (const button of document.querySelectorAll('[data-save-event]')) {
      const id = button.dataset.saveEvent, selected = ready && !!saved[id]?.saved;
      button.disabled = !ready || saving.has(id);
      button.setAttribute('aria-pressed', String(selected));
      button.textContent = saving.has(id) ? t('Saving…','Enregistrement…') : selected ? t('Saved · remove','Enregistré · retirer') : t('Save for later','Pour plus tard');
      const title = button.closest('[data-library-item]')?.querySelector('strong')?.textContent || document.querySelector('.recording h2')?.textContent || '';
      button.setAttribute('aria-label', (selected ? t('Remove from saved: ','Retirer des favoris : ') : t('Save for later: ','Enregistrer pour plus tard : ')) + title);
    }
    for (const label of document.querySelectorAll('[data-save-feedback]')) label.textContent = !ready ? t('Saved list unavailable. Refresh to reconnect to your account.','Favoris indisponibles. Actualisez pour vous reconnecter à votre compte.') : saveMessages.get(label.dataset.saveFeedback) || '';
    const form = document.querySelector('[data-library-tools]');
    const filters = form ? Object.fromEntries(new FormData(form)) : {};
    const query = normalize(filters.q).trim();
    let visible = 0;
    for (const row of document.querySelectorAll('[data-library-item]')) {
      const keys = JSON.parse(row.dataset.audioKeys || '[]');
      const entries = keys.map(key => progress[key]);
      const state = !keys.length ? 'text' : !syncReady ? 'unknown' : entries.some(p=>p?.position > 0) ? 'progress' : entries.some(p=>p?.completed) ? 'finished' : 'new';
      const durations = entries.map(p=>p?.duration).filter(Number.isFinite);
      const note = row.querySelector('[data-listening-state]');
      const labels = {text:t('Text edition','Édition texte'),unknown:t('Listening status unavailable','Progression indisponible'),new:t('New','Nouveau'),progress:t('In progress','En cours'),finished:t('Finished','Terminé')};
      if (note) note.textContent = labels[state] + (durations.length ? ' · '+format(durations[0]) : '');
      row.hidden = !!form && (!normalize(row.dataset.search).includes(query) || (filters.status !== 'all' && filters.status !== undefined && (filters.status === 'saved' ? !ready || !saved[row.dataset.event]?.saved : filters.status !== state)) || (filters.channel !== 'all' && filters.channel !== undefined && filters.channel !== row.dataset.channel) || (filters.kind !== 'all' && filters.kind !== undefined && filters.kind !== row.dataset.kind));
      if (!row.hidden) visible++;
    }
    if (form) {
      form.querySelector('[data-library-count]').textContent = `${visible} ` + t(visible===1?'edition':'editions',visible===1?'édition':'éditions');
      form.querySelector('[data-library-sync]').textContent = !syncReady || !ready ? t('Account filters are temporarily unavailable. Refresh to retry; you can still browse all available editions.','Les filtres du compte sont indisponibles. Actualisez pour réessayer ; vous pouvez parcourir toutes les éditions disponibles.') : '';
      document.querySelector('[data-library-empty]').hidden = visible !== 0;
    }
  }
  function enhanceLibrary() {
    const form = document.querySelector('[data-library-tools]');
    if (form && !form.dataset.enhanced) {
      form.dataset.enhanced = 'true';
      const url = new URL(location.href);
      for (const name of ['q','status','channel','kind']) {
        const field = form.elements.namedItem(name), value = url.searchParams.get(name);
        if (value !== null && (name === 'q' || [...field.options].some(o=>o.value===value))) field.value = value.slice(0,200);
      }
      const filter = () => {
        const next = new URL(location.href);
        for (const [name,value] of new FormData(form)) { if (!value || value === 'all') next.searchParams.delete(name); else next.searchParams.set(name,value); }
        history.replaceState(history.state,'',next.href); refreshLibrary();
      };
      form.addEventListener('submit', event=>{event.preventDefault();filter();});
      form.addEventListener('input', filter); form.addEventListener('change', filter);
      form.addEventListener('reset', event=>{event.preventDefault();for(const name of ['q','status','channel','kind'])form.elements.namedItem(name).value=name==='q'?'':'all';filter();});
    }
    for (const button of document.querySelectorAll('[data-save-event]')) {
      if (button.dataset.enhanced) continue;
      button.dataset.enhanced = 'true';
      button.addEventListener('click', async () => {
        const id = button.dataset.saveEvent;
        if (!savedReady || savedScope !== scope || saving.has(id)) return;
        saving.add(id); savedEpoch++; saveMessages.delete(id); refreshLibrary();
        const account = savedScope;
        try {
          const response = await savedRequest('POST',{event_id:id,saved:!saved[id]?.saved,revision:saved[id]?.revision||0,scope:account});
          if (account !== scope) return;
          if (response.status === 409) {
            if (response.data.error === 'account_changed') { savedReady = false; stopActive(); }
            else if (response.data.saved) saved[id] = response.data.saved;
            saveMessages.set(id,t('Changed on another device. Check the current state and try again.','Modifié sur un autre appareil. Vérifiez l’état actuel et réessayez.'));
          } else if (response.status === 200 && response.data.ok && response.data.saved) {
            saved[id] = response.data.saved;
            saveMessages.set(id,t('Synced to your account.','Synchronisé avec votre compte.'));
          } else throw Error('save');
        } catch { saveMessages.set(id,t('Not saved. Please try again.','Non enregistré. Veuillez réessayer.')); }
        finally { saving.delete(id); savedEpoch++; refreshLibrary(); }
      });
    }
    refreshLibrary();
  }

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
  const registry = new Map();
  let active = null;
  const app = document.querySelector('[data-frequencies-app]');
  const mediaHost = app ? document.createElement('div') : null;
  if (mediaHost) { mediaHost.hidden = true; mediaHost.dataset.frequencyMedia = ''; document.body.append(mediaHost); }
  let mini;
  const renderMini = () => {
    if (!mini) return;
    const fullPlayer = active?.root.isConnected && !!active.root.closest('[data-now-playing]');
    mini.hidden = !active || fullPlayer;
    document.body.classList.toggle('has-mini-player', !!active && !fullPlayer);
    if (!active) return;
    mini.classList.toggle('is-playing', !active.audio.paused && !active.audio.ended);
    mini.querySelector('[data-mini-title]').textContent = active.title;
    mini.querySelector('[data-mini-open]').href = active.edition;
    mini.querySelector('[data-mini-time]').textContent = `${format(active.audio.currentTime)} / ${format(active.audio.duration)} · ${active.voice}`;
    mini.querySelector('[data-mini-toggle]').setAttribute('aria-label', active.audio.paused ? t('Resume recording','Reprendre l’enregistrement') : t('Pause recording','Mettre en pause l’enregistrement'));
    mini.querySelector('progress').value = Number.isFinite(active.audio.duration) && active.audio.duration > 0 ? active.audio.currentTime/active.audio.duration : 0;
    mini.querySelector('[data-mini-status]').textContent = active.root.querySelector('[data-progress-note]').textContent;
  };
  const stopActive = () => {
    if (!active) return;
    const previous = active; active = null;
    previous.stop(); renderMini();
  };
  const enhance = () => {
  for (const root of document.querySelectorAll('[data-frequency-player]')) {
    const audio = root.querySelector('audio');
    if (root.dataset.enhanced || !audio) continue;
    const prior = registry.get(audio.getAttribute('src'));
    if (prior) { root.replaceWith(prior.root); prior.update(); continue; }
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
    const entry = {root, audio, title:root.dataset.recordingTitle || '', voice:root.querySelector('h3')?.textContent || '', edition:root.dataset.recordingUrl || ''};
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
          refreshBookmarks(); refreshLibrary();
        }
      } catch { unavailable(); }
      finally { inFlight = false; renderMini(); }
    };
    const save = () => {
      if (!restored || !duration() || audio.error || conflict) return;
      const completed = audio.ended || audio.currentTime >= duration()-1;
      const position = completed ? 0 : audio.currentTime;
      lastSaved = Date.now();
      if (!queued && !inFlight && progress[key]?.position === position && progress[key]?.duration === duration() && !!progress[key]?.completed === completed) return;
      queued = {position, duration:duration(), completed};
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
      renderMini();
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
    audio.addEventListener('play', () => { active = entry; for (const other of players) if (other !== audio) other.pause(); update(); });
    audio.addEventListener('playing', () => { root.classList.remove('is-loading'); status.textContent = t('Now playing', 'Lecture en cours'); update(); });
    audio.addEventListener('pause', () => { save(); root.classList.remove('is-loading'); if (!audio.error) status.textContent = audio.currentTime > 0 && !audio.ended ? t('Continue listening', 'Reprendre l’écoute') : t('Ready to listen', 'Prêt à écouter'); update(); });
    audio.addEventListener('ended', () => { save(); status.textContent = t('Finished · play again', 'Terminé · réécouter'); update(); });
    audio.addEventListener('waiting', () => { if (!audio.paused) { root.classList.add('is-loading'); status.textContent = t('Buffering…', 'Chargement…'); } });
    audio.addEventListener('error', failed);
    for (const event of ['timeupdate', 'loadedmetadata', 'durationchange', 'seeked', 'emptied']) audio.addEventListener(event, update);
    audio.addEventListener('loadedmetadata', () => { restore(); update(); });
    audio.addEventListener('timeupdate', () => { if (Date.now() - lastSaved >= 15000) save(); });
    audio.addEventListener('seeked', save);
    const onHidden = () => { if (document.visibilityState === 'hidden') save(); };
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', onHidden);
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
    entry.update = update;
    entry.toggle = () => play.click();
    entry.stop = () => {
      starting = false; audio.pause();
      // Preserve the saved place, but release buffered media when dismissed or denied.
      pending = audio.currentTime > 0 && duration() ? {position:audio.currentTime,duration:duration()} : null;
      restored = false;
      audio.removeAttribute('src'); audio.load(); audio.setAttribute('src', key);
      status.textContent = t('Ready to listen','Prêt à écouter'); update();
    };
    entry.dispose = () => {
      window.removeEventListener('pagehide', save); document.removeEventListener('visibilitychange', onHidden);
      audio.pause(); audio.removeAttribute('src'); audio.load(); audio.remove();
      players.splice(players.indexOf(audio),1); registry.delete(key);
    };
    registry.set(key, entry);
    // Move media before playback starts. Navigation replaces only the main view.
    if (mediaHost) mediaHost.append(audio);
  }
  for (const entry of registry.values()) if (entry !== active && !entry.root.isConnected && app) entry.dispose();
  };
  enhance();
  if (app) enhanceLibrary();
  if (app) installNavigation();
  function installNavigation() {
    mini = document.createElement('section');
    mini.className = 'mini-player'; mini.hidden = true;
    mini.setAttribute('aria-label', t('Now playing','Lecture en cours'));
    mini.innerHTML = `<div class="mini-row"><a class="mini-copy" data-mini-open><strong data-mini-title></strong><span data-mini-time></span></a><button type="button" class="play-toggle" data-mini-toggle><span class="play-symbol" aria-hidden="true"></span></button><button type="button" class="mini-close" data-mini-close aria-label="${t('Close player','Fermer le lecteur')}"><span aria-hidden="true">×</span></button></div><progress max="1" value="0" aria-label="${t('Playback progress','Progression de lecture')}"></progress><p data-mini-status></p>`;
    document.body.append(mini);
    mini.querySelector('[data-mini-toggle]').addEventListener('click', () => active?.toggle());
    mini.querySelector('[data-mini-close]').addEventListener('click', stopActive);
    const notice = document.createElement('p'); notice.className = 'navigation-notice'; notice.hidden = true; notice.setAttribute('role','alert'); document.body.append(notice);
    let navigation = 0, controller;
    const eligible = href => {
      const url = new URL(href, location.href);
      return url.origin === location.origin && url.searchParams.get('view') === 'frequencies' &&
        (url.searchParams.get('lang') === 'fr') === fr &&
        /^\/account\/(?:resonance|events\/[^/]+\/resonance)\/?$/.test(url.pathname);
    };
    const getPage = async (url, signal) => {
      const response = await fetch(url, {credentials:'same-origin',cache:'no-store',signal});
      if (!response.ok) { const error = new Error('page'); error.status = response.status; throw error; }
      if (!eligible(response.url || url)) throw new Error('destination');
      const parsed = new DOMParser().parseFromString(await response.text(),'text/html');
      if (!parsed.querySelector('[data-frequencies-app]') || !parsed.querySelector('main')) throw new Error('shell');
      return parsed;
    };
    const navigate = async (href, pop = false) => {
      const seq = ++navigation;
      controller?.abort(); controller = new AbortController();
      const currentController = controller;
      const timeout = setTimeout(() => currentController.abort(), 15000);
      const signal = controller.signal;
      const playing = active;
      notice.hidden = true;
      try {
        const pagePromise = getPage(href, signal);
        const snapshotPromise = request('GET');
        const savedVersion = savedEpoch, savedPromise = savedSnapshot();
        const accessPromise = playing ? (async () => {
          const [edition, snapshot] = await Promise.all([getPage(new URL(playing.edition,location.href).href, signal),snapshotPromise]);
          const keys = [...edition.querySelectorAll('[data-frequency-player] audio')].map(a=>a.getAttribute('src'));
          return keys.includes(playing.audio.getAttribute('src')) && snapshot.status === 200 && snapshot.data.ok && (!scope || snapshot.data.scope === scope);
        })() : Promise.resolve(true);
        const [page, allowed, snapshot, savedResponse] = await Promise.all([pagePromise,accessPromise,snapshotPromise,savedPromise]);
        if (seq !== navigation) return;
        if ([401,403].includes(snapshot.status) && scope) { stopActive(); location.assign(href); return; }
        if (snapshot.status === 200 && scope && snapshot.data.scope !== scope) { stopActive(); location.assign(href); return; }
        if (playing && active === playing && !allowed) stopActive();
        if (snapshot.status === 200 && snapshot.data.ok) {
          for (const key of Object.keys(progress)) if (!registry.has(key)) delete progress[key];
          for (const [key, value] of Object.entries(snapshot.data.progress)) if (!registry.has(key)) progress[key] = value;
          scope = snapshot.data.scope; syncReady = true;
        }
        if (savedVersion === savedEpoch) acceptSaved(savedResponse);
        const nextMain = document.importNode(page.querySelector('main'), true);
        for (const script of nextMain.querySelectorAll('script')) script.remove();
        document.querySelector('main').replaceWith(nextMain);
        document.title = page.title;
        if (!pop) history.pushState({frequencies:true},'',href);
        enhance(); enhanceLibrary(); refreshBookmarks(true); renderMini();
        window.scrollTo(0,0);
        const heading = nextMain.querySelector('h1');
        if (heading) { heading.tabIndex = -1; heading.focus({preventScroll:true}); }
      } catch (error) {
        if (seq !== navigation) return;
        if ([401,403,404].includes(error.status)) { stopActive(); location.assign(href); return; }
        notice.textContent = t('Could not open that view. Please try again.','Impossible d’ouvrir cette page. Veuillez réessayer.'); notice.hidden = false;
        if (pop) { stopActive(); location.reload(); }
      } finally { clearTimeout(timeout); }
    };
    document.addEventListener('click', event => {
      const link = event.target.closest('a[href]');
      if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download') || !eligible(link.href)) return;
      event.preventDefault(); void navigate(link.href);
    });
    window.addEventListener('popstate', () => {
      if (eligible(location.href)) void navigate(location.href,true);
      else { stopActive(); location.reload(); }
    });
    renderMini();
  }
})();
