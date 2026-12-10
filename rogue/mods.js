const levels = (stack, values) => values[Math.min(values.length, Math.max(1, stack)) - 1];

export const TAGS = {
  drift: { name: '漂移流', icon: '🌀' },
  item: { name: '道具流', icon: '🎁' },
  body: { name: '车身流', icon: '🛞' },
  econ: { name: '经济流', icon: '🪙' },
  curse: { name: '诅咒', icon: '💀' },
};

export const MODS = [
  {
    id: 'turret', name: '漂移炮台', tag: 'drift', rarity: 'rare', weight: 14, price: 14, maxStack: 2,
    desc: (stack) => `漂移加速时向前发射龟壳（冷却 ${levels(stack, [3.6, 2.4])} 秒）`,
    hooks: {
      onDriftBoost(ctx) {
        if (ctx.cooldown('fire', levels(ctx.stack, [3.6, 2.4]))) ctx.world.fireShell(ctx.racer, { source: 'turret' });
      },
    },
  },
  {
    id: 'mines', name: '甩尾布雷', tag: 'drift', rarity: 'common', weight: 10, price: 8, maxStack: 3,
    desc: (stack) => `漂移加速时在车尾留一根香蕉（冷却 ${levels(stack, [4, 3, 2])} 秒）`,
    hooks: {
      onDriftBoost(ctx) {
        if (ctx.cooldown('drop', levels(ctx.stack, [4, 3, 2]))) ctx.world.dropBanana(ctx.racer, { source: 'mines' });
      },
    },
  },
  {
    id: 'hotTires', name: '热熔漂移胎', tag: 'drift', rarity: 'common', weight: 12, price: 9, maxStack: 3,
    desc: (stack) => `漂移充能 +${25 * stack}% · 抓地 +${5 * stack}%`,
    stats(stats, stack) {
      stats.driftCharge *= 1 + .25 * stack;
      stats.grip *= 1 + .05 * stack;
    },
  },
  {
    id: 'arcMagnet', name: '弧线吸金', tag: 'drift', rarity: 'common', weight: 9, price: 7, maxStack: 3,
    desc: (stack) => `贴弯漂移时每 ${levels(stack, [1, .8, .6])} 秒得 1 金币`,
    hooks: {
      onDriftTick(ctx) {
        const earned = ctx.every('coin', levels(ctx.stack, [1, .8, .6]));
        if (earned) ctx.world.addCoins(ctx.racer, earned, 'drift');
      },
    },
  },
  {
    id: 'miniTurbo', name: '迷你涡轮', tag: 'drift', rarity: 'common', weight: 12, price: 8, maxStack: 3,
    desc: (stack) => `所有加速威力 +${8 * stack}%`,
    stats(stats, stack) {
      stats.boostPower += .08 * stack;
    },
  },
  {
    id: 'smuggle', name: '军火走私', tag: 'item', rarity: 'rare', weight: 13, price: 13, maxStack: 2,
    desc: (stack) => `道具箱更容易出龟壳和蘑菇，${25 * stack}% 几率额外送一个道具`,
    stats(stats, stack) {
      stats.rareItemBias += .6 * stack;
      stats.extraItemChance += .25 * stack;
    },
  },
  {
    id: 'kickDown', name: '落井下石', tag: 'item', rarity: 'rare', weight: 15, price: 12, maxStack: 3,
    desc: (stack) => `道具命中对手时偷 ${stack} 金币`,
    hooks: {
      onHitRival(ctx) {
        if (ctx.payload.kind !== 'bump') ctx.world.stealCoins(ctx.payload.victim, ctx.racer, ctx.stack);
      },
    },
  },
  {
    id: 'doubleCast', name: '双重施法', tag: 'item', rarity: 'rare', weight: 16, price: 16, maxStack: 2,
    desc: (stack) => `使用道具时 ${levels(stack, [35, 65])}% 几率再触发一次`,
    hooks: {
      onItemUse(ctx) {
        if (!ctx.payload.recast && ctx.random() < levels(ctx.stack, [.35, .65])) {
          ctx.world.applyItem(ctx.racer, ctx.payload.item, { recast: true });
        }
      },
    },
  },
  {
    id: 'doubleBox', name: '双格道具箱', tag: 'item', rarity: 'common', weight: 12, price: 10, maxStack: 1,
    desc: () => '道具栏 +1，可同时携带两个道具',
    stats(stats, stack) {
      stats.itemSlots += stack;
    },
  },
  {
    id: 'mudTires', name: '全地形泥胎', tag: 'body', rarity: 'rare', weight: 14, price: 12, maxStack: 2,
    desc: (stack) => `路肩减速 -${45 * stack}% · 撞墙少掉 ${12 * stack}% 速度`,
    stats(stats, stack) {
      stats.offroadDrag *= Math.max(0, 1 - .45 * stack);
      stats.wallKeep += .12 * stack;
    },
  },
  {
    id: 'bandit', name: '公路强盗', tag: 'body', rarity: 'common', weight: 14, price: 9, maxStack: 2,
    desc: (stack) => `撞到对手时抢走他的道具（冷却 ${levels(stack, [3, 1.5])} 秒）`,
    hooks: {
      onHitRival(ctx) {
        if (ctx.payload.kind === 'bump' && ctx.cooldown('rob', levels(ctx.stack, [3, 1.5]))) {
          ctx.world.stealItem(ctx.payload.victim, ctx.racer);
        }
      },
    },
  },
  {
    id: 'hedgehog', name: '刺猬保险杠', tag: 'body', rarity: 'common', weight: 11, price: 9, maxStack: 2,
    desc: (stack) => `每过一个检查点获得 ${1 + stack} 秒护盾`,
    hooks: {
      onLap(ctx) {
        ctx.world.grantShield(ctx.racer, 1 + ctx.stack, 'hedgehog');
      },
    },
  },
  {
    id: 'goldEngine', name: '黄金引擎', tag: 'econ', rarity: 'rare', weight: 13, price: 14, maxStack: 2,
    desc: (stack) => `每持有 1 金币极速 +${(.14 * stack).toFixed(2)}%（最多 40 枚）`,
    stats(stats, stack, racer) {
      stats.maxSpeed += Math.min(racer.coins, 40) * .45 * stack;
    },
  },
  {
    id: 'turboMagnet', name: '涡轮磁铁', tag: 'econ', rarity: 'common', weight: 8, price: 6, maxStack: 3,
    desc: (stack) => `吸金范围 +${90 * stack}% · 每吃 8 枚金币小加速一次`,
    stats(stats, stack) {
      stats.coinRadius += .9 * stack;
    },
    hooks: {
      onCoin(ctx) {
        ctx.racer.counters.magnet = (ctx.racer.counters.magnet ?? 0) + 1;
        if (ctx.racer.counters.magnet % 8 === 0) ctx.world.grantBoost(ctx.racer, .6, 'magnet');
      },
    },
  },
  {
    id: 'vipCard', name: '贵宾卡', tag: 'econ', rarity: 'common', weight: 9, price: 7, maxStack: 2,
    desc: (stack) => `每个维修站免费刷新 ${stack} 次`,
    stats(stats, stack) {
      stats.freeRerolls += stack;
    },
  },
  {
    id: 'noBrakes', name: '拆掉刹车', tag: 'curse', rarity: 'curse', weight: 6, price: 6, maxStack: 1,
    desc: () => '极速 +22% · 加速 +25% · 漂移不再减速，撞墙更痛',
    stats(stats) {
      stats.maxSpeed *= 1.22;
      stats.accel *= 1.25;
      stats.wallKeep -= .14;
      stats.noBrake = true;
    },
  },
];

export const MOD_BY_ID = Object.fromEntries(MODS.map((mod) => [mod.id, mod]));
