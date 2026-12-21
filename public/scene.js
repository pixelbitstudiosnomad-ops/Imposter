/* Impostor 3D: isometric table scene + synth sound effects.
   Loaded after three.js; talks to the game through window.Imp (set by index.html). */
(function () {
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- sounds (all synthesised, no files) ---------------- */
  const Sfx = (() => {
    let ctx = null, muted = store.get('impostor3d.sfxmute') === true, master = null;
    const init = () => {
      if (!ctx) {
        try { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination); } catch { return; }
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    };
    addEventListener('pointerdown', init, true);
    addEventListener('keydown', init, true);
    const ok = () => !muted && ctx && ctx.state === 'running';
    function tone(f1, f2, dur, type = 'sine', vol = 0.16, delay = 0) {
      if (!ok()) return;
      const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
    }
    function noise(dur, vol = 0.12, delay = 0, from = 400, to = 3000) {
      if (!ok()) return;
      const t = ctx.currentTime + delay, n = ctx.sampleRate * dur, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = b; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur);
    }
    return {
      get muted() { return muted; },
      toggle() { muted = !muted; store.set('impostor3d.sfxmute', muted); init(); return muted; },
      blip: () => tone(900, 1100, 0.05, 'square', 0.04),
      pop: () => { tone(260, 980, 0.11, 'sine', 0.22); tone(1400, 1800, 0.04, 'triangle', 0.06, 0.08); },
      chirp: (p = 1) => { tone(1300 * p, 2300 * p, 0.07, 'triangle', 0.1); tone(1600 * p, 2700 * p, 0.06, 'triangle', 0.08, 0.09); },
      boing: () => { tone(180, 520, 0.25, 'sine', 0.2); tone(520, 300, 0.2, 'sine', 0.08, 0.2); },
      ding: () => { tone(988, 988, 0.5, 'sine', 0.14); tone(1480, 1480, 0.6, 'sine', 0.08, 0.1); },
      thunk: () => { tone(170, 55, 0.22, 'sine', 0.32); noise(0.06, 0.05, 0, 800, 300); },
      whoosh: () => noise(0.35, 0.09, 0, 300, 4000),
      drum: () => { for (let i = 0; i < 14; i++) tone(110, 80, 0.07, 'triangle', 0.12 + i * 0.012, i * 0.075); tone(70, 40, 0.5, 'sine', 0.35, 1.08); noise(0.4, 0.12, 1.08, 3000, 600); },
      win: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.24, 'triangle', 0.13, i * 0.1)); [1568, 2093].forEach((f, i) => tone(f, f * 1.01, 0.4, 'sine', 0.06, 0.55 + i * 0.08)); },
      lose: () => [392, 370, 349, 262].forEach((f, i) => tone(f, f * (i === 3 ? 0.9 : 0.98), i === 3 ? 0.7 : 0.3, 'sawtooth', 0.06, i * 0.3)),
      ghost: () => { tone(620, 380, 0.7, 'sine', 0.1); tone(640, 400, 0.7, 'sine', 0.06, 0.03); tone(300, 220, 0.9, 'triangle', 0.05, 0.4); },
      giggle: (base = 700) => { for (let i = 0; i < 5; i++) tone(base * (1 + (i % 2) * 0.25), base * 1.4, 0.06, 'square', 0.04, i * 0.08); },
      /* gibberish "voice", one pitch per character */
      voice(text, base = 420) {
        const syl = Math.min(10, Math.max(2, Math.round(String(text).length / 3)));
        for (let i = 0; i < syl; i++) {
          const f = base * (0.85 + Math.random() * 0.5);
          tone(f, f * (0.8 + Math.random() * 0.5), 0.07, i % 3 ? 'square' : 'triangle', 0.045, i * 0.085);
        }
      }
    };
  })();
  window.ImpSfx = Sfx;

  /* ---------------- 3D scene ---------------- */
  const arena = document.getElementById('arena'), cv = document.getElementById('cv'), labels = document.getElementById('labels');
  const muteBtn = document.getElementById('sfxBtn');
  const setMute = () => { muteBtn.textContent = Sfx.muted ? '🔇' : '🔊'; muteBtn.setAttribute('aria-pressed', String(!Sfx.muted)); };
  setMute();
  muteBtn.addEventListener('click', () => { Sfx.toggle(); setMute(); Sfx.chirp(); });

  const none = { sync() {}, chat() {}, fx() {}, talk() {}, clear() {}, ok: false };
  const T = window.THREE;
  if (!T) { arena.classList.add('flat'); window.ImpScene = none; return; }
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); }
  catch { arena.classList.add('flat'); window.ImpScene = none; return; }
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;

  const scene = new T.Scene();
  const SKY = new T.Color('#55b2ea');
  scene.background = SKY; scene.fog = new T.Fog('#55b2ea', 38, 70);
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);

  const M = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.62, metalness: 0, ...o });
  const INK = M('#4a2c1c', { roughness: 0.4 }), WHITE = M('#ffffff', { roughness: 0.25 }), CREAM = M('#fff3d9'), EDGE = M('#c98f55'), RED = M('#e8533a');
  const mesh = (geo, mat, cast = true, recv = false) => { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; return m; };
  const sph = (r, mat, seg = 24) => mesh(new T.SphereGeometry(r, seg, Math.max(8, seg * 0.75 | 0)), mat);
  const cyl = (r1, r2, h, mat, seg = 18) => mesh(new T.CylinderGeometry(r1, r2, h, seg), mat);

  /* lights */
  const hemi = new T.HemisphereLight('#cdeeff', '#6aa82c', 1.25); scene.add(hemi);
  const sun = new T.DirectionalLight('#fff0cc', 2.1);
  sun.position.set(-9, 17, 7); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 });
  sun.shadow.bias = -0.0006; sun.shadow.radius = 5; scene.add(sun);
  const lamp = new T.SpotLight('#ffe2a0', 55, 0, Math.PI / 4.6, 0.55, 2);
  lamp.position.set(0, 8.2, 0); lamp.target.position.set(0, 0, 0); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.001;
  scene.add(lamp, lamp.target);
  const accent = new T.PointLight('#ff5a40', 0, 9, 2); accent.position.set(0, 3, 0); scene.add(accent);

  /* water + island */
  const water = mesh(new T.CircleGeometry(60, 48), M('#3a9fdf', { roughness: 0.25, metalness: 0.05 }), false, true);
  water.rotation.x = -Math.PI / 2; water.position.y = -1.3; scene.add(water);
  const ripples = [];
  for (let i = 0; i < 3; i++) {
    const r = mesh(new T.RingGeometry(9.6, 9.9, 64), new T.MeshBasicMaterial({ color: '#d8f1ff', transparent: true, opacity: 0.5 }), false);
    r.rotation.x = -Math.PI / 2; r.position.y = -1.28; scene.add(r); ripples.push(r);
  }
  const island = new T.Group(); scene.add(island);
  const dirt = mesh(new T.CylinderGeometry(9.3, 8.4, 2.2, 48), [M('#b97a45'), M('#86c534'), M('#9a6236')], true, true);
  dirt.position.y = -1.1; island.add(dirt);
  const lip = mesh(new T.TorusGeometry(9.25, 0.28, 10, 64), M('#7eb638'), true, true);
  lip.rotation.x = Math.PI / 2; lip.position.y = 0; island.add(lip);
  const grassTop = mesh(new T.CircleGeometry(9.25, 64), M('#86c534'), false, true);
  grassTop.rotation.x = -Math.PI / 2; grassTop.position.y = 0.005; island.add(grassTop);
  // rug under the table
  const rug = mesh(new T.CircleGeometry(5.6, 48), M('#f3d3a0', { roughness: 0.9 }), false, true);
  rug.rotation.x = -Math.PI / 2; rug.position.y = 0.02; island.add(rug);
  const rugEdge = mesh(new T.RingGeometry(5.3, 5.6, 48), M('#d8432b', { roughness: 0.9 }), false, true);
  rugEdge.rotation.x = -Math.PI / 2; rugEdge.position.y = 0.025; island.add(rugEdge);

  // trees, bushes, flowers round the edge
  const LEAF = [M('#86c534'), M('#6aa82c'), M('#a9d765')];
  const tree = (x, z, s) => {
    const g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
    const tr = cyl(0.16, 0.22, 1.2, EDGE); tr.position.y = 0.6; g.add(tr);
    [[0, 1.6, 0, 0.75], [0.35, 1.25, 0.15, 0.5], [-0.3, 1.3, -0.1, 0.55]].forEach(([a, b, c, r], i) => { const l = sph(r, LEAF[i % 3], 18); l.position.set(a, b, c); g.add(l); });
    island.add(g); return g;
  };
  const trees = [[-7.4, -3.5, 1.1], [7.6, -2.6, 0.9], [-5.2, -6.6, 0.8], [6.2, 5.6, 1], [-7.8, 3.4, 0.75]].map((a) => tree(...a));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3, r = 8.1 + Math.random() * 0.6;
    const b = sph(0.35 + Math.random() * 0.25, LEAF[i % 3], 14); b.position.set(Math.cos(a) * r, 0.15, Math.sin(a) * r); island.add(b);
  }
  const FL = [M('#ff8fb8'), M('#ffcb45'), M('#ffffff'), M('#e8533a')];
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 2.6;
    const f = sph(0.09, FL[i % 4], 8); f.position.set(Math.cos(a) * r, 0.12, Math.sin(a) * r); f.castShadow = false; island.add(f);
  }

  /* table */
  const table = new T.Group(); scene.add(table);
  const top = cyl(3.1, 3.1, 0.32, CREAM, 48); top.position.y = 1.5; top.receiveShadow = true; table.add(top);
  const rim = mesh(new T.TorusGeometry(3.1, 0.16, 12, 64), EDGE); rim.rotation.x = Math.PI / 2; rim.position.y = 1.5; table.add(rim);
  const leg = cyl(0.35, 0.5, 1.4, EDGE); leg.position.y = 0.7; table.add(leg);
  const foot = cyl(1.2, 1.3, 0.16, EDGE, 32); foot.position.y = 0.08; table.add(foot);

  /* centre die with "?" faces: a nod to Dicey puzzle */
  const faceTex = (txt, bg) => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 256, 256);
    x.fillStyle = '#4a2c1c'; x.font = '700 170px Fredoka, "Baloo 2", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(txt, 128, 140);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  };
  const dieMat = M('#ffffff', { map: faceTex('?', '#ffcb45'), roughness: 0.45 });
  const die = mesh(new T.BoxGeometry(1, 1, 1, 4, 4, 4), dieMat);
  // round the die's corners a little
  { const p = die.geometry.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize().multiplyScalar(0.62); v.lerp(n, 0.28); p.setXYZ(i, v.x, v.y, v.z); }
    die.geometry.computeVertexNormals(); }
  die.position.y = 2.6; scene.add(die);
  const dieGlow = new T.PointLight('#ffcb45', 6, 5, 2); dieGlow.position.y = 2.6; scene.add(dieGlow);

  /* hanging lamp */
  const rope = cyl(0.03, 0.03, 6, INK, 6); rope.position.y = 11.6; scene.add(rope);
  const shade = mesh(new T.ConeGeometry(1.1, 0.9, 32, 1, true), M('#d8432b', { side: T.DoubleSide }));
  shade.position.y = 8.6; scene.add(shade);
  const bulb = mesh(new T.SphereGeometry(0.32, 16, 12), new T.MeshBasicMaterial({ color: '#fff6d8' }), false); bulb.position.y = 8.25; scene.add(bulb);

  /* volumetric light: additive shader cones */
  const beamMat = (color, strength) => new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { uColor: { value: new T.Color(color) }, uStrength: { value: strength }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uStrength; uniform float uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        float along = vUv.y;                       // 0 at the wide end, 1 at the source
        float soft = pow(abs(dot(vN, vV)), 1.6);   // fade at the silhouette edges
        float fall = smoothstep(0.0, 0.35, along) * pow(along, 0.7);
        float flick = 0.9 + 0.1 * sin(uTime * 1.7 + vUv.x * 12.0);
        gl_FragColor = vec4(uColor * soft * fall * uStrength * flick, 1.0);
      }`
  });
  const lampBeam = mesh(new T.CylinderGeometry(0.75, 3.9, 6.9, 48, 1, true), beamMat('#ffdf9a', 0.55), false);
  lampBeam.position.y = 4.85; scene.add(lampBeam);
  const shafts = [];
  const sunDir = sun.position.clone().normalize();
  [[-3, 2, 1.6], [2.5, -1.5, 1.1], [5, 3.5, 0.8], [-6, -2, 0.9]].forEach(([x, z, r], i) => {
    const s = mesh(new T.CylinderGeometry(r * 0.7, r, 34, 24, 1, true), beamMat('#fff3c4', 0.16), false);
    s.position.set(x, 0, z).addScaledVector(sunDir, 17);
    s.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), sunDir);
    s.userData.ph = i * 1.7; scene.add(s); shafts.push(s);
  });
  /* dust motes drifting in the lamp light */
  const DUST = 160, dPos = new Float32Array(DUST * 3), dSeed = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 3.4; dPos[i * 3] = Math.cos(a) * r; dPos[i * 3 + 1] = 1.8 + Math.random() * 6; dPos[i * 3 + 2] = Math.sin(a) * r; dSeed[i] = Math.random() * 10; }
  const dustGeo = new T.BufferGeometry(); dustGeo.setAttribute('position', new T.BufferAttribute(dPos, 3));
  const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  const dust = new T.Points(dustGeo, new T.PointsMaterial({ size: 0.12, map: dotTex, color: '#fff1c2', transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.9 }));
  scene.add(dust);

  /* clouds drifting over the water */
  const clouds = [];
  for (let i = 0; i < 4; i++) {
    const c = new T.Group();
    [[0, 0, 0, 1.1], [1.1, -0.2, 0.2, 0.8], [-1, -0.25, 0, 0.75], [0.4, 0.4, -0.3, 0.7]].forEach(([x, y, z, r]) => { const p = sph(r, M('#ffffff', { roughness: 1 }), 16); p.castShadow = false; p.position.set(x, y, z); c.add(p); });
    c.position.set(-20 + i * 13, 5 + (i % 2) * 2.5, (i % 2 ? -14 : 13)); c.userData.v = 0.25 + i * 0.07; scene.add(c); clouds.push(c);
  }

  /* ---------------- characters ---------------- */
  const KINDS = ['bean', 'stick', 'blob', 'cube'];
  const hash = (s) => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  function eyePair(parent, y, z, spread, size) {
    const g = new T.Group();
    for (const s of [-1, 1]) {
      const w = sph(size, WHITE, 16); w.position.set(s * spread, y, z);
      const p = sph(size * 0.55, INK, 12); p.position.set(0, 0, size * 0.62); w.add(p);
      g.add(w);
    }
    parent.add(g); return g;
  }
  function mouthAt(parent, y, z, r = 0.09) {
    const m = mesh(new T.TorusGeometry(r, r * 0.33, 8, 18, Math.PI), INK, false);
    m.rotation.z = Math.PI; m.position.set(0, y, z); parent.add(m); return m;
  }
  function hoodAt(parent, y, r, h) {
    const g = new T.Group(); g.position.y = y;
    const c = mesh(new T.ConeGeometry(r, h, 28), RED); c.position.y = h * 0.28; g.add(c);
    const band = mesh(new T.SphereGeometry(r * 0.82, 20, 10, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.18), INK, false); band.position.y = -h * 0.02; g.add(band);
    const em = new T.MeshBasicMaterial({ color: '#ffcb45' });
    for (const s of [-1, 1]) { const e = mesh(new T.SphereGeometry(r * 0.12, 10, 8), em, false); e.scale.set(1.3, 0.8, 0.6); e.position.set(s * r * 0.3, 0, r * 0.74); g.add(e); }
    g.scale.setScalar(0.001); g.visible = false; parent.add(g); return g;
  }
  function makeChar(kind, color) {
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const cm = M(color), c = { g, body, cm, kind };
    if (kind === 'bean') {
      const b = sph(0.6, cm); b.scale.set(0.85, 1.15, 0.8); b.position.y = 0.82; body.add(b);
      for (const s of [-1, 1]) {
        const f = sph(0.17, cm, 12); f.scale.set(1, 0.6, 1.4); f.position.set(s * 0.24, 0.08, 0.08); body.add(f);
        const a = cyl(0.07, 0.06, 0.5, cm, 8); a.position.set(s * 0.56, 0.8, 0); a.rotation.z = s * 0.55; body.add(a);
      }
      c.eyes = eyePair(body, 1.08, 0.43, 0.17, 0.13); c.mouth = mouthAt(body, 0.8, 0.47);
      c.hood = hoodAt(body, 1.45, 0.62, 1.2); c.top = 2.3;
    } else if (kind === 'stick') {
      const head = sph(0.38, CREAM); head.position.y = 1.78; body.add(head);
      const torso = cyl(0.11, 0.15, 0.72, cm, 10); torso.position.y = 1.15; body.add(torso);
      for (const s of [-1, 1]) {
        const l = cyl(0.05, 0.05, 0.8, INK, 6); l.position.set(s * 0.12, 0.4, 0); l.rotation.z = s * 0.12; body.add(l);
        const sh = sph(0.08, INK, 8); sh.position.set(s * 0.17, 0.02, 0.06); body.add(sh);
        const a = cyl(0.045, 0.045, 0.66, cm, 6); a.position.set(s * 0.32, 1.2, 0); a.rotation.z = s * 0.7; body.add(a);
      }
      const hat = mesh(new T.ConeGeometry(0.2, 0.38, 14), cm); hat.position.set(0.08, 2.24, 0); hat.rotation.z = -0.25; body.add(hat);
      c.eyes = eyePair(body, 1.84, 0.31, 0.13, 0.09); c.mouth = mouthAt(body, 1.64, 0.35, 0.07);
      c.hood = hoodAt(body, 1.9, 0.5, 1.05); c.top = 2.6; c.arms = true;
    } else if (kind === 'blob') {
      const b = sph(0.68, cm); b.scale.set(1, 0.78, 1); b.position.y = 0.53; body.add(b);
      const st = cyl(0.03, 0.03, 0.45, INK, 6); st.position.set(0, 1.2, 0); body.add(st);
      const ball = sph(0.11, M('#fff3d9', { emissive: color, emissiveIntensity: 0.25 }), 10); ball.position.set(0, 1.45, 0); body.add(ball);
      c.eyes = eyePair(body, 0.78, 0.5, 0.22, 0.17); c.mouth = mouthAt(body, 0.47, 0.64, 0.12);
      c.hood = hoodAt(body, 0.95, 0.74, 1.3); c.top = 1.9; c.antenna = ball;
    } else {
      const b = mesh(new T.BoxGeometry(0.95, 0.95, 0.95, 3, 3, 3), cm);
      { const p = b.geometry.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.lerp(v.clone().normalize().multiplyScalar(0.6), 0.25); p.setXYZ(i, v.x, v.y, v.z); } b.geometry.computeVertexNormals(); }
      b.position.y = 0.78; body.add(b);
      for (const s of [-1, 1]) {
        for (const [py, pz] of [[0.6, -0.18], [0.95, 0.18]]) { const pip = sph(0.07, WHITE, 8); pip.scale.set(0.4, 1, 1); pip.position.set(s * 0.47, py, pz); body.add(pip); }
        const l = cyl(0.07, 0.07, 0.32, INK, 6); l.position.set(s * 0.22, 0.16, 0); body.add(l);
      }
      c.eyes = eyePair(body, 0.9, 0.47, 0.18, 0.12); c.mouth = mouthAt(body, 0.6, 0.5);
      c.hood = hoodAt(body, 1.3, 0.72, 1.25); c.top = 2.1;
    }
    const ring = mesh(new T.RingGeometry(0.72, 0.98, 40), new T.MeshBasicMaterial({ color: '#ffcb45', transparent: true, opacity: 0.85 }), false);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.visible = false; g.add(ring); c.ring = ring;
    const halo = new T.PointLight('#ffcb45', 0, 3.5, 2); halo.position.set(0, 1.6, 0.6); g.add(halo); c.halo = halo;
    return c;
  }

  const chars = new Map();   // pid -> char
  const anchor = new T.Vector3();
  function seatFor(i, n) {
    const a = (i / n) * Math.PI * 2 + Math.PI / 4;   // first seat faces the camera
    const R = n > 8 ? 4.9 : 4.5;
    return { x: Math.sin(a) * R, z: Math.cos(a) * R };
  }
  function addChar(pid, name, color, idx) {
    const c = makeChar(KINDS[(hash(pid) + idx) % KINDS.length], color);
    c.pid = pid; c.spawn = 0; c.ph = Math.random() * 6; c.blinkT = 1 + Math.random() * 3; c.blink = 0;
    c.yaw = 0; c.fall = 0; c.hoodS = 0; c.talkUntil = 0; c.cheer = false; c.out = false; c.imp = false; c.leaving = 0;
    c.base = 380 + (hash(pid) % 9) * 45;
    const tag = document.createElement('div'); tag.className = 'ntag'; tag.textContent = name; labels.appendChild(tag);
    const bub = document.createElement('div'); bub.className = 'bub'; bub.hidden = true; labels.appendChild(bub);
    c.tag = tag; c.bub = bub; c.bubUntil = 0;
    scene.add(c.g); chars.set(pid, c);
    return c;
  }
  function removeChar(c) { c.leaving = 0.0001; }

  /* bubbles over heads */
  function say(pid, text, ms = 3200, kind = '') {
    const c = chars.get(pid); if (!c) return;
    c.bub.className = 'bub' + (kind ? ' ' + kind : '');
    c.bub.textContent = String(text).length > 46 ? String(text).slice(0, 44) + '…' : text;
    c.bub.hidden = false; c.bubUntil = performance.now() + ms;
    c.talkUntil = performance.now() / 1000 + Math.min(2.4, 0.4 + String(text).length * 0.05);
  }

  /* ghost mode: see-through, pale blue, floating, no shadow */
  const GHOST = new T.MeshStandardMaterial({ color: '#e4eeff', emissive: '#6fa4ff', emissiveIntensity: 0.55, transparent: true, opacity: 0.66, depthWrite: false, roughness: 0.3 });
  const GHOST_INK = new T.MeshStandardMaterial({ color: '#2c3d66', transparent: true, opacity: 0.9, depthWrite: false });
  function setGhost(c, on) {
    if (!!c.ghost === on) return;
    c.ghost = on;
    c.g.traverse((m) => {
      if (!m.isMesh || m === c.ring) return;
      if (on) { m.userData.mat = m.material; m.userData.cast = m.castShadow; m.material = m.material === INK ? GHOST_INK : GHOST; m.castShadow = false; }
      else if (m.userData.mat) { m.material = m.userData.mat; m.castShadow = m.userData.cast; }
    });
    c.tag.classList.toggle('ghost', on);
    if (on) c.tag.textContent = '👻 ' + c.tag.textContent.replace(/^👻 /, '');
  }

  /* ---------------- sync with game state ---------------- */
  let synced = false, lastStep = '', lastGame = -1, lastTurn = '', mood = 'lobby', speaker = null, dieColor = new T.Color('#ffcb45'), winFlash = 0;
  function sync() {
    const I = window.Imp, V = I && I.view; if (!V) return;
    const P = V.play, me = V.you;
    const seatIds = P ? P.order.slice() : V.players.map((p) => p.id);
    const first = !synced; synced = true;

    seatIds.forEach((pid, i) => {
      if (!chars.has(pid)) { addChar(pid, I.nameOf(pid), I.colorOf(pid), i); if (!first) { Sfx.pop(); setTimeout(() => Sfx.chirp(1 + (i % 4) * 0.1), 140); } }
      const c = chars.get(pid); c.leaving = 0; const st = seatFor(i, seatIds.length); c.tx = st.x; c.tz = st.z;
      c.tag.textContent = (c.ghost ? '👻 ' : '') + I.nameOf(pid) + (pid === me ? ' (you)' : '');
      c.tag.classList.toggle('me', pid === me);
    });
    for (const [pid, c] of chars) if (!seatIds.includes(pid) && !c.leaving) removeChar(c);

    const step = P ? P.step : V.phase;
    speaker = P && P.step === 'clue' ? P.turn.pid : P && P.step === 'guess' ? P.top : null;
    const ended = P && P.step === 'result', imps = (P && P.imps) || [];
    for (const [pid, c] of chars) {
      c.speaking = pid === speaker;
      c.out = false;
      setGhost(c, !!P && P.out.includes(pid) && !ended);
      c.tag.textContent = (c.ghost ? '👻 ' : '') + I.nameOf(pid) + (pid === me ? ' (you)' : '');
      c.imp = !!ended && imps.includes(pid);
      c.cheer = !!ended && (P.impWins ? imps.includes(pid) : !imps.includes(pid));
      c.ring.visible = c.speaking;
      c.cm.color.set(I.colorOf(pid));
    }
    mood = !P ? 'lobby' : P.step === 'clue' ? 'clue' : P.step === 'decide' ? 'decide' : P.step === 'vote' ? 'vote' : P.step === 'guess' ? 'guess' : P.step === 'reveal' ? (P.wasImp ? 'crew' : 'vote') : P.impWins ? 'imp' : 'crew';
    dieColor.set({ lobby: '#ffcb45', clue: '#ffcb45', decide: '#8ec9f5', vote: '#ff9d7d', guess: '#ff9d7d', imp: '#e8533a', crew: '#a9d765' }[mood]);

    const turnKey = P && P.turn ? P.turn.pid + P.turn.c + P.turn.r : '';
    if (!first && turnKey && turnKey !== lastTurn) { if (P.turn.pid === me) Sfx.ding(); else Sfx.blip(); }
    if (!first && (step !== lastStep || V.gameNo !== lastGame)) {
      if (V.gameNo !== lastGame && P) { Sfx.whoosh(); setTimeout(() => Sfx.boing(), 250); }
      else if (step === 'vote') Sfx.whoosh();
      else if (step === 'decide') Sfx.boing();
      else if (step === 'clue' && lastStep === 'decide') Sfx.giggle(560);
      else if (step === 'clue' && lastStep === 'reveal') Sfx.whoosh();
      else if (step === 'guess') Sfx.drum();
      else if (step === 'reveal') { Sfx.drum(); setTimeout(() => (P.top ? Sfx.ghost() : Sfx.boing()), 1250); if (P.top) { const v = chars.get(P.top); if (v) v.hop = 1; } }
      else if (step === 'result') {
        const iWon = imps.includes(me) ? P.impWins : !P.impWins;
        Sfx.drum(); setTimeout(() => ((!P.inGame || iWon) ? Sfx.win() : Sfx.lose()), 1250);
        winFlash = 1;
      }
    }
    lastStep = step; lastGame = V.gameNo; lastTurn = turnKey;
  }
  function fx(list) {
    for (const e of list || []) {
      const c = chars.get(e.pid);
      if (e.type === 'clue') { say(e.pid, e.text, 3600, 'clue'); Sfx.voice(e.text, c?.base); }
      else if (e.type === 'vote') { say(e.pid, '🗳️', 1400, 'emo'); Sfx.thunk(); }
      else if (e.type === 'decide') { say(e.pid, e.choice === 'more' ? '🔁' : '✅', 1600, 'emo'); Sfx.chirp(e.choice === 'more' ? 0.8 : 1.1); }
      else if (e.type === 'guess') { say(e.pid, `“${e.text}”?`, 4000, 'clue'); Sfx.voice(e.text, c?.base); }
    }
  }
  function chat(m) {
    if (!chars.has(m.pid)) return;
    if (m.emoji) { say(m.pid, m.text, 2200, 'emo'); Sfx.pop(); chars.get(m.pid).hop = 1; }
    else { say(m.pid, m.text, 3400); Sfx.voice(m.text, chars.get(m.pid)?.base); }
  }
  /* voice chat: flap the mouth of whoever is talking */
  function talk(pid) { const c = chars.get(pid); if (c) c.talkUntil = Math.max(c.talkUntil, performance.now() / 1000 + 0.25); }
  function clear() {
    for (const [, c] of chars) { scene.remove(c.g); c.tag.remove(); c.bub.remove(); }
    chars.clear(); synced = false; lastStep = ''; lastGame = -1; lastTurn = '';
  }

  /* ---------------- layout + render loop ---------------- */
  let W = 1, H = 1;
  function resize() {
    W = arena.clientWidth || 1; H = arena.clientHeight || 1;
    renderer.setSize(W, H, false);
    const aspect = W / H, V = aspect >= 1.25 ? 12 : Math.min(13.5, 12 * 1.25 / aspect);
    Object.assign(cam, { left: -V * aspect / 2, right: V * aspect / 2, top: V / 2, bottom: -V / 2 });
    cam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(arena); resize();

  const easeBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  const tmp = new T.Vector3(), local = new T.Vector3(), lampCol = new T.Color(), want = new T.Color(), GREY = new T.Color('#a89a8c');
  const CS = 1.35;
  let last = performance.now(), t = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || arena.offsetParent === null) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    const k = calm ? 0.3 : 1;

    // camera: gentle isometric drift
    const ang = Math.PI / 4 + Math.sin(t * 0.08) * 0.16 * k;
    cam.position.set(Math.sin(ang) * 30, 24, Math.cos(ang) * 30); cam.lookAt(0, 1.9, 0);

    // mood lighting
    want.set({ lobby: '#ffe2a0', clue: '#ffe2a0', decide: '#cfe6ff', vote: '#ffb08a', guess: '#ff8a6a', imp: '#ff6a50', crew: '#c8f28a' }[mood]);
    lampCol.copy(lamp.color).lerp(want, dt * 2); lamp.color.copy(lampCol);
    lampBeam.material.uniforms.uColor.value.copy(lampCol);
    const pulse = mood === 'vote' || mood === 'guess' ? 0.75 + Math.sin(t * 3) * 0.25 : 1;
    lamp.intensity = 55 * pulse; lampBeam.material.uniforms.uStrength.value = 0.55 * pulse;
    lampBeam.material.uniforms.uTime.value = t;
    shafts.forEach((s) => { s.material.uniforms.uStrength.value = 0.12 + Math.sin(t * 0.4 + s.userData.ph) * 0.05; s.material.uniforms.uTime.value = t; });
    accent.intensity += (((mood === 'imp' ? 14 : mood === 'crew' ? 0 : 0) + winFlash * 10) - accent.intensity) * dt * 2;
    winFlash = Math.max(0, winFlash - dt * 0.4);

    // die
    die.rotation.y += dt * (mood === 'vote' ? 1.8 : 0.6) * k; die.rotation.x = Math.sin(t * 0.9) * 0.25 * k;
    die.position.y = 2.65 + Math.sin(t * 1.6) * 0.15 * k;
    dieMat.color.lerp(dieColor.clone().lerp(new T.Color('#ffffff'), 0.65), dt * 3);
    dieGlow.color.lerp(dieColor, dt * 3); dieGlow.position.y = die.position.y;

    // dust, ripples, clouds, trees
    const p = dust.geometry.attributes.position;
    for (let i = 0; i < DUST; i++) {
      let y = p.getY(i) + dt * 0.12 * k; if (y > 8) y = 1.8;
      p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t * 0.6 + dSeed[i]) * dt * 0.05);
    }
    p.needsUpdate = true;
    ripples.forEach((r, i) => { const s = 1 + ((t * 0.12 + i / 3) % 1) * 0.35; r.scale.setScalar(s); r.material.opacity = 0.5 * (1 - ((t * 0.12 + i / 3) % 1)); });
    clouds.forEach((c) => { c.position.x += c.userData.v * dt; if (c.position.x > 30) c.position.x = -30; });
    trees.forEach((tr, i) => { tr.rotation.z = Math.sin(t * 0.8 + i) * 0.03 * k; });

    // characters
    const sp = speaker && chars.get(speaker);
    const nowMs = performance.now();
    for (const [pid, c] of chars) {
      if (c.leaving) {
        c.leaving += dt * 2.5; c.g.scale.setScalar(Math.max(0.001, 1 - c.leaving) * CS);
        if (c.leaving >= 1) { scene.remove(c.g); c.tag.remove(); c.bub.remove(); chars.delete(pid); }
        continue;
      }
      c.spawn = Math.min(1, c.spawn + dt * 2);
      c.g.scale.setScalar(Math.max(0.001, easeBack(c.spawn)) * CS);
      // walk to seat
      if (c.tx !== undefined) {
        const dx = c.tx - c.g.position.x, dz = c.tz - c.g.position.z, dist = Math.hypot(dx, dz);
        if (c.spawn < 0.05) c.g.position.set(c.tx, 0, c.tz);
        else { c.g.position.x += dx * Math.min(1, dt * 3); c.g.position.z += dz * Math.min(1, dt * 3); }
        c.walking = dist > 0.05;
        c.g.lookAt(0, 0, 0);
      }
      // bob / hop / cheer
      let y = Math.abs(Math.sin(t * 2 + c.ph)) * 0.04;
      if (c.walking) y = Math.abs(Math.sin(t * 12)) * 0.18;
      if (c.speaking) y = Math.abs(Math.sin(t * 6)) * 0.22;
      if (c.cheer) y = Math.abs(Math.sin(t * 7 + c.ph)) * 0.7;
      if (c.hop > 0) { y += Math.sin((1 - c.hop) * Math.PI) * 0.6; c.hop -= dt * 2.4; }
      if (c.ghost) y = 0.55 + Math.sin(t * 1.6 + c.ph) * 0.2;
      c.body.position.y = y * (c.ghost ? 1 : k);
      c.body.rotation.z = (c.ghost ? Math.sin(t * 1.1 + c.ph) * 0.12 : c.speaking || c.walking ? Math.sin(t * 9) * 0.09 : Math.sin(t * 1.3 + c.ph) * 0.03) * k;
      // look at whoever is speaking
      let yaw = 0;
      if (sp && sp !== c) { local.copy(sp.g.position); c.g.worldToLocal(local); yaw = Math.max(-1, Math.min(1, Math.atan2(local.x, local.z))); }
      c.yaw += (yaw - c.yaw) * Math.min(1, dt * 4); c.body.rotation.y = c.yaw;
      // fall over when voted out
      c.fall += ((c.out ? 1 : 0) - c.fall) * Math.min(1, dt * 3);
      c.body.rotation.x = -c.fall * 1.35;
      if (c.fall > 0.02) c.cm.color.lerp(GREY, c.fall * 0.04);
      // imposter hood pops on at the reveal
      c.hoodS += ((c.imp ? 1 : 0) - c.hoodS) * Math.min(1, dt * 5);
      c.hood.visible = c.hoodS > 0.02; c.hood.scale.setScalar(Math.max(0.001, easeBack(Math.min(1, c.hoodS))));
      // blink
      c.blinkT -= dt; if (c.blinkT < 0) { c.blinkT = 2 + Math.random() * 4; c.blink = 0.13; }
      if (c.blink > 0) c.blink -= dt;
      c.eyes.children.forEach((e) => { e.scale.y = c.blink > 0 ? 0.12 : 1; });
      // mouth flaps while talking
      c.mouth.scale.y = nowMs / 1000 < c.talkUntil ? 1 + Math.abs(Math.sin(t * 17)) * 1.6 : 1;
      if (c.antenna) c.antenna.position.x = Math.sin(t * 3 + c.ph) * 0.06;
      // active player ring + glow
      if (c.speaking) { const s = 1 + Math.sin(t * 5) * 0.08; c.ring.scale.set(s, s, 1); }
      c.halo.intensity += ((c.speaking ? 8 : c.imp ? 6 : c.ghost ? 5 : 0) - c.halo.intensity) * dt * 4;
      c.halo.color.set(c.imp ? '#ff5a40' : c.ghost ? '#8fb8ff' : '#ffcb45');

      // labels
      tmp.copy(c.g.position); tmp.y = -0.15; tmp.project(cam);
      const lx = (tmp.x + 1) / 2 * W, ly = (1 - tmp.y) / 2 * H;
      c.tag.style.transform = `translate(${lx}px,${ly}px) translate(-50%,0)`;
      c.tag.classList.toggle('now', c.speaking);
      if (!c.bub.hidden) {
        if (nowMs > c.bubUntil) c.bub.hidden = true;
        else {
          tmp.copy(c.g.position); tmp.y = c.top * c.g.scale.y + 0.25 + y; tmp.project(cam);
          const bw = c.bub.offsetWidth, bx = Math.min(W - bw / 2 - 6, Math.max(bw / 2 + 6, (tmp.x + 1) / 2 * W));
          c.bub.style.transform = `translate(${bx}px,${Math.max(c.bub.offsetHeight + 8, (1 - tmp.y) / 2 * H)}px) translate(-50%,-100%)`;
        }
      }
      if (c.speaking && c.bub.hidden && pid !== window.Imp?.you) { c.bub.className = 'bub think'; c.bub.textContent = '…'; c.bub.hidden = false; c.bubUntil = nowMs + 400; }
    }
    renderer.render(scene, cam);
  }
  requestAnimationFrame(frame);

  window.ImpScene = { sync, chat, fx, talk, clear, ok: true };
})();
