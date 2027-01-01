// The film's own player. Without this script the browser's controls stay.
(() => {
  const box = document.querySelector('[data-film]');
  const plain = box && box.querySelector('video');
  if (!plain) return;
  // A fresh copy that never had the browser's controls: Safari leaves its play button on the picture when a script only turns them off.
  const film = plain.cloneNode(true);
  film.removeAttribute('controls');
  film.tabIndex = -1;
  plain.replaceWith(film);

  const icon = {
    play: '<path d="M6 3.6v16.8a.8.8 0 0 0 1.2.7l14-8.4a.8.8 0 0 0 0-1.4l-14-8.4a.8.8 0 0 0-1.2.7z"/>',
    pause: '<path d="M6 3h4v18H6zM14 3h4v18h-4z"/>',
    sound: '<path d="M3 9v6h4l5 5V4L7 9H3z"/><path d="M15.5 8.2a5 5 0 0 1 0 7.6M18 5.4a9 9 0 0 1 0 13.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    silent: '<path d="M3 9v6h4l5 5V4L7 9H3z"/><path d="m16 9 6 6m0-6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  const svg = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icon[name]}</svg>`;
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const LENGTH = 67.53;
  const length = () => (Number.isFinite(film.duration) ? film.duration : LENGTH);

  box.insertAdjacentHTML('beforeend', `
    <button type="button" class="film-start"><span class="film-pill">${svg('play')}<span>Play the film</span><span>${clock(LENGTH)}</span></span></button>
    <div class="film-bar" hidden>
      <button type="button" data-do="play" aria-label="Pause">${svg('pause')}</button>
      <input type="range" min="0" max="${LENGTH}" step="0.1" value="0" aria-label="Position in the film">
      <time>0:00 / ${clock(LENGTH)}</time>
      <button type="button" data-do="sound" aria-label="Turn the sound off">${svg('sound')}</button>
      <button type="button" data-do="full" aria-label="Full screen">${svg('full')}</button>
    </div>`);

  const start = box.querySelector('.film-start');
  const words = start.querySelector('.film-pill span');
  const bar = box.querySelector('.film-bar');
  const line = bar.querySelector('input');
  const time = bar.querySelector('time');
  const button = name => bar.querySelector(`[data-do="${name}"]`);
  let quiet = 0, holding = false;

  const awake = () => {
    box.classList.remove('is-quiet');
    clearTimeout(quiet);
    if (!film.paused && !holding && !bar.contains(document.activeElement?.matches(':focus-visible') ? document.activeElement : null)) {
      quiet = setTimeout(() => box.classList.add('is-quiet'), 2400);
    }
  };
  const show = at => {
    line.value = at;
    line.style.setProperty('--done', `${(at / length()) * 100}%`);
    line.setAttribute('aria-valuetext', `${clock(at)} of ${clock(length())}`);
    time.textContent = `${clock(at)} / ${clock(length())}`;
  };
  const broken = () => Boolean(film.error) || film.networkState === HTMLMediaElement.NETWORK_NO_SOURCE;
  const play = () => film.play().catch(error => { if (error.name === 'NotAllowedError') words.textContent = 'Play the film'; });
  const toggle = () => (film.paused || film.ended ? play() : film.pause());
  const jump = by => { film.currentTime = Math.min(Math.max(film.currentTime + by, 0), length()); show(film.currentTime); };
  const sound = () => { film.muted = !film.muted; };
  const full = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (box.requestFullscreen) box.requestFullscreen().catch(() => {});
    else if (film.webkitEnterFullscreen) film.webkitEnterFullscreen();   // iPhone
  };

  start.addEventListener('click', () => {
    words.textContent = 'Loading';
    if (broken()) film.load();
    play();
  });
  film.addEventListener('playing', () => {
    if (!start.hidden) {
      const hadFocus = document.activeElement === start;
      start.hidden = true;
      bar.hidden = false;
      if (hadFocus) button('play').focus({ preventScroll: true });
      awake();
    }
  });
  let finger = false;   // what touched it last: an iPad with a trackpad has both
  box.addEventListener('pointerdown', event => { finger = event.pointerType !== 'mouse'; }, true);
  film.addEventListener('click', () => {
    // A finger on the picture shows or hides the controls. A mouse has its own way to do that, so a click plays or pauses.
    if (!finger || film.paused) toggle();
    else if (box.classList.contains('is-quiet')) awake();
    else box.classList.add('is-quiet');
  });
  film.addEventListener('ended', () => {
    words.textContent = 'Play again';
    start.hidden = false;
    bar.hidden = true;
    awake();
  });
  for (const event of ['play', 'pause']) film.addEventListener(event, () => {
    button('play').innerHTML = svg(film.paused ? 'play' : 'pause');
    button('play').setAttribute('aria-label', film.paused ? 'Play' : 'Pause');
    awake();
  });
  film.addEventListener('volumechange', () => {
    const off = film.muted || film.volume === 0;
    button('sound').innerHTML = svg(off ? 'silent' : 'sound');
    button('sound').setAttribute('aria-label', off ? 'Turn the sound on' : 'Turn the sound off');
  });
  film.addEventListener('timeupdate', () => { if (!holding) show(film.currentTime); });
  film.addEventListener('loadedmetadata', () => { line.max = length(); show(film.currentTime); });
  // Each file that can't be used reports here, also the one meant for another screen size. Only when none is left is it broken.
  film.addEventListener('error', () => setTimeout(() => {
    if (!broken()) return;
    words.textContent = 'The film didn’t load. Try again';
    start.hidden = false;
    bar.hidden = true;
  }), true);
  let late = 0;
  film.addEventListener('waiting', () => {
    clearTimeout(late);
    late = setTimeout(() => { if (!film.paused && film.readyState < 3) { time.textContent = 'Loading'; awake(); } }, 600);
  });

  line.addEventListener('input', () => { holding = true; film.currentTime = Number(line.value); show(Number(line.value)); awake(); });
  line.addEventListener('change', () => { holding = false; awake(); });
  bar.addEventListener('click', event => {
    const what = event.target.closest('button')?.dataset.do;
    if (what) ({ play: toggle, sound, full })[what]();
    awake();
  });
  // Only a mouse wakes and leaves this way. A finger "leaves" when it lifts, before its tap counts, and the button would be gone by then.
  const mouse = then => event => { if (event.pointerType === 'mouse') then(); };
  for (const event of ['pointermove', 'pointerdown']) box.addEventListener(event, mouse(awake));
  box.addEventListener('pointerleave', mouse(() => { if (!film.paused) box.classList.add('is-quiet'); }));
  box.addEventListener('focusin', awake);
  box.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || bar.hidden) return;
    const onButton = event.target.closest('button'), onLine = event.target === line;
    const key = event.key.toLowerCase();
    if (key === 'k' || (key === ' ' && !onButton)) toggle();
    else if (key === 'arrowleft' && !onLine) jump(-5);
    else if (key === 'arrowright' && !onLine) jump(5);
    else if (key === 'm') sound();
    else if (key === 'f') full();
    else return;
    event.preventDefault();
    awake();
  });
})();
