import { BOSS, CONFIG, ITEMS, MOD_BY_ID, TAGS } from './rogue/index.js';

const RARITY = { common: '普通', rare: '稀有', curse: '诅咒' };

export const hearts = (lives) => '❤️'.repeat(lives) + '🖤'.repeat(Math.max(0, CONFIG.lives - lives));
export const itemIcon = (item) => ITEMS[item]?.icon ?? '?';

function stationDots(run) {
  return `<div class="stations">${CONFIG.stations.map((_, index) => `<span class="${index < run.stationIndex ? 'done' : index === run.stationIndex ? 'now' : ''}"></span>`).join('')}</div>`;
}

function status(run, extra = '') {
  const mods = Object.values(run.player.mods).reduce((sum, stack) => sum + stack, 0);
  return `<div class="status"><span class="pill lives">${hearts(run.lives)}</span><span class="pill">🪙 ${run.player.coins}</span><span class="pill">🔧 改装 ${mods}</span>${extra}</div>`;
}

export function modChips(racer) {
  const ids = Object.keys(racer.mods);
  if (!ids.length) return '<div class="chips"><span class="chip empty">还没有改装件</span></div>';
  return `<div class="chips">${ids.map((id) => {
    const mod = MOD_BY_ID[id];
    return `<span class="chip ${mod.rarity}">${TAGS[mod.tag].icon} ${mod.name}${racer.mods[id] > 1 ? ` ×${racer.mods[id]}` : ''}</span>`;
  }).join('')}</div>`;
}

export function routeHTML(run) {
  const { station } = run;
  const retry = run.retries > 0;
  const cards = run.routes.map((variant, index) => `
    <button type="button" class="route-card ${variant.elite ? 'elite' : ''}" data-route="${index}">
      <span class="route-tag">${variant.elite ? '精英' : '常规'}</span>
      <b>${variant.elite ? '【精英】' : ''}${variant.name}</b>
      <p>${variant.desc}</p>
      <span class="reward">奖励 🪙${station.reward}${variant.bonus ? ` +${variant.bonus}` : ''}${variant.elite ? ' · 商店保底稀有' : ''}</span>
    </button>`).join('');
  const boss = station.boss
    ? `<div class="boss-warn">👑 <b>${BOSS.name}</b> 带着预设改装：${BOSS.mods.map((id) => MOD_BY_ID[id].name).join(' · ')}。只有第 1 名才能夺冠。</div>`
    : '';
  return `
    <div class="kicker"><i></i>GRAND PRIX · 第 ${station.id}/${CONFIG.stations.length} 站${retry ? ' · 重试' : ''}</div>
    <h2>${station.name}</h2>
    <p class="goal">晋级条件：<b>${station.boss ? '第 1 名' : `前 ${station.qualify} 名`}</b> · 基础奖励 <b>🪙${station.reward}</b></p>
    ${status(run)}
    ${stationDots(run)}
    ${boss}
    <div class="section-title">选择路线</div>
    <div class="routes">${cards}</div>
    <div class="section-title">当前改装</div>
    ${modChips(run.player)}`;
}

