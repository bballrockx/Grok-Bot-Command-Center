/* ======================= CONTINUOUS ZOOM: cabin -> bridge -> hull -> whole ship -> Earth orbit ======================= */
const D_B = 40, D_FAR = isMobile ? 430 : 480, LB = Math.log(D_B), LF = Math.log(D_FAR), R_MIN = 2.5;
const bridgeT = controls.target.clone();
const ORBIT_T = new THREE.Vector3(0, portrait() ? -22 : -55, 0);
const DIR_HOME = HOME.pos.clone().sub(HOME.target).normalize(), DIR_FAR = new THREE.Vector3(0.55, 0.20, 0.80).normalize();
const curR = () => camera.position.distanceTo(controls.target);
const extOf = r => r <= D_B ? 0 : Math.min(1, (Math.log(r) - LB) / (LF - LB));
function pathTarget(e, out) { const a = sstep(0, 0.55, e), b = sstep(0.45, 1, e); return out.copy(bridgeT).lerp(SHIP_C, a).lerp(ORBIT_T, b); }
const _t = new THREE.Vector3(), _d = new THREE.Vector3();
function setRadius(r, blend = true) {
  r = Math.min(D_FAR, Math.max(R_MIN, r));
  const rOld = curR(), eOld = extOf(rOld), eNew = extOf(r);
  _d.copy(camera.position).sub(controls.target); if (_d.lengthSq() < 1e-9) _d.set(0, 0.5, 1); _d.normalize();
  if (eOld === 0) bridgeT.copy(controls.target);
  if (blend && eNew !== eOld) _d.lerp(eNew > eOld ? DIR_FAR : DIR_HOME, Math.min(1, Math.abs(eNew - eOld) * 4)).normalize();
  pathTarget(eNew, _t); controls.target.copy(_t); camera.position.copy(_t).addScaledVector(_d, r);
}
let pinching = false;
function zoomTo(r, dur = 1.8) { fly = null; zanim = { r0: curR(), r1: Math.min(D_FAR, Math.max(R_MIN, r)), s: performance.now(), dur: dur * 1000 * (1 + 0.15 * Math.abs(Math.log(r / curR()))) }; controls.autoRotate = false; lastInteract = performance.now(); }
function zoomBy(f) { zanim = null; fly = null; controls.autoRotate = false; lastInteract = performance.now(); setRadius(curR() * f); }
{
  const dom = document, UI = '#roster,#panel,#settings,#help,#phonebar,#controls,#zoomrail,#topbar,#err';
  dom.addEventListener('wheel', e => { if (e.target.closest && e.target.closest(UI)) return; e.preventDefault(); if (PHONE && phoneView !== 'bridge') return; const dy = e.deltaY * (e.deltaMode === 1 ? 16 : 1); zoomBy(Math.exp(dy * (e.ctrlKey ? 0.012 : 0.0016))); }, { passive: false });
  const pts = new Map(); let p0 = null; const pd = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  dom.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || (PHONE && phoneView !== 'bridge') || (e.target.closest && e.target.closest(UI))) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { p0 = { d: pd(), r: curR() }; pinching = true; fly = null; zanim = null; controls.autoRotate = false; } });
  dom.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2 && p0) { lastInteract = performance.now(); setRadius(p0.r * p0.d / pd()); } });
  const up = e => { if (!pts.delete(e.pointerId)) return; if (pts.size < 2) { p0 = null; setTimeout(() => { if (pts.size < 2) pinching = false; }, 200); } };
  dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
  controls.enableZoom = false; controls.enablePan = !PHONE; controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
  controls.minDistance = 0.5; controls.maxDistance = 5000;
}

/* ---- zoom rail (stops: cabin / bridge / hull / ship / orbit) ---- */
const RAIL = [['orbit', 'Orbit', D_FAR], ['ship', 'Ship', 150], ['bridge', 'Bridge', HOME.pos.distanceTo(HOME.target)], ['cabin', 'Cabin', 11.5]];
const R_LO = 3.5, railPos = r => 1 - Math.min(1, Math.max(0, Math.log(r / R_LO) / Math.log(D_FAR / R_LO)));
const CABIN = { pos: new THREE.Vector3(0, 4.4, 3.4), target: new THREE.Vector3(0, 2.9, -9) };
function zoomStop(k) {
  closePanel(); selected = null;
  if (k === 'cabin') flyTo(CABIN.pos.clone(), CABIN.target.clone(), 2.0);
  else if (k === 'bridge') resetView();
  else if (k === 'ship') { if (curR() < 60) bridgeT.copy(controls.target); zoomTo(150); }
  else zoomTo(D_FAR, 2.4);
}
const zr = document.getElementById('zoomrail'), zth = zr.querySelector('.zth'), zlab = document.getElementById('zoomlab');
RAIL.forEach(([k, label, r]) => { const b = document.createElement('button'); b.className = 'zc'; b.textContent = label; b.dataset.z = k; b.style.top = (railPos(r) * 100) + '%'; b.onclick = e => { e.stopPropagation(); zoomStop(k); }; zr.appendChild(b); });
{
  const track = zr.querySelector('.zt'); let drag = false;
  const setFromY = y => { const b = track.getBoundingClientRect(), p = Math.min(1, Math.max(0, (y - b.top) / b.height)); zanim = null; fly = null; controls.autoRotate = false; setRadius(R_LO * Math.pow(D_FAR / R_LO, 1 - p), false); };
  track.addEventListener('pointerdown', e => { drag = true; track.setPointerCapture(e.pointerId); setFromY(e.clientY); e.stopPropagation(); });
  track.addEventListener('pointermove', e => { if (drag) setFromY(e.clientY); });
  track.addEventListener('pointerup', () => { drag = false; }); track.addEventListener('pointercancel', () => { drag = false; });
}
let _lastStage = '';
function zoomUi(r) {
  zth.style.top = (railPos(r) * 100) + '%';
  const stage = r < 14 ? 'Cabin view' : r <= D_B ? 'Bridge' : r < 110 ? 'Hull' : r < 330 ? 'Whole ship' : 'Low Earth orbit view';
  if (stage !== _lastStage) { zlab.textContent = stage; _lastStage = stage; }
  const far = r > 48; labelsEl.classList.toggle('far', far);
}
const labelsEl = document.getElementById('labels');
