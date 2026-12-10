import { LIMIT, clamp, damp, seeded } from './track.js';
import { createRoguelikeBridge } from './adapter.js';

export const STEP = 1 / 120;
const BOX_LANES = [-4.2, -1.4, 1.4, 4.2];
const GRID = [[-2.2, 0], [2.2, -5], [-2.2, -10], [2.2, -15], [-2.2, -20], [2.2, -25]];

function resetBody(racer, lane, distance) {
  Object.assign(racer, {
    distance, lane, lateral: 0, speed: 0, steer: 0, yaw: 0, charge: 0, sliding: false, carving: false, driftHeld: false, driftDir: 0, boost: 0, spin: 0, spinAngle: 0,
    shield: 0, impact: 0, itemRoll: 0, bumpCooldown: 0, finished: false, finishTime: 0, gate: 0, rank: 0, contacts: 0,
    boosts: 0, hits: 0, coinFraction: 0, events: [], items: [], cooldowns: {}, timers: {}, counters: {}, pace: 1,
    aiTimer: 0, raceCoins: 0,
  });
}

export function createRace({ track, engine, player, roster, variant, station, seed = 7 }) {
  const random = seeded(seed);
  const racers = [...roster, player];
  racers.forEach((racer, index) => {
    racer.variant = variant;
    resetBody(racer, GRID[index][0], GRID[index][1]);
    engine.recomputeStats(racer);
  });
  const race = {
    track, engine, variant, station, player, racers, random, time: 0, phase: 'countdown', qualify: station.qualify,
    finishOrder: [], outcome: null, boxes: [], coins: [], bananas: [], shells: [], uiEvents: [], debt: 0, nextId: 1, order: racers,
  };
  for (const fraction of [.11, .3, .49, .66, .84]) {
    const distance = Math.round(track.finish * fraction);
    for (const lane of BOX_LANES) race.boxes.push({ distance, lane, respawn: 0 });
  }
  const layout = seeded(seed * 31 + 5);
  for (let group = 0; group < 9; group++) {
    const start = track.finish * (.06 + group * .1) + layout() * 40;
    const lane = (layout() - .5) * 8;
    const slope = (layout() - .5) * .9;
    for (let index = 0; index < 4; index++) race.coins.push({ distance: start + index * 3.4, lane: clamp(lane + slope * index, -4.8, 4.8), taken: false });
  }
  for (let index = 0; index < (variant.bananas ?? 0); index++) {
    race.bananas.push({ id: race.nextId++, distance: 130 + layout() * (track.finish - 200), lane: (layout() - .5) * 9, owner: null, born: -9, dead: false });
  }
  race.world = createWorld(race);
  race.bridge = createRoguelikeBridge(race.world, engine);
  rank(race);
  return race;
}

