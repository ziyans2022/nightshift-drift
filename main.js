import * as THREE from 'three';
import { createInput, createScene } from './kit.js';
import { buildKart } from './car.js';
import { THEMES, buildCity, disposeGroup, ovalMap } from './city.js';
import { buildProps, buildRain } from './props.js';
import { createRace, startRace, stepRace } from './race.js';
import { engineAudio } from './sound.js';
import { CONFIG, GrandPrixRun, ITEMS, RoguelikeEngine } from './rogue/index.js';
import { clamp, createTrack, damp } from './track.js';
import { finalHTML, itemIcon, practiceHTML, practiceReportHTML, reportHTML, routeHTML, shopHTML } from './ui.js';

const $ = (id) => document.getElementById(id);
const game = $('game');
const stage = $('stage');
const ui = Object.fromEntries([
  'hud', 'rank', 'coins', 'coin-box', 'hud-station', 'hud-goal', 'hud-variant', 'hud-time', 'progress', 'progress-fill',
  'turn', 'turn-name', 'turn-distance', 'notice', 'banner', 'countdown', 'telemetry', 'speed', 'drift-status', 'drift-label',
  'drift-fill', 'drive', 'key-hint', 'impact', 'item-btn', 'item-icon', 'item-next', 'title', 'route', 'practice', 'report',
  'shop', 'final', 'pause', 'route-sheet', 'practice-sheet', 'report-sheet', 'shop-sheet', 'final-sheet', 'title-record',
  'pause-btn', 'pause-retry-practice', 'tuning-wrap', 'tuning-btn', 'tuning-pop', 'opt-steering', 'opt-steering-val',
  'opt-audio', 'opt-touch', 'livery-bar', 'start', 'start-label',
].map((id) => [id, $(id)]));
const rankOf = ui.hud.querySelector('.rank-of');

const SETTINGS_KEY = 'nightshift_drift_settings_v1';
const RECORD_KEY = 'nightshift_drift_record_v1';

const PLAYER_LOOKS = [
  { name: '霓虹青', paint: '#16aad3', helmet: '#ff528e', accent: '#ffc53a' },
  { name: '樱花电音', paint: '#ff5da2', helmet: '#71fbe9', accent: '#ffe066' },
  { name: '暗夜紫光', paint: '#6c4dff', helmet: '#ff63b5', accent: '#71fbe9' },
  { name: '太阳金焰', paint: '#ff9a2e', helmet: '#2a1e5c', accent: '#fff176' },
  { name: '极光翡翠', paint: '#18c98e', helmet: '#ff6b7d', accent: '#ffe66d' },
];

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}

function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

const settings = loadJSON(SETTINGS_KEY, { steering: 1, audio: true, touchMode: 'auto', livery: 0 });
settings.steering = clamp(Number(settings.steering) || 1, .75, 1.25);
settings.audio = settings.audio !== false;
if (!['auto', 'on', 'off'].includes(settings.touchMode)) settings.touchMode = 'auto';
settings.livery = clamp(Math.floor(Number(settings.livery) || 0), 0, PLAYER_LOOKS.length - 1);

const input = createInput({
  left: { keys: ['ArrowLeft', 'KeyA'], gamepadButtons: [14], touch: false },
  right: { keys: ['ArrowRight', 'KeyD'], gamepadButtons: [15], touch: false },
  drift: { keys: ['Space', 'ShiftLeft', 'ShiftRight'], gamepadButtons: [1], touch: false },
  item: { keys: ['KeyE', 'KeyX', 'ArrowUp', 'KeyW'], gamepadButtons: [2], touch: false },
}, { touch: false, focusHint: false });

const sound = engineAudio();
const view = createScene({ container: stage, controls: 'none', lights: false, background: '#211632' });
const { scene, camera, renderer } = view;
renderer.toneMapping = THREE.NeutralToneMapping;
camera.near = .15;
camera.far = 320;
camera.fov = 65;
camera.updateProjectionMatrix();

const glowMap = ovalMap();
const keepAssets = new Set([glowMap]);
const props = buildProps(scene);
const rain = buildRain(scene);
const karts = new Map();
const stageState = { key: '', track: null, city: null, theme: null };

const engine = new RoguelikeEngine();
let run = new GrandPrixRun({ engine });
let mode = 'grandprix';
let practiceStation = 1;
let practiceVariant = 0;
let race = null;
let preview = null;
let screen = 'title';
let paused = false;
let pausedByTuning = false;
let tuningOpen = false;
let busy = false;
let userActivated = false;
let clock = 0;
let countdown = 0;
let lastDigit = 0;
let goFlash = 0;
let outcomeTimer = 0;
let bannerShown = false;
let reported = false;
let lastReport = null;
let notice = 0;
let coinShown = 0;
let coinSoundAt = 0;
let rivalDots = [];
let record = loadJSON(RECORD_KEY, { best: 0, titles: 0 });
record = { best: Number(record.best) || 0, titles: Number(record.titles) || 0 };
let cameraDistance = 0;
let chaseOffset = 0;
let cameraReady = false;
let carNdcX = 0;
const carWorld = new THREE.Vector3();
const carScreen = new THREE.Vector3();

