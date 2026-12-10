import * as THREE from 'three';
import { HALF_WIDTH, seeded } from './track.js';

export const THEMES = {
  bay: {
    fog: '#a8daf0', fogDensity: .0052, skyTop: '#2f80d8', sun: '#fff4c8', sunDir: [.35, .3, -1], sunSize: .055, haze: [.3, .22, .08], stars: 0,
    hemi: ['#ffffff', '#86a8a0', 2.3], key: ['#fff0d2', 2.4], rim: ['#a8ecff', .9], exposure: 1,
    ground: '#2a9cd6', beach: '#f2d79b', concrete: '#efe6d3', pavement: '#636b8b', paveTint: '#f3f1fb',
    shoulder: '#ffffff', rail: '#e1e3f2', pole: '#8e93b5', accents: ['#ff6b5e', '#14b9c4', '#ffc62e'],
    walls: [['#ff9f93', '#fff6ea'], ['#8fe0cc', '#f3fffb'], ['#ffd979', '#fffbe9'], ['#9fc3ff', '#f2f7ff'], ['#f6b2dd', '#fff2fa']],
    glass: '#4f6fa8', lit: .45, roof: '#f2e5cf', glow: .08, signBg: '#ffffff', signText: '#24305e', density: .78,
    signs: ['SUN POP', 'BAY BURGER', 'SURF CLUB', 'GELATO', 'PIER 9', 'LUCKY'], mountains: null, start: 'SUNSHINE BAY',
  },
  neon: {
    fog: '#403462', fogDensity: .0092, skyTop: '#171444', sun: '#ffd487', sunDir: [.23, .34, -1], sunSize: .044, haze: [.21, .11, .06], stars: 1,
    hemi: ['#ced8ff', '#634276', 1.45], key: ['#c4eeff', 1.75], rim: ['#ff83bb', 2.05], exposure: 1,
    ground: '#16142a', beach: null, concrete: '#454265', pavement: '#3c426b', paveTint: '#c4bedf',
    shoulder: '#e4d9fd', rail: '#3c3269', pole: '#3c3269', accents: ['#ff6cb0', '#60edff', '#ffdf76'],
    walls: [['#334176', '#abcfff'], ['#7b386c', '#ffafcf'], ['#246579', '#a9fff1'], ['#654788', '#ffe7a6'], ['#3d3581', '#dec5ff']],
    glass: '#181831', lit: .58, roof: '#342a57', glow: .26, signBg: '#261957', signText: '#faf3ff', density: .76,
    signs: ['MOON POP', 'STAR STOP', 'SECTOR 9', 'HI VOLT', 'NIGHT FIZZ', 'SIGNAL'], mountains: null, start: 'NEON SKYWAY',
  },
  dusk: {
    fog: '#b9708a', fogDensity: .0072, skyTop: '#3a2c78', sun: '#ffd38a', sunDir: [-.32, .1, -1], sunSize: .07, haze: [.42, .18, .05], stars: .35,
    hemi: ['#ffd2c2', '#4a2f5e', 1.75], key: ['#ffb07a', 2.2], rim: ['#9a7bff', 1.4], exposure: 1,
    ground: '#3b2944', beach: null, concrete: '#6a4f6e', pavement: '#4d4266', paveTint: '#e0cfe8',
    shoulder: '#ffe9d6', rail: '#4a3358', pole: '#4a3358', accents: ['#ff8a4c', '#b08cff', '#ffd36b'],
    walls: [['#7a4b5e', '#ffcf9a'], ['#5b4a7a', '#ffd8b0'], ['#8a5a4a', '#ffe2a8'], ['#4f5a7a', '#ffc7a0'], ['#6e4a6a', '#ffd0c0']],
    glass: '#2a1d33', lit: .4, roof: '#4a3150', glow: .18, signBg: '#3a2142', signText: '#fff1e0', density: .42,
    signs: ['DUSK CAFE', 'PEAK 7', 'RIDGE FM', 'LANTERN', 'OLD MILL', 'SUMMIT'], mountains: ['#5a3a66', '#7a4a6e', '#463056'], start: 'DUSK PASS',
  },
  boss: {
    fog: '#2c0f24', fogDensity: .0098, skyTop: '#07040e', sun: '#ff6a5a', sunDir: [0, .4, -1], sunSize: .065, haze: [.35, .05, .06], stars: .7,
    hemi: ['#ffc2cc', '#4a1630', 1.4], key: ['#ffd0d6', 1.6], rim: ['#ff3355', 2.4], exposure: 1,
    ground: '#14070f', beach: null, concrete: '#3d2232', pavement: '#3d2b44', paveTint: '#d8c0cc',
    shoulder: '#ffd7df', rail: '#3a1730', pole: '#3a1730', accents: ['#ff3b5c', '#ffcc3d', '#c86bff'],
    walls: [['#3b1430', '#ff9fae'], ['#2a1838', '#ffcf7a'], ['#481a2a', '#ff8f9a'], ['#26203f', '#e7a8ff'], ['#3d1a3d', '#ffb3c7']],
    glass: '#12060e', lit: .5, roof: '#2a0f22', glow: .3, signBg: '#250b1e', signText: '#fff0f2', density: .8,
    signs: ['NOX', 'THRONE', 'FINAL LAP', 'CROWN', 'MIDNIGHT', 'KINGDOM'], mountains: null, start: 'NOX GRAND FINAL',
  },
};

