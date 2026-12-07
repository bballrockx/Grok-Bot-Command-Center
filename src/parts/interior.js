/* ======================= BRIDGE INTERIOR EXTRAS: glass dome, window wall, helm, holo table, rail, lights ======================= */
const bridgeAnim = { chase: null, sweep: null, globe: null, marker: null, nav: null, navTex: null, navT: 0, domeMat: null };
{
  // ---- glass dome over the bridge (see-through; the stars, Earth and sun show through it) ----
  const domeR = 18.5, domeY0 = -11.5, domeTh = Math.asin(11.55 / domeR);
  bridgeAnim.domeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false,
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; void main(){ float f=pow(1.0-abs(dot(normalize(vN),normalize(vV))),2.6); float a=0.022+0.30*f; gl_FragColor=vec4(vec3(0.35,0.62,1.0)*(0.45+f),a); }`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(domeR, LOW ? 56 : 112, LOW ? 12 : 22, 0, Math.PI * 2, 0, domeTh), bridgeAnim.domeMat); dome.position.y = domeY0; dome.renderOrder = 5; room.add(dome);
  const domeRing = new THREE.Mesh(new THREE.TorusGeometry(11.55, 0.13, 8, 128), M.metalDark); domeRing.rotation.x = Math.PI / 2; domeRing.position.y = 2.95; room.add(domeRing);
  // chase lights around the dome base (animated)
  const cc = document.createElement('canvas'); cc.width = 512; cc.height = 16; const cx = cc.getContext('2d'); cx.fillStyle = '#000'; cx.fillRect(0, 0, 512, 16);
  for (let i = 0; i < 64; i++) { cx.fillStyle = i % 8 < 2 ? '#ffd9a0' : (i % 4 === 0 ? '#59d8ff' : '#16314f'); cx.fillRect(i * 8 + 2, 5, 4, 6); }
  const ct = new THREE.CanvasTexture(cc); ct.wrapS = THREE.RepeatWrapping; ct.repeat.set(3, 1); ct.colorSpace = THREE.SRGBColorSpace; bridgeAnim.chase = ct;
  const chase = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.5, 0.16, 128, 1, true), new THREE.MeshBasicMaterial({ map: ct, side: THREE.BackSide, toneMapped: false })); chase.position.y = 2.82; room.add(chase);

  // ---- front window wall: sill console (the LATEST ticker sits on it) + side bulkheads; the glass dome above is the window ----
  const sill = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.9, 0.7), M.metal); sill.position.set(0, PLAT_H + 0.45, -ROOM_R + 0.1); room.add(sill);
  const sillTop = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.06, 0.1), glow(0xff9c3a)); sillTop.position.set(0, PLAT_H + 0.92, -ROOM_R + 0.38); room.add(sillTop);
  const sillLow = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.05, 0.1), glow(0x59d8ff)); sillLow.position.set(0, PLAT_H + 0.1, -ROOM_R + 0.4); room.add(sillLow);
  for (const sx of [-1, 1]) {
    const a = new THREE.Vector3(sx * 6.82, 0, -9.38), b = new THREE.Vector3(sx * 7.2, 0, -ROOM_R + 0.1), len = a.distanceTo(b);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.6, len), new THREE.MeshStandardMaterial({ color: 0x141b29, metalness: 0.5, roughness: 0.5 })); seg.position.copy(a).lerp(b, 0.5); seg.position.y = PLAT_H + 1.3; seg.lookAt(b.x, seg.position.y, b.z); room.add(seg);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.6, 0.7), M.metalDark); post.position.set(sx * 7.1, PLAT_H + 1.3, -ROOM_R + 0.1); room.add(post);
  }

  // ---- helm / nav consoles in front of the window ----
  const navC = document.createElement('canvas'); navC.width = 256; navC.height = 128; bridgeAnim.nav = navC.getContext('2d'); const navTex = new THREE.CanvasTexture(navC); navTex.colorSpace = THREE.SRGBColorSpace; bridgeAnim.navTex = navTex;
  const helmTop = consoleTopTexture('#59d8ff', 3);
  for (const sx of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(sx * 2.25, 0, -9.0); room.add(g);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 0.7), M.metal); ped.position.y = 0.5; g.add(ped);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.07, 0.85), M.metalDark); desk.position.set(0, 1.04, 0.1); desk.rotation.x = 0.42; g.add(desk);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.7), new THREE.MeshBasicMaterial({ map: helmTop, toneMapped: false, color: 0xbbbbbb })); top.position.set(0, 1.08, 0.12); top.rotation.x = -Math.PI / 2 + 0.42; g.add(top);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshBasicMaterial({ map: navTex, toneMapped: false })); scr.position.set(0, 1.78, -0.28); g.add(scr);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 0.06), M.metalDark); fr.position.set(0, 1.78, -0.33); g.add(fr);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.04, 0.74), glow(0x59d8ff)); trim.position.set(0, 0.04, 0.0); g.add(trim);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.5, 12), M.metalDark); post.position.set(0, 0.28, 1.5); g.add(post);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.7), M.seat); seat.position.set(0, 0.6, 1.5); g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.14), M.seat); back.position.set(0, 1.1, 1.88); back.rotation.x = -0.1; g.add(back);
  }

  // ---- tactical holo-globe on a pedestal at the centre of the well ----
  {
    const g = new THREE.Group(); g.position.set(0, 0, -1.2); room.add(g);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.78, 0.5, 32), M.metal); ped.position.y = 0.25; g.add(ped);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.03, 8, 48), glow(0x59d8ff)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.52; g.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.75, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x59d8ff, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); beam.position.y = 0.9; g.add(beam);
    const globe = new THREE.Group(); globe.position.y = 1.35; g.add(globe);
    const sph = new THREE.Mesh(new THREE.SphereGeometry(0.4, 32, 20), new THREE.MeshBasicMaterial({ map: earthDayTex, color: 0x8fdcff, transparent: true, opacity: 0.62, toneMapped: false })); globe.add(sph);
    globe.add(new THREE.Mesh(new THREE.SphereGeometry(0.43, 16, 12), new THREE.MeshBasicMaterial({ color: 0x59d8ff, wireframe: true, transparent: true, opacity: 0.22, toneMapped: false })));
    const orb = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.008, 6, 64), glow(0xffcc66, 0.8)); orb.rotation.x = Math.PI / 2 + 0.5; g.add(orb); orb.position.y = 1.35;
    const mk = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 8), glow(0xffcc66)); mk.rotation.x = Math.PI / 2; g.add(mk);
    bridgeAnim.globe = globe; bridgeAnim.marker = mk; bridgeAnim.markerBase = new THREE.Vector3(0, 1.35, 0);
  }

  // ---- floor radar sweep ----
  { const sw = new THREE.Mesh(new THREE.CircleGeometry(4.5, 48, 0, 0.7), new THREE.MeshBasicMaterial({ color: 0x59d8ff, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); sw.rotation.x = -Math.PI / 2; sw.position.y = 0.022; room.add(sw); bridgeAnim.sweep = sw; }

  if (!LOW) {
    // ---- rail around the command well + wall light posts ----
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.62, 0.05), M.metalDark, 64), m4 = new THREE.Matrix4();
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; m4.makeTranslation(Math.sin(a) * (PLAT_R + 0.22), PLAT_H + 0.31, Math.cos(a) * (PLAT_R + 0.22)); posts.setMatrixAt(i, m4); }
    room.add(posts);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(PLAT_R + 0.22, 0.022, 6, 160), glow(0xcfe9ff, 0.55)); rail.rotation.x = Math.PI / 2; rail.position.y = PLAT_H + 0.62; room.add(rail);
    const lp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 1.9, 0.07), new THREE.MeshBasicMaterial({ toneMapped: false }), 40), col = new THREE.Color(); let n = 0;
    for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; if (Math.abs(Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) - Math.PI) < 0.7) continue; m4.makeTranslation(Math.sin(a) * (ROOM_R - 0.12), PLAT_H + 1.3, Math.cos(a) * (ROOM_R - 0.12)); lp.setMatrixAt(n, m4); col.set(i % 5 === 0 ? 0xff9c3a : 0x59d8ff).multiplyScalar(0.35 + 0.65 * ((i * 37) % 10) / 10); lp.setColorAt(n, col); n++; }
    lp.count = n; room.add(lp);
  }

  // ---- warp viewscreen (original shader from the previous build): a second mode of the front window, toggled by the "Warp" button ----
  const WARP = { w: 12, h: 5, y: 3.65, z: -ROOM_R + 0.18 };
  const wg = new THREE.Group(); wg.visible = false; room.add(wg);
  const wmat = new THREE.ShaderMaterial({
    uniforms: warpUniforms, toneMapped: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uTime; uniform float uWarp;
      float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
      float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec2 uv=vUv-0.5; uv.x*=2.4;
        float r=length(uv); float a=atan(uv.y,uv.x)/6.28318+0.5;
        vec3 col=vec3(0.0);
        // nebula
        float n=noise(uv*3.0+vec2(uTime*0.02,0.0))*0.6+noise(uv*7.0-uTime*0.03)*0.4;
        col+=vec3(0.10,0.04,0.22)*n*1.4+vec3(0.0,0.08,0.18)*(1.0-n);
        for(int L=0;L<3;L++){
          float fl=float(L); float seg=160.0+fl*110.0;
          float f=a*seg; float id=floor(f); float fr=fract(f);
          float hh=h1(id+fl*31.7);
          float z=fract(hh*9.1+uTime*(0.10+hh*0.25)*(0.25+uWarp*1.6));
          float rad=pow(z,2.2)*1.9;
          float len=0.004+uWarp*0.30*z*z;
          float inStreak=smoothstep(rad-len,rad,r)*(1.0-step(rad,r));
          float w=1.0-smoothstep(0.0,0.10+0.12*(1.0-uWarp),abs(fr-0.5));
          float b=inStreak*w*smoothstep(0.0,0.25,z)*step(0.55,hh+0.25*uWarp);
          col+=b*mix(vec3(0.55,0.75,1.0),vec3(1.0),hh)*(1.4+fl*0.3);
        }
        col+=vec3(0.35,0.55,1.0)*exp(-r*7.0)*(0.4+uWarp*0.9);
        // scanlines + vignette + frame glow
        col*=0.9+0.1*sin(vUv.y*600.0+uTime*4.0);
        vec2 e=abs(vUv-0.5)*2.0; float vig=smoothstep(1.05,0.6,max(e.x,e.y)); col*=vig;
        gl_FragColor=vec4(col,1.0);
      }`
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(15, 7.4), new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.5, roughness: 0.5 })); wall.position.set(0, 3.7, -ROOM_R - 0.02); wg.add(wall);   // one-sided: closes the window from inside only
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(WARP.w, WARP.h), wmat); scr.position.set(0, WARP.y, WARP.z); wg.add(scr);
  const wframe = new THREE.Mesh(new THREE.PlaneGeometry(WARP.w + 0.35, WARP.h + 0.35), M.metalDark); wframe.position.set(0, WARP.y, WARP.z - 0.03); wg.add(wframe);
  const wtop = new THREE.Mesh(new THREE.BoxGeometry(WARP.w + 0.4, 0.07, 0.12), glow(0x59d8ff)); wtop.position.set(0, WARP.y + WARP.h / 2 + 0.2, WARP.z); wg.add(wtop);
  for (const sx of [-1, 1]) { const pill = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.6, 0.1), glow(sx < 0 ? 0xff9c3a : 0xcc99ff)); pill.position.set(sx * 6.75, 3.6, -ROOM_R + 0.2); wg.add(pill); }
  bridgeAnim.warpGroup = wg;
  // soft interior fill so the window wall and dome base read
  const fillA = new THREE.PointLight(0xff9c3a, 9, 20, 1.6); fillA.position.set(0, 2.4, -9); room.add(fillA);
}
function updateBridge(dt, t) {
  const A = bridgeAnim;
  A.chase.offset.x = (t * 0.02) % 1; A.sweep.rotation.z = -t * 0.9;
  A.globe.rotation.y = t * 0.35; const a = t * 0.8; A.marker.position.set(Math.cos(a) * 0.62, 1.35 + Math.sin(a) * Math.sin(0.5) * 0.62 * -1, Math.sin(a) * 0.62 * Math.cos(0.5));
  if (!LOW) { A.navT += dt; if (A.navT > 0.1) { A.navT = 0; const x = A.nav; x.fillStyle = '#010a14'; x.fillRect(0, 0, 256, 128);
    x.strokeStyle = '#1d5d86'; x.lineWidth = 1; for (const r of [20, 40, 58]) { x.beginPath(); x.arc(128, 64, r, 0, 6.283); x.stroke(); }
    const ang = t * 1.4; x.strokeStyle = '#59d8ff'; x.beginPath(); x.moveTo(128, 64); x.lineTo(128 + Math.cos(ang) * 58, 64 + Math.sin(ang) * 58); x.stroke();
    x.fillStyle = '#ffcc66'; x.beginPath(); x.arc(128, 64, 3, 0, 6.283); x.fill(); x.fillStyle = '#7fb4ff'; x.font = '10px monospace'; x.fillText('HELM · ORBIT', 6, 12); x.fillText(('00' + ((t * 3.1) % 360 | 0)).slice(-3) + '°', 214, 120);
    for (let i = 0; i < 5; i++) { const aa = i * 1.7 + t * 0.12 * (i + 1) * 0.3, rr2 = 18 + i * 8; x.fillStyle = '#38f28a'; x.fillRect(128 + Math.cos(aa) * rr2 - 1.5, 64 + Math.sin(aa) * rr2 - 1.5, 3, 3); }
    A.navTex.needsUpdate = true; } }
}

let frontMode = new URLSearchParams(location.search).get('front') === 'warp' ? 'warp' : 'earth';   // default on open: the Earth/space window
function setFront(mode) { frontMode = mode === 'warp' ? 'warp' : 'earth'; bridgeAnim.warpGroup.visible = frontMode === 'warp'; if (typeof syncBtns === 'function') syncBtns(); }
function toggleFront() { setFront(frontMode === 'warp' ? 'earth' : 'warp'); }
setTimeout(() => setFront(frontMode), 0);