function createWorld(race) {
  const { engine } = race;
  const say = (racer, type, extra = {}) => {
    if (racer?.isPlayer || extra.victim?.isPlayer) race.uiEvents.push({ type, racer, ...extra });
  };
  const world = {
    fireShell(racer, { source = 'item' } = {}) {
      const target = race.racers
        .filter((other) => other !== racer && !other.finished && other.distance > racer.distance + 1 && other.distance - racer.distance < 140)
        .sort((first, second) => first.distance - second.distance)[0] ?? null;
      race.shells.push({ id: race.nextId++, owner: racer, target, distance: racer.distance + 2.6, lane: racer.lane, speed: Math.max(80, racer.speed + 30), life: 3.4, born: race.time, dead: false, source });
      say(racer, 'shell', { source });
    },
    dropBanana(racer, { source = 'item' } = {}) {
      race.bananas.push({ id: race.nextId++, owner: racer, distance: racer.distance - 3.2, lane: racer.lane, born: race.time, dead: false });
      say(racer, 'banana', { source });
    },
    grantBoost(racer, seconds = 1.15, source = 'mushroom') {
      racer.boost = Math.max(racer.boost, seconds);
      racer.speed += source === 'mushroom' ? 7 : 4;
      say(racer, 'boost', { source });
    },
    grantShield(racer, seconds = 3, source = 'item') {
      racer.shield = Math.max(racer.shield, seconds);
      say(racer, 'shield', { source });
    },
    addCoins(racer, amount, source = 'track') {
      const gained = engine.changeCoins(racer, amount);
      racer.raceCoins += gained;
      if (gained > 0) say(racer, 'coin', { amount: gained, source });
      return gained;
    },
    stealCoins(from, to, amount) {
      const taken = Math.min(from.coins, amount);
      if (taken > 0) engine.changeCoins(from, -taken);
      const gained = engine.changeCoins(to, amount);
      to.raceCoins += gained;
      say(to, 'steal', { amount: gained, victim: from });
    },
    stealItem(from, to) {
      if (!from.items.length || to.items.length >= to.stats.itemSlots) return false;
      to.items.push(from.items.shift());
      say(to, 'rob', { victim: from });
      return true;
    },
    applyItem(racer, item, { recast = false } = {}) {
      if (item === 'mushroom') world.grantBoost(racer, 1.15, 'mushroom');
      else if (item === 'banana') world.dropBanana(racer);
      else if (item === 'shell') world.fireShell(racer);
      else if (item === 'shield') world.grantShield(racer, 3);
      if (recast) say(racer, 'recast', { item });
      else racer.events.push({ hook: 'onItemUse', item });
    },
  };
  return world;
}

export function useItem(race, racer) {
  if (race.phase === 'countdown' || racer.finished || !racer.items.length || racer.itemRoll > 0 || racer.spin > 0) return false;
  race.world.applyItem(racer, racer.items.shift());
  return true;
}

function damage(race, victim, attacker, kind) {
  if (victim.shield > 0) {
    if (victim.isPlayer || attacker?.isPlayer) race.uiEvents.push({ type: 'blocked', racer: victim, from: attacker });
    return false;
  }
  victim.spin = .95;
  victim.speed *= .42;
  victim.charge = 0;
  victim.boost = 0;
  victim.events.push({ hook: 'onDamaged', by: attacker, kind });
  if (attacker && attacker !== victim) {
    attacker.hits++;
    attacker.events.push({ hook: 'onHitRival', victim, kind });
  }
  if (victim.isPlayer || attacker?.isPlayer) race.uiEvents.push({ type: 'hit', racer: attacker, victim, kind });
  return true;
}

function aiControls(race, racer) {
  const { track, player } = race;
  const ai = racer.ai;
  const ahead = track.sample(racer.distance + 12).curve;
  const near = track.sample(racer.distance + 5).curve;
  let desired = ai.laneBias * (Math.abs(ahead) > .004 ? .3 : 1) + clamp(ahead * 110, -2.4, 2.4);
  for (const banana of race.bananas) {
    const gap = banana.distance - racer.distance;
    if (!banana.dead && gap > 0 && gap < 24 && Math.abs(banana.lane - desired) < 1.8) desired = banana.lane + (banana.lane > 0 ? -2.4 : 2.4);
  }
  if (!racer.items.length) {
    const box = race.boxes.find((entry) => entry.respawn <= 0 && entry.distance - racer.distance > 0 && entry.distance - racer.distance < 30 && Math.abs(entry.lane - desired) < 2.2);
    if (box) desired = desired * .5 + box.lane * .5;
  }
  desired = clamp(desired, -4.6, 4.6);
  const wobble = Math.sin(race.time * 1.7 + ai.seed) * (ai.boss ? .04 : .1);
  const turn = clamp(ahead * 64 + (desired - racer.lane) * .32 - racer.lateral * .05 + wobble, -1, 1);
  const drift = ai.drifts && Math.abs(near) > .006 && Math.sign(turn) === Math.sign(near) && Math.abs(turn) > .35;

  const gap = racer.distance - player.distance;
  const band = gap > 0 ? -clamp(gap / 1500, 0, ai.boss ? .025 : .06) : clamp(-gap / 1100, 0, .08);
  racer.pace = ai.skill + band;

  let use = false;
  racer.aiTimer += STEP;
  const item = racer.items[0];
  if (item && racer.itemRoll <= 0 && racer.aiTimer > 1.2 && race.random() < ai.itemUse * STEP * 2.2) {
    const target = race.racers.some((other) => other !== racer && other.distance - racer.distance > 3 && other.distance - racer.distance < 60);
    const chaser = race.racers.some((other) => other !== racer && racer.distance - other.distance > 2 && racer.distance - other.distance < 20);
    if (item === 'shell') use = target;
    else if (item === 'banana') use = chaser || racer.aiTimer > 6;
    else if (item === 'mushroom') use = Math.abs(ahead) < .004;
    else use = racer.aiTimer > 3 || race.shells.some((shell) => !shell.dead && shell.target === racer && racer.distance - shell.distance < 30);
    if (use) racer.aiTimer = 0;
  }
  return { turn, drift, use };
}

