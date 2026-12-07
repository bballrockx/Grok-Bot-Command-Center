/* ======================= EXTERIOR: Earth, sun, stars, ship hull (all procedural / bundled, no CDN) ======================= */
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const LOW = isMobile;                       // phones: fewer segments, smaller textures, fewer particles
const D2R = Math.PI / 180;
const RE = 1200, ALT = 190, PITCH = 30 * D2R;                 // scenic scale (not to scale): Earth radius and ship altitude, scene units
const EARTH_C = new THREE.Vector3(0, -(RE + ALT), 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), PITCH);   // the ship is pitched nose-down so Earth shows through the front window
const baseQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), PITCH);
const SUN0 = new THREE.Vector3(0.58, 0.30, 0.76).normalize();   // sun direction in the inertial (space) frame
const ORBIT_PERIOD = 360;                   // seconds per scenic orbit (sunrise/sunset roughly every 3 minutes)
const space = new THREE.Group(); space.position.copy(EARTH_C); scene.add(space);
const orbitTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 32 * D2R);
const orbitSpin = new THREE.Quaternion(), sunW = SUN0.clone();
let orbitAngle = 0.35;

/* ---- tiny value-noise (for clouds + fallback continents) ---- */
const _h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(_h3(xi, yi, zi), _h3(xi + 1, yi, zi), u), l(_h3(xi, yi + 1, zi), _h3(xi + 1, yi + 1, zi), u), v),
           l(l(_h3(xi, yi, zi + 1), _h3(xi + 1, yi, zi + 1), u), l(_h3(xi, yi + 1, zi + 1), _h3(xi + 1, yi + 1, zi + 1), u), v), w);
}
function fbm(x, y, z, o) { let a = 0.5, f = 1, s = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f, z * f); f *= 2.03; a *= 0.5; } return s; }
function sphereCanvas(w, h, fn) {      // paint an equirectangular canvas from a per-pixel function of the 3D point on the sphere
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h);
  for (let j = 0; j < h; j++) { const lat = (0.5 - (j + 0.5) / h) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let i = 0; i < w; i++) { const lon = (i + 0.5) / w * Math.PI * 2, o = (j * w + i) * 4; fn(cl * Math.cos(lon), sl, cl * Math.sin(lon), lat, im.data, o); } }
  x.putImageData(im, 0, 0); return c;
}

/* ---- Earth textures: NASA Blue Marble + city lights bundled as data URIs (earth-hi.js / earth-lo.js) ---- */
const EARTH_TEX = window.__EARTH_TEX || null;
function loadTex(uri, fallbackCanvas) {
  const t = new THREE.Texture(fallbackCanvas || document.createElement('canvas')); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping;
  if (fallbackCanvas) t.needsUpdate = true;
  if (uri) { const img = new Image(); img.onload = () => { t.image = img; t.needsUpdate = true; }; img.src = uri; }
  return t;
}
const earthDayTex = loadTex(EARTH_TEX && EARTH_TEX.day, EARTH_TEX ? null : sphereCanvas(512, 256, (x, y, z, lat, d, o) => {      // fallback if the texture file is missing: procedural continents
  const n = fbm(x * 2.2 + 3, y * 2.2, z * 2.2, 5), land = n > 0.52, ice = Math.abs(lat) > 1.25;
  const c = ice ? [235, 240, 245] : land ? [70 + n * 90, 110 + n * 70, 60] : [10, 40 + n * 60, 90 + n * 70]; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; }));
const earthNightTex = loadTex(EARTH_TEX && EARTH_TEX.night, EARTH_TEX ? null : sphereCanvas(256, 128, (x, y, z, lat, d, o) => { d[o] = d[o + 1] = d[o + 2] = fbm(x * 5, y * 5, z * 5, 3) > 0.62 ? 90 : 0; d[o + 3] = 255; }));
const cloudTex = new THREE.Texture(document.createElement('canvas')); cloudTex.colorSpace = THREE.SRGBColorSpace; cloudTex.wrapS = THREE.RepeatWrapping;
function paintClouds() {      // procedural clouds, generated once (after first paint, so startup stays quick)
  const cv = sphereCanvas(LOW ? 512 : 1024, LOW ? 256 : 512, (x, y, z, lat, d, o) => {
    const n = fbm(x * 2.6 + 7, y * 3.2, z * 2.6, LOW ? 4 : 5) * 1.0 + 0.10 * Math.sin(lat * 5.0 + 1.0), a = Math.min(1, Math.max(0, (n - 0.50) / 0.20));
    d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = Math.round(a * a * (3 - 2 * a) * 235); });
  cloudTex.image = cv; cloudTex.needsUpdate = true;
}
setTimeout(paintClouds, 900);

