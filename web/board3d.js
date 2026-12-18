// 3D view of the same run: disk -> memory (ready queue) -> CPU -> finished.
// It only reads the snapshots app.js publishes on "sim:draw"; it never schedules anything itself.
// If WebGL or the Three.js download fails, the toggle stays hidden and the 2D view is all there is.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const $ = (id) => document.getElementById(id);
const host = $("board3d");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- scene ----------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
} catch {
  throw new Error("WebGL is not available; keeping the 2D view only.");
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
host.querySelector(".board-canvas").appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 2, 0.1, 100);
camera.position.set(0.5, 13, 10);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.5, 0, 0);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 8;
controls.maxDistance = 24;
controls.maxPolarAngle = Math.PI * 0.44;

scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c2d2, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(-4, 10, 6);
scene.add(sun);

const box = (w, h, d, color, opts = {}) =>
  new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...opts }));

// The board itself: one plain slab, so the eye goes to the four stations and the traces between them.
const board = box(19, 0.3, 8.6, 0x1b2230);
board.position.set(0.5, -0.35, 0);
scene.add(board);

// Station positions along x, left to right in the order a process travels.
const DISK = new THREE.Vector3(-6.6, 0, 0);
const RAM = new THREE.Vector3(-2.2, 0, 0);
const CPU = new THREE.Vector3(3, 0, 0);
const DONE = new THREE.Vector3(7.6, 0, 0);

// Disk: a drive body with a platter on top.
const disk = box(3, 0.3, 3, 0x3a4456);
disk.position.copy(DISK).setY(-0.05);
scene.add(disk);
const platter = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.06, 48),
  new THREE.MeshStandardMaterial({ color: 0x9aa6b8, metalness: 0.6, roughness: 0.3 }));
platter.position.copy(DISK).setY(0.13);
scene.add(platter);

// Memory: a DIMM stick standing along z, with its chips.
const dimm = box(1.3, 0.25, 5.4, 0x2d6a4f);
dimm.position.copy(RAM).setY(-0.08);
scene.add(dimm);
for (let k = 0; k < 6; k++) {
  const chip = box(0.9, 0.08, 0.55, 0x111111);
  chip.position.set(RAM.x, 0.08, -2.1 + k * 0.84);
  scene.add(chip);
}

// CPU: a square package with pins on every side; it glows on a context switch.
const cpuMat = new THREE.MeshStandardMaterial({ color: 0x2a3344, roughness: 0.5, emissive: 0x1f5bd8, emissiveIntensity: 0 });
const cpu = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 2.6), cpuMat);
cpu.position.copy(CPU).setY(-0.04);
scene.add(cpu);
const pinMat = new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 0.8, roughness: 0.35 });
for (let k = 0; k < 9; k++) {
  const o = -1.2 + k * 0.3;
  for (const [x, z, w, d] of [[o, -1.45, 0.08, 0.3], [o, 1.45, 0.08, 0.3], [-1.45, o, 0.3, 0.08], [1.45, o, 0.3, 0.08]]) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), pinMat);
    pin.position.set(CPU.x + x, -0.17, CPU.z + z);
    scene.add(pin);
  }
}

// Finished tray.
const tray = box(3, 0.16, 3, 0x3a4456);
tray.position.copy(DONE).setY(-0.12);
scene.add(tray);

// Copper traces: the paths a process (or its saved state) takes between stations.
const traceMat = new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 0.7, roughness: 0.4 });
function trace(x1, x2, z) {
  const t = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1, 0.03, 0.12), traceMat);
  t.position.set((x1 + x2) / 2, -0.19, z);
  scene.add(t);
}
trace(DISK.x + 1.5, RAM.x - 0.65, 0);
trace(RAM.x + 0.65, CPU.x - 1.45, -0.5);
trace(RAM.x + 0.65, CPU.x - 1.45, 0.5);
trace(CPU.x + 1.45, DONE.x - 1.5, 0);