function physics(race, racer, control, dt) {
  const { track } = race;
  const stats = racer.stats;
  const bend = track.sample(racer.distance + 5).curve;
  const entryBend = track.sample(racer.distance + 12).curve;
  const driftBend = Math.abs(entryBend) > Math.abs(bend) ? entryBend : bend;
  const spinning = racer.spin > 0;
  const turn = spinning || racer.finished ? 0 : control.turn;
  const driftHeld = !spinning && !racer.finished && control.drift;
  racer.steer = damp(racer.steer, turn, turn === 0 ? 14.5 : 10.8, dt);

  if (!driftHeld || racer.speed <= 16) {
    racer.driftDir = 0;
  } else if (racer.driftDir === 0) {
    if (Math.abs(racer.steer) > .22) racer.driftDir = Math.sign(racer.steer);
    else if (Math.abs(driftBend) > .004 && Math.abs(turn) > 0) racer.driftDir = Math.sign(turn);
  } else if (Math.abs(driftBend) < .002 && Math.abs(turn) < .1 && racer.charge === 0) {
    racer.driftDir = 0;
  }

  const sliding = driftHeld && racer.speed > 16 && racer.driftDir !== 0;
  const alignedWithBend = sliding && Math.abs(driftBend) > .003 && racer.driftDir === Math.sign(driftBend);
  const counterSteering = sliding && turn !== 0 && Math.sign(turn) !== racer.driftDir;
  const carving = alignedWithBend && !counterSteering;
  if (carving && Math.abs(racer.lane) < LIMIT - .15) {
    const rate = Math.sign(racer.steer) === racer.driftDir && Math.abs(racer.steer) > .2 ? 1.48 : 1.08;
    racer.charge = Math.min(1, racer.charge + dt * rate * stats.driftCharge);
    racer.events.push({ hook: 'onDriftTick', dt, charge: racer.charge });
  } else if (racer.charge > 0 && (!driftHeld || Math.abs(driftBend) < .002)) {
    if (racer.charge >= .32) {
      const power = racer.charge;
      racer.boost = Math.max(racer.boost, .65 + 1.05 * power);
      racer.speed += 4 + 6 * power;
      racer.boosts++;
      racer.events.push({ hook: 'onDriftBoost', charge: power });
    }
    racer.charge = 0;
    if (Math.abs(driftBend) < .002) racer.driftDir = 0;
  } else if (!carving && !alignedWithBend) {
    racer.charge = Math.max(0, racer.charge - dt * .55);
  }
  racer.sliding = sliding;
  racer.carving = carving;
  racer.driftHeld = driftHeld;
  racer.impact = Math.max(0, racer.impact - dt * 3);
  racer.boost = Math.max(0, racer.boost - dt);
  racer.shield = Math.max(0, racer.shield - dt);
  racer.spin = Math.max(0, racer.spin - dt);
  racer.itemRoll = Math.max(0, racer.itemRoll - dt);
  racer.bumpCooldown = Math.max(0, racer.bumpCooldown - dt);

  const cruiseBase = stats.maxSpeed / 6 * racer.pace;
  let cruise = racer.boost > 0 ? cruiseBase * (1 + (stats.boostPower - 1) * .6) : cruiseBase;
  if (!stats.noBrake && racer.boost <= 0) {
    if (driftHeld && !sliding) cruise *= .82;
    else if (sliding) cruise *= .91;
  }
  if (Math.abs(racer.lane) > 5.15) cruise *= 1 - stats.offroadDrag * .26;
  if (spinning) cruise = 8;
  if (racer.finished) cruise = Math.min(cruise, 22);
  racer.speed = damp(racer.speed, cruise, racer.speed < cruise ? .95 * stats.accel / 240 : 1.35, dt);

  const grip = Math.max(.5, stats.grip);
  const cap = 9.4 / Math.sqrt(grip);
  const outside = clamp(bend * racer.speed ** 2 * (sliding ? .15 : .20) / grip, -cap, cap);
  const pace = clamp(racer.speed / 30, .14, 1);
  const sens = control.sensitivity ?? 1;
  let effectiveSteer = racer.steer;
  if (sliding) {
    const into = racer.steer * racer.driftDir;
    effectiveSteer = racer.driftDir * (into >= 0 ? .52 + .42 * into : .52 + .98 * into);
  }
  const slideSpeed = effectiveSteer * (sliding ? 8.5 : 9.0) * pace * sens;
  const towardWall = Math.sign(racer.lane) !== 0 && Math.sign(racer.lane) === Math.sign(slideSpeed);
  const pushOut = towardWall && Math.abs(racer.lane) > 3.6
    ? clamp(1 - (Math.abs(racer.lane) - 3.6) / 2.25, .14, 1)
    : 1;
  const curbCushion = Math.abs(racer.lane) > 4.65
    ? Math.sign(racer.lane) * (Math.abs(racer.lane) - 4.65) * 3.1
    : 0;
  const laneCenter = Math.abs(racer.steer) > .1 || sliding ? (sliding ? .72 : .95) : .48;
  const target = slideSpeed * pushOut - outside - racer.lane * laneCenter - curbCushion;
  racer.lateral = damp(racer.lateral, target, (sliding ? 8.2 : 11.2) * Math.min(1.15, grip), dt);
  racer.lane += racer.lateral * dt;
  if (Math.abs(racer.lane) > LIMIT) {
    const wallSide = Math.sign(racer.lane);
    const impactSpeed = Math.abs(racer.lateral);
    if (racer.impact < .25 && impactSpeed > 1.1) {
      racer.contacts++;
      const hardHit = impactSpeed >= 3.4;
      racer.impact = hardHit ? 1 : .6;
      if (hardHit) {
        racer.speed *= stats.wallKeep;
        racer.boost = 0;
        racer.charge = 0;
      } else {
        const grazeKeep = clamp(.88 + (stats.wallKeep - .68) * .4, .78, .96);
        racer.speed *= grazeKeep;
        racer.boost *= .65;
        racer.charge *= .65;
      }
      if (racer.isPlayer) race.uiEvents.push({ type: 'wall', racer });
    }
    racer.lane = wallSide * (LIMIT - .04);
    racer.lateral = -wallSide * Math.max(1.8, Math.min(4.2, impactSpeed * .45));
    racer.speed = damp(racer.speed, 26, 5.5 * clamp(1.68 - stats.wallKeep, .3, 1.3), dt);
  }
  if (spinning) racer.spinAngle += dt * 13;
  else racer.spinAngle = 0;
  const yawSteer = sliding ? racer.driftDir * .38 + racer.steer * .14 : racer.steer * .16;
  racer.yaw = damp(racer.yaw, yawSteer + bend * (sliding ? 7.5 : 2.2) + racer.lateral * .008, 9.5, dt);

  racer.distance = Math.min(track.last - 20, racer.distance + racer.speed * dt / (1 - bend * racer.lane));
  if (racer.gate < track.gates.length && racer.distance >= track.gates[racer.gate]) {
    racer.gate++;
    racer.events.push({ hook: 'onLap', gate: racer.gate });
    if (racer.isPlayer) race.uiEvents.push({ type: 'gate', racer, gate: racer.gate });
  }
  if (!racer.finished && racer.distance >= track.finish) {
    racer.finished = true;
    racer.finishTime = race.time;
    race.finishOrder.push(racer);
  }
}