export function reportHTML(report, race, run) {
  const { station, variant, rank, qualified } = report;
  const title = qualified ? (station.boss ? '👑 夺冠！' : `第 ${rank} 名 · 晋级！`) : `第 ${rank} 名 · 未晋级`;
  const req = station.qualify === 1 ? '需要第 1 名' : `需要前 ${station.qualify} 名`;
  const rows = race.order.map((racer, index) => `
    <li class="${racer.isPlayer ? 'you' : ''} ${index + 1 === race.qualify ? 'cut' : ''}">
      <span class="pos">${index + 1}</span><span>${racer.isPlayer ? '你' : racer.name}</span>
      <span class="time">${racer.finished ? `${racer.finishTime.toFixed(1)}s` : `距终点 ${Math.floor(Math.max(0, race.track.finish - racer.distance))}m`}</span>
    </li>`).join('');
  const ledger = [
    [`赛道金币${variant.coinMult > 1 ? ` ×${variant.coinMult}` : ''}`, race.player.raceCoins, 'plus'],
    qualified && ['基础奖励', station.reward, 'plus'],
    qualified && variant.bonus && ['精英加成', variant.bonus, 'plus'],
    report.consolation && ['安慰金', report.consolation, 'plus'],
    !qualified && ['生命', -1, 'minus'],
  ].filter(Boolean).map(([label, value, tone]) => `<li><span>${label}</span><span class="${value < 0 ? 'minus' : tone}">${value > 0 ? '+' : ''}${value}${label === '生命' ? ' ❤️' : ' 🪙'}</span></li>`).join('');
  const next = {
    shop: '进入维修站',
    route_select: '重试本站',
    won: '查看冠军成绩',
    lost: '查看结算',
  }[report.next];
  return `
    <div class="kicker"><i></i>第 ${station.id} 站 · ${station.name} · ${variant.name}</div>
    <h2 class="${qualified ? 'ok' : 'bad'}">${title}</h2>
    <p>${qualified ? `${req}，你拿到了第 ${rank} 名。` : `${req}。${report.next === 'lost' ? '生命耗尽，大奖赛结束。' : '扣 1 条命，拿安慰金再来一次。'}`}</p>
    <ol class="standings">${rows}</ol>
    <ul class="ledger">${ledger}<li><span>钱包</span><span>🪙 ${run.player.coins} · ${hearts(run.lives)}</span></li></ul>
    <button type="button" class="primary" data-act="next"><span>${next}</span><span class="button-arrow" aria-hidden="true">➜</span></button>`;
}

export function practiceHTML(stationIndex, variantIndex) {
  const stationCards = CONFIG.stations.map((station, index) => `
    <button type="button" class="practice-card ${index === stationIndex ? 'active' : ''}" data-pstation="${index}">
      <b>第 ${station.id} 站 · ${station.name}</b>
      <small>${station.boss ? '👑 夜王决赛赛道' : `前 ${station.qualify} 名标准 · ${station.track.finish}m`}</small>
    </button>`).join('');
  const variantPills = CONFIG.variants.map((variant, index) => `
    <button type="button" class="variant-pill ${index === variantIndex ? 'active' : ''}" data-pvariant="${index}">
      ${variant.elite ? '⚡ ' : ''}${variant.name}
    </button>`).join('');
  const chosenVariant = CONFIG.variants[variantIndex] ?? CONFIG.variants[0];
  return `
    <div class="kicker"><i></i> FREE PRACTICE · 自由赛道练习</div>
    <h2>选择练习赛道</h2>
    <p>任意体验 4 大主题赛道与精英词条，不扣生命、不影响大奖赛纪录。</p>
    <div class="section-title">赛道主题</div>
    <div class="practice-stations">${stationCards}</div>
    <div class="section-title">天气 / 规则</div>
    <div class="variant-pills">${variantPills}</div>
    <p style="margin-top:8px;font-size:12px;color:var(--muted)">${chosenVariant.desc}</p>
    <div class="pause-actions">
      <button type="button" class="primary" data-act="practice-go"><span>开始练习</span><span class="button-arrow" aria-hidden="true">➜</span></button>
      <button type="button" class="ghost" data-act="quit-title">返回主菜单</button>
    </div>`;
}

export function practiceReportHTML(race, station, variant) {
  const rank = race.outcome.rank;
  const qualified = rank <= station.qualify;
  const rows = race.order.map((racer, index) => `
    <li class="${racer.isPlayer ? 'you' : ''} ${index + 1 === race.qualify ? 'cut' : ''}">
      <span class="pos">${index + 1}</span><span>${racer.isPlayer ? '你' : racer.name}</span>
      <span class="time">${racer.finished ? `${racer.finishTime.toFixed(1)}s` : `距终点 ${Math.floor(Math.max(0, race.track.finish - racer.distance))}m`}</span>
    </li>`).join('');
  return `
    <div class="kicker"><i></i> 赛道练习 · 第 ${station.id} 站 · ${station.name} · ${variant.name}</div>
    <h2 class="${qualified ? 'ok' : 'gold'}">练习结束 · 第 ${rank} 名</h2>
    <p>本场漂移加速 ${race.player.boosts} 次 · 碰撞护栏 ${race.player.contacts} 次 · 收集金币 ${race.player.raceCoins} 枚。</p>
    <ol class="standings">${rows}</ol>
    <div style="height:14px"></div>
    <div class="report-actions">
      <button type="button" class="primary" data-act="practice-restart"><span>再来一次</span><span class="button-arrow" aria-hidden="true">➜</span></button>
      <div class="report-sub-actions">
        <button type="button" class="ghost" data-act="practice-pick">切换赛道</button>
        <button type="button" class="ghost" data-act="quit-title">返回主菜单</button>
      </div>
    </div>`;
}

