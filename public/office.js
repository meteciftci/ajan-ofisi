// 3D ofis sahnesi. Veriyi app.js `window.officeActors` içine bırakır, burası yalnız çizer.
import * as THREE from '/three.module.js';

const $ = (id) => document.getElementById(id);
const dark = matchMedia('(prefers-color-scheme: dark)').matches;
const COLORS = dark
  ? { floor: 0x4a4e59, tile: 0x535865, wall: 0x3a3e49, trim: 0x6a707d, glass: 0x8fb4d9 }
  : { floor: 0xded7c8, tile: 0xd5cdbb, wall: 0xf2eee4, trim: 0xb9b09c, glass: 0x7fa8cf };
const ROLE = { lead: 0x7f77dd, backend: 0x1d9e75, frontend: 0xd4537e, test: 0x378add, codex: 0x5f5e5a, agy: 0xd85a30 };
const STATE = { running: '#3fbf75', waiting: '#e8a13a', failed: '#d9534f', completed: '#8a8a85', idle: '#8f8ae6', off: '#666' };
const LABEL = { running: 'çalışıyor', waiting: 'cevap bekliyor', failed: 'hata', completed: 'bitti', idle: 'bekliyor', off: 'kapalı' };

const DOOR = new THREE.Vector3(6.2, 0, -5.4);
const LEAD_DESK = { x: -3.8, z: 3.3 };
const SLOTS = [-3.6, -1.4, 0.8].flatMap((z) => [-4.5, -1.5, 1.5, 4.5].map((x) => ({ x, z })));
const SEAT = 0.72; // sandalyenin masaya uzaklığı

const materials = new Map();
const mat = (color, extra) => {
  const key = `${color}:${JSON.stringify(extra ?? {})}`;
  if (!materials.has(key)) materials.set(key, new THREE.MeshLambertMaterial({ color, ...extra }));
  return materials.get(key);
};
const cube = new THREE.BoxGeometry(1, 1, 1);
function box(parent, [w, h, d], [x, y, z], color, extra) {
  const m = new THREE.Mesh(cube, typeof color === 'object' ? color : mat(color, extra));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = !extra?.transparent;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function desk(scene, { x, z }, wide = 1.6) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  box(g, [wide, 0.08, 0.8], [0, 0.74, 0], 0xb98a57);
  for (const sx of [-1, 1]) box(g, [0.08, 0.72, 0.72], [sx * (wide / 2 - 0.08), 0.36, 0], 0x6e5236);
  box(g, [0.12, 0.2, 0.08], [0, 0.88, -0.2], 0x33343a);
  box(g, [0.72, 0.44, 0.06], [0, 1.18, -0.2], 0x26272c);
  const screen = new THREE.MeshBasicMaterial({ color: 0x14161b });
  box(g, [0.64, 0.36, 0.01], [0, 1.18, -0.165], screen);
  box(g, [0.5, 0.03, 0.18], [0, 0.8, 0.14], 0xd9d9de);
  box(g, [0.55, 0.08, 0.5], [0, 0.46, SEAT], 0x3d4049);
  box(g, [0.55, 0.6, 0.08], [0, 0.8, SEAT + 0.26], 0x3d4049);
  box(g, [0.08, 0.44, 0.08], [0, 0.22, SEAT], 0x26272c);
  scene.add(g);
  return { group: g, screen };
}

function person(color) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  box(body, [0.44, 0.5, 0.28], [0, 0.76, 0], color);
  box(body, [0.32, 0.32, 0.3], [0, 1.18, 0], 0xf0b99a);
  box(body, [0.34, 0.1, 0.32], [0, 1.37, 0.01], 0x4a3327);
  const limb = (x, y, size, c) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    box(pivot, size, [0, -size[1] / 2, 0], c);
    body.add(pivot);
    return pivot;
  };
  const legs = [-0.11, 0.11].map((x) => limb(x, 0.51, [0.17, 0.5, 0.18], 0x2f3550));
  const arms = [-0.29, 0.29].map((x) => limb(x, 0.98, [0.12, 0.44, 0.14], color));
  g.add(body);
  const mark = new THREE.Group();
  box(mark, [0.1, 0.3, 0.1], [0, 0.2, 0], 0xffb020, { emissive: 0x8a5a00 });
  box(mark, [0.1, 0.1, 0.1], [0, -0.05, 0], 0xffb020, { emissive: 0x8a5a00 });
  mark.position.y = 2.25;
  mark.visible = false;
  g.add(mark);
  return { group: g, body, legs, arms, mark };
}