function bumps(race) {
  const { racers } = race;
  for (let first = 0; first < racers.length; first++) {
    for (let second = first + 1; second < racers.length; second++) {
      const one = racers[first];
      const two = racers[second];
      const gap = one.distance - two.distance;
      const side = one.lane - two.lane;
      if (Math.abs(gap) > 2.5 || Math.abs(side) > 1.6) continue;
      const direction = Math.sign(side) || (first % 2 ? 1 : -1);
      const push = (1.6 - Math.abs(side)) * .5;
      one.lane = clamp(one.lane + direction * push, -LIMIT, LIMIT);
      two.lane = clamp(two.lane - direction * push, -LIMIT, LIMIT);
      one.lateral += direction * 2.5;
      two.lateral -= direction * 2.5;
      const rear = gap < 0 ? one : two;
      const front = rear === one ? two : one;
      if (rear.speed > front.speed) {
        const diff = rear.speed - front.speed;
        rear.speed -= diff * .5;
        front.speed += diff * .3;
      }
      if (one.bumpCooldown <= 0 && two.bumpCooldown <= 0) {
        one.bumpCooldown = two.bumpCooldown = .6;
        let oneHitAlready = false;
        let twoHitAlready = false;
        if (one.shield > 0 && two.shield <= 0) oneHitAlready = damage(race, two, one, 'bump');
        else if (two.shield > 0 && one.shield <= 0) twoHitAlready = damage(race, one, two, 'bump');
        if (!oneHitAlready) one.events.push({ hook: 'onHitRival', victim: two, kind: 'bump' });
        if (!twoHitAlready) two.events.push({ hook: 'onHitRival', victim: one, kind: 'bump' });
        if (one.isPlayer || two.isPlayer) race.uiEvents.push({ type: 'bump', racer: one.isPlayer ? one : two });
      }
    }
  }
}