const currentLook = () => PLAYER_LOOKS[settings.livery] ?? PLAYER_LOOKS[0];
const write = (node, text) => { if (node && node.textContent !== text) node.textContent = text; };
const buzz = (pattern) => {
  if (!userActivated) return;
  if (typeof navigator === 'undefined') return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try { navigator.vibrate?.(pattern); } catch {}
};

function renderLiveryBar() {
  const active = currentLook();
  ui['livery-bar'].innerHTML = `
    <span class="livery-label">涂装</span>
    ${PLAYER_LOOKS.map((look, index) => `
      <button type="button" class="swatch ${index === settings.livery ? 'active' : ''}" data-livery="${index}"
        style="background:${look.paint};--sw-accent:${look.helmet}" title="${look.name}" aria-label="涂装：${look.name}"></button>
    `).join('')}
    <span class="livery-name">${active.name}</span>`;
}

function applyLivery(index) {
  settings.livery = clamp(index, 0, PLAYER_LOOKS.length - 1);
  saveJSON(SETTINGS_KEY, settings);
  const playerKart = karts.get('player');
  playerKart?.setLook?.(currentLook());
  renderLiveryBar();
}

let lastInputTouch = matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
let lastInputKeyboard = false;

function syncTouchMode() {
  let showTouch = false;
  if (settings.touchMode === 'on') showTouch = true;
  else if (settings.touchMode === 'off') showTouch = false;
  else showTouch = lastInputTouch || matchMedia('(pointer: coarse)').matches || window.innerWidth <= 768;
  game.dataset.touch = String(showTouch);
  for (const btn of ui['opt-touch'].querySelectorAll('button')) {
    btn.classList.toggle('active', btn.dataset.touchMode === settings.touchMode);
  }
}

function syncSettingsUI() {
  ui['opt-steering'].value = String(settings.steering);
  write(ui['opt-steering-val'], settings.steering.toFixed(2));
  ui['opt-audio'].checked = settings.audio;
  syncTouchMode();
}

function setPaused(next, { showModal = true } = {}) {
  const canPause = screen === 'race' && race && !race.outcome;
  const target = Boolean(next && canPause);
  paused = target;
  if (!target) pausedByTuning = false;
  ui.pause.hidden = !(target && showModal);
  ui['pause-retry-practice'].hidden = mode !== 'practice';
  write(ui['pause-btn'], target ? '▶ 继续' : '⏸ 暂停');
  if (target) {
    releaseControls();
    input.clear();
  }
}

function setTuningOpen(open) {
  if (tuningOpen === open) return;
  tuningOpen = open;
  ui['tuning-pop'].hidden = !open;
  ui['tuning-btn'].setAttribute('aria-expanded', String(open));
  if (screen === 'race' && race && !race.outcome) {
    if (open) {
      if (!paused) {
        pausedByTuning = true;
        setPaused(true, { showModal: false });
      }
    } else if (pausedByTuning) {
      pausedByTuning = false;
      setPaused(false);
    }
  }
}

function kartFor(racer) {
  if (!karts.has(racer.id)) {
    const plate = racer.isPlayer ? 'YOU' : racer.name.split(' ')[0];
    karts.set(racer.id, buildKart(scene, glowMap, racer.isPlayer ? currentLook() : racer.look, { plate, particles: racer.isPlayer ? 30 : 14 }));
  }
  return karts.get(racer.id);
}

function stageKey(stationIndex, variant) {
  return `${stationIndex}:${variant.mirror ? 1 : 0}`;
}

function buildStage(stationIndex, variant) {
  const station = CONFIG.stations[stationIndex];
  const key = stageKey(stationIndex, variant);
  if (stageState.key !== key) {
    if (stageState.city) disposeGroup(stageState.city, keepAssets);
    const theme = THEMES[station.theme];
    const track = createTrack(station.track, { mirror: variant.mirror });
    const city = buildCity(track, theme, glowMap, 8707 + stationIndex * 101);
    scene.add(city);
    Object.assign(stageState, { key, track, city, theme });
  }
  setWeather(variant);
  return stageState.track;
}

function runWithBuildGuard(stationIndex, variant, action, button = null) {
  if (busy) return;
  const needsBuild = stageState.key !== stageKey(stationIndex, variant);
  if (!needsBuild) {
    action();
    return;
  }
  busy = true;
  const labelNode = button?.querySelector('#start-label') ?? button?.querySelector('span') ?? null;
  const prevText = labelNode?.textContent ?? null;
  if (button) button.disabled = true;
  if (labelNode && prevText) labelNode.textContent = '加载赛道中...';
  requestAnimationFrame(() => {
    try {
      action();
    } finally {
      if (button) button.disabled = false;
      if (labelNode && prevText) labelNode.textContent = prevText;
      busy = false;
    }
  });
}