function room(scene) {
  box(scene, [14.4, 0.3, 12.4], [0, -0.15, 0], COLORS.floor);
  for (let x = 0; x < 14; x++)
    for (let z = (x % 2); z < 12; z += 2) box(scene, [0.98, 0.01, 0.98], [x - 6.5, 0.005, z - 5.5], COLORS.tile).castShadow = false;
  box(scene, [14.4, 2.6, 0.2], [0, 1.3, -6.1], COLORS.wall);
  box(scene, [0.2, 2.6, 12.4], [-7.1, 1.3, 0], COLORS.wall);
  // pencereler, beyaz tahta, kapı
  for (const x of [-5, -2.6]) box(scene, [1.8, 1.1, 0.05], [x, 1.55, -5.98], COLORS.glass, { emissive: 0x16283a });
  box(scene, [3, 1.3, 0.06], [1.8, 1.5, -5.97], 0xf4f4f0);
  [0x3fbf75, 0x378add, 0xe8a13a].forEach((c, i) => box(scene, [1.8 - i * 0.4, 0.08, 0.02], [1.5 - i * 0.2, 1.85 - i * 0.3, -5.93], c));
  box(scene, [1.1, 2.1, 0.06], [DOOR.x, 1.05, -5.97], 0x8a6844);
  box(scene, [0.1, 0.1, 0.08], [DOOR.x - 0.35, 1.05, -5.92], 0xe0c060);
  // lead odası: halı ve cam bölmeler
  box(scene, [4.6, 0.02, 3.9], [LEAD_DESK.x - 0.2, 0.02, LEAD_DESK.z + 0.5], 0x5b54a8).castShadow = false;
  const glass = { transparent: true, opacity: 0.28 };
  box(scene, [3.2, 1.1, 0.08], [-5.4, 0.55, 1.85], COLORS.glass, glass);
  box(scene, [0.08, 1.1, 3.9], [-1.4, 0.55, 3.8], COLORS.glass, glass);
  box(scene, [3.2, 0.06, 0.12], [-5.4, 1.13, 1.85], COLORS.trim);
  box(scene, [0.12, 0.06, 3.9], [-1.4, 1.13, 3.8], COLORS.trim);
  // bitkiler ve dinlenme köşesi
  for (const [x, z] of [[-6.5, -5.4], [-6.5, 1.1], [6.4, 5.4]]) {
    box(scene, [0.45, 0.45, 0.45], [x, 0.22, z], 0xa5603f);
    box(scene, [0.6, 0.55, 0.6], [x, 0.75, z], 0x3f8a52);
    box(scene, [0.38, 0.35, 0.38], [x, 1.18, z], 0x4da362);
  }
  box(scene, [2.4, 0.35, 0.9], [3.6, 0.3, 4.8], 0x4a6fa5);
  box(scene, [2.4, 0.55, 0.22], [3.6, 0.6, 5.22], 0x3d5d8c);
  box(scene, [1.2, 0.3, 0.7], [3.6, 0.2, 3.5], 0x8a6844);
}