function pickups(race, dt) {
  const { racers, engine } = race;
  for (const box of race.boxes) {
    box.respawn = Math.max(0, box.respawn - dt);
    if (box.respawn > 0) continue;
    for (const racer of racers) {
      if (Math.abs(box.distance - racer.distance) > 1.7 || Math.abs(box.lane - racer.lane) > 1.35) continue;
      box.respawn = 2.4;
      if (racer.items.length < racer.stats.itemSlots) {
        racer.items.push(engine.rollItemBox(racer, racer.rank, racers.length));
        if (racer.items.length < racer.stats.itemSlots && race.random() < racer.stats.extraItemChance) {
          racer.items.push(engine.rollItemBox(racer, racer.rank, racers.length));
        }
        racer.itemRoll = racer.isPlayer ? .7 : .2;
        if (racer.isPlayer) race.uiEvents.push({ type: 'itemGet', racer });
      }
      break;
    }
  }
  for (const coin of race.coins) {
    if (coin.taken) continue;
    for (const racer of racers) {
      const reach = 1.2 + racer.stats.coinRadius;
      if (Math.abs(coin.distance - racer.distance) > 1.5 + racer.stats.coinRadius * .8 || Math.abs(coin.lane - racer.lane) > reach) continue;
      coin.taken = true;
      racer.coinFraction += race.variant.coinMult ?? 1;
      const whole = Math.floor(racer.coinFraction + 1e-6);
      racer.coinFraction -= whole;
      if (whole) race.world.addCoins(racer, whole, 'track');
      racer.events.push({ hook: 'onCoin' });
      break;
    }
  }
}