function setWeather(variant) {
  const { theme } = stageState;
  if (!theme) return;
  const wet = variant?.id === 'rain';
  const fog = new THREE.Color(theme.fog);
  if (wet) fog.lerp(new THREE.Color('#4a5470'), .45);
  scene.fog = new THREE.FogExp2(fog, theme.fogDensity * (wet ? 1.4 : 1));
  scene.background = fog;
  renderer.toneMappingExposure = theme.exposure * (wet ? .9 : 1);
}

function showScreen(name) {
  setTuningOpen(false);
  paused = false;
  pausedByTuning = false;
  ui.pause.hidden = true;
  screen = name;
  game.dataset.screen = name;
  for (const key of ['title', 'route', 'practice', 'report', 'shop', 'final']) ui[key].hidden = key !== name;
  const racing = name === 'race';
  ui.hud.hidden = ui.telemetry.hidden = ui.drive.hidden = ui['key-hint'].hidden = ui['pause-btn'].hidden = !racing;
  write(ui['pause-btn'], '⏸ 暂停');
  if (!racing) {
    ui.turn.hidden = ui.notice.hidden = ui.banner.hidden = ui.countdown.hidden = true;
    releaseControls();
    input.clear();
  }
  if (ui[name]) ui[name].scrollTop = 0;
}

function makePreview(stationIndex = run.stationIndex, variant = run.routes[0]) {
  const station = CONFIG.stations[stationIndex];
  const track = buildStage(stationIndex, variant);
  const roster = mode === 'practice' ? buildPracticeRoster(station) : run.buildRoster();
  preview = createRace({ track, engine, player: run.player, roster, variant, station, seed: 3 });
  race = null;
  cameraReady = false;
  for (const kart of karts.values()) kart.clear();
}

function buildPracticeRoster(station) {
  const savedIdx = run.stationIndex;
  run.stationIndex = CONFIG.stations.indexOf(station);
  const roster = run.buildRoster();
  run.stationIndex = savedIdx;
  return roster;
}

function returnToTitle() {
  mode = 'grandprix';
  run = new GrandPrixRun({ engine });
  lastReport = null;
  makePreview(0, CONFIG.variants[0]);
  showScreen('title');
}

function newRun(button = null) {
  mode = 'grandprix';
  run = new GrandPrixRun({ engine });
  lastReport = null;
  runWithBuildGuard(run.stationIndex, run.routes[0], () => showRoute(), button);
}

function showRoute() {
  makePreview(run.stationIndex, run.routes[0]);
  ui['route-sheet'].innerHTML = routeHTML(run);
  showScreen('route');
}

function showPractice() {
  mode = 'practice';
  const variant = CONFIG.variants[practiceVariant] ?? CONFIG.variants[0];
  makePreview(practiceStation, variant);
  ui['practice-sheet'].innerHTML = practiceHTML(practiceStation, practiceVariant);
  showScreen('practice');
}

function renderShop() {
  ui['shop-sheet'].innerHTML = shopHTML(run);
}

function showShop() {
  renderShop();
  showScreen('shop');
}

function showFinal() {
  ui['final-sheet'].innerHTML = finalHTML(run, record);
  showScreen('final');
}

function prepareHud() {
  for (const node of ui.progress.querySelectorAll('.mark, .rival')) node.remove();
  for (const gate of race.track.gates) {
    const mark = document.createElement('b');
    mark.className = 'mark';
    mark.style.left = `${gate / race.track.finish * 100}%`;
    ui.progress.append(mark);
  }
  rivalDots = race.racers.filter((racer) => !racer.isPlayer).map((racer) => {
    const dot = document.createElement('i');
    dot.className = racer.ai?.boss ? 'rival boss' : 'rival';
    ui.progress.append(dot);
    return { racer, dot };
  });
  coinShown = race.player.coins;
}

function startRaceSession({ stationIndex, station, variant, roster, player }) {
  const track = buildStage(stationIndex, variant);
  race = createRace({ track, engine, player, roster, variant, station, seed: 1 + Math.floor(Math.random() * 1e6) });
  preview = null;
  countdown = 2.4;
  lastDigit = 3;
  goFlash = 0;
  outcomeTimer = 0;
  bannerShown = false;
  reported = false;
  notice = 0;
  cameraReady = false;
  for (const kart of karts.values()) kart.clear();
  prepareHud();
  showScreen('race');
  ui.countdown.hidden = false;
  ui.countdown.classList.remove('go');
  write(ui.countdown, '3');
  sound.signal([392]);
  updateHud();
}

function beginRace(index, button = null) {
  if (screen !== 'route') return;
  const variant = run.routes[index];
  if (!variant) return;
  runWithBuildGuard(run.stationIndex, variant, () => {
    const setup = run.chooseRoute(index);
    if (!setup) return;
    mode = 'grandprix';
    startRaceSession({ stationIndex: run.stationIndex, station: setup.station, variant: setup.variant, roster: setup.roster, player: run.player });
  }, button);
}

