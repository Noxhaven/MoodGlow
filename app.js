(() => {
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
  const sensitivity = document.getElementById('sensitivity');
  const smoothness = document.getElementById('smoothness');
  const beatPulse = document.getElementById('beatPulse');
  const wakeLockToggle = document.getElementById('wakeLockToggle');
  const dimLayer = document.getElementById('dimLayer');
  const brightnessValue = document.getElementById('brightnessValue');
  const sensitivityValue = document.getElementById('sensitivityValue');
  const smoothnessValue = document.getElementById('smoothnessValue');

  const palettes = {
    romantic: [[255,35,83],[255,82,124],[255,135,89],[255,190,120]],
    velvet: [[92,10,48],[153,31,102],[211,71,164],[92,35,126]],
    aurora: [[21,111,133],[41,179,173],[101,86,214],[72,45,133]],
    candle: [[255,88,18],[255,145,38],[255,205,100],[145,42,11]],
    dream: [[244,143,197],[134,154,255],[190,125,231],[255,190,210]],
    deep: [[30,5,20],[78,9,58],[92,24,114],[22,10,52]]
  };

  let mode = localStorage.getItem('moodglow-mode') || 'romantic';
  let fileUrl = null, audioCtx = null, source = null, analyser = null;
  let freq = null, timeData = null, raf = 0, running = false, wakeLock = null;
  let phase = 0, lastBeat = 0, bassAvg = 0.08;
  let smoothed = { bass: .08, mid: .08, high: .08, energy: .08, beat: 0 };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const clamp = (v,a=0,b=1) => Math.max(a,Math.min(b,v));
  const mix = (a,b,t) => a+(b-a)*t;
  const rgb = (c,a=1) => `rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;
  const mixColor = (a,b,t) => [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];

  function fitCanvas(){
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = innerWidth, h = innerHeight;
    canvas.width = Math.floor(w*dpr); canvas.height = Math.floor(h*dpr);
    canvas.style.width = w+'px'; canvas.style.height = h+'px';
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  addEventListener('resize', fitCanvas, {passive:true});
  fitCanvas();

  function bandAverage(arr,from,to){
    let sum=0; const end=Math.min(to,arr.length);
    for(let i=from;i<end;i++) sum+=arr[i];
    return end>from ? (sum/(end-from))/255 : 0;
  }

  function drawIdle(t=0){
    if(running) return;
    const w=innerWidth,h=innerHeight,p=palettes[mode];
    const drift=(Math.sin(t/5000)+1)/2;
    const g=ctx.createRadialGradient(w*(.32+.08*Math.sin(t/6200)),h*(.32+.07*Math.cos(t/5100)),0,w*.52,h*.48,Math.max(w,h)*.86);
    g.addColorStop(0,rgb(mixColor(p[0],p[1],drift),.88));
    g.addColorStop(.48,rgb(p[2],.55));
    g.addColorStop(1,rgb(p[3],.2));
    ctx.fillStyle=g; ctx.fillRect(0,0,w,h);
    if(!reduceMotion) requestAnimationFrame(drawIdle);
  }

  function configureModes(){
    document.querySelectorAll('.mode').forEach(btn => {
      btn.classList.toggle('active',btn.dataset.mode===mode);
      btn.addEventListener('click',()=>{
        mode=btn.dataset.mode; localStorage.setItem('moodglow-mode',mode);
        document.querySelectorAll('.mode').forEach(b=>b.classList.toggle('active',b===btn));
        if(!running && reduceMotion) drawIdle();
      });
    });
  }

  function updateSliders(){
    brightnessValue.textContent=brightness.value+'%';
    sensitivityValue.textContent=sensitivity.value+'%';
    smoothnessValue.textContent=smoothness.value+'%';
    dimLayer.style.opacity=String(clamp(1-Number(brightness.value)/100,0,.82));
    localStorage.setItem('moodglow-brightness',brightness.value);
    localStorage.setItem('moodglow-sensitivity',sensitivity.value);
    localStorage.setItem('moodglow-smoothness',smoothness.value);
  }

  function restoreSettings(){
    brightness.value=localStorage.getItem('moodglow-brightness')||'82';
    sensitivity.value=localStorage.getItem('moodglow-sensitivity')||'70';
    smoothness.value=localStorage.getItem('moodglow-smoothness')||'72';
    beatPulse.checked=localStorage.getItem('moodglow-beat')!=='false';
    wakeLockToggle.checked=localStorage.getItem('moodglow-wake')!=='false';
    updateSliders();
  }

  async function ensureAudioGraph(){
    if(audioCtx){ if(audioCtx.state==='suspended') await audioCtx.resume(); return; }
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC) throw new Error('Web Audio unavailable');
    audioCtx=new AC(); analyser=audioCtx.createAnalyser(); analyser.fftSize=256;
    analyser.minDecibels=-85; analyser.maxDecibels=-15; analyser.smoothingTimeConstant=.72;
    source=audioCtx.createMediaElementSource(audio); source.connect(analyser); analyser.connect(audioCtx.destination);
    freq=new Uint8Array(analyser.frequencyBinCount); timeData=new Uint8Array(analyser.fftSize);
  }

  async function requestWakeLock(){
    if(!wakeLockToggle.checked || !('wakeLock' in navigator)) return;
    try{ wakeLock=await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release',()=>wakeLock=null); }catch(e){}
  }
  async function releaseWakeLock(){ if(wakeLock){ try{await wakeLock.release();}catch(e){} wakeLock=null; } }

  function visualFrame(now){
    if(!running||!analyser) return;
    analyser.getByteFrequencyData(freq); analyser.getByteTimeDomainData(timeData);
    const react=Number(sensitivity.value)/100;
    analyser.smoothingTimeConstant=Number(smoothness.value)/100;
    const bass=bandAverage(freq,1,12), mid=bandAverage(freq,12,42), high=bandAverage(freq,42,100);
    let rms=0; for(let i=0;i<timeData.length;i++){const v=(timeData[i]-128)/128;rms+=v*v;} rms=Math.sqrt(rms/timeData.length);
    const rate=.09+(1-Number(smoothness.value)/100)*.18;
    smoothed.bass=mix(smoothed.bass,bass,rate); smoothed.mid=mix(smoothed.mid,mid,rate); smoothed.high=mix(smoothed.high,high,rate);
    smoothed.energy=mix(smoothed.energy,clamp((rms*1.9+(bass+mid+high)/3)*.55),rate);
    bassAvg=bassAvg*.97+bass*.03;
    const isBeat=bass>bassAvg*1.22&&bass>.19&&now-lastBeat>230;
    if(isBeat){lastBeat=now;smoothed.beat=1;} smoothed.beat*=.90;
    const pulse=beatPulse.checked?smoothed.beat:0;
    const w=innerWidth,h=innerHeight,p=palettes[mode]; phase+=.004+smoothed.energy*.012*(.55+react);
    let c0=mixColor(p[0],p[1],clamp(smoothed.bass*1.45));
    let c1=mixColor(p[1],p[2],clamp(smoothed.mid*1.4));
    let c2=mixColor(p[2],p[3],clamp(smoothed.high*1.55));
    if(mode==='candle'){const flicker=(Math.random()-.5)*.13+smoothed.energy*.18;c0=mixColor(p[0],p[1],clamp(.52+flicker));c1=mixColor(p[1],p[2],clamp(.36+flicker));}
    if(mode==='deep') c2=mixColor(p[2],p[3],.8);
    const beatScale=1+pulse*(.16+.18*react);
    const x1=w*(.27+Math.sin(phase*.8)*.12),y1=h*(.32+Math.cos(phase*.67)*.10);
    const x2=w*(.74+Math.cos(phase*.53)*.10),y2=h*(.64+Math.sin(phase*.74)*.12);
    ctx.fillStyle=rgb(mixColor(p[3],[0,0,0],.70),1);ctx.fillRect(0,0,w,h);
    let g1=ctx.createRadialGradient(x1,y1,0,x1,y1,Math.max(w,h)*(.62*beatScale));
    g1.addColorStop(0,rgb(c0,clamp(.74+smoothed.bass*.22*react)));g1.addColorStop(.55,rgb(c1,.43+smoothed.mid*.25*react));g1.addColorStop(1,rgb(c2,0));ctx.fillStyle=g1;ctx.fillRect(0,0,w,h);
    let g2=ctx.createRadialGradient(x2,y2,0,x2,y2,Math.max(w,h)*(.56+smoothed.energy*.12));
    g2.addColorStop(0,rgb(c2,.56+smoothed.high*.22*react));g2.addColorStop(.58,rgb(c1,.28));g2.addColorStop(1,rgb(c0,0));ctx.fillStyle=g2;ctx.fillRect(0,0,w,h);
    const veil=ctx.createLinearGradient(0,0,w,h);veil.addColorStop(0,rgb(c1,.10+smoothed.energy*.12));veil.addColorStop(.5,'rgba(0,0,0,.02)');veil.addColorStop(1,rgb(c0,.11+smoothed.bass*.10));ctx.fillStyle=veil;ctx.fillRect(0,0,w,h);
    raf=requestAnimationFrame(visualFrame);
  }

  async function start(){
    if(!audio.src){status.textContent='Choose a music file first.';return;}
    try{await ensureAudioGraph();running=true;await audio.play();cancelAnimationFrame(raf);raf=requestAnimationFrame(visualFrame);startBtn.disabled=true;stopBtn.disabled=false;status.textContent='MoodGlow is reacting to your music.';await requestWakeLock();}
    catch(err){running=false;status.textContent='Could not start analysis. Tap Play on the audio control, then try Start again.';console.error(err);}
  }
  async function stop(){
    running=false;cancelAnimationFrame(raf);audio.pause();stopBtn.disabled=true;startBtn.disabled=!audio.src;status.textContent=audio.src?'Paused. Tap Start when you want the light show again.':'Choose a music file first.';await releaseWakeLock();if(reduceMotion)drawIdle();else requestAnimationFrame(drawIdle);
  }

  fileInput.addEventListener('change',()=>{
    const file=fileInput.files&&fileInput.files[0];if(!file)return;
    if(fileUrl)URL.revokeObjectURL(fileUrl);fileUrl=URL.createObjectURL(file);audio.src=fileUrl;audio.load();
    trackInfo.textContent=`${file.name} • ${(file.size/1024/1024).toFixed(1)} MB`;startBtn.disabled=false;status.textContent='Ready. Tap Start MoodGlow.';
  });
  startBtn.addEventListener('click',start);stopBtn.addEventListener('click',stop);audio.addEventListener('ended',stop);
  audio.addEventListener('play',async()=>{if(audioCtx&&audioCtx.state==='suspended'){try{await audioCtx.resume();}catch(e){}}});
  [brightness,sensitivity,smoothness].forEach(el=>el.addEventListener('input',updateSliders));
  beatPulse.addEventListener('change',()=>localStorage.setItem('moodglow-beat',beatPulse.checked));
  wakeLockToggle.addEventListener('change',async()=>{localStorage.setItem('moodglow-wake',wakeLockToggle.checked);if(running&&wakeLockToggle.checked)await requestWakeLock();if(!wakeLockToggle.checked)await releaseWakeLock();});
  hideUiBtn.addEventListener('click',()=>{document.body.classList.add('lights-only');showUiBtn.classList.remove('hidden');});
  showUiBtn.addEventListener('click',()=>{document.body.classList.remove('lights-only');showUiBtn.classList.add('hidden');});
  document.addEventListener('visibilitychange',async()=>{if(document.visibilityState==='visible'&&running)await requestWakeLock();});

  configureModes();restoreSettings();if(reduceMotion)drawIdle();else requestAnimationFrame(drawIdle);
  if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();