const unitBox = new THREE.BoxGeometry();
const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const shared = new Set([unitBox, flat]);
const sharedAssets = new Set();
const themeCache = new Map();

function keepAsset(material) {
  sharedAssets.add(material);
  if (material.map) sharedAssets.add(material.map);
  return material;
}

function texture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function ovalMap() {
  return texture(64, 64, (ctx) => {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
    gradient.addColorStop(0, '#ffffffdb');
    gradient.addColorStop(.3, '#ffffff70');
    gradient.addColorStop(.63, '#ffffff23');
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  });
}

export function disposeGroup(group, keep = new Set()) {
  group.traverse((node) => {
    if (node.geometry && !shared.has(node.geometry)) node.geometry.dispose();
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    for (const material of materials) {
      if (keep.has(material) || sharedAssets.has(material)) continue;
      if (material.map && !keep.has(material.map) && !sharedAssets.has(material.map)) material.map.dispose();
      material.dispose();
    }
  });
  group.removeFromParent();
}

function pavement(theme) {
  const rand = seeded(294);
  const map = texture(128, 256, (ctx, width, height) => {
    ctx.fillStyle = theme.pavement;
    ctx.fillRect(0, 0, width, height);
    const img = ctx.getImageData(0, 0, width, height);
    const data = img.data;
    for (let index = 0; index < 7200; index++) {
      const dark = rand() < .5;
      const x0 = Math.floor(rand() * width);
      const y0 = Math.floor(rand() * height);
      const w = 1 + (rand() < .55 ? 1 : 0);
      const h = 1 + (rand() < .55 ? 1 : 0);
      const rT = dark ? 5 : 186;
      const gT = dark ? 5 : 179;
      const bT = dark ? 27 : 219;
      const a = dark ? .22 : .13;
      const inv = 1 - a;
      for (let dy = 0; dy < h; dy++) {
        const py = (y0 + dy) % height;
        for (let dx = 0; dx < w; dx++) {
          const px = (x0 + dx) % width;
          const off = (py * width + px) * 4;
          data[off] = data[off] * inv + rT * a;
          data[off + 1] = data[off + 1] * inv + gT * a;
          data[off + 2] = data[off + 2] * inv + bT * a;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    for (let index = 0; index < 54; index++) {
      ctx.fillStyle = index % 2 ? '#74759228' : '#06061b49';
      ctx.fillRect(rand() * width, rand() * height, 1 + rand() * 5, 2 + rand() * 22);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return keepAsset(new THREE.MeshStandardMaterial({ map, color: theme.paveTint, roughness: .83, metalness: .06 }));
}

function getThemeAssets(theme) {
  const key = theme.start;
  if (themeCache.has(key)) return themeCache.get(key);
  const [, cool, gold] = theme.accents;
  const assets = {
    pavement: pavement(theme),
    walls: Array.from({ length: 5 }, (_, index) => keepAsset(windowWall(theme, index))),
    chevrons: { [1]: keepAsset(chevronMaterial(1, gold)), [-1]: keepAsset(chevronMaterial(-1, gold)) },
    guides: { [1]: keepAsset(guideMaterial(1, gold)), [-1]: keepAsset(guideMaterial(-1, cool)) },
  };
  themeCache.set(key, assets);
  return assets;
}

function windowWall(theme, variant) {
  const rand = seeded(28 + 43 * variant);
  const [base, glow] = theme.walls[variant];
  const map = texture(160, 320, (ctx, width, height) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);
    const cols = variant === 1 ? 4 : 6;
    const rows = variant === 2 ? 18 : 13;
    for (let row = 0; row < rows; row++) {
      const stepY = height / rows;
      ctx.fillStyle = '#07091740';
      ctx.fillRect(0, row * stepY + stepY - 4, width, 3);
      for (let col = 0; col < cols; col++) {
        const stepX = width / cols;
        const left = col * stepX + 5;
        const top = row * stepY + 4;
        const lit = rand();
        ctx.fillStyle = theme.glass;
        ctx.beginPath();
        ctx.roundRect(left - 1, top - 1, stepX - 8, stepY - 8, 3);
        ctx.fill();
        ctx.globalAlpha = lit < theme.lit ? .92 : lit < theme.lit + .25 ? .4 : .12;
        ctx.fillStyle = glow;
        ctx.fillRect(left, top, stepX - 10, stepY - 10);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff55';
        ctx.fillRect(left, top, stepX - 10, 1);
      }
    }
    ctx.fillStyle = '#ffffff30';
    ctx.fillRect(0, 0, 2, height);
    ctx.fillRect(width - 2, 0, 2, height);
  });
  return new THREE.MeshBasicMaterial({ map });
}

function ribbon(group, track, left, right, height, material, start = track.first + 4, end = track.last, step = 3) {
  const positions = [];
  const uv = [];
  const indices = [];
  for (let distance = start, index = 0; ; distance = Math.min(end, distance + step), index += 2) {
    const near = track.sample(distance, left);
    const far = track.sample(distance, right);
    positions.push(near.x, height, near.z, far.x, height, far.z);
    uv.push(left / 4, distance / 7, right / 4, distance / 7);
    if (index) indices.push(index - 2, index - 1, index, index - 1, index + 1, index);
    if (distance >= end) break;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  group.add(new THREE.Mesh(geometry, material));
}

function batch(track) {
  const entries = [];
  return Object.assign(entries, {
    add(distance, offset, height, width, tall, deep, color, turn = 0) {
      entries.push({ position: track.sample(distance, offset), height, width, tall, deep, color, turn });
    },
    make(group, material, geometry = unitBox) {
      if (!entries.length) return;
      const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
      const dummy = new THREE.Object3D();
      entries.forEach(({ position, height, width, tall, deep, color, turn }, index) => {
        dummy.position.set(position.x, height, position.z);
        dummy.rotation.set(0, -position.heading + turn, 0);
        dummy.scale.set(width, tall, deep);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        if (color) mesh.setColorAt(index, new THREE.Color(color));
      });
      group.add(mesh);
    },
  });
}

function sign(group, track, theme, distance, offset, height, width, headline, subtitle, tint) {
  const map = texture(512, 128, (ctx) => {
    ctx.fillStyle = theme.signBg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = tint;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(7, 7, 498, 114, 18);
    ctx.stroke();
    ctx.fillStyle = theme.signText;
    ctx.font = '900 54px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(headline, 256, 68, 456);
    ctx.fillStyle = tint;
    ctx.font = 'bold 20px monospace';
    ctx.fillText(subtitle, 256, 103, 423);
  });
  const spot = track.sample(distance, offset);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
  mesh.position.set(spot.x, height, spot.z);
  mesh.rotation.y = -spot.heading;
  group.add(mesh);
}

function chevronMaterial(direction, tint) {
  const map = texture(256, 112, (ctx) => {
    ctx.fillStyle = '#3a144a';
    ctx.fillRect(0, 0, 256, 112);
    ctx.strokeStyle = tint;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 104);
    ctx.strokeStyle = '#fff5b8';
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let index = 0; index < 3; index++) {
      const pos = 56 + 70 * index;
      ctx.beginPath();
      ctx.moveTo(pos - direction * 22, 24);
      ctx.lineTo(pos + direction * 18, 56);
      ctx.lineTo(pos - direction * 22, 88);
      ctx.stroke();
    }
  });
  return new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
}

function guideMaterial(direction, tint) {
  const map = texture(128, 128, (ctx) => {
    ctx.strokeStyle = tint;
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const shift of [0, 38]) {
      ctx.beginPath();
      ctx.moveTo(24, 82 - shift);
      ctx.lineTo(64 + direction * 14, 42 - shift);
      ctx.lineTo(104, 82 - shift);
      ctx.stroke();
    }
  });
  return new THREE.MeshBasicMaterial({ map, transparent: true, opacity: .88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}

function starLantern(group, track, distance, offset, height, color) {
  const outline = new THREE.Shape();
  for (let point = 0; point < 10; point++) {
    const angle = Math.PI * .5 + Math.PI * point / 5;
    const size = point % 2 ? .54 : 1.02;
    if (point === 0) outline.moveTo(Math.cos(angle) * size, Math.sin(angle) * size);
    else outline.lineTo(Math.cos(angle) * size, Math.sin(angle) * size);
  }
  outline.closePath();
  const geometry = new THREE.ExtrudeGeometry(outline, { depth: .21, bevelSize: .11, bevelThickness: .095, bevelSegments: 2, steps: 1 });
  const star = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: .5, emissive: color, emissiveIntensity: .25 }));
  const point = track.sample(distance, offset);
  star.position.set(point.x, height, point.z);
  star.rotation.set(0, -point.heading + .2, -.13 * Math.sign(offset));
  group.add(star);
}

function sky(group, theme) {
  const material = new THREE.ShaderMaterial({
    depthWrite: false, toneMapped: false,
    uniforms: {
      horizon: { value: new THREE.Color(theme.fog) }, topColor: { value: new THREE.Color(theme.skyTop) }, sunColor: { value: new THREE.Color(theme.sun) },
      sunDir: { value: new THREE.Vector3(...theme.sunDir).normalize() }, sunSize: { value: theme.sunSize }, haze: { value: new THREE.Vector3(...theme.haze) }, stars: { value: theme.stars },
    },
    vertexShader: 'varying vec3 ray; void main(){ gl_Position=vec4(position.xy,1.,1.); vec4 view=inverse(projectionMatrix)*vec4(position.xy,1.,1.); ray=transpose(mat3(viewMatrix))*view.xyz; }',
    fragmentShader: `uniform vec3 horizon; uniform vec3 topColor; uniform vec3 sunColor; uniform vec3 sunDir; uniform float sunSize; uniform vec3 haze; uniform float stars; varying vec3 ray;
      void main(){ vec3 dir=normalize(ray); float height=max(0.,dir.y);
        vec3 color=mix(horizon, topColor, smoothstep(0.,.52,height));
        float sun=length(dir-sunDir);
        color+=haze*exp(-sun*9.);
        color=mix(sunColor,color,smoothstep(sunSize,sunSize+.004,sun));
        vec2 coord=dir.xy*380.; float star=step(.9975,fract(sin(dot(floor(coord),vec2(12.9898,78.233)))*43758.5453));
        color+=vec3(.29,.25,.45)*stars*star*max(0.,1.-3.*length(fract(coord)-.5))*smoothstep(.10,.23,height);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const dome = new THREE.Mesh(geometry, material);
  dome.frustumCulled = false;
  dome.renderOrder = 1000;
  group.add(dome);
}

export function buildCity(track, theme, glowMap, seed = 8707) {
  const group = new THREE.Group();
  const [warm, cool, gold] = theme.accents;
  const light = (color) => new THREE.MeshBasicMaterial({ color });
  const facade = (color) => new THREE.MeshStandardMaterial({ color, roughness: .67, metalness: .11 });
  sky(group, theme);
  group.add(new THREE.HemisphereLight(...theme.hemi));
  const key = new THREE.DirectionalLight(...theme.key);
  key.position.set(-14, 20, -8);
  group.add(key);
  const rim = new THREE.DirectionalLight(...theme.rim);
  rim.position.set(8, 5, 11);
  group.add(rim);

  const world = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200), light(theme.ground));
  world.position.y = -.28;
  world.rotation.x = -Math.PI / 2;
  group.add(world);
  if (theme.beach) {
    const sand = facade(theme.beach);
    ribbon(group, track, -19, -11, -.14, sand);
    ribbon(group, track, 11, 19, -.14, sand);
  }
  const concrete = facade(theme.concrete);
  const cached = getThemeAssets(theme);
  ribbon(group, track, -11, 11, -.1, concrete);
  ribbon(group, track, -HALF_WIDTH, HALF_WIDTH, 0, cached.pavement);
  const shoulder = light(theme.shoulder);
  const pole = light(theme.pole);
  for (const side of [-1, 1]) {
    const tint = side > 0 ? warm : cool;
    ribbon(group, track, ...[side * 6.39, side * 6.48].sort((a, b) => a - b), .016, shoulder);
    ribbon(group, track, ...[side * 6.95, side * 7.07].sort((a, b) => a - b), .087, light(tint));
    ribbon(group, track, ...[side * 7.03, side * 7.41].sort((a, b) => a - b), .56, light(theme.rail));
  }

  const road = [];
  for (let distance = track.first; distance <= track.last; distance += 6) {
    const point = track.sample(distance);
    road.push(distance, point.x, point.z);
  }
  const clear = (distance, offset, radius) => {
    const spot = track.sample(distance, offset);
    for (let index = 0; index < road.length; index += 3) {
      if (Math.abs(road[index] - distance) < 30) continue;
      const dx = road[index + 1] - spot.x;
      const dz = road[index + 2] - spot.z;
      if (dx * dx + dz * dz < (radius + 8.5) ** 2) return false;
    }
    return true;
  };

  const rand = seeded(seed);
  const walls = Array.from({ length: 5 }, () => batch(track));
  const bases = batch(track), poles = batch(track), colored = batch(track), paint = batch(track), reflections = batch(track), lanterns = batch(track), peaks = batch(track);
  for (let distance = track.first + 11; distance < track.last; distance += 6) {
    paint.add(distance, 0, .018, .11, 1, 2.35, theme.shoulder);
    for (const side of [-1, 1]) {
      poles.add(distance, side * 7.2, .27, .27, .58, .28);
      colored.add(distance, side * 7.2, .52, .25, .13, .24, side > 0 ? warm : cool);
      paint.add(distance - 1.5, side * 6.65, .022, .28, 1, 2.98, '#fff0c7');
      paint.add(distance + 1.5, side * 6.65, .022, .28, 1, 2.98, side > 0 ? warm : cool);
    }
  }
  for (const [lane, distance] of [[-2.2, 0], [2.2, -5], [-2.2, -10], [2.2, -15], [-2.2, -20], [2.2, -25]]) {
    paint.add(distance + 1.4, lane, .024, 1.7, 1, .14, '#ffffff');
    paint.add(distance - .2, lane - .85, .024, .12, 1, 3.2, '#ffffff');
    paint.add(distance - .2, lane + .85, .024, .12, 1, 3.2, '#ffffff');
  }
  const gates = [[15, 'START', theme.start, gold], ...track.gates.map((distance, index) => [distance, `CHECKPOINT 0${index + 1}`, 'ITEM ROW AHEAD', cool]), [track.finish, 'FINISH', 'GRAND PRIX', gold]];
  const gateDistances = gates.map(([distance]) => distance);
  const chevronSpots = [];
  for (const [start, end, angle] of track.corners) {
    const side = Math.sign(angle);
    if (Math.abs(angle) < .4) continue;
    for (const fraction of [.14, .4, .68]) {
      chevronSpots.push({ distance: start + (end - start) * fraction, side: -side, turnDir: side });
    }
  }
  const nearGate = (distance, margin = 12) => gateDistances.some((g) => Math.abs(g - distance) < margin);
  const nearChevron = (distance, side, margin = 12) => chevronSpots.some((c) => c.side === side && Math.abs(c.distance - distance) < margin);

  const signSpots = [];
  const signCount = Math.floor(track.finish / 80);
  for (let index = 0; index < signCount; index++) {
    let distance = 29 + index * 80;
    const side = index % 2 ? -1 : 1;
    if (nearGate(distance, 15)) distance += 18;
    if (distance < track.finish - 20) signSpots.push({ index, distance, side });
  }
  const nearSign = (distance, side, margin = 9) => signSpots.some((s) => s.side === side && Math.abs(s.distance - distance) < margin);

  for (let distance = track.first + 29; distance < track.last - 25; distance += 16) {
    for (const side of [-1, 1]) {
      const tint = side > 0 ? warm : cool;
      if (Math.round(distance / 16) % 2 === 0 && !nearGate(distance, 9) && !nearSign(distance, side, 9) && !nearChevron(distance, side, 6)) {
        const height = 5.9;
        poles.add(distance, side * 8.6, height * .5, .15, height, .16);
        poles.add(distance, side * 7.95, height, 1.47, .12, .12);
        colored.add(distance, side * 7.27, height - .045, .72, .09, .24, tint);
        colored.add(distance, side * 8.6, 1.65, .17, 1.1, .17, tint);
        lanterns.add(distance, side * 7.26, height + .04, .66, .49, .62, side > 0 ? gold : cool);
      }
      reflections.add(distance, side * (4.7 + rand() * .65), .031, 2.7 + rand() * 1.6, 1, 12 + rand() * 12, tint);
      if (distance % 4 === 0 && rand() < theme.density) {
        const width = 6 + rand() * 7.4;
        const depth = 8.5 + rand() * 6;
        const towerHeight = 9 + rand() * 28;
        const offset = side * (10.1 + width * .5 + rand() * 3.5);
        if (clear(distance, offset, Math.max(width, depth) * .55)) {
          walls[Math.floor(rand() * walls.length)].add(distance, offset, towerHeight / 2 + .4, width, towerHeight, depth);
          bases.add(distance, offset, .65, width + 1, 1.55, depth + .85);
          bases.add(distance, offset, towerHeight + .5, width + .38, .48, depth + .38);
          if (towerHeight > 22 && rand() > .45) {
            bases.add(distance, offset, towerHeight + 1.5, width * .52, 1.6, depth * .52);
            poles.add(distance, offset, towerHeight + 3.6, .22, 3.2, .22);
            colored.add(distance, offset, towerHeight + 5.2, .42, .42, .42, tint);
          }
          if (rand() > .41) {
            colored.add(distance, offset - side * (width * .5 + .15), towerHeight * .5 + .4, .18, towerHeight * .87, .17, rand() > .58 ? tint : theme.accents[2]);
            colored.add(distance - depth * .48, offset, towerHeight + .23, width, .1, .1, tint);
          }
        }
      }
      if ((distance + 36) % 48 === 0) {
        const width = 11 + rand() * 18;
        const height = 20 + rand() * 52 * theme.density;
        const offset = side * (31 + rand() * 21);
        if (clear(distance + 8, offset, width * .6)) {
          walls[Math.floor(rand() * walls.length)].add(distance + 8, offset, height / 2, width, height, 17 + rand() * 17);
          bases.add(distance + 8, offset, height + .2, width * .85, .6, 12);
        }
      }
      if (theme.mountains && (distance + 4) % 32 === 0) {
        const radius = 22 + rand() * 26;
        const offset = side * (radius + 26 + rand() * 50);
        if (clear(distance, offset, radius * .8)) peaks.add(distance, offset, -.3, radius, 26 + rand() * 46, radius, theme.mountains[Math.floor(rand() * theme.mountains.length)], rand() * 3);
      }
    }
  }

  for (const [distance, headline, subtitle, tint] of gates) {
    for (const side of [-1, 1]) {
      poles.add(distance, side * 8.15, 3.55, .9, 7.3, 1.15);
      colored.add(distance + .59, side * 8.15, 3.3, .2, 6.1, .16, tint);
      colored.add(distance, side * 7.7, 5.91, .2, 1.05, 1.12, tint);
      reflections.add(distance, side * 3.6, .034, 5.4, 1, 17, tint);
    }
    poles.add(distance, 0, 6.85, 17.3, .95, 1.15);
    colored.add(distance + .61, 0, 6.46, 16.9, .1, .1, tint);
    colored.add(distance + .61, 0, 7.35, 16.9, .13, .1, tint);
    if (distance > 20) {
      for (let col = -6; col < 6; col++) {
        paint.add(distance - .65, col + .5, .027, .97, 1, .65, col % 2 ? tint : '#362445');
        paint.add(distance, col + .5, .027, .97, 1, .65, col % 2 ? '#362445' : tint);
      }
    }
    sign(group, track, theme, distance + .79, 0, 6.93, 6.1, headline, subtitle, tint);
  }
  for (const { index, distance, side } of signSpots) {
    sign(group, track, theme, distance, side * 10.6, 3.9 + (index % 3) * 1.0, 4.5, theme.signs[index % theme.signs.length], index % 2 ? 'GRAND PRIX DISTRICT' : 'OPEN ALL RACE', side > 0 ? warm : cool);
    const starDist = distance + 7;
    if (!nearChevron(starDist, side, 13) && !nearGate(starDist, 12)) {
      starLantern(group, track, starDist, side * 9.3, 3.7, index % 2 ? gold : warm);
    }
  }

  const chevronGeometry = new THREE.PlaneGeometry(3.4, 1.48);
  const guideGeometry = new THREE.PlaneGeometry(4.2, 4.2).rotateX(-Math.PI / 2);
  for (const spotInfo of chevronSpots) {
    const spot = track.sample(spotInfo.distance, spotInfo.side * 7.6);
    const marker = new THREE.Mesh(chevronGeometry, cached.chevrons[spotInfo.turnDir]);
    marker.position.set(spot.x, 2.38, spot.z);
    marker.rotation.y = -spot.heading + spotInfo.turnDir * .52;
    group.add(marker);
  }
  for (const [start, end, angle] of track.corners) {
    const side = Math.sign(angle);
    if (Math.abs(angle) < .4) continue;
    for (let distance = start - 32; distance <= end - 10; distance += 12) {
      const progress = Math.max(0, Math.min(1, (distance - start) / Math.max(1, end - start)));
      const spot = track.sample(distance, distance < start ? -side * .8 : side * 1.8 * Math.sin(progress * Math.PI));
      const arrow = new THREE.Mesh(guideGeometry, cached.guides[side]);
      arrow.position.set(spot.x, .034, spot.z);
      arrow.rotation.y = -spot.heading - side * .22;
      group.add(arrow);
    }
  }

  const roof = light(theme.roof);
  walls.forEach((row, index) => {
    const windows = cached.walls[index];
    row.make(group, [windows, windows, roof, roof, windows, windows]);
  });
  bases.make(group, concrete);
  poles.make(group, pole);
  colored.make(group, light('#ffffff'));
  lanterns.make(group, light('#ffffff'), new THREE.SphereGeometry(.5, 12, 9));
  paint.make(group, light('#ffffff'), flat);
  peaks.make(group, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95, flatShading: true }), new THREE.ConeGeometry(1, 1, 7).translate(0, .5, 0));
  reflections.make(group, new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: theme.glow }), flat);
  return group;
}
