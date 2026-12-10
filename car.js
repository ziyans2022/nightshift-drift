import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const shared = {
  trim: new THREE.MeshStandardMaterial({ color: '#23325b', roughness: .48 }),
  visor: new THREE.MeshStandardMaterial({ color: '#221e52', roughness: .2, metalness: .13 }),
  tire: new THREE.MeshStandardMaterial({ color: '#24233d', roughness: .86 }),
  tail: new THREE.MeshBasicMaterial({ color: '#ff5f83' }),
  white: new THREE.MeshBasicMaterial({ color: '#fef3bc' }),
  bubble: new THREE.SphereGeometry(1, 22, 14),
};

function loft(sections, material) {
  const vertices = [];
  const indices = [];
  for (const [depth, width, bottom, top] of sections) {
    vertices.push(-width * .86, bottom, depth, width * .86, bottom, depth, width, bottom + .08, depth,
      width, top - .075, depth, width * .8, top, depth, -width * .8, top, depth,
      -width, top - .075, depth, -width, bottom + .08, depth);
  }
  const last = (sections.length - 1) * 8;
  for (let ring = 0; ring < last; ring += 8) {
    for (let corner = 0; corner < 8; corner++) {
      const next = (corner + 1) % 8;
      indices.push(ring + corner, ring + next, ring + corner + 8, ring + next, ring + next + 8, ring + corner + 8);
    }
  }
  for (let corner = 1; corner < 7; corner++) indices.push(0, corner + 1, corner, last, last + corner, last + corner + 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  const crisp = geometry.toNonIndexed();
  crisp.computeVertexNormals();
  return new THREE.Mesh(crisp, material);
}

function cushion(parent, size, position, material) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, Math.min(...size) * .39), material);
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function blob(parent, material, position, scale) {
  const mesh = new THREE.Mesh(shared.bubble, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

function bake(root) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const buckets = new Map();
  const remove = [];
  const visit = (node) => {
    for (const child of [...node.children]) {
      if (child.userData.dynamic) continue;
      if (child.isMesh) {
        let geometry = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
        for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
        if (!geometry.attributes.normal) geometry.computeVertexNormals();
        if (!geometry.attributes.uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2));
        geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, child.matrixWorld));
        if (!buckets.has(child.material)) buckets.set(child.material, []);
        buckets.get(child.material).push(geometry);
        remove.push(child);
      }
      visit(child);
    }
  };
  visit(root);
  for (const node of remove) node.removeFromParent();
  for (const group of [...root.children]) if (group.isGroup && !group.userData.dynamic && !group.children.length) group.removeFromParent();
  for (const [material, list] of buckets) root.add(new THREE.Mesh(mergeGeometries(list), material));
}

function plateTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d8feef';
  ctx.fillRect(0, 0, 128, 48);
  ctx.fillStyle = '#16313a';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text.slice(0, 7), 64, 32);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function buildKart(scene, glowMap, look, { plate = 'NS-01', particles: particleCount = 18 } = {}) {
  const car = new THREE.Group();
  scene.add(car);
  const paint = new THREE.MeshStandardMaterial({ color: look.paint, roughness: .25, metalness: .05 });
  const accent = new THREE.MeshStandardMaterial({ color: look.accent, roughness: .34, emissive: look.accent, emissiveIntensity: .12 });
  const helmet = new THREE.MeshStandardMaterial({ color: look.helmet, roughness: .26, emissive: look.helmet, emissiveIntensity: .1 });
  car.add(loft([[-1.89, .51, .29, .62], [-1.63, .78, .23, .79], [-.75, .9, .21, .73], [.86, .99, .21, .69], [1.56, .96, .23, .72], [1.81, .78, .29, .66]], paint));
  cushion(car, [1.38, .44, .91], [0, .54, 1.43], paint);
  cushion(car, [1.87, .23, .33], [0, .37, 1.87], accent);
  cushion(car, [1.43, .18, .28], [0, .42, -1.78], accent);
  cushion(car, [1.07, .23, 1.06], [0, .68, .26], shared.trim);
  cushion(car, [1.04, .69, .24], [0, .93, .78], shared.trim).rotation.x = .13;
  cushion(car, [1.28, .17, .3], [0, 1.06, 1.41], paint);
  const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(.35, .127), new THREE.MeshBasicMaterial({ map: plateTexture(plate) }));
  plateMesh.position.set(0, .624, 1.9);
  car.add(plateMesh);

  const pilot = new THREE.Group();
  pilot.userData.dynamic = true;
  pilot.position.set(0, 1.36, .17);
  car.add(pilot);
  blob(pilot, helmet, [0, 0, 0], [.49, .49, .51]);
  blob(pilot, shared.visor, [0, -.04, -.32], [.421, .29, .25]);
  for (const side of [-1, 1]) {
    blob(pilot, shared.white, [side * .135, 0, -.553], [.048, .092, .032]);
    blob(pilot, accent, [side * .438, -.01, .035], [.112, .22, .21]);
  }
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(1.01, 22, 14, Math.PI / 2 - .12, .24, .03, 1.87), accent);
  stripe.scale.set(.49, .49, .51);
  pilot.add(stripe);
  cushion(pilot, [.16, .23, .15], [0, .48, .077], shared.trim);
  blob(pilot, accent, [0, .61, .077], [.101, .101, .101]);
  if (look.boss) {
    for (let index = 0; index < 5; index++) {
      const angle = index / 5 * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(.1, .32, 6), accent);
      spike.position.set(Math.cos(angle) * .27, .5, Math.sin(angle) * .27);
      pilot.add(spike);
    }
    blob(pilot, accent, [0, .43, 0], [.3, .06, .3]);
  }
  bake(pilot);

  const wheels = [];
  for (const side of [-1, 1]) {
    cushion(car, [.31, .28, .92], [side * .86, .47, -.17], paint);
    cushion(car, [.36, .18, .12], [side * .5, .69, 1.87], shared.tail);
    cushion(car, [.39, .14, .14], [side * .32, .58, -1.7], shared.white);
    cushion(car, [.11, .3, .15], [side * .44, .94, 1.41], shared.trim);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: '#ff3b74', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .69 }));
    halo.position.set(side * .5, .68, 1.96);
    halo.scale.set(.84, .42, 1);
    car.add(halo);
    for (const depth of [-1.19, 1.26]) {
      const wheel = new THREE.Group();
      wheel.userData.dynamic = true;
      const radius = depth > 0 ? .49 : .375;
      wheel.position.set(side, radius, depth);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(radius * .73, radius * .27, 10, 23), shared.tire);
      tire.rotation.y = Math.PI / 2;
      wheel.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * .57, radius * .57, .09, 18), accent);
      hub.rotation.z = Math.PI / 2;
      hub.position.x = side * .038;
      wheel.add(hub);
      for (let index = 0; index < 5; index++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(.019, .054, radius * .16), shared.trim);
        const turn = index * 2 * Math.PI / 5;
        spoke.position.set(side * .088, Math.sin(turn) * radius * .42, Math.cos(turn) * radius * .42);
        spoke.rotation.x = turn;
        wheel.add(spoke);
      }
      bake(wheel);
      wheels.push({ wheel, radius });
      car.add(wheel);
    }
  }
  bake(car);
  if (look.boss) car.scale.setScalar(1.12);

  const shield = new THREE.Mesh(shared.bubble, new THREE.MeshBasicMaterial({ color: '#8ff7ff', transparent: true, opacity: .25, depthWrite: false, blending: THREE.AdditiveBlending }));
  shield.scale.set(1.75, 1.3, 2.55);
  shield.position.y = .85;
  shield.visible = false;
  shield.userData.dynamic = true;
  car.add(shield);

  const floor = new THREE.Group();
  scene.add(floor);
  const floorMesh = (material, z, width, length, height) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2), material);
    mesh.position.set(0, height, z);
    floor.add(mesh);
    return mesh;
  };
  floorMesh(new THREE.MeshBasicMaterial({ map: glowMap, color: '#030112', transparent: true, depthWrite: false, opacity: .9 }), 0, 3.7, 6, .044);
  const tailFloor = floorMesh(new THREE.MeshBasicMaterial({ map: glowMap, color: '#ff2974', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .35 }), 2.17, 3.8, 4.7, .047);

  const particles = Array.from({ length: particleCount }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, transparent: true, depthWrite: false, color: '#e5b2ff' }));
    sprite.visible = false;
    scene.add(sprite);
    return { sprite, age: 1, dx: 0, dz: 0, size: 1 };
  });
  let nextPuff = 0;
  let untilPuff = 0;
  const point = new THREE.Vector3();

  return {
    group: car,
    setLook(nextLook) {
      if (!nextLook) return;
      paint.color.set(nextLook.paint);
      accent.color.set(nextLook.accent);
      accent.emissive.set(nextLook.accent);
      helmet.color.set(nextLook.helmet);
      helmet.emissive.set(nextLook.helmet);
    },
    setVisible(visible) {
      car.visible = floor.visible = visible;
      if (!visible) for (const puff of particles) puff.sprite.visible = false;
    },
    clear() {
      untilPuff = 0;
      for (const puff of particles) {
        puff.age = 1;
        puff.sprite.visible = false;
      }
    },
    update(racer, track, delta, animating, time = 0) {
      const at = track.sample(racer.distance, racer.lane);
      car.position.set(at.x, .01 + (racer.spin > 0 ? Math.sin(racer.spin * Math.PI) * .35 : 0), at.z);
      car.rotation.set(0, -at.heading - racer.yaw - racer.spinAngle, -Math.max(-.06, Math.min(.06, racer.lateral * .009)));
      pilot.rotation.z = -racer.steer * .16;
      for (const { wheel, radius } of wheels) wheel.rotation.x = -racer.distance / radius;
      shield.visible = racer.shield > 0;
      if (shield.visible) shield.material.opacity = .18 + .1 * Math.sin(time * 12) + (racer.shield < .8 ? .1 * Math.sin(time * 40) : 0);
      floor.position.set(at.x, .01, at.z);
      floor.rotation.y = car.rotation.y;
      const charged = racer.boost > 0 || (racer.sliding && racer.charge >= .85);
      const ready = racer.sliding && racer.charge >= .32;
      tailFloor.material.color.set(charged ? '#5cfff0' : ready ? '#ffd84a' : '#ff2974');
      tailFloor.material.opacity = charged ? .56 : ready ? .5 : .35;
      if (animating && (racer.sliding || racer.boost > 0 || racer.impact > .45 || racer.spin > 0)) {
        untilPuff -= delta;
        if (untilPuff <= 0) {
          untilPuff = ready || charged ? .042 : .055;
          for (const side of [-1, 1]) {
            const puff = particles[nextPuff++ % particles.length];
            point.set(side * .8, .13, 1.58);
            car.localToWorld(point);
            puff.sprite.position.copy(point);
            puff.sprite.material.color.set(racer.impact > .45 || racer.spin > 0 ? '#ff9e3d' : charged ? '#5cfff0' : ready ? '#ffd84a' : '#f2a2ff');
            puff.size = charged ? 1.38 : ready ? 1.22 : 1;
            puff.dx = Math.cos(at.heading) * (side * .58 + racer.lateral * .095);
            puff.dz = Math.sin(at.heading) * (side * .58 + racer.lateral * .095);
            puff.age = 0;
            puff.sprite.visible = true;
          }
        }
      }
      for (const puff of particles) {
        if (!puff.sprite.visible) continue;
        puff.age += delta;
        if (puff.age >= .78) {
          puff.sprite.visible = false;
          continue;
        }
        puff.sprite.position.x += puff.dx * delta;
        puff.sprite.position.z += puff.dz * delta;
        puff.sprite.position.y += .52 * delta;
        puff.sprite.scale.setScalar((.41 + 1.55 * puff.age) * puff.size);
        puff.sprite.material.opacity = .65 * (1 - puff.age / .78);
      }
    },
  };
}