// Text drawn on a canvas, used for the station labels and the process IDs.
function textCanvas(text, { size = 64, color = "#1b2230", bg = null, w = 512, h = 128, weight = 600 } = {}) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.fillStyle = color;
  g.font = `${weight} ${size}px "IBM Plex Sans", "Segoe UI", sans-serif`;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function label(text, sub, pos) {
  const tex = textCanvas(text, { size: 58, color: "#eef2f7" });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.scale.set(3.2, 0.8, 1);
  s.position.copy(pos).add(new THREE.Vector3(0, 0.2, 2.35));
  scene.add(s);
  const s2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: textCanvas(sub, { size: 44, color: "#9aa6b8", weight: 400 }), depthTest: false }));
  s2.scale.set(3.2, 0.8, 1);
  s2.position.copy(pos).add(new THREE.Vector3(0, -0.3, 2.85));
  scene.add(s2);
}
label("Disk", "not arrived yet", DISK);
label("Memory", "ready queue", RAM.clone().add(new THREE.Vector3(0, 0, 0.6)));
label("CPU", "running", CPU);
label("Finished", "done", DONE);

// ---------- where each process sits ----------
const CUBE = 0.68;
const STEP = 0.82;
// 3 x 3 grid on a station, then a new layer on top.
function gridSlot(center, k) {
  const layer = Math.floor(k / 9), i = k % 9;
  return new THREE.Vector3(center.x + ((i % 3) - 1) * STEP, 0.42 + layer * STEP, center.z + (Math.floor(i / 3) - 1) * STEP);
}
// Ready queue: one file along the memory stick, a second file beside it if needed.
function ramSlot(k) {
  const col = Math.floor(k / 6), i = k % 6;
  return new THREE.Vector3(RAM.x + (col === 0 ? 0 : 0.85) + (col > 1 ? (col - 1) * 0.85 : 0), 0.46, -2.1 + i * 0.84);
}
const CPU_SLOT = new THREE.Vector3(CPU.x, 0.52, CPU.z);

function slotOf(s, id) {
  if (s.running === id) return { where: "cpu", pos: CPU_SLOT.clone() };
  let k = s.ready.findIndex((x) => x.id === id);
  if (k >= 0) return { where: "ram", pos: ramSlot(k) };
  k = s.done.findIndex((x) => x.id === id);
  if (k >= 0) return { where: "done", pos: gridSlot(DONE, k) };
  k = s.future.findIndex((x) => x.id === id);
  return { where: "disk", pos: gridSlot(DISK, Math.max(k, 0)) };
}

// ---------- process cubes ----------
const cubes = new Map();
function makeCube(id, color) {
  const side = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const top = new THREE.MeshStandardMaterial({ map: textCanvas(id, { size: 96, bg: color, w: 256, h: 256, weight: 700 }), roughness: 0.6 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(CUBE, CUBE, CUBE), [side, side, top, side, side, side]);
  scene.add(m);
  return m;
}
function syncCubes(view) {
  const ids = view.procs.map((p) => String(p.id));
  const key = ids.map((id) => id + view.color(id)).join();
  if (key === syncCubes.key) return;
  syncCubes.key = key;
  for (const m of cubes.values()) scene.remove(m);
  cubes.clear();
  for (const id of ids) cubes.set(id, makeCube(id, view.color(id)));
}

// ---------- motion ----------
const anims = [];
// Fly an object along points, arcing between each pair, after an optional delay.
function fly(obj, points, dur, delay = 0, arc = 1.4, onEnd) {
  anims.push({ obj, points, dur, start: performance.now() + delay, arc, onEnd });
}
function stepAnims(now) {
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i];
    if (now < a.start) { a.obj.position.copy(a.points[0]); continue; }
    let u = Math.min(1, (now - a.start) / a.dur);
    const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
    const legs = a.points.length - 1;
    const f = e * legs, leg = Math.min(legs - 1, Math.floor(f)), lu = f - leg;
    const p0 = a.points[leg], p1 = a.points[leg + 1];
    a.obj.position.lerpVectors(p0, p1, lu);
    a.obj.position.y += Math.sin(lu * Math.PI) * a.arc;
    if (u >= 1) { a.obj.position.copy(a.points.at(-1)); anims.splice(i, 1); a.onEnd && a.onEnd(); }
  }
}

let flash = 0;
// A small plate in the preempted process's colour: its saved state (PCB) going back to memory.
function pcbPacket(color, from, to, dur) {
  const plate = box(0.5, 0.06, 0.34, color, { emissive: color, emissiveIntensity: 0.35, transparent: true });
  plate.position.copy(from);
  scene.add(plate);
  fly(plate, [from, to], dur, 0, 1.0, () => scene.remove(plate));
}