function beginPracticeRace(button = null) {
  const station = CONFIG.stations[practiceStation] ?? CONFIG.stations[0];
  const variant = CONFIG.variants[practiceVariant] ?? CONFIG.variants[0];
  runWithBuildGuard(practiceStation, variant, () => {
    mode = 'practice';
    const player = engine.createRacerState({ id: 'player', name: 'YOU', isPlayer: true, coins: 0 });
    const roster = buildPracticeRoster(station);
    startRaceSession({ stationIndex: practiceStation, station, variant, roster, player });
  }, button);
}

function launch() {
  if (race?.phase !== 'countdown') return;
  startRace(race);
  countdown = 0;
  goFlash = .7;
  ui.countdown.hidden = false;
  ui.countdown.classList.add('go');
  write(ui.countdown, 'GO!');
  sound.signal([784, 1175]);
}

function toast(text, time = 1.2, tone = '') {
  notice = time;
  ui.notice.hidden = false;
  ui.notice.className = tone;
  write(ui.notice, text);
}

function saveRecord() {
  record.best = Math.max(record.best, run.history.length);
  if (run.phase === 'won') record.titles++;
  saveJSON(RECORD_KEY, record);
  window.AuraSlice?.state?.set('record', record).catch(() => {});
  showRecord();
}

function showRecord() {
  write(ui['title-record'], record.titles ? `👑 冠军 ×${record.titles}` : record.best ? `最佳 ${record.best} 站` : '');
}

function finishFlow() {
  if (mode === 'practice') {
    ui['report-sheet'].innerHTML = practiceReportHTML(race, race.station, race.variant);
    showScreen('report');
    const ok = race.outcome.rank <= race.station.qualify;
    sound.signal(ok ? [523, 659, 784, 1046] : [330, 294, 330]);
    buzz(ok ? [30, 40, 30] : 40);
    return;
  }
  lastReport = run.finishRace(race.outcome);
  if (!lastReport) return;
  saveRecord();
  ui['report-sheet'].innerHTML = reportHTML(lastReport, race, run);
  showScreen('report');
  sound.signal(lastReport.qualified ? [523, 659, 784, 1046] : [330, 247, 196]);
  buzz(lastReport.qualified ? [30, 40, 30] : 60);
}

function nextFromReport() {
  if (screen !== 'report' || mode !== 'grandprix') return;
  if (run.phase === 'shop') showShop();
  else if (run.phase === 'route_select') showRoute();
  else showFinal();
}

const HIT_NAMES = { banana: '香蕉', shell: '龟壳', bump: '撞击' };
function handleEvents() {
  for (const event of race.uiEvents) {
    const mine = event.racer?.isPlayer;
    if (event.type === 'itemGet') sound.signal([880, 1046, 1318]);
    else if (event.type === 'hit') {
      if (event.victim?.isPlayer) {
        toast(`被${HIT_NAMES[event.kind] ?? ''}击中！`, 1, 'bad');
        sound.signal([220, 165]);
        buzz(70);
      } else if (mine) {
        toast(`命中 ${event.victim.name}！`, 1, 'good');
        sound.signal([659, 988]);
      }
    } else if (event.type === 'blocked' && event.racer?.isPlayer) toast('🛡️ 护盾挡下！', .9, 'good');
    else if (event.type === 'steal' && mine) toast(`落井下石 +${event.amount} 🪙`, 1, 'good');
    else if (event.type === 'rob' && mine) toast(`抢到 ${event.victim.name} 的道具！`, 1, 'good');
    else if (event.type === 'recast' && mine) toast(`双重施法！${itemIcon(event.item)}`, .9, 'boost');
    else if (event.type === 'shell' && mine && event.source === 'turret') toast('漂移炮台开火！', .8, 'boost');
    else if (event.type === 'banana' && mine && event.source === 'mines') toast('甩尾布雷！', .8, 'boost');
    else if (event.type === 'boost' && mine && event.source === 'magnet') toast('磁铁加速！', .8, 'boost');
    else if (event.type === 'shield' && mine && event.source === 'hedgehog') toast('刺猬护盾！', .8, 'good');
    else if (event.type === 'gate' && mine) {
      toast(`检查点 ${event.gate}/${race.track.gates.length}`, 1, 'good');
      sound.signal([523, 659, 1046]);
    } else if (event.type === 'wall' && !notice) toast('蹭墙', .55, 'bad');
    else if (event.type === 'coin' && mine && clock - coinSoundAt > .07) {
      coinSoundAt = clock;
      sound.signal([1318, 1760]);
    }
  }
  race.uiEvents.length = 0;
}

