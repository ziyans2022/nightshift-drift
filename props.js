import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

function boxTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 128, 128);
  for (const [stop, color] of [[0, '#ff5f9e'], [.33, '#ffd34d'], [.66, '#4fe3c1'], [1, '#6f8bff']]) gradient.addColorStop(stop, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 118);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 88px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#3b2a6e';
  ctx.strokeText('?', 64, 70);
  ctx.fillText('?', 64, 70);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function pool(scene, geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  for (let index = 0; index < count; index++) mesh.setMatrixAt(index, hidden);
  scene.add(mesh);
  return mesh;
}

export function buildProps(scene) {
  const boxes = pool(scene, new RoundedBoxGeometry(1.15, 1.15, 1.15, 2, .18), new THREE.MeshBasicMaterial({ map: boxTexture(), transparent: true, opacity: .93 }), 24);
  const coins = pool(scene, new THREE.CylinderGeometry(.45, .45, .1, 20).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ffcf3a', emissive: '#b87400', emissiveIntensity: .55, metalness: .45, roughness: .3 }), 48);
  const bananas = pool(scene, new THREE.TorusGeometry(.38, .14, 8, 16, Math.PI * 1.15).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ffd83a', emissive: '#6b5200', emissiveIntensity: .4, roughness: .5 }), 64);
  const shells = pool(scene, new THREE.SphereGeometry(.45, 14, 10), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: .25, roughness: .35 }), 24);
  const dummy = new THREE.Object3D();
  const green = new THREE.Color('#38d65f');
  const red = new THREE.Color('#ff4b4b');
  for (let index = 0; index < 24; index++) shells.setColorAt(index, green);

  const place = (mesh, index, point, height, scale, spin = 0, tilt = 0) => {
    dummy.position.set(point.x, height, point.z);
    dummy.rotation.set(tilt, -point.heading + spin, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  };
  const finish = (mesh, used) => {
    for (let index = used; index < mesh.count; index++) mesh.setMatrixAt(index, hidden);
    mesh.instanceMatrix.needsUpdate = true;
  };

  return {
    setVisible(visible) {
      for (const mesh of [boxes, coins, bananas, shells]) mesh.visible = visible;
    },
    update(race, time) {
      const { track } = race;
      let used = 0;
      for (const box of race.boxes) {
        if (used >= boxes.count) break;
        const grow = box.respawn > 0 ? Math.max(0, 1 - box.respawn / .4) : 1;
        if (grow <= 0) continue;
        place(boxes, used++, track.sample(box.distance, box.lane), 1.05 + Math.sin(time * 2.4 + box.lane) * .15, grow, time * 1.4 + box.lane, .3);
      }
      finish(boxes, used);
      used = 0;
      for (const coin of race.coins) {
        if (coin.taken || used >= coins.count) continue;
        place(coins, used++, track.sample(coin.distance, coin.lane), .75, 1, time * 3 + coin.distance);
      }
      finish(coins, used);
      used = 0;
      for (const banana of race.bananas) {
        if (banana.dead || used >= bananas.count) continue;
        place(bananas, used++, track.sample(banana.distance, banana.lane), .16, 1.15, banana.distance * 1.7);
      }
      finish(bananas, used);
      used = 0;
      for (const shell of race.shells) {
        if (shell.dead || used >= shells.count) continue;
        shells.setColorAt(used, shell.source === 'turret' ? red : green);
        place(shells, used++, track.sample(shell.distance, shell.lane), .45, 1, time * 9);
      }
      finish(shells, used);
      if (shells.instanceColor) shells.instanceColor.needsUpdate = true;
    },
  };
}

export function buildRain(scene) {
  const count = 260;
  const positions = new Float32Array(count * 6);
  const drops = Array.from({ length: count }, () => ({ x: (Math.random() - .5) * 30, y: Math.random() * 14, z: (Math.random() - .5) * 30 }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: '#cfe4ff', transparent: true, opacity: .45, depthWrite: false }));
  lines.frustumCulled = false;
  lines.visible = false;
  scene.add(lines);
  return {
    update(camera, delta, active) {
      lines.visible = active;
      if (!active) return;
      drops.forEach((drop, index) => {
        drop.y -= delta * 30;
        if (drop.y < 0) {
          drop.y += 14;
          drop.x = (Math.random() - .5) * 30;
          drop.z = (Math.random() - .5) * 30;
        }
        const base = index * 6;
        const x = camera.position.x + drop.x;
        const z = camera.position.z + drop.z;
        positions.set([x, drop.y, z, x + .08, drop.y + .9, z + .05], base);
      });
      geometry.attributes.position.needsUpdate = true;
    },
  };
}