// ---------- caption: what just happened, in one or two sentences ----------
const list = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
function describe(prev, s, total) {
  if (!s) return "Fix the process table to see the run.";
  const parts = [];
  if (prev) {
    const arrived = prev.future.filter((p) => !s.future.some((q) => q.id === p.id)).map((p) => p.id);
    const finished = s.done.filter((p) => !prev.done.some((q) => q.id === p.id)).map((p) => p.id);
    if (finished.length) parts.push(`${list(finished)} finished ${finished.length > 1 ? "their" : "its"} burst and left the CPU.`);
    if (arrived.length) parts.push(`${list(arrived)} arrived: the OS loaded ${arrived.length > 1 ? "them" : "it"} from disk into memory, into the ready queue.`);
    if (s.running && s.running !== prev.running) {
      parts.push(prev.running && !finished.includes(prev.running)
        ? `Context switch: ${prev.running} was preempted and its registers were saved to its PCB in memory; ${s.running}'s state was loaded and it now runs.`
        : `The scheduler dispatched ${s.running} from the ready queue to the CPU.`);
    } else if (s.running) parts.push(`${s.running} keeps the CPU.`);
  } else if (s.running) parts.push(`${s.running} is on the CPU.`);
  if (!s.running && s.future.length && !s.ready.length) parts.push("The CPU is idle: nothing is in memory to run until the next process arrives.");
  if (!s.running && !s.future.length && !s.ready.length && s.done.length) parts.push(`All processes finished at t = ${total}. The results are below.`);
  if (s.t === 0 && !prev) parts.unshift("t = 0. Processes wait on the disk and are loaded into memory when they arrive.");
  return parts.join(" ");
}

// ---------- apply each published state ----------
let last = null;
function apply(view) {
  if (!view || !view.s) { $("board-caption").textContent = describe(null, null); last = null; return; }
  // A redraw at the same moment of the same run (pause, speed change) changes nothing on the board.
  if (last && view.procs === last.procs && view.s.t === last.s.t) { last = view; return; }
  syncCubes(view);
  const s = view.s;
  $("board-clock").textContent = s.t;
  $("board-cpu").textContent = s.running || "idle";
  const animate = !reduceMotion && last && s.t === last.s.t + 1;
  const dur = view.playing ? Math.min(850, view.interval * 0.8) : 700;
  anims.length = 0;
  for (const [id, m] of cubes) {
    const to = slotOf(s, id);
    if (!animate) { m.position.copy(to.pos); continue; }
    const from = slotOf(last.s, id);
    if (from.where === to.where && from.pos.distanceTo(to.pos) < 1e-3) { m.position.copy(to.pos); continue; }
    // Arriving straight onto the CPU still passes through memory: it is loaded before it can run.
    const pts = from.where === "disk" && to.where === "cpu"
      ? [m.position.clone(), ramSlot(s.ready.length), to.pos]
      : [m.position.clone(), to.pos];
    const delay = to.where === "cpu" && from.where === "ram" ? dur * 0.35 : 0;
    fly(m, pts, dur, delay, from.where === "cpu" ? 0.9 : 1.5);
  }
  if (animate && s.running && last.s.running && s.running !== last.s.running && s.ready.some((x) => x.id === last.s.running)) {
    flash = 1;
    pcbPacket(view.color(last.s.running), CPU_SLOT.clone().setY(0.3), ramSlot(0).setY(0.3), dur);
  }
  $("board-caption").textContent = describe(animate ? last.s : null, s, view.total);
  last = view;
}
document.addEventListener("sim:draw", (e) => apply(e.detail));

// ---------- render loop, only while the 3D view is showing ----------
function resize() {
  const w = host.querySelector(".board-canvas").clientWidth, h = Math.round(Math.max(300, Math.min(460, w * 0.5)));
  renderer.setSize(w, h);
  camera.aspect = w / h;
  const offset = camera.position.clone().sub(controls.target).setLength(w < 700 ? 18.5 : 15.5);
  camera.position.copy(controls.target).add(offset);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(host);
function loop(now) {
  if (host.hidden) return;
  stepAnims(now);
  flash = Math.max(0, flash - 0.03);
  cpuMat.emissiveIntensity = flash * 0.9;
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// ---------- the 2D / 3D switch ----------
const toggle = $("view-toggle");
toggle.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-view]");
  if (!b) return;
  const is3d = b.dataset.view === "3d";
  toggle.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
  host.hidden = !is3d;
  document.querySelectorAll(".view-2d").forEach((el) => (el.hidden = is3d));
  if (is3d) { resize(); last = null; apply(window.simView); requestAnimationFrame(loop); }
});
toggle.hidden = false;