function raceFrame(delta) {
  if (race.phase === 'countdown') {
    countdown -= delta;
    if (countdown <= 0) launch();
    else {
      const digit = Math.ceil(countdown / .8);
      write(ui.countdown, String(digit));
      if (digit !== lastDigit) sound.signal([392]);
      lastDigit = digit;
    }
  } else if (goFlash > 0) {
    goFlash -= delta;
    if (goFlash <= 0) {
      ui.countdown.hidden = true;
      ui.countdown.classList.remove('go');
    }
  }
  const player = race.player;
  const priorBoosts = player.boosts;
  const priorCharge = player.charge;
  const control = {
    turn: Number(input.held('right')) - Number(input.held('left')),
    drift: input.held('drift'),
    use: input.pressed('item'),
    sensitivity: settings.steering,
  };
  stepRace(race, control, delta);
  if (priorCharge < .32 && player.charge >= .32) {
    sound.signal([660, 880]);
    buzz(18);
  } else if (priorCharge < .85 && player.charge >= .85) {
    sound.signal([880, 1175]);
    buzz(28);
  }
  if (player.boosts > priorBoosts) {
    toast('漂移加速！', .85, 'boost');
    sound.signal([494, 659]);
  }
  handleEvents();
  if (race.outcome && !reported) {
    if (!bannerShown) {
      bannerShown = true;
      outcomeTimer = 1.3;
      const { rank, finished } = race.outcome;
      const ok = rank <= race.qualify;
      ui.banner.hidden = false;
      ui.banner.className = ok ? '' : 'bad';
      write(ui.banner, finished ? `🏁 第 ${rank} 名${ok ? ' · 晋级' : ''}` : `淘汰 · ${race.qualify} 名对手已完赛`);
    }
    outcomeTimer -= delta;
    if (outcomeTimer <= 0) {
      reported = true;
      finishFlow();
      return;
    }
  }
  if (notice > 0) {
    notice = Math.max(0, notice - delta);
    if (notice === 0) ui.notice.hidden = true;
  }
  updateHud();
}

function updateHud() {
  const player = race.player;
  const { track } = race;
  write(ui.rank, String(player.rank));
  ui.rank.className = player.rank <= race.qualify ? 'good' : 'bad';
  write(rankOf, `/${race.racers.length}`);
  write(ui['hud-station'], `${mode === 'practice' ? '练习 · ' : ''}第${race.station.id}站 · ${race.station.name}`);
  write(ui['hud-goal'], race.station.boss ? '必须第1' : `晋级前${race.qualify}`);
  write(ui['hud-variant'], race.variant.elite ? `精英 · ${race.variant.name}` : race.variant.name);
  write(ui['hud-time'], `${race.time.toFixed(1)}s`);
  write(ui.coins, String(player.coins));
  if (player.coins !== coinShown) {
    coinShown = player.coins;
    ui['coin-box'].classList.remove('pop');
    void ui['coin-box'].offsetWidth;
    ui['coin-box'].classList.add('pop');
  }
  ui['progress-fill'].style.transform = `scaleX(${clamp(player.distance / track.finish, 0, 1)})`;
  for (const { racer, dot } of rivalDots) dot.style.left = `${clamp(racer.distance / track.finish, 0, 1) * 100}%`;
  write(ui.speed, String(Math.round(player.speed * 3.6)).padStart(3, '0'));

  const boosting = player.boost > 0;
  const max = !boosting && player.charge >= .85;
  const ready = !boosting && !max && player.charge >= .32;
  const straightWarn = !boosting && !ready && !max && player.driftHeld && !player.carving && race.phase === 'running';
  const status = ui['drift-status'].classList;
  status.toggle('active', player.carving && !ready && !max && !boosting);
  status.toggle('warn', straightWarn);
  status.toggle('ready', ready);
  status.toggle('max', max);
  status.toggle('boost', boosting);
  write(
    ui['drift-label'],
    boosting ? '加速中！' : max ? '超级加速！松手' : ready ? '松手加速！' : player.carving ? '弯道蓄力中' : straightWarn ? '弯道内才蓄力' : '漂移充能',
  );
  ui['drift-fill'].style.transform = `scaleX(${clamp(boosting ? player.boost / 1.7 : player.charge, 0, 1)})`;

  const rolling = player.itemRoll > 0 && player.items.length;
  const icons = Object.values(ITEMS).map((item) => item.icon);
  write(ui['item-icon'], rolling ? icons[Math.floor(clock * 14) % icons.length] : player.items.length ? itemIcon(player.items[0]) : '?');
  write(ui['item-next'], player.items[1] ? itemIcon(player.items[1]) : '');
  ui['item-btn'].classList.toggle('empty', !player.items.length);
  ui['item-btn'].classList.toggle('rolling', Boolean(rolling));
  const shielded = player.shield > 0;
  ui['item-btn'].classList.toggle('shielded', shielded);
  if (shielded) {
    const ratio = clamp(player.shield / 3, 0, 1);
    ui['item-btn'].style.setProperty('--shield-offset', (226.2 * (1 - ratio)).toFixed(1));
  }

  const corner = track.corners.find(([, end, angle]) => Math.abs(angle) >= .4 && end - 7 > player.distance);
  ui.turn.hidden = race.phase === 'countdown' || !corner || corner[0] - player.distance > 107;
  if (!ui.turn.hidden) {
    const [start, , angle] = corner;
    const now = start - player.distance <= 14;
    ui.turn.dataset.dir = angle > 0 ? 'right' : 'left';
    ui.turn.classList.toggle('now', now);
    write(ui['turn-name'], angle > 0 ? '右弯' : '左弯');
    write(ui['turn-distance'], now ? '按住漂移！' : `${Math.ceil((start - player.distance) / 5) * 5} 米`);
  }
}