const EARTH_VS = `varying vec2 vUv; varying vec3 vWN; varying vec3 vWP;
  void main(){ vUv=uv; vWN=normalize(mat3(modelMatrix)*normal); vec4 wp=modelMatrix*vec4(position,1.0); vWP=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`;
const sunU = { value: sunW };
const earthMat = new THREE.ShaderMaterial({
  uniforms: { uSun: sunU, uDay: { value: earthDayTex }, uNight: { value: earthNightTex } }, vertexShader: EARTH_VS,
  fragmentShader: `varying vec2 vUv; varying vec3 vWN; varying vec3 vWP; uniform vec3 uSun; uniform sampler2D uDay; uniform sampler2D uNight;
    void main(){
      vec3 N=normalize(vWN); vec3 V=normalize(cameraPosition-vWP); float ndl=dot(N,uSun);
      float dayK=smoothstep(-0.10,0.22,ndl); vec3 d=texture2D(uDay,vUv).rgb; float lum=texture2D(uNight,vUv).r;
      float ocean=smoothstep(0.02,0.14,d.b-d.r-0.03);
      vec3 col=d*(0.012+max(ndl,0.0)*1.22);
      vec3 R=reflect(-uSun,N); col+=vec3(1.0,0.96,0.88)*pow(max(dot(R,V),0.0),60.0)*ocean*0.55*dayK;
      float tw=exp(-pow((ndl-0.02)/0.11,2.0)); col+=vec3(1.0,0.42,0.12)*tw*0.20*d.g;
      col+=vec3(1.0,0.72,0.35)*pow(lum,1.35)*(1.0-dayK)*1.55;
      float fr=pow(1.0-max(dot(N,V),0.0),3.0); col+=vec3(0.30,0.55,1.0)*fr*0.55*(0.12+dayK);
      gl_FragColor=vec4(col,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
const earth = new THREE.Mesh(new THREE.SphereGeometry(RE, LOW ? 72 : 160, LOW ? 36 : 80), earthMat); earth.rotation.y = -1.9; space.add(earth);
const cloudMat = new THREE.ShaderMaterial({
  uniforms: { uSun: sunU, uCl: { value: cloudTex } }, vertexShader: EARTH_VS, transparent: true, depthWrite: false,
  fragmentShader: `varying vec2 vUv; varying vec3 vWN; varying vec3 vWP; uniform vec3 uSun; uniform sampler2D uCl;
    void main(){ float a=texture2D(uCl,vUv).a; vec3 N=normalize(vWN); float ndl=dot(N,uSun); float lit=0.035+smoothstep(-0.12,0.35,ndl)*0.98;
      vec3 c=vec3(lit); c+=vec3(1.0,0.45,0.2)*exp(-pow((ndl-0.02)/0.12,2.0))*0.25;
      gl_FragColor=vec4(c,a*0.88);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
const clouds = new THREE.Mesh(new THREE.SphereGeometry(RE * 1.006, LOW ? 64 : 128, LOW ? 32 : 64), cloudMat); clouds.rotation.y = -1.9; space.add(clouds);
const atmoMat = new THREE.ShaderMaterial({
  uniforms: { uSun: sunU }, vertexShader: EARTH_VS, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  fragmentShader: `varying vec2 vUv; varying vec3 vWN; varying vec3 vWP; uniform vec3 uSun;
    void main(){ vec3 N=-normalize(vWN); vec3 V=normalize(cameraPosition-vWP); float c=max(dot(-N,V),0.0);   // back faces: 0 at the shell rim
      float rim=smoothstep(0.0,0.26,c)*(1.0-smoothstep(0.26,0.62,c)); float sunSide=0.18+0.82*smoothstep(-0.35,0.45,dot(-N,uSun));
      vec3 col=mix(vec3(0.12,0.38,1.0),vec3(0.55,0.80,1.0),smoothstep(0.0,0.2,c))*rim*sunSide*2.2; gl_FragColor=vec4(col,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
space.add(new THREE.Mesh(new THREE.SphereGeometry(RE * 1.05, 96, 48), atmoMat));

/* ---- sun (sprite glow, lives in the inertial frame) + lights ---- */
function radialTex(stops, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([p, col]) => g.addColorStop(p, col)); x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const sunTex = radialTex([[0, 'rgba(255,255,245,1)'], [0.10, 'rgba(255,244,214,0.95)'], [0.28, 'rgba(255,200,120,0.35)'], [0.6, 'rgba(255,150,60,0.08)'], [1, 'rgba(255,120,40,0)']]);
const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, toneMapped: false }));
sunSprite.scale.setScalar(2600); sunSprite.position.copy(SUN0).multiplyScalar(9000); space.add(sunSprite);
const sunLight = new THREE.DirectionalLight(0xfff0d8, 2.3); scene.add(sunLight);
const earthshine = new THREE.DirectionalLight(0x3f78d8, 0.85); earthshine.position.copy(EARTH_C).normalize(); scene.add(earthshine);

/* ---- stars + Milky Way band (inertial frame, so they sweep slowly as the ship orbits) ---- */
{
  const n = LOW ? 2600 : 5200, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const band = new THREE.Vector3(0.3, 0.85, 0.42).normalize(), a1 = new THREE.Vector3().crossVectors(band, new THREE.Vector3(0, 0, 1)).normalize(), a2 = new THREE.Vector3().crossVectors(band, a1);
  for (let i = 0; i < n; i++) {
    let v;
    if (i < n * 0.4) { const th = Math.random() * 6.2832, off = (Math.random() + Math.random() + Math.random() - 1.5) * 0.35; v = a1.clone().multiplyScalar(Math.cos(th)).addScaledVector(a2, Math.sin(th)).addScaledVector(band, off).normalize(); }
    else { const u = Math.random() * 2 - 1, th = Math.random() * 6.2832, s = Math.sqrt(1 - u * u); v = new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th)); }
    const r = 9200 + Math.random() * 600; p.set([v.x * r, v.y * r, v.z * r], i * 3);
    const k = (i < n * 0.4 ? 0.35 : 0.55) + Math.random() * 0.45, tint = Math.random(); col.set([k * (tint > 0.82 ? 1 : 0.82), k * 0.92, k * (tint < 0.25 ? 1 : 0.96)], i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  var stars = new THREE.Points(g, new THREE.PointsMaterial({ size: LOW ? 1.7 : 1.4, sizeAttenuation: false, vertexColors: true, fog: false, toneMapped: false, depthWrite: false }));
  space.add(stars);
  const bg = new THREE.BufferGeometry(), bp = new Float32Array(90 * 3);
  for (let i = 0; i < 90; i++) { const u = Math.random() * 2 - 1, th = Math.random() * 6.2832, s = Math.sqrt(1 - u * u); bp.set([s * Math.cos(th) * 9500, u * 9500, s * Math.sin(th) * 9500], i * 3); }
  bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
  space.add(new THREE.Points(bg, new THREE.PointsMaterial({ size: LOW ? 3.2 : 2.8, sizeAttenuation: false, color: 0xe8f0ff, fog: false, toneMapped: false, depthWrite: false })));
}

/* ---- a few satellites in the inertial frame (give the orbit visible parallax) ---- */
const sats = [];
{
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a23a, metalness: 0.8, roughness: 0.35 }), panelM = new THREE.MeshStandardMaterial({ color: 0x1d3f8f, metalness: 0.6, roughness: 0.3, emissive: 0x0a1b44 });
  for (let i = 0; i < (LOW ? 3 : 5); i++) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(3, 2, 2), gold));
    for (const sx of [-1, 1]) { const pnl = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 2.6), panelM); pnl.position.x = sx * 4.8; g.add(pnl); }
    g.scale.setScalar(1.2 + i * 0.25); space.add(g);
    const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.3, Math.random() - 0.5).normalize();
    const start = new THREE.Vector3().crossVectors(axis, new THREE.Vector3(0, 1, 0.2)).normalize().multiplyScalar(RE + ALT * (0.7 + 0.18 * i));
    sats.push({ g, axis, start, w: (0.012 + 0.006 * i) * (i % 2 ? 1 : -1), a: Math.random() * 6.28 });
  }
}

/* ---- space dust streaming past (sense of speed, visible near the ship) ---- */
const dust = (() => {
  const n = LOW ? 140 : 320, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([(Math.random() - 0.5) * 420, (Math.random() - 0.4) * 160, (Math.random() - 0.5) * 420], i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, color: 0xcfe2ff, transparent: true, opacity: 0.5, fog: false, toneMapped: false, depthWrite: false }));
  m.frustumCulled = false; scene.add(m); return m;
})();

/* ---- the ship: saucer section, secondary hull, nacelles (procedural) ---- */
const hull = new THREE.Group(); scene.add(hull);
const shipLights = [];      // blinking nav lights
const plumes = [];
const HM = {};
const saucerPts = new THREE.SplineCurve([[0, -0.05], [10, -0.05], [16, -0.25], [22, -0.9], [27, -1.9], [30, -2.9], [31.2, -3.9], [30.3, -4.9], [26, -5.6], [18, -6.7], [9, -8.0], [0, -8.8]].map(p => new THREE.Vector2(p[0], p[1]))).getSpacedPoints(72);
{
  const W = LOW ? 1024 : 2048, H = LOW ? 256 : 512, c = document.createElement('canvas'), w = document.createElement('canvas'); c.width = w.width = W; c.height = w.height = H;
  const x = c.getContext('2d'), y = w.getContext('2d'); x.fillStyle = '#a9b4c6'; x.fillRect(0, 0, W, H); y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
  let s = 90210; const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const cols = LOW ? 36 : 72, rows = LOW ? 14 : 28, cw = W / cols, ch = H / rows;
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { const g = Math.floor(150 + rnd() * 40); x.fillStyle = `rgb(${g - 4},${g + 3},${g + 16})`; x.fillRect(q * cw, r * ch, cw, ch); }
  x.strokeStyle = 'rgba(25,35,55,.55)'; x.lineWidth = LOW ? 1 : 1.4;
  for (let q = 0; q <= cols; q++) { x.beginPath(); x.moveTo(q * cw, 0); x.lineTo(q * cw, H); x.stroke(); }
  for (let r = 0; r <= rows; r++) { x.beginPath(); x.moveTo(0, r * ch); x.lineTo(W, r * ch); x.stroke(); }
  const vAt = (px, py) => { let best = 0, bd = 1e9; saucerPts.forEach((p, j) => { const d = (p.x - px) ** 2 + (p.y - py) ** 2; if (d < bd) { bd = d; best = j; } }); return best / (saucerPts.length - 1); };
  const row = (v, dotW, dotH, step, prob, warm) => { const yy = (1 - v) * H; for (let px = 0; px < W; px += step) { if (rnd() > prob) continue; const tone = rnd(); y.fillStyle = warm ? (tone > 0.5 ? '#ffd9a0' : '#ffe9c8') : (tone > 0.5 ? '#bfe3ff' : '#e4f2ff'); y.fillRect(px, yy - dotH / 2, dotW, dotH); x.fillStyle = 'rgba(10,16,30,.8)'; x.fillRect(px - 1, yy - dotH / 2 - 1, dotW + 2, dotH + 2); } };
  const k = LOW ? 0.5 : 1;
  row(vAt(24, -1.4), 7 * k, 4 * k, 16 * k, 0.8, true); row(vAt(27.5, -2.2), 7 * k, 4 * k, 16 * k, 0.75, true);
  row(vAt(31, -3.5), 6 * k, 5 * k, 12 * k, 0.85, false); row(vAt(31, -4.3), 6 * k, 5 * k, 12 * k, 0.8, true);
  row(vAt(24, -5.8), 6 * k, 3 * k, 18 * k, 0.6, true);
  x.fillStyle = 'rgba(255,156,58,.9)'; const vb = vAt(31.2, -3.9); x.fillRect(0, (1 - vb) * H - 1.5, W, 3);   // orange rim stripe
  const t = new THREE.CanvasTexture(c), e = new THREE.CanvasTexture(w); [t, e].forEach(tt => { tt.colorSpace = THREE.SRGBColorSpace; tt.wrapS = THREE.RepeatWrapping; tt.anisotropy = 4; });
  HM.hull = new THREE.MeshStandardMaterial({ color: 0xdfe6f2, map: t, metalness: 0.28, roughness: 0.55, emissive: 0xffffff, emissiveMap: e, emissiveIntensity: 1.6 });
}
HM.dark = new THREE.MeshStandardMaterial({ color: 0x2a3344, metalness: 0.5, roughness: 0.5 });
HM.plain = new THREE.MeshStandardMaterial({ color: 0xc3ccdb, metalness: 0.3, roughness: 0.5 });
const saucer = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, LOW ? 64 : 128), HM.hull); hull.add(saucer);
{
  const axial = (prof, seg) => { const g = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), seg); g.rotateX(Math.PI / 2); return g; };   // axis along +Z
  const sec = new THREE.Mesh(axial([[0.01, 0], [2.4, 1.2], [4.0, 4.5], [4.9, 11], [4.9, 26], [4.3, 36], [2.9, 44], [0.01, 46]], LOW ? 20 : 36), HM.plain); sec.position.set(0, -9.2, 24); hull.add(sec);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.6, 7.5, 28), HM.plain); neck.scale.z = 2.0; neck.position.set(0, -7.0, 22); hull.add(neck);
  const dish = new THREE.Mesh(new THREE.CircleGeometry(1.7, 28), glow(0x6fd4ff)); dish.position.set(0, -9.2, 23.7); dish.rotation.y = Math.PI; hull.add(dish);
  const dishRing = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.2, 8, 28), HM.dark); dishRing.position.set(0, -9.2, 23.8); hull.add(dishRing);
  const nac = axial([[0.01, 0], [1.4, 0.8], [2.2, 3.5], [2.45, 10], [2.45, 33], [1.9, 37.5], [0.01, 40]], LOW ? 18 : 32);
  const strut = (a, b, w) => { const len = a.distanceTo(b), m = new THREE.Mesh(new THREE.BoxGeometry(w, w * 0.7, len), HM.plain); m.position.copy(a).lerp(b, 0.5); m.lookAt(b); hull.add(m); };
  for (const sx of [-1, 1]) {
    const n = new THREE.Mesh(nac, HM.plain); n.position.set(sx * 15.5, -2.5, 45); hull.add(n);
    const bus = new THREE.Mesh(new THREE.SphereGeometry(1.45, 18, 14), glow(0xff4a24)); bus.position.set(sx * 15.5, -2.5, 45.4); hull.add(bus);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.7, 24), glow(0x4ab4ff)); strip.position.set(sx * (15.5 + 2.32), -2.5, 62); hull.add(strip);
    const strip2 = strip.clone(); strip2.position.x = sx * (15.5 - 2.32); hull.add(strip2);
    strut(new THREE.Vector3(sx * 3.5, -7, 35), new THREE.Vector3(sx * 14.5, -3, 52), 1.4); strut(new THREE.Vector3(sx * 3.5, -7.5, 47), new THREE.Vector3(sx * 14.5, -3, 63), 1.4);
    const pl = new THREE.Mesh(new THREE.ConeGeometry(2.0, 26, 18, 1, true), new THREE.MeshBasicMaterial({ color: 0x5ab8ff, transparent: true, opacity: 0.30, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    pl.geometry.rotateX(Math.PI / 2); pl.position.set(sx * 15.5, -2.5, 85 + 13); hull.add(pl); plumes.push(pl);
    const eg = new THREE.Mesh(new THREE.CircleGeometry(2.2, 20), glow(0xbfe6ff)); eg.position.set(sx * 15.5, -2.5, 85.05); hull.add(eg);
  }
  for (const sx of [-1, 1]) {      // main impulse engines (rear of the secondary hull)
    const eg = new THREE.Mesh(new THREE.CircleGeometry(1.5, 18), glow(0xffb070)); eg.position.set(sx * 2.2, -9.2, 70.1); hull.add(eg);
    const pl = new THREE.Mesh(new THREE.ConeGeometry(1.5, 14, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa050, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    pl.geometry.rotateX(Math.PI / 2); pl.position.set(sx * 2.2, -9.2, 77); hull.add(pl); plumes.push(pl);
  }
  // bridge collar, rings and fittings on the saucer
  const collar = new THREE.Mesh(new THREE.TorusGeometry(12.3, 0.16, 8, 96), glow(0x59d8ff)); collar.rotation.x = Math.PI / 2; collar.position.y = 0.02; hull.add(collar);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(12.1, 12.7, 0.5, 96, 1, true), HM.plain); base.position.y = -0.18; hull.add(base);
  for (const r of [17, 22.5]) { const yy = saucerPts.reduce((b, p) => Math.abs(p.x - r) < Math.abs(b.x - r) ? p : b).y + 0.05; const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 6, 128), glow(0x59d8ff, 0.7)); t.rotation.x = Math.PI / 2; t.position.y = yy; hull.add(t); }
  const rnd = (() => { let s = 4242; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; })();
  for (let i = 0; i < (LOW ? 8 : 16); i++) { const a = rnd() * 6.283, r = 15 + rnd() * 12, yy = saucerPts.reduce((b, p) => Math.abs(p.x - r) < Math.abs(b.x - r) ? p : b).y;
    const m = new THREE.Mesh(i % 3 ? new THREE.SphereGeometry(0.5 + rnd() * 0.6, 12, 8, 0, 6.283, 0, 1.6) : new THREE.BoxGeometry(1 + rnd() * 1.4, 0.4, 1 + rnd() * 1.4), HM.dark); m.position.set(Math.sin(a) * r, yy + 0.1, Math.cos(a) * r); hull.add(m); }
  for (const sx of [-1, 1]) { const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 6, 6), HM.dark); ant.position.set(sx * 7, 2.5, 17); hull.add(ant); }
  const lamp = (c, x, yy, z, rate, ph) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), glow(c)); m.position.set(x, yy, z); hull.add(m); shipLights.push({ m, c: new THREE.Color(c), rate, ph }); };
  lamp(0xff2a2a, -31.2, -3.9, 0, 1.0, 0); lamp(0x2aff5a, 31.2, -3.9, 0, 1.0, 0.5); lamp(0xffffff, 0, 3.2, 21, 0.8, 0.2); lamp(0xffffff, 0, -9.5, 40, 0.8, 0.7);
  lamp(0xff2a2a, -18.5, -2.5, 48, 1.0, 0.3); lamp(0x2aff5a, 18.5, -2.5, 48, 1.0, 0.8); lamp(0xffffff, -0.0, -3.8, 66, 0.6, 0.0);
}
const SHIP_C = new THREE.Vector3(0, -4, 16);

/* ---- per-frame exterior update ---- */
function updateSpace(dt, t, camDist) {
  orbitAngle -= dt * 6.2832 / ORBIT_PERIOD;
  orbitSpin.setFromAxisAngle(new THREE.Vector3(1, 0, 0), orbitAngle); space.quaternion.copy(baseQ).multiply(orbitTilt).multiply(orbitSpin);
  sunW.copy(SUN0).applyQuaternion(space.quaternion);
  sunLight.position.copy(sunW).multiplyScalar(600);
  const sh = Math.max(0.0, sunW.y);                           // sun above the ship's horizon -> hull is sunlit
  sunLight.intensity = 2.3;
  earth.rotation.y -= dt * 0.004; clouds.rotation.y -= dt * 0.0055;
  for (const s of sats) { s.a += s.w * dt; s.g.position.copy(s.start).applyAxisAngle(s.axis, s.a); s.g.rotation.y += dt * 0.2; }
  for (const l of shipLights) { const k = (Math.sin(t * 6.2832 * l.rate + l.ph * 6.2832) > 0.55) ? 1 : 0.15; l.m.material.color.copy(l.c).multiplyScalar(k * 1.6); l.m.scale.setScalar(0.7 + 0.5 * k); }
  for (let i = 0; i < plumes.length; i++) { const p = plumes[i]; p.scale.set(1, 1, 0.9 + 0.12 * Math.sin(t * 22 + i * 2) + 0.06 * Math.sin(t * 37 + i)); p.material.opacity = 0.26 + 0.07 * Math.sin(t * 17 + i); }
  // dust: stream toward the stern so the ship reads as flying forward; fades with distance
  const arr = dust.geometry.attributes.position.array, sp = 38 * dt;
  for (let i = 0; i < arr.length; i += 3) { arr[i + 2] += sp; if (arr[i + 2] > 210) { arr[i + 2] -= 420; arr[i] = (Math.random() - 0.5) * 420; arr[i + 1] = (Math.random() - 0.4) * 160; } }
  dust.geometry.attributes.position.needsUpdate = true;
  dust.material.opacity = 0.55 * (1 - sstep(120, 320, camDist));
  dust.visible = dust.material.opacity > 0.02;
}
