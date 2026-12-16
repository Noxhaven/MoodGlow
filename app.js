(() => {
  const { SETTINGS_VERSION, readSlider, readMode, resolveStoredMode, isPlayableAudio } = MoodGlowSettings;
  const canvas = document.getElementById('visualizer');
  const ctx = canvas.getContext('2d', { alpha: false });
  const audio = document.getElementById('audio');
  const fileInput = document.getElementById('fileInput');
  const trackInfo = document.getElementById('trackInfo');
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  const status = document.getElementById('status');
  const hideUiBtn = document.getElementById('hideUiBtn');
  const showUiBtn = document.getElementById('showUiBtn');
  const brightness = document.getElementById('brightness');
  const colourSpeed = document.getElementById('colourSpeed');
  const sensitivity = document.getElementById('sensitivity');
  const smoothness = document.getElementById('smoothness');
  const beatPulse = document.getElementById('beatPulse');
  const wakeLockToggle = document.getElementById('wakeLockToggle');
  const dimLayer = document.getElementById('dimLayer');
  const brightnessValue = document.getElementById('brightnessValue');
  const colourSpeedValue = document.getElementById('colourSpeedValue');
  const sensitivityValue = document.getElementById('sensitivityValue');
  const smoothnessValue = document.getElementById('smoothnessValue');

  const palettes = {
    lava: [[255,49,95],[255,132,55],[246,66,146],[177,46,255],[255,190,74]],
    romantic: [[255,52,91],[255,116,158],[255,159,96],[255,204,145]],
    velvet: [[192,47,115],[239,84,166],[218,116,225],[149,83,218]],
    aurora: [[52,163,205],[76,225,199],[134,117,246],[91,128,229]],
    candle: [[255,111,39],[255,165,64],[255,219,135],[255,132,75]],
    dream: [[255,163,209],[156,174,255],[211,147,250],[255,206,225]],
    deep: [[118,42,99],[165,49,135],[132,78,190],[83,53,151]]
  };

  const lavaBlobs = [
    { x:.15, y:.16, ax:.18, ay:.23, radius:.42, sx:.82, sy:1.28, rateX:.72, rateY:.54, offset:.2, colour:.0 },
    { x:.74, y:.18, ax:.20, ay:.18, radius:.38, sx:1.08, sy:.88, rateX:.48, rateY:.75, offset:1.7, colour:.9 },
    { x:.26, y:.56, ax:.22, ay:.25, radius:.46, sx:.92, sy:1.20, rateX:.57, rateY:.42, offset:3.1, colour:1.8 },
    { x:.76, y:.63, ax:.18, ay:.22, radius:.43, sx:1.15, sy:.86, rateX:.66, rateY:.50, offset:4.4, colour:2.7 },
    { x:.45, y:.88, ax:.25, ay:.17, radius:.40, sx:.90, sy:1.30, rateX:.41, rateY:.68, offset:5.6, colour:3.6 },
    { x:.52, y:.38, ax:.17, ay:.28, radius:.34, sx:1.18, sy:.82, rateX:.82, rateY:.38, offset:2.4, colour:4.4 }
  ];

  let mode = resolveStoredMode(
    localStorage.getItem('moodglow-settings-version'),
    localStorage.getItem('moodglow-mode'),
    Object.keys(palettes)
  );
  localStorage.setItem('moodglow-mode', mode);
  localStorage.setItem('moodglow-settings-version', SETTINGS_VERSION);

  let fileUrl = null;
  let audioCtx = null;
  let source = null;
  let analyser = null;
  let freq = null;
  let timeData = null;
  let raf = 0;
  let running = false;
  let wakeLock = null;
  let lastFrame = 0;
  let lastBeat = 0;
  let bassAvg = .08;
  let motionPhase = 0;
  let colourPhase = 0;
  let smoothed = { bass:.08, mid:.08, high:.08, energy:.10, beat:0 };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
  const mix = (a, b, amount) => a + (b - a) * amount;
  const rgb = (colour, alpha = 1) => `rgba(${colour[0] | 0},${colour[1] | 0},${colour[2] | 0},${alpha})`;
  const mixColor = (a, b, amount) => [
    mix(a[0], b[0], amount),
    mix(a[1], b[1], amount),
    mix(a[2], b[2], amount)
  ];

  function paletteColor(palette, position) {
    const wrapped = ((position % palette.length) + palette.length) % palette.length;
    const index = Math.floor(wrapped);
    const progress = wrapped - index;
    const eased = progress * progress * (3 - 2 * progress);
    return mixColor(palette[index], palette[(index + 1) % palette.length], eased);
  }

  function fitCanvas() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const width = innerWidth;
    const height = innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function bandAverage(values, from, to) {
    let sum = 0;
    const end = Math.min(to, values.length);
    for (let index = from; index < end; index += 1) sum += values[index];
    return end > from ? (sum / (end - from)) / 255 : 0;
  }

  function sampleMusic(now) {
    analyser.getByteFrequencyData(freq);
    analyser.getByteTimeDomainData(timeData);
    analyser.smoothingTimeConstant = Number(smoothness.value) / 100;

    const bass = bandAverage(freq, 1, 12);
    const mid = bandAverage(freq, 12, 42);
    const high = bandAverage(freq, 42, 100);
    let rms = 0;

    for (let index = 0; index < timeData.length; index += 1) {
      const value = (timeData[index] - 128) / 128;
      rms += value * value;
    }

    rms = Math.sqrt(rms / timeData.length);
    const rate = .09 + (1 - Number(smoothness.value) / 100) * .18;
    smoothed.bass = mix(smoothed.bass, bass, rate);
    smoothed.mid = mix(smoothed.mid, mid, rate);
    smoothed.high = mix(smoothed.high, high, rate);
    smoothed.energy = mix(smoothed.energy, clamp((rms * 1.9 + (bass + mid + high) / 3) * .55), rate);

    bassAvg = bassAvg * .97 + bass * .03;
    const isBeat = bass > bassAvg * 1.22 && bass > .19 && now - lastBeat > 230;
    if (isBeat) {
      lastBeat = now;
      smoothed.beat = 1;
    }
    smoothed.beat *= .90;
  }

  function sampleAmbient(now) {
    const slowWave = (Math.sin(now * .00072) + 1) / 2;
    const secondWave = (Math.sin(now * .00043 + 2.1) + 1) / 2;
    const rate = .025 + (1 - Number(smoothness.value) / 100) * .045;
    smoothed.bass = mix(smoothed.bass, .12 + slowWave * .055, rate);
    smoothed.mid = mix(smoothed.mid, .13 + secondWave * .045, rate);
    smoothed.high = mix(smoothed.high, .11 + (1 - slowWave) * .04, rate);
    smoothed.energy = mix(smoothed.energy, .13 + slowWave * .06 + secondWave * .025, rate);
    smoothed.beat *= .86;
  }

  function drawLava(elapsed, musicReactive) {
    const width = innerWidth;
    const height = innerHeight;
    const palette = palettes[mode];
    const speed = Number(colourSpeed.value) / 100;
    const reaction = Number(sensitivity.value) / 100;
    const motionScale = reduceMotion && !running ? .12 : 1;
    const pulse = musicReactive && beatPulse.checked ? smoothed.beat : 0;

    motionPhase += elapsed * (.00022 + speed * .00055) * (1 + smoothed.energy * .42 * reaction) * motionScale;
    colourPhase += elapsed * (.00012 + speed * .00036 + (musicReactive ? smoothed.energy * .00012 : 0)) * motionScale;

    const highlight = [255, 247, 236];
    const glow = .07 + smoothed.energy * .14 + pulse * .07;
    let first = paletteColor(palette, colourPhase);
    let second = paletteColor(palette, colourPhase + 1.45 + smoothed.mid * .22);
    let third = paletteColor(palette, colourPhase + 2.9 + smoothed.high * .18);

    if (mode === 'candle') {
      const flicker = (Math.random() - .5) * .045 + smoothed.energy * .08;
      first = mixColor(first, [255, 226, 160], clamp(.08 + flicker));
    }

    first = mixColor(first, highlight, glow);
    second = mixColor(second, highlight, glow * .72);
    third = mixColor(third, highlight, glow * .55);

    const background = ctx.createLinearGradient(
      width * (.08 + Math.sin(motionPhase * .34) * .10),
      0,
      width * (.88 + Math.cos(motionPhase * .29) * .08),
      height
    );
    background.addColorStop(0, rgb(first));
    background.addColorStop(.48, rgb(second));
    background.addColorStop(1, rgb(third));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    ctx.globalCompositeOperation = 'screen';

    lavaBlobs.forEach((blob, index) => {
      const x = width * (
        blob.x +
        Math.sin(motionPhase * blob.rateX + blob.offset) * blob.ax +
        Math.sin(motionPhase * .31 + blob.offset * 1.7) * .035
      );
      const y = height * (
        blob.y +
        Math.cos(motionPhase * blob.rateY + blob.offset) * blob.ay +
        Math.sin(motionPhase * .27 + blob.offset) * .045
      );
      const breathe = .93 + Math.sin(motionPhase * .45 + blob.offset) * .10;
      const radius = Math.max(width, height) * blob.radius * breathe * (1 + pulse * .08);
      const colour = paletteColor(
        palette,
        colourPhase + blob.colour + smoothed.bass * index * .07
      );
      const centre = mixColor(
        colour,
        highlight,
        .10 + smoothed.energy * .14 * reaction + pulse * .06
      );
      const alpha = .45 + smoothed.energy * .20 * reaction + pulse * .08;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(motionPhase * .22 + blob.offset) * .42);
      ctx.scale(blob.sx, blob.sy);
      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      gradient.addColorStop(0, rgb(centre, alpha));
      gradient.addColorStop(.38, rgb(colour, alpha * .72));
      gradient.addColorStop(.72, rgb(colour, alpha * .22));
      gradient.addColorStop(1, rgb(colour, 0));
      ctx.fillStyle = gradient;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.restore();
    });

    ctx.globalCompositeOperation = 'source-over';
    const sheen = ctx.createLinearGradient(0, 0, width, height);
    sheen.addColorStop(0, 'rgba(255,255,255,.055)');
    sheen.addColorStop(.42, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(255,238,226,.035)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);
  }

  function renderLoop(now) {
    const elapsed = lastFrame ? Math.min(now - lastFrame, 64) : 16.67;
    lastFrame = now;
    const musicReactive = Boolean(running && analyser && fileUrl && !audio.paused && !audio.ended);

    if (musicReactive) sampleMusic(now);
    else sampleAmbient(now);

    drawLava(elapsed, musicReactive);
    raf = requestAnimationFrame(renderLoop);
  }

  function configureModes() {
    document.querySelectorAll('.mode').forEach(button => {
      button.classList.toggle('active', button.dataset.mode === mode);
      button.addEventListener('click', () => {
        const next = readMode(button.dataset.mode, Object.keys(palettes), '');
        if (!next) return;
        mode = next;
        localStorage.setItem('moodglow-mode', mode);
        document.querySelectorAll('.mode').forEach(item => item.classList.toggle('active', item === button));
      });
    });
  }

  function updateSliders() {
    brightnessValue.textContent = `${brightness.value}%`;
    colourSpeedValue.textContent = `${colourSpeed.value}%`;
    sensitivityValue.textContent = `${sensitivity.value}%`;
    smoothnessValue.textContent = `${smoothness.value}%`;
    dimLayer.style.opacity = String(clamp((1 - Number(brightness.value) / 100) * .72, 0, .72));
    localStorage.setItem('moodglow-brightness', brightness.value);
    localStorage.setItem('moodglow-colour-speed', colourSpeed.value);
    localStorage.setItem('moodglow-sensitivity', sensitivity.value);
    localStorage.setItem('moodglow-smoothness', smoothness.value);
  }

  function storedSlider(element, key) {
    return String(readSlider(localStorage.getItem(key), element.defaultValue, element.min, element.max));
  }

  function restoreSettings() {
    brightness.value = storedSlider(brightness, 'moodglow-brightness');
    colourSpeed.value = storedSlider(colourSpeed, 'moodglow-colour-speed');
    sensitivity.value = storedSlider(sensitivity, 'moodglow-sensitivity');
    smoothness.value = storedSlider(smoothness, 'moodglow-smoothness');
    beatPulse.checked = localStorage.getItem('moodglow-beat') !== 'false';
    wakeLockToggle.checked = localStorage.getItem('moodglow-wake') !== 'false';
    updateSliders();
  }

  async function ensureAudioGraph() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      return;
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error('Web Audio unavailable');
    audioCtx = new AudioContextClass();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.minDecibels = -85;
    analyser.maxDecibels = -15;
    analyser.smoothingTimeConstant = .72;
    source = audioCtx.createMediaElementSource(audio);
    source.connect(analyser);
    analyser.connect(audioCtx.destination);
    freq = new Uint8Array(analyser.frequencyBinCount);
    timeData = new Uint8Array(analyser.fftSize);
  }

  async function requestWakeLock() {
    if (!wakeLockToggle.checked || !('wakeLock' in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (error) {}
  }

  async function releaseWakeLock() {
    if (!wakeLock) return;
    try { await wakeLock.release(); } catch (error) {}
    wakeLock = null;
  }

  function enterLightsOnly() {
    document.body.classList.add('lights-only');
    showUiBtn.classList.remove('hidden');
  }

  async function start() {
    let musicStarted = false;

    if (fileUrl) {
      try {
        await ensureAudioGraph();
        await audio.play();
        musicStarted = true;
      } catch (error) {
        audio.pause();
        console.warn('Music could not start; continuing in ambient mode.', error);
      }
    }

    running = true;
    startBtn.disabled = true;
    stopBtn.disabled = false;
    status.textContent = musicStarted
      ? 'Lava flow is reacting to your music.'
      : fileUrl
        ? 'Music could not play, so ambient lava mode is running.'
        : 'Ambient lava is flowing — no music needed.';
    enterLightsOnly();
    await requestWakeLock();
  }

  async function stop() {
    running = false;
    audio.pause();
    startBtn.disabled = false;
    stopBtn.disabled = true;
    status.textContent = fileUrl
      ? 'Paused. Start with your music or leave it unselected for ambient flow.'
      : 'Ready — no music needed.';
    await releaseWakeLock();
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (!isPlayableAudio(file, fileInput.accept)) {
      fileInput.value = '';
      status.textContent = 'Choose an audio file.';
      return;
    }
    audio.pause();
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl = URL.createObjectURL(file);
    audio.src = fileUrl;
    audio.load();
    audio.classList.remove('hidden');
    trackInfo.textContent = `${file.name} • ${(file.size / 1024 / 1024).toFixed(1)} MB`;
    startBtn.disabled = false;
    status.textContent = 'Music ready. Tap Start MoodGlow.';
  });

  startBtn.addEventListener('click', start);
  stopBtn.addEventListener('click', stop);
  audio.addEventListener('ended', () => {
    status.textContent = 'Song finished. Ambient lava mode is still flowing.';
  });
  audio.addEventListener('play', async () => {
    if (audioCtx && audioCtx.state === 'suspended') {
      try { await audioCtx.resume(); } catch (error) {}
    }
  });

  [brightness, colourSpeed, sensitivity, smoothness].forEach(element => {
    element.addEventListener('input', updateSliders);
  });

  beatPulse.addEventListener('change', () => {
    localStorage.setItem('moodglow-beat', beatPulse.checked);
  });

  wakeLockToggle.addEventListener('change', async () => {
    localStorage.setItem('moodglow-wake', wakeLockToggle.checked);
    if (running && wakeLockToggle.checked) await requestWakeLock();
    if (!wakeLockToggle.checked) await releaseWakeLock();
  });

  hideUiBtn.addEventListener('click', enterLightsOnly);
  showUiBtn.addEventListener('click', () => {
    document.body.classList.remove('lights-only');
    showUiBtn.classList.add('hidden');
  });

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && running) await requestWakeLock();
  });

  addEventListener('resize', fitCanvas, { passive:true });
  fitCanvas();
  configureModes();
  restoreSettings();
  raf = requestAnimationFrame(renderLoop);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
})();