function chase(delta) {
  const shown = race ?? preview;
  if (!shown) return;
  const { player, track } = shown;
  const aspect = stage.clientWidth / Math.max(1, stage.clientHeight);
  const portrait = aspect < .88;
  const intro = screen !== 'race';
  const desiredOffset = intro ? player.lane + (portrait ? -.4 : -2.6) + Math.sin(clock * .3) * .9 : player.lane * (portrait ? .94 : .92);
  const followDistance = intro ? 9 : portrait ? 10.3 + player.speed * .011 : 8.7 + player.speed * .009;
  const desiredDistance = player.distance - followDistance;
  chaseOffset = cameraReady ? damp(chaseOffset, desiredOffset, 13, delta) : desiredOffset;
  cameraDistance = cameraReady ? damp(cameraDistance, desiredDistance, 36, delta) : desiredDistance;
  cameraReady = true;
  const eye = track.sample(cameraDistance, chaseOffset);
  const carSpot = track.sample(player.distance, player.lane);
  carWorld.set(carSpot.x, .95, carSpot.z);
  const aim = track.sample(player.distance + (intro ? 16 : 13), intro ? desiredOffset + (portrait ? .4 : 1.2) : chaseOffset * .9);
  const fov = (portrait ? 70 : 56) + (player.boost > 0 && !intro ? 3 : 0);
  const easedFov = damp(camera.fov, fov, 8, delta);
  if (Math.abs(easedFov - camera.fov) > .012) {
    camera.fov = easedFov;
    camera.updateProjectionMatrix();
  }
  camera.position.set(eye.x, intro ? 3.7 : portrait ? 4.45 : 4.12, eye.z);
  camera.lookAt(aim.x, intro ? 1.5 : 1.02, aim.z);
  camera.updateMatrixWorld();
  carScreen.copy(carWorld).project(camera);
  const margin = portrait ? .3 : .46;
  if (!intro && Math.abs(carScreen.x) > margin) {
    const pull = clamp((Math.abs(carScreen.x) - margin) / .55, 0, .82);
    camera.lookAt(aim.x + (carSpot.x - aim.x) * pull, 1.02, aim.z + (carSpot.z - aim.z) * pull);
    camera.updateMatrixWorld();
    carScreen.copy(carWorld).project(camera);
  }
  carNdcX = carScreen.x;
}

const heldPointers = new Map();
const driveButtons = [...ui.drive.querySelectorAll('button')];
const activeTouchActions = new Set();
const pendingTapActions = new Set();

function syncDriveButtons() {
  const next = new Set();
  for (const held of heldPointers.values()) {
    next.add(held.action);
    if (held.gesture) next.add('drift');
  }
  for (const action of activeTouchActions) if (!next.has(action) && !pendingTapActions.has(action)) input.simulate(action, 0, 1);
  activeTouchActions.clear();
  for (const action of next) {
    activeTouchActions.add(action);
    input.simulate(action, 1, 90);
  }
  for (const button of driveButtons) {
    if (next.has(button.dataset.action)) button.dataset.down = '';
    else delete button.dataset.down;
  }
}

function releasePointer(pointerId) {
  if (heldPointers.delete(pointerId)) syncDriveButtons();
}

function releaseControls() {
  heldPointers.clear();
  pendingTapActions.clear();
  syncDriveButtons();
}

for (const button of driveButtons) {
  const action = button.dataset.action;
  button.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (paused) return;
    event.preventDefault();
    userActivated = true;
    sound.unlock();
    pendingTapActions.add(action);
    heldPointers.set(event.pointerId, { action, startY: event.clientY, gesture: false });
    try { button.setPointerCapture(event.pointerId); } catch {}
    syncDriveButtons();
  });
  button.addEventListener('pointermove', (event) => {
    const held = heldPointers.get(event.pointerId);
    if (!held || (held.action !== 'left' && held.action !== 'right') || event.pointerType !== 'touch') return;
    const gesture = held.startY - event.clientY > 23;
    if (gesture !== held.gesture) {
      held.gesture = gesture;
      syncDriveButtons();
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, (event) => releasePointer(event.pointerId));
}

window.addEventListener('pointerup', (event) => releasePointer(event.pointerId));
window.addEventListener('pointercancel', (event) => releasePointer(event.pointerId));
window.addEventListener('blur', () => {
  releaseControls();
  input.clear();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    releaseControls();
    input.clear();
    if (screen === 'race' && race && !race.outcome && !paused) setPaused(true, { showModal: true });
  }
});
window.addEventListener('resize', syncTouchMode);

window.addEventListener('pointerdown', (event) => {
  userActivated = true;
  if (event.pointerType === 'touch') {
    lastInputTouch = true;
    lastInputKeyboard = false;
    syncTouchMode();
  }
  sound.unlock();
  if (tuningOpen && !ui['tuning-wrap'].contains(event.target)) {
    setTuningOpen(false);
  }
}, { capture: true });

