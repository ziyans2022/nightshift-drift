import { BOSS, CONFIG, RIVALS } from './config.js';
import { MODS, MOD_BY_ID } from './mods.js';

function weighted(list, random) {
  let roll = random() * list.reduce((sum, entry) => sum + entry.weight, 0);
  for (const entry of list) {
    roll -= entry.weight;
    if (roll <= 0) return entry;
  }
  return list[list.length - 1];
}

export class GrandPrixRun {
  constructor({ engine, random = Math.random, config = CONFIG } = {}) {
    this.engine = engine;
    this.random = random;
    this.config = config;
    this.phase = 'route_select';
    this.stationIndex = 0;
    this.lives = config.lives;
    this.player = engine.createRacerState({ id: 'player', name: 'YOU', isPlayer: true, coins: config.startCoins });
    this.history = [];
    this.offers = [];
    this.rerolls = 0;
    this.freeRerollsLeft = 0;
    this.lastElite = false;
    this.retries = 0;
    this.route = null;
    this.routes = this.rollRoutes();
  }

  get station() {
    return this.config.stations[this.stationIndex];
  }

  get isFinalStation() {
    return this.stationIndex === this.config.stations.length - 1;
  }

  rollRoutes() {
    const elites = this.config.variants.filter((variant) => variant.elite);
    return [this.config.variants[0], elites[Math.floor(this.random() * elites.length)]];
  }

  chooseRoute(index) {
    if (this.phase !== 'route_select' || !this.routes[index]) return null;
    this.route = this.routes[index];
    this.phase = 'racing';
    return { station: this.station, variant: this.route, qualify: this.station.qualify, roster: this.buildRoster() };
  }

  buildRoster() {
    const { skill, drift, items } = this.station.ai;
    const rivals = RIVALS.map((rival, index) => this.engine.createRacerState({
      id: rival.id, name: rival.name, look: rival.look,
      ai: {
        skill: skill[0] + (skill[1] - skill[0]) * (index / (RIVALS.length - 1)) + (this.random() - .5) * .012,
        drifts: this.random() < drift + index * .05, itemUse: items, laneBias: (this.random() - .5) * 3, seed: this.random() * 10,
      },
    }));
    if (this.station.boss) {
      rivals[rivals.length - 1] = this.engine.createRacerState({
        id: BOSS.id, name: BOSS.name, look: BOSS.look, coins: BOSS.coins, mods: BOSS.mods,
        ai: { skill: BOSS.skill, drifts: true, itemUse: 1, laneBias: 0, seed: 3.3, boss: true },
      });
    }
    return rivals;
  }

  finishRace({ rank }) {
    if (this.phase !== 'racing') return null;
    const station = this.station;
    const variant = this.route;
    const qualified = rank <= station.qualify;
    const report = { station, variant, rank, qualified, reward: 0, consolation: 0, livesBefore: this.lives, livesAfter: this.lives, next: '' };
    if (qualified) {
      report.reward = station.reward + variant.bonus;
      this.engine.changeCoins(this.player, report.reward);
      this.history.push({ station: station.id, variant: variant.id, rank });
      this.lastElite = variant.elite;
      if (this.isFinalStation) {
        this.phase = 'won';
      } else {
        this.phase = 'shop';
        this.openShop();
      }
    } else if (this.lives > 1) {
      this.lives--;
      this.retries++;
      report.consolation = this.config.consolation;
      this.engine.changeCoins(this.player, report.consolation);
      this.phase = 'route_select';
      this.routes = this.rollRoutes();
    } else {
      this.lives = 0;
      this.phase = 'lost';
    }
    report.livesAfter = this.lives;
    report.next = this.phase;
    return report;
  }

  openShop() {
    this.rerolls = 0;
    this.freeRerollsLeft = this.player.stats.freeRerolls;
    this.offers = this.rollOffers(this.lastElite);
  }

  rollOffers(guaranteeRare) {
    const { offers, rareBase, rarePerStation } = this.config.shop;
    const rareChance = rareBase + (this.stationIndex + 1) * rarePerStation;
    const open = MODS.filter((mod) => this.engine.canAdd(this.player, mod.id));
    const picked = [];
    for (let slot = 0; slot < offers && picked.length < open.length; slot++) {
      const wantRare = (guaranteeRare && slot === 0) || this.random() < rareChance;
      const free = open.filter((mod) => !picked.includes(mod));
      const matching = free.filter((mod) => (mod.rarity === 'rare') === wantRare);
      picked.push(weighted(matching.length ? matching : free, this.random));
    }
    for (let index = picked.length - 1; index > 0; index--) {
      const swap = Math.floor(this.random() * (index + 1));
      [picked[index], picked[swap]] = [picked[swap], picked[index]];
    }
    return picked.map((mod) => ({ id: mod.id, sold: false }));
  }

  rerollCost() {
    return this.freeRerollsLeft > 0 ? 0 : this.config.shop.rerollBase + this.config.shop.rerollStep * this.rerolls;
  }

  reroll() {
    if (this.phase !== 'shop') return false;
    const cost = this.rerollCost();
    if (this.player.coins < cost) return false;
    if (cost === 0) this.freeRerollsLeft--;
    else {
      this.engine.changeCoins(this.player, -cost);
      this.rerolls++;
    }
    this.offers = this.rollOffers(false);
    return true;
  }

  canBuy(index) {
    const offer = this.offers[index];
    if (this.phase !== 'shop' || !offer || offer.sold) return false;
    return this.player.coins >= MOD_BY_ID[offer.id].price && this.engine.canAdd(this.player, offer.id);
  }

  buy(index) {
    if (!this.canBuy(index)) return false;
    const offer = this.offers[index];
    this.engine.changeCoins(this.player, -MOD_BY_ID[offer.id].price);
    this.engine.addMod(this.player, offer.id);
    offer.sold = true;
    return true;
  }

  leaveShop() {
    if (this.phase !== 'shop') return false;
    this.stationIndex++;
    this.retries = 0;
    this.phase = 'route_select';
    this.routes = this.rollRoutes();
    return true;
  }
}