function hazards(race, dt) {
  for (const banana of race.bananas) {
    if (banana.dead) continue;
    for (const racer of race.racers) {
      if (racer === banana.owner && race.time - banana.born < .8) continue;
      if (Math.abs(racer.distance - banana.distance) > 1.5 || Math.abs(racer.lane - banana.lane) > 1.05) continue;
      banana.dead = true;
      damage(race, racer, banana.owner, 'banana');
      break;
    }
  }
  for (const shell of race.shells) {
    if (shell.dead) continue;
    shell.life -= dt;
    shell.distance += shell.speed * dt;
    const target = shell.target;
    if (target && !target.finished) {
      const gap = target.distance - shell.distance;
      if (gap > -2 && gap < 45) shell.lane += clamp(target.lane - shell.lane, -10 * dt, 10 * dt);
    }
    shell.lane = clamp(shell.lane, -LIMIT, LIMIT);
    if (shell.life <= 0 || shell.distance > race.track.last - 25) shell.dead = true;
    for (const racer of race.racers) {
      if (shell.dead) break;
      if (racer === shell.owner && race.time - shell.born < .6) continue;
      if (Math.abs(racer.distance - shell.distance) > 1.9 || Math.abs(racer.lane - shell.lane) > 1.25) continue;
      shell.dead = true;
      damage(race, racer, shell.owner, 'shell');
    }
    for (const banana of race.bananas) {
      if (shell.dead) break;
      if (!banana.dead && Math.abs(banana.distance - shell.distance) < 1.3 && Math.abs(banana.lane - shell.lane) < 1) banana.dead = shell.dead = true;
    }
  }
  if (race.shells.length > 24) race.shells = race.shells.filter((shell) => !shell.dead);
  if (race.bananas.length > 60) race.bananas = race.bananas.filter((banana) => !banana.dead);
}

function rank(race) {
  const order = [...race.racers].sort((first, second) => {
    if (first.finished && second.finished) return first.finishTime - second.finishTime;
    if (first.finished !== second.finished) return first.finished ? -1 : 1;
    return second.distance - first.distance;
  });
  order.forEach((racer, index) => { racer.rank = index + 1; });
  race.order = order;
}

export function startRace(race) {
  if (race.phase !== 'countdown') return;
  race.phase = 'running';
  for (const racer of race.racers) racer.events.push({ hook: 'onRaceStart' });
}

export function stepRace(race, input, delta) {
  if (race.phase === 'countdown') return;
  race.debt += delta;
  let steps = 0;
  if (input.use) {
    input.use = false;
    useItem(race, race.player);
  }
  while (race.debt >= STEP && steps < 20) {
    race.debt -= STEP;
    steps++;
    race.time += STEP;
    const { player } = race;
    for (const racer of race.racers) {
      const control = racer.isPlayer ? input : aiControls(race, racer);
      if (!racer.isPlayer && control.use) useItem(race, racer);
      physics(race, racer, control, STEP);
    }
    bumps(race);
    rank(race);
    pickups(race, STEP);
    hazards(race, STEP);
    race.bridge.updateRacers(race.racers, STEP);
    if (!race.outcome) {
      if (player.finished) race.outcome = { rank: race.finishOrder.indexOf(player) + 1, finished: true, time: player.finishTime };
      else if (race.finishOrder.length >= race.qualify) race.outcome = { rank: player.rank, finished: false, time: race.time };
      if (race.outcome) race.phase = 'done';
    }
  }
  if (steps === 20) race.debt = 0;
}