for (const type of ['contextmenu', 'selectstart', 'dragstart']) game.addEventListener(type, (event) => event.preventDefault());
for (const target of [stage, ui.drive]) {
  target.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
  target.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });
}

ui['pause-btn'].addEventListener('click', () => {
  userActivated = true;
  sound.unlock();
  setTuningOpen(false);
  if (screen === 'race' && race && !race.outcome) setPaused(!paused, { showModal: true });
});

ui['tuning-btn'].addEventListener('click', () => {
  userActivated = true;
  sound.unlock();
  setTuningOpen(!tuningOpen);
});

ui['opt-steering'].addEventListener('input', () => {
  settings.steering = clamp(Number(ui['opt-steering'].value) || 1, .75, 1.25);
  write(ui['opt-steering-val'], settings.steering.toFixed(2));
  saveJSON(SETTINGS_KEY, settings);
});

ui['opt-audio'].addEventListener('change', () => {
  settings.audio = ui['opt-audio'].checked;
  saveJSON(SETTINGS_KEY, settings);
});

ui['opt-touch'].addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-touch-mode]');
  if (!btn) return;
  settings.touchMode = btn.dataset.touchMode;
  saveJSON(SETTINGS_KEY, settings);
  syncTouchMode();
});

game.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || ui.drive.contains(button) || ui['tuning-wrap'].contains(button) || button === ui['pause-btn']) return;
  userActivated = true;
  sound.unlock();
  if (button.dataset.livery !== undefined) return applyLivery(Number(button.dataset.livery));
  if (button.id === 'start') return newRun(button);
  if (button.id === 'open-practice') return showPractice();
  if (button.dataset.route !== undefined) return beginRace(Number(button.dataset.route), button);
  if (button.dataset.pstation !== undefined) {
    practiceStation = Number(button.dataset.pstation);
    return showPractice();
  }
  if (button.dataset.pvariant !== undefined) {
    practiceVariant = Number(button.dataset.pvariant);
    return showPractice();
  }
  if (button.dataset.buy !== undefined) {
    if (run.buy(Number(button.dataset.buy))) {
      sound.signal([523, 784, 1046]);
      buzz(15);
    }
    return renderShop();
  }
  const act = button.dataset.act;
  if (act === 'resume') setPaused(false);
  else if (act === 'quit-title') returnToTitle();
  else if (act === 'practice-go' || act === 'practice-restart') beginPracticeRace(button);
  else if (act === 'practice-pick') showPractice();
  else if (act === 'next') nextFromReport();
  else if (act === 'reroll' && screen === 'shop') {
    if (run.reroll()) sound.signal([660, 880]);
    renderShop();
  } else if (act === 'leave' && screen === 'shop' && run.leaveShop()) {
    runWithBuildGuard(run.stationIndex, run.routes[0], () => showRoute(), button);
  } else if (act === 'restart' && screen === 'final') newRun(button);
});

window.addEventListener('keydown', (event) => {
  userActivated = true;
  lastInputKeyboard = true;
  lastInputTouch = false;
  syncTouchMode();
  sound.unlock();
  if (event.repeat) return;

  if (event.code === 'Escape') {
    if (tuningOpen) {
      event.preventDefault();
      setTuningOpen(false);
      return;
    }
    if (screen === 'race' && race && !race.outcome) {
      event.preventDefault();
      setPaused(!paused, { showModal: true });
      return;
    }
    if (screen === 'practice') {
      event.preventDefault();
      returnToTitle();
      return;
    }
  }
  if (event.code === 'KeyP' && screen === 'race' && race && !race.outcome) {
    event.preventDefault();
    setTuningOpen(false);
    setPaused(!paused, { showModal: true });
    return;
  }

  if (screen === 'race') return;
  const sheet = ui[screen];
  if (!sheet) return;
  if ((event.code === 'Enter' || event.code === 'NumpadEnter') && document.activeElement?.tagName !== 'BUTTON') {
    const primary = sheet.querySelector('[data-route]') ?? sheet.querySelector('.primary:not(:disabled)');
    if (primary) {
      event.preventDefault();
      primary.click();
    }
  } else if (/^Digit[1-3]$/.test(event.code)) {
    const index = Number(event.code.slice(5)) - 1;
    sheet.querySelector(`[data-route="${index}"], [data-buy="${index}"]:not(:disabled)`)?.click();
  } else if (event.code === 'KeyR' && screen === 'shop') sheet.querySelector('[data-act="reroll"]:not(:disabled)')?.click();
});

