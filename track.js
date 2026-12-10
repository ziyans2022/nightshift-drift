export const HALF_WIDTH = 6.8;
export const LIMIT = 5.78;

export const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
export const damp = (value, target, strength, delta) => target + (value - target) * Math.exp(-strength * delta);

export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function createTrack({ corners, finish }, { mirror = false } = {}) {
  const list = corners.map(([start, end, angle]) => [start, end, mirror ? -angle : angle]);
  const first = -65;
  const last = finish + 135;

  function courseAt(distance) {
    let heading = 0;
    for (const [start, end, angle] of list) {
      if (distance < start) break;
      if (distance >= end) heading += angle;
      else {
        const wave = Math.PI * (distance - start) / (end - start);
        return [heading + angle * (.5 - .5 * Math.cos(wave)), .5 * angle * Math.PI * Math.sin(wave) / (end - start)];
      }
    }
    return [heading, 0];
  }

  const points = [];
  let centerX = 0;
  let centerZ = -first;
  for (let meter = first; meter <= last + 1; meter++) {
    const [heading, curve] = courseAt(meter);
    points.push({ x: centerX, z: centerZ, heading, curve });
    const [midHeading] = courseAt(meter + .5);
    centerX += Math.sin(midHeading);
    centerZ -= Math.cos(midHeading);
  }

  function sample(distance, offset = 0) {
    const index = clamp(distance, first, last) - first;
    const lower = points[Math.floor(index)];
    const upper = points[Math.min(points.length - 1, Math.floor(index) + 1)];
    const portion = index % 1;
    const heading = lower.heading + (upper.heading - lower.heading) * portion;
    return {
      x: lower.x + (upper.x - lower.x) * portion + offset * Math.cos(heading),
      z: lower.z + (upper.z - lower.z) * portion + offset * Math.sin(heading),
      heading,
      curve: lower.curve + (upper.curve - lower.curve) * portion,
    };
  }

  function straightNear(distance, reach = 70) {
    let best = distance;
    let bestCurve = Infinity;
    for (let probe = distance - reach; probe <= distance + reach; probe += 5) {
      const curve = Math.abs(sample(probe).curve);
      if (curve < bestCurve - 1e-6) {
        bestCurve = curve;
        best = probe;
      }
    }
    return Math.round(best);
  }

  const gates = [.27, .53, .78].map((fraction) => straightNear(finish * fraction));
  return { corners: list, finish, gates, first, last, mirror, sample, straightNear };
}
