# Nightshift Drift 线上源码诊断

来源：2026-12-10 从 TryAura 部署站直接拉取（`fireflysatinnightshi818f.play.tryaura.dev/src/*.js`），
共 14 个文件、2723 行，未压缩，可读。早上浏览器那条路进不去是因为它没有 DevTools/Network 面板，
但 curl 直接抓 inner 域名 + `/src/main.js` 就能拿到全部模块。

文件地图：
- `main.js`（643 行）— 入口、界面切换、输入、HUD、开始流程
- `race.js`（403 行）— 比赛物理、漂移蓄力、道具、名次结算
- `city.js`（465 行）— 赛道城市 3D 场景
- `car.js` / `props.js` / `track.js` / `sound.js` — 车、道具、赛道、音效
- `ui.js`（129 行）— 路线选择、结算、商店、终局界面
- `rogue/` — 大奖赛框架：config（数值/赛道）、engine（属性重算/事件钩子）、mods（16 改装件）、run（选路线/比赛/商店/Boss 主线）
- `index.html` — 部署页原样（含 importmap：three 0.186.1、aura-kit）

## 结论 1：结算里的「53m」不是 bug，是没完赛的剩余距离

`ui.js` 的 `reportHTML` 里，结算行是这样写的：

```js
racer.finished ? `${racer.finishTime.toFixed(1)}s` : `${Math.floor(Math.max(0, race.track.finish - racer.distance))}m`
```

完赛的显示秒数，没完赛的显示「离终点还剩多少米」。而 `race.js` 的 `stepRace` 里，
比赛在第 4 名（晋级线）冲线那一刻就结束：

```js
else if (race.finishOrder.length >= race.qualify) race.outcome = { rank: player.rank, finished: false, ... }
```

所以你第 6 名那局：前 4 名冲线时比赛直接结束，你离终点还差 53 米，结算就写了 53m。
逻辑没错，只是界面没标出来，看着像单位对不上。建议改成「距终点 53m」或「未完赛 · 差 53m」，
一眼就明白。

## 结论 2：开始按钮要点 3 次，大概率是第一次点击在同步建城

按钮本身没有防抖、没有 disabled、没有守卫：`main.js` 的点击委托就是
`button.id === 'start'` → `newRun()`，CSS 里 `.launch` 也是 `pointer-events: auto`，
没有任何东西盖住它。

但 `newRun()` → `showRoute()` → `makePreview()` → `buildStage()` → `buildCity()`，
第一次点击要在主线程上同步建完整座 3D 城（`city.js` 里有 9400 次循环的贴图生成、
rows×cols 的建筑网格、InstancedMesh），建完才切到路线选择界面。期间页面是冻住的，
看起来就像「点了没反应」，云浏览器那边就多点了两次。

这不是按钮坏了，是首屏没有加载反馈。建议：点开始先显示「加载中」再建城，
或者把第 1 站的城提前到标题画面加载时建好（`buildStage` 已按站缓存，建一次就行）。

## 结论 3：长按漂移蓄力已验证——只在弯道里攒，直道按住没用

`race.js` 的 `physics` 里，蓄力只在 `carving` 时涨：

```js
const sliding = driftHeld && racer.speed > 18 && Math.abs(racer.steer) > .24;
const carving = sliding && Math.abs(bend) > .003 && Math.sign(racer.steer) === Math.sign(bend);
if (carving) racer.charge = Math.min(1, racer.charge + dt * 1.44 * stats.driftCharge);
```

条件是：按住漂移 + 时速 > 18 + 转向幅度够 + 在弯道里 + 转向方向和弯道方向一致。
松开漂移或出弯时，蓄力 ≥ 0.32 才给加速（`boost = .65 + 1.05 * charge`），不到 0.32 白攒。
直道上长按漂移只会减速（巡航 ×0.66），蓄力条是涨不起来的。HUD 上的漂移蓄力条就是 `racer.charge`。
所以早上没验证到不是操作问题，是这条只在弯道生效——进弯前按住、顺着弯的方向打方向，蓄满再松。
