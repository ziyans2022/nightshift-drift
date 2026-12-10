export const ITEMS = {
  mushroom: { id: 'mushroom', name: '蘑菇', icon: '🍄', weight: 30, desc: '爆发加速' },
  banana: { id: 'banana', name: '香蕉', icon: '🍌', weight: 25, desc: '车尾陷阱' },
  shell: { id: 'shell', name: '龟壳', icon: '🐢', weight: 30, desc: '向前击飞' },
  shield: { id: 'shield', name: '护盾', icon: '🛡️', weight: 15, desc: '短暂无敌' },
};

export const HOOKS = ['onRaceStart', 'onDriftTick', 'onDriftBoost', 'onItemUse', 'onHitRival', 'onDamaged', 'onLap', 'onCoin'];

export const STATIONS = [
  {
    id: 1, name: '阳光海湾', theme: 'bay', qualify: 4, reward: 12,
    ai: { skill: [.89, .95], drift: .3, items: .45 },
    track: {
      finish: 1800,
      corners: [[90, 190, .70], [260, 370, -1.05], [450, 540, .85], [600, 720, -.90], [800, 905, 1.10], [980, 1090, -.80], [1160, 1260, .75], [1330, 1450, -1.15], [1520, 1620, .95], [1680, 1750, -.45]],
    },
  },
  {
    id: 2, name: '霓虹高架', theme: 'neon', qualify: 3, reward: 16,
    ai: { skill: [.92, .98], drift: .5, items: .65 },
    track: {
      finish: 1850,
      corners: [[80, 175, .84], [230, 355, -1.30], [410, 515, 1.12], [565, 660, -.81], [720, 800, -.65], [850, 965, 1.20], [1015, 1100, -.72], [1150, 1250, 1.05], [1300, 1430, -1.25], [1480, 1570, .90], [1630, 1690, -.30]],
    },
  },
  {
    id: 3, name: '暮色山道', theme: 'dusk', qualify: 2, reward: 20,
    ai: { skill: [.91, .975], drift: .65, items: .8 },
    track: {
      finish: 1900,
      corners: [[70, 170, 1.0], [220, 355, -1.45], [405, 520, 1.20], [570, 675, -1.10], [725, 815, .95], [865, 990, -1.30], [1040, 1170, 1.40], [1220, 1335, -1.20], [1385, 1475, .90], [1525, 1635, -1.15], [1685, 1785, 1.05], [1830, 1880, -.30]],
    },
  },
  {
    id: 4, name: '决赛 · 夜王', theme: 'boss', qualify: 1, reward: 30, boss: true,
    ai: { skill: [.9, .955], drift: .7, items: .85 },
    track: {
      finish: 1950,
      corners: [[80, 170, -.95], [230, 355, 1.30], [405, 510, -1.10], [560, 680, 1.25], [735, 820, -.85], [870, 960, -.60], [1010, 1140, 1.35], [1190, 1305, -1.20], [1355, 1450, 1.00], [1500, 1620, -1.25], [1670, 1760, .80], [1810, 1860, .25]],
    },
  },
];

export const VARIANTS = [
  { id: 'clear', name: '晴朗常规赛', elite: false, bonus: 0, desc: '标准赛道，无加成', grip: 1, coinMult: 1, bananas: 0, mirror: false },
  { id: 'rain', name: '暴雨湿滑', elite: true, bonus: 8, desc: '全员抓地 -22%', grip: .78, coinMult: 1, bananas: 0, mirror: false },
  { id: 'bananaHell', name: '香蕉地狱', elite: true, bonus: 6, desc: '赛道散落 24 根香蕉 · 金币 ×2', grip: 1, coinMult: 2, bananas: 24, mirror: false },
  { id: 'mirror', name: '镜像逆行', elite: true, bonus: 10, desc: '弯道全部反向 · 金币 ×1.5', grip: 1, coinMult: 1.5, bananas: 0, mirror: true },
];

export const RIVALS = [
  { id: 'mocha', name: 'MOCHA', look: { paint: '#e8473f', helmet: '#ffffff', accent: '#ffd34d' } },
  { id: 'ziggy', name: 'ZIGGY', look: { paint: '#3fbf5a', helmet: '#fff2a8', accent: '#ffffff' } },
  { id: 'luna', name: 'LUNA', look: { paint: '#9a6bff', helmet: '#ffb8e1', accent: '#ffe27a' } },
  { id: 'bolt', name: 'BOLT', look: { paint: '#ff9a2e', helmet: '#3d7dff', accent: '#ffffff' } },
  { id: 'pip', name: 'PIP', look: { paint: '#ff6fb5', helmet: '#7ff3e6', accent: '#ffe27a' } },
];

export const BOSS = {
  id: 'nox', name: 'NOX 夜王', look: { paint: '#24182f', helmet: '#e0263f', accent: '#ffcc3d', boss: true },
  skill: .965, coins: 20, mods: ['turret', 'hotTires', 'miniTurbo', 'goldEngine'],
};

export const CONFIG = {
  lives: 2,
  startCoins: 0,
  consolation: 5,
  maxHookDepth: 4,
  base: {
    maxSpeed: 320, accel: 240, grip: 1.0, offroadDrag: .45, driftCharge: 1.0, boostPower: 1.32,
    itemSlots: 1, wallKeep: .68, coinRadius: 0, rareItemBias: 0, extraItemChance: 0, freeRerolls: 0, noBrake: false,
  },
  shop: { offers: 3, rareBase: .25, rarePerStation: .10, rerollBase: 4, rerollStep: 2 },
  stations: STATIONS,
  variants: VARIANTS,
  items: ITEMS,
};