export function shopHTML(run) {
  const offers = run.offers.map((offer, index) => {
    const mod = MOD_BY_ID[offer.id];
    const stack = run.player.mods[mod.id] ?? 0;
    const afford = run.canBuy(index);
    return `
      <div class="offer ${mod.rarity} ${offer.sold ? 'sold' : ''}">
        <span class="offer-icon">${TAGS[mod.tag].icon}</span>
        <div class="offer-head"><b>${mod.name}</b><span class="badge ${mod.rarity}">${RARITY[mod.rarity]} · ${TAGS[mod.tag].name}</span></div>
        <p>${mod.desc(Math.min(mod.maxStack, stack + 1))}</p>
        <div class="offer-foot"><small>Lv ${stack}${offer.sold ? '' : ` → ${stack + 1}`} / ${mod.maxStack}</small>
          <button type="button" class="buy" data-buy="${index}" ${afford ? '' : 'disabled'}>${offer.sold ? '已购买' : `🪙 ${mod.price}`}</button>
        </div>
      </div>`;
  }).join('');
  const cost = run.rerollCost();
  const nextStation = CONFIG.stations[run.stationIndex + 1];
  return `
    <div class="kicker"><i></i>维修站 · 第 ${run.station.id} 站后</div>
    <h2 class="gold">挑选改装件</h2>
    <p>改装只改属性和事件效果，可以叠层。下一站：<b>${nextStation.name}</b>（${nextStation.boss ? '必须第 1' : `前 ${nextStation.qualify} 名晋级`}）</p>
    ${status(run)}
    <div class="offers">${offers || '<p>所有改装都已满级。</p>'}</div>
    <div class="shop-actions">
      <button type="button" class="ghost" data-act="reroll" ${run.player.coins >= cost && run.offers.length ? '' : 'disabled'}>🔄 ${cost === 0 ? '免费刷新' : `刷新 🪙${cost}`}</button>
      <button type="button" class="primary" data-act="leave"><span>出发 · 第 ${nextStation.id} 站</span><span class="button-arrow" aria-hidden="true">➜</span></button>
    </div>
    <div class="section-title">当前改装</div>
    ${modChips(run.player)}`;
}

export function finalHTML(run, record) {
  const won = run.phase === 'won';
  const cleared = run.history.length;
  return `
    <div class="kicker"><i></i>GRAND PRIX · 结算</div>
    <h2 class="${won ? 'gold' : 'bad'}">${won ? '👑 大奖赛冠军！' : '大奖赛结束'}</h2>
    <p>${won ? `你击败了 ${BOSS.name}，拿下全部 ${CONFIG.stations.length} 站。` : `你完成了 ${cleared} / ${CONFIG.stations.length} 站。换一套改装再来！`}</p>
    <ul class="ledger">
      <li><span>完成站数</span><span>${cleared} / ${CONFIG.stations.length}</span></li>
      <li><span>剩余金币</span><span>🪙 ${run.player.coins}</span></li>
      <li><span>历史最佳</span><span>${record.titles ? `👑 冠军 ×${record.titles}` : `${record.best} 站`}</span></li>
    </ul>
    <div class="section-title">本局改装</div>
    ${modChips(run.player)}
    <div style="height:14px"></div>
    <button type="button" class="primary" data-act="restart"><span>再来一局</span><span class="button-arrow" aria-hidden="true">➜</span></button>`;
}
