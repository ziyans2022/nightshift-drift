import { CONFIG, ITEMS } from './config.js';
import { MODS, MOD_BY_ID } from './mods.js';

const ORDER = Object.fromEntries(MODS.map((mod, index) => [mod.id, index]));

export class RoguelikeEngine {
  constructor({ config = CONFIG, random = Math.random } = {}) {
    this.config = config;
    this.random = random;
  }

  createRacerState({ id, name, isPlayer = false, coins = 0, mods = [], look = null, ai = null } = {}) {
    const racer = {
      id, name, isPlayer, look, ai, coins, mods: {}, stats: null, items: [], cooldowns: {}, timers: {}, counters: {}, events: [], variant: null,
    };
    for (const modId of mods) this.addMod(racer, modId, false);
    this.recomputeStats(racer);
    return racer;
  }

  stackOf(racer, id) {
    return racer.mods[id] ?? 0;
  }

  canAdd(racer, id) {
    const mod = MOD_BY_ID[id];
    return Boolean(mod) && this.stackOf(racer, id) < mod.maxStack;
  }

  addMod(racer, id, recompute = true) {
    if (!this.canAdd(racer, id)) return 0;
    racer.mods[id] = this.stackOf(racer, id) + 1;
    if (recompute) this.recomputeStats(racer);
    return racer.mods[id];
  }

  orderedMods(racer) {
    return Object.keys(racer.mods).sort((first, second) => ORDER[first] - ORDER[second]).map((id) => MOD_BY_ID[id]);
  }

  recomputeStats(racer) {
    const stats = { ...this.config.base };
    if (racer.variant) stats.grip *= racer.variant.grip ?? 1;
    for (const mod of this.orderedMods(racer)) mod.stats?.(stats, racer.mods[mod.id], racer);
    stats.itemSlots = Math.max(1, Math.round(stats.itemSlots));
    stats.wallKeep = Math.min(.95, Math.max(.4, stats.wallKeep));
    racer.stats = stats;
    while (racer.items.length > stats.itemSlots) racer.items.pop();
    return stats;
  }

  changeCoins(racer, delta) {
    const before = racer.coins;
    racer.coins = Math.max(0, Math.round(racer.coins + delta));
    if (racer.coins !== before) this.recomputeStats(racer);
    return racer.coins - before;
  }

  emit(racer, hook, payload = {}, world = null, depth = 0) {
    if (depth > this.config.maxHookDepth) return;
    for (const mod of this.orderedMods(racer)) {
      const handler = mod.hooks?.[hook];
      if (!handler) continue;
      handler({
        racer, payload, world, engine: this, stack: racer.mods[mod.id], depth, random: this.random,
        emit: (next, data) => this.emit(racer, next, data, world, depth + 1),
        every: (key, interval) => this.every(racer, `${mod.id}:${key}`, interval, payload.dt ?? 0),
        cooldown: (key, seconds) => this.cooldown(racer, `${mod.id}:${key}`, seconds),
      });
    }
  }

  every(racer, key, interval, dt) {
    let elapsed = (racer.timers[key] ?? 0) + dt;
    let count = 0;
    while (elapsed >= interval && count < 3) {
      elapsed -= interval;
      count++;
    }
    racer.timers[key] = count >= 3 ? 0 : elapsed;
    return count;
  }

  cooldown(racer, key, seconds) {
    if ((racer.cooldowns[key] ?? 0) > 0) return false;
    racer.cooldowns[key] = seconds;
    return true;
  }

  tick(racer, dt) {
    for (const key in racer.cooldowns) racer.cooldowns[key] = Math.max(0, racer.cooldowns[key] - dt);
  }

  itemWeights(racer, rank, count) {
    const back = count > 1 ? (rank - 1) / (count - 1) : 0;
    const bias = racer.stats?.rareItemBias ?? 0;
    return {
      mushroom: ITEMS.mushroom.weight * (.5 + 1.5 * back) * (1 + bias * .5),
      banana: ITEMS.banana.weight * (1.5 - back),
      shell: ITEMS.shell.weight * (.6 + .9 * back) * (1 + bias),
      shield: ITEMS.shield.weight * (1.3 - .6 * back),
    };
  }

  rollItemBox(racer, rank, count) {
    const weights = this.itemWeights(racer, rank, count);
    let roll = this.random() * Object.values(weights).reduce((sum, value) => sum + value, 0);
    for (const [item, weight] of Object.entries(weights)) {
      roll -= weight;
      if (roll <= 0) return item;
    }
    return 'mushroom';
  }
}