function main() {
  const host = $('scene');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x5a5560, dark ? 2.2 : 2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(6, 12, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
  scene.add(sun);
  room(scene);

  const desks = SLOTS.map((slot, i) => {
    const d = desk(scene, slot);
    d.group.visible = i < 8;
    return d;
  });
  const leadDesk = desk(scene, LEAD_DESK, 2.2);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  let angle = Math.PI / 4;
  let zoom = 1;
  function frame() {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const height = Math.max(12.5, 19 / (w / h)) / zoom;
    Object.assign(camera, { left: (-height * w) / h / 2, right: (height * w) / h / 2, top: height / 2, bottom: -height / 2 });
    camera.position.set(Math.sin(angle) * 20, 16, Math.cos(angle) * 20);
    camera.lookAt(0, 0.6, 0);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(frame).observe(host);

  // sürükle: döndür, tekerlek: yakınlaştır
  let drag = null;
  renderer.domElement.onpointerdown = (e) => {
    drag = { x: e.clientX, angle };
    renderer.domElement.setPointerCapture(e.pointerId);
    selected = null;
  };
  renderer.domElement.onpointermove = (e) => {
    if (!drag) return;
    // Duvarların arkasına geçilmesin.
    angle = THREE.MathUtils.clamp(drag.angle - (e.clientX - drag.x) * 0.005, 0.12, Math.PI / 2 - 0.12);
    frame();
  };
  renderer.domElement.onpointerup = () => (drag = null);
  renderer.domElement.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom = THREE.MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.7, 2.2);
    frame();
  }, { passive: false });

  const actors = new Map(); // id -> {data, figure, tag, desk, path, leaving, doneAt}
  let seen = null;
  let project = null;
  let selected = null;

  function remove(id) {
    const a = actors.get(id);
    scene.remove(a.figure.group);
    a.tag.remove();
    if (a.desk !== leadDesk) a.desk.taken = false;
    a.desk.screen.color.set(0x14161b);
    actors.delete(id);
  }

  function add(data, walk) {
    const lead = data.kind === 'lead';
    const slot = lead ? -1 : desks.findIndex((d) => !d.taken);
    if (!lead && slot < 0) return; // masa kalmadı: sağdaki Ajanlar listesinde görünür
    const d = lead ? leadDesk : desks[slot];
    d.taken = true;
    d.group.visible = true;
    const spot = lead ? LEAD_DESK : SLOTS[slot];
    const seat = new THREE.Vector3(spot.x, 0, spot.z + SEAT);
    const figure = person(ROLE[data.role] ?? 0xba7517);
    scene.add(figure.group);
    const aisle = seat.z + 0.55;
    const way = [new THREE.Vector3(DOOR.x, 0, aisle), new THREE.Vector3(seat.x, 0, aisle), seat];
    const walking = walk && !lead;
    figure.group.position.copy(walking ? DOOR : seat);
    const tag = document.createElement('button');
    tag.className = 'tag';
    tag.append(document.createElement('i'), document.createElement('span'));
    tag.onclick = () => (selected = data.id);
    host.append(tag);
    actors.set(data.id, { data, figure, tag, desk: d, seat, path: walking ? way : [], leaving: false, doneAt: 0 });
  }

  function sync(next) {
    const switched = next.project !== project;
    if (switched) {
      for (const id of [...actors.keys()]) remove(id);
      project = next.project;
      selected = null;
    }
    const wanted = new Set();
    for (const data of next.actors) {
      wanted.add(data.id);
      const a = actors.get(data.id);
      const over = data.status === 'completed';
      // Çoktan bitmiş ajan yeniden içeri girmesin.
      if (!a) {
        if (over && switched) gone.add(data.id);
        else add(data, !switched);
        continue;
      }
      a.data = data;
      if (!over) a.doneAt = 0;
    }
    for (const id of [...actors.keys()]) if (!wanted.has(id)) remove(id);
  }

  function leave(a) {
    a.leaving = true;
    const aisle = a.seat.z + 0.55;
    a.path = [new THREE.Vector3(a.seat.x, 0, aisle), new THREE.Vector3(DOOR.x, 0, aisle), DOOR.clone()];
  }

  const gone = new Set();
  const projected = new THREE.Vector3();
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (window.officeActors !== seen) {
      seen = window.officeActors;
      if (seen) {
        if (seen.project !== project) gone.clear();
        sync({ ...seen, actors: seen.actors.filter((x) => !(gone.has(x.id) && x.status === 'completed')) });
      }
    }
    const t = now / 1000;
    for (const [id, a] of actors) {
      const { figure, data } = a;
      const p = figure.group.position;
      const target = a.path[0];
      if (target) {
        const step = target.clone().sub(p);
        if (step.length() <= dt * 3.2) {
          p.copy(target);
          a.path.shift();
          if (!a.path.length && a.leaving) {
            gone.add(id);
            remove(id);
            continue;
          }
        } else {
          figure.group.rotation.y = Math.atan2(step.x, step.z);
          p.addScaledVector(step.normalize(), dt * 3.2);
        }
      }
      const walking = a.path.length > 0;
      const swing = walking ? Math.sin(t * 11) * 0.7 : 0;
      if (!walking) figure.group.rotation.y = Math.PI; // masaya dön
      figure.body.position.y = walking ? 0 : 0.02;
      figure.legs.forEach((leg, i) => (leg.rotation.x = walking ? swing * (i ? 1 : -1) : -Math.PI / 2));
      const typing = !walking && data.status === 'running';
      figure.arms.forEach((arm, i) => (arm.rotation.x = walking ? swing * (i ? -1 : 1) : typing ? -1.25 + Math.sin(t * 14 + i * 2) * 0.18 : -0.35));
      figure.mark.visible = data.status === 'waiting';
      figure.mark.position.y = 2.25 + Math.sin(t * 5) * 0.12;
      a.desk.screen.color.set(typing ? 0x4fd18b : data.status === 'waiting' ? 0xe8a13a : data.status === 'failed' ? 0xd9534f : 0x1d2430);

      if (data.status === 'completed' && !a.leaving && !walking && data.kind !== 'lead') {
        a.doneAt ||= t;
        if (t - a.doneAt > 12) leave(a);
      }

      projected.set(p.x, 1.85, p.z).project(camera);
      a.tag.style.left = `${((projected.x + 1) / 2) * host.clientWidth}px`;
      a.tag.style.top = `${((1 - projected.y) / 2) * host.clientHeight}px`;
      a.tag.firstChild.style.background = STATE[data.status] ?? STATE.off;
      if (a.tag.lastChild.textContent !== data.name) a.tag.lastChild.textContent = data.name;
    }

    const pick = actors.get(selected)?.data;
    const card = $('card');
    card.hidden = !pick;
    if (pick) {
      const text = [pick.name, LABEL[pick.status] ?? pick.status, ...pick.lines.filter(Boolean)].join('\n');
      if (card.textContent !== text) card.textContent = text;
    }
    $('empty').hidden = actors.size > 0;
    renderer.render(scene, camera);
  });
}

const toggle = $('view');
function show(three) {
  document.body.classList.toggle('flat', !three);
  toggle.textContent = three ? '2D görünüm' : '3D görünüm';
}
toggle.onclick = () => {
  const three = document.body.classList.contains('flat');
  localStorage.setItem('view', three ? '3d' : '2d');
  show(three);
};

try {
  main();
  show(localStorage.getItem('view') !== '2d');
} catch (e) {
  console.error(e);
  toggle.hidden = true;
}
