(() => {
  const fr = document.documentElement.lang === 'fr';
  const t = (en, french) => fr ? french : en;
  const format = seconds => {
    if (!Number.isFinite(seconds)) return '—:—';
    const n = Math.max(0, Math.floor(seconds));
    return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  };
  const players = [];
  for (const root of document.querySelectorAll('[data-frequency-player]')) {
    const audio = root.querySelector('audio');
    if (!audio || root.dataset.enhanced) continue;
    const controls = document.createElement('div');
    controls.className = 'player-controls';
    controls.innerHTML = `<div class="player-transport"><button type="button" class="skip" data-back aria-label="${t('Back 15 seconds', 'Reculer de 15 secondes')}" disabled><span aria-hidden="true">↶</span><small>15</small></button><button type="button" class="play-toggle" aria-label="${t('Play', 'Lire')}"><span class="play-symbol" aria-hidden="true"></span></button><button type="button" class="skip" data-forward aria-label="${t('Forward 15 seconds', 'Avancer de 15 secondes')}" disabled><span aria-hidden="true">↷</span><small>15</small></button></div><div class="player-timeline"><input type="range" min="0" max="100" value="0" step="0.1" disabled aria-label="${t('Playback position', 'Position de lecture')}"><div class="player-times"><span data-elapsed>0:00</span><span data-duration>—:—</span></div></div><div class="player-secondary"><span data-status role="status" aria-live="polite">${t('Ready to listen', 'Prêt à écouter')}</span><details class="player-more"><summary>${t('Options', 'Options')}</summary><div class="player-menu"><label>${t('Speed', 'Vitesse')} <select aria-label="${t('Playback speed', 'Vitesse de lecture')}"><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label><div data-download></div></div></details></div>`;
    const play = controls.querySelector('.play-toggle');
    const seek = controls.querySelector('input');
    const back = controls.querySelector('[data-back]');
    const forward = controls.querySelector('[data-forward]');
    const speed = controls.querySelector('select');
    const status = controls.querySelector('[data-status]');
    let scrubbing = false;
    let starting = false;
    const duration = () => Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const update = () => {
      const total = duration();
      seek.disabled = back.disabled = forward.disabled = !total || !!audio.error;
      if (!scrubbing) seek.value = total ? String(audio.currentTime / total * 100) : '0';
      seek.setAttribute('aria-valuetext', `${format(audio.currentTime)} / ${format(audio.duration)}`);
      controls.querySelector('[data-elapsed]').textContent = format(audio.currentTime);
      controls.querySelector('[data-duration]').textContent = format(audio.duration);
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
    audio.addEventListener('pause', () => { root.classList.remove('is-loading'); if (!audio.error) status.textContent = audio.currentTime > 0 && !audio.ended ? t('Continue listening', 'Reprendre l’écoute') : t('Ready to listen', 'Prêt à écouter'); update(); });
    audio.addEventListener('ended', () => { status.textContent = t('Finished · play again', 'Terminé · réécouter'); update(); });
    audio.addEventListener('waiting', () => { if (!audio.paused) { root.classList.add('is-loading'); status.textContent = t('Buffering…', 'Chargement…'); } });
    audio.addEventListener('error', failed);
    for (const event of ['timeupdate', 'loadedmetadata', 'durationchange', 'seeked', 'emptied']) audio.addEventListener(event, update);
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