const api = window.AuraSlice;
api?.state?.get('record').then(({ value }) => {
  if (value && typeof value === 'object') {
    record = {
      best: Math.max(record.best, Number(value.best) || 0),
      titles: Math.max(record.titles, Number(value.titles) || 0),
    };
    saveJSON(RECORD_KEY, record);
    showRecord();
  }
}).catch(() => {});
api?.expose('game', () => {
  const shown = race ?? preview;
  const player = shown?.player ?? run.player;
  return {
    screen, mode, paused, runPhase: run.phase, station: run.stationIndex + 1, lives: run.lives, coins: run.player.coins, mods: { ...run.player.mods },
    stats: { ...run.player.stats }, routes: run.routes.map((variant) => variant.id), offers: run.offers.map((offer) => ({ ...offer })), rerollCost: run.rerollCost(),
    racePhase: race?.phase ?? null, raceTime: race?.time ?? 0, rank: player.rank, items: [...player.items], itemRoll: player.itemRoll,
    distance: player.distance, lane: player.lane, speed: player.speed, charge: player.charge, sliding: player.sliding, carving: player.carving, boost: player.boost,
    boosts: player.boosts, steer: player.steer, outcome: race?.outcome ?? null, report: lastReport && { rank: lastReport.rank, qualified: lastReport.qualified, next: lastReport.next },
    rivals: race ? race.racers.filter((racer) => !racer.isPlayer).map((racer) => ({ id: racer.id, distance: racer.distance, lane: racer.lane, spin: racer.spin, finished: racer.finished })) : [],
    notice: ui.notice.hidden ? '' : ui.notice.textContent, itemIcon: ui['item-icon'].textContent, carNdcX,
  };
});
api?.expose('steerRight', () => {
  const rect = ui.drive.querySelector('[data-action="right"]').getBoundingClientRect();
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
});
api?.exposeAction('stage', (kind) => {
  if (screen !== 'race' || !race) return false;
  launch();
  goFlash = .01;
  const { player, racers, track } = race;
  const rivals = racers.filter((racer) => !racer.isPlayer);
  race.shells.length = 0;
  race.bananas.length = 0;
  const place = (racer, distance, lane, speed) => Object.assign(racer, { distance, lane, speed, lateral: 0, spin: 0, shield: 0, boost: 0, charge: 0 });
  if (kind === 'finish2' || kind === 'eliminate') {
    const done = kind === 'finish2' ? 1 : race.qualify;
    rivals.forEach((racer, index) => {
      if (index < done) {
        place(racer, track.finish + 4 + index * 3, -3 + index * 1.5, 20);
        racer.finished = true;
        racer.finishTime = race.time + index * .1;
        race.finishOrder.push(racer);
      } else place(racer, track.finish - 90 - index * 6, -3 + index, 40);
    });
    place(player, kind === 'finish2' ? track.finish - 12 : 400, 0, 52);
  } else if (kind === 'shell') {
    rivals.forEach((racer, index) => place(racer, index ? 120 + index * 4 : 330, index ? -4 + index * 1.6 : 0, index ? 30 : 36));
    place(player, 305, 0, 48);
    player.items = ['shell'];
    player.itemRoll = 0;
  } else if (kind === 'drift') {
    const [start] = track.corners[0];
    rivals.forEach((racer, index) => place(racer, 20 + index * 4, -4 + index * 1.8, 20));
    place(player, start + 12, 0, 46);
  } else return false;
  cameraReady = false;
  return true;
});
api?.exposeAction('coins', (amount) => {
  engine.changeCoins(run.player, Number(amount) || 0);
  if (screen === 'shop') renderShop();
  return run.player.coins;
});

renderLiveryBar();
syncSettingsUI();
showRecord();
makePreview();
showScreen('title');

view.onFrame((dt) => {
  const delta = clamp(dt, 0, .1);
  const frozen = screen === 'race' && paused;
  if (!frozen) clock += delta;
  for (const action of activeTouchActions) input.simulate(action, 1, 90);
  for (const action of pendingTapActions) input.simulate(action, 1, 60);
  input.update();
  if (pendingTapActions.size) {
    for (const action of pendingTapActions) if (!activeTouchActions.has(action)) input.simulate(action, 0, 1);
    pendingTapActions.clear();
  }
  if (screen === 'race' && race && !frozen) raceFrame(delta);
  const shown = race ?? preview;
  if (shown) {
    const ids = new Set(shown.racers.map((racer) => racer.id));
    for (const [id, kart] of karts) kart.setVisible(ids.has(id));
    const moving = screen === 'race' && shown.phase !== 'countdown' && !frozen;
    const animDelta = frozen ? 0 : delta;
    for (const racer of shown.racers) kartFor(racer).update(racer, shown.track, animDelta, moving, clock);
    props.update(shown, clock);
  }
  if (!frozen) chase(delta);
  rain.update(camera, frozen ? 0 : delta, Boolean(race && race.variant.id === 'rain' && (screen === 'race' || screen === 'report')));
  ui.impact.style.opacity = String(screen === 'race' && !frozen ? (race?.player.impact ?? 0) * .75 : 0);
  const phase = screen === 'race' ? (frozen ? 'paused' : race.phase === 'countdown' ? 'countdown' : 'running') : 'menu';
  sound.update(shown?.player ?? run.player, phase, settings.audio);
});
