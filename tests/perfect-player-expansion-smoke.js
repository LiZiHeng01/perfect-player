'use strict';

/**
 * 完美球员模式扩展包浏览器回归测试
 * 覆盖：历史球星卡目录、五套战术目标、赛季目标结算、卡包抽取、
 *       生涯结局图鉴、赛季结算卡片注入、存档钩子结算。
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');

function loadPlaywright() {
  try {
    return require('playwright');
  } catch (err) {
    const runtimeNodeModules = path.join(
      process.env.USERPROFILE || 'C:\\Users\\46676',
      '.cache',
      'codex-runtimes',
      'codex-primary-runtime',
      'dependencies',
      'node',
      'node_modules'
    );
    const directPackage = path.join(runtimeNodeModules, 'playwright');
    try {
      return require(directPackage);
    } catch (directErr) {
      const pnpmRoot = path.join(runtimeNodeModules, '.pnpm');
      const packageDir = fs.readdirSync(pnpmRoot)
        .filter(name => name.startsWith('playwright@'))
        .sort()
        .reverse()
        .map(name => path.join(pnpmRoot, name, 'node_modules', 'playwright'))
        .find(candidate => fs.existsSync(candidate));
      if (!packageDir) throw directErr;
      return require(packageDir);
    }
  }
}

function argValue(name, fallback = '') {
  const idx = process.argv.indexOf(name);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

function findChrome() {
  return [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ].filter(Boolean).find(p => fs.existsSync(p));
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForHttp(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
      lastErr = new Error('HTTP ' + res.status);
    } catch (err) {
      lastErr = err;
    }
    await sleep(250);
  }
  throw lastErr || new Error('server timeout');
}

const port = parseInt(argValue('--port', '8044'), 10);
const outputDir = path.join(root, 'output');
fs.mkdirSync(outputDir, { recursive: true });

(async () => {
  const server = spawn('python', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {
    cwd: root,
    windowsHide: true,
    stdio: 'ignore'
  });

  let browser = null;
  const errors = [];
  try {
    const pageUrl = `http://127.0.0.1:${port}/nba-perfect-player.html`;
    await waitForHttp(pageUrl);

    const { chromium } = loadPlaywright();
    browser = await chromium.launch({
      headless: true,
      executablePath: findChrome(),
      args: ['--disable-gpu', '--disable-extensions', '--disable-background-networking', '--no-first-run', '--no-default-browser-check']
    });
    const context = await browser.newContext({ viewport: { width: 900, height: 1400 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push('[pageerror] ' + error.message));
    page.on('console', message => {
      if (message.type() !== 'error') return;
      const location = (message.location() && message.location().url) || '';
      if (/fonts\.(googleapis|gstatic)\.com/.test(location) || /fonts\.gstatic\.com/.test(message.text())) return;
      errors.push('[console] ' + message.text() + ' @ ' + (location || 'unknown'));
    });

    await page.goto(pageUrl, { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => window.PP_EXP && window.PP_EXP.isCardsReady && window.PP_EXP.isCardsReady(), null, { timeout: 25000 });

    // ---------- 1. 历史球星卡目录 ----------
    const catalog = await page.evaluate(() => {
      const cards = PP_EXP.getCards();
      const byTeam = {};
      const rarities = {};
      const ids = new Set();
      cards.forEach(card => {
        byTeam[card.team] = (byTeam[card.team] || 0) + 1;
        rarities[card.rarity] = (rarities[card.rarity] || 0) + 1;
        ids.add(card.id);
      });
      return {
        count: cards.length,
        unique: ids.size,
        teams: Object.keys(byTeam).length,
        minTeam: Math.min.apply(null, Object.values(byTeam)),
        rarities,
        invalid: cards.filter(card => !card.id || !card.name || !card.team || !card.pos || card.rating < 60 || card.rating > 99).length,
        samplePhoto: cards.filter(card => !!card.photo).length
      };
    });
    assert.equal(catalog.count, 150, '历史球星卡目录应为 150 张');
    assert.equal(catalog.unique, 150, '历史球星卡 ID 必须唯一');
    assert.equal(catalog.teams, 30, '历史球星卡应覆盖 30 支球队');
    assert.ok(catalog.minTeam >= 1, '每支球队至少有一张历史球星卡');
    assert.equal(catalog.invalid, 0, '所有卡牌必须有完整字段与合法评分');
    assert.ok(catalog.rarities.legend > 0 && catalog.rarities.epic > 0 && catalog.rarities.rare > 0, '卡牌稀有度分布应包含传说/史诗/稀有');
    assert.ok(catalog.samplePhoto > 0, '至少部分卡牌应有本地头像');

    // ---------- 2. 主菜单入口 + 图鉴 DOM ----------
    const menu = await page.evaluate(() => {
      const panel = document.getElementById('ppx-home-panel');
      return {
        panel: !!panel,
        vaultBtn: !!document.getElementById('ppx-open-vault-btn'),
        tacticBtn: !!document.getElementById('ppx-open-tactics-btn'),
        coin: panel ? (panel.querySelector('.ppx-home-coin') || {}).textContent : ''
      };
    });
    assert.ok(menu.panel && menu.vaultBtn && menu.tacticBtn, '主菜单应注入收藏面板与传奇图鉴入口');
    assert.ok(/球探点/.test(menu.coin || '') || /🔍/.test(menu.coin || ''), '主菜单应显示球探点余额');

    await page.click('#ppx-open-vault-btn');
    await page.waitForSelector('#ppx-vault-modal', { timeout: 5000 });
    const vault = await page.evaluate(() => ({
      cards: document.querySelectorAll('#ppx-vault-modal .ppx-card').length,
      filters: document.querySelectorAll('#ppx-vault-modal [data-filter]').length,
      buy: !!document.getElementById('ppx-buy-pack'),
      teamOptions: document.querySelectorAll('#ppx-team-filter option').length
    }));
    assert.equal(vault.cards, 150, '图鉴默认应渲染全部 150 张卡');
    assert.equal(vault.filters, 5, '图鉴应提供 5 种筛选条件');
    assert.ok(vault.buy, '图鉴应提供卡包购买按钮');
    assert.equal(vault.teamOptions, 31, '球队筛选应包含全部球队与“全部球队”');
    await page.screenshot({ path: path.join(outputDir, 'perfect-player-expansion-vault.png') });
    await page.evaluate(() => document.querySelector('#ppx-vault-modal [data-ppx-close]').click());

    // ---------- 3. 五套战术的赛季目标 ----------
    const goals = await page.evaluate(() => {
      STATE.career = {
        seasonCount: 0, currentAge: 24, seasons: [], honors: [], totalStats: {},
        expansion: { v: 1, seasons: {} }
      };
      STATE.finalOVR = 88;
      STATE.careerTeam = 'LAL';
      const expected = { balanced: 'pra', offense: 'pts', defense: 'stocks', star: 'games35', teamwork: 'ast' };
      return ['balanced', 'offense', 'defense', 'star', 'teamwork'].map(tactic => {
        const list = PP_EXP.generateGoals(tactic, 1);
        return {
          tactic,
          count: list.length,
          first: list[0] && list[0].kind,
          second: list[1] && list[1].kind,
          expected: expected[tactic],
          rewards: list.map(goal => goal.reward),
          targets: list.map(goal => goal.target)
        };
      });
    });
    goals.forEach(row => {
      assert.equal(row.count, 3, row.tactic + ' 战术应生成 3 个赛季目标');
      assert.equal(row.first, 'wins', row.tactic + ' 战术的第一个目标应为胜场');
      assert.equal(row.second, row.expected, row.tactic + ' 战术应生成对应风格的第二个目标');
      assert.ok(row.targets.every(target => target > 0), row.tactic + ' 战术目标数值必须为正');
      assert.deepEqual(row.rewards, [40, 40, 50], row.tactic + ' 战术目标奖励应为 40/40/50');
    });

    // ---------- 3b. 季前战术简报 UI ----------
    const briefingOpen = await page.evaluate(() => {
      STATE.career = {
        seasonCount: 0, currentAge: 24, seasons: [], honors: [], totalStats: {},
        expansion: { v: 1, seasons: {} }
      };
      STATE.finalOVR = 88;
      STATE.careerTeam = 'LAL';
      PP_EXP.openBriefing();
      return {
        modal: !!document.getElementById('ppx-brief-modal'),
        tactics: document.querySelectorAll('#ppx-brief-modal [data-tactic]').length,
        title: (document.querySelector('#ppx-brief-modal .ppx-title') || {}).textContent || ''
      };
    });
    assert.ok(briefingOpen.modal, '季前简报应能打开战术选择弹层');
    assert.equal(briefingOpen.tactics, 5, '季前简报应展示 5 套战术');
    assert.ok(briefingOpen.title.indexOf('季前战术简报') >= 0, '季前简报标题应正确');
    await page.click('#ppx-brief-modal [data-tactic="teamwork"]');
    await page.click('#ppx-brief-confirm');
    const briefingStep2 = await page.evaluate(() => ({
      goals: document.querySelectorAll('#ppx-brief-modal .ppx-goal').length,
      tactic: PP_EXP.getSeasonState().tactic,
      chosen: PP_EXP.getSeasonState().tacticChosen,
      start: !!document.getElementById('ppx-brief-start')
    }));
    assert.equal(briefingStep2.goals, 3, '季前简报第二步应展示 3 个赛季目标');
    assert.equal(briefingStep2.tactic, 'teamwork', '季前简报应保存所选战术');
    assert.equal(briefingStep2.chosen, true, '确认战术应标记本赛季已选择');
    assert.ok(briefingStep2.start, '季前简报应提供开始本赛季按钮');
    await page.click('#ppx-brief-start');
    const briefingDone = await page.evaluate(() => ({
      modal: !!document.getElementById('ppx-brief-modal'),
      hud: !!document.getElementById('ppx-season-hud')
    }));
    assert.equal(briefingDone.modal, false, '开始本赛季后应关闭季前简报');
    assert.equal(briefingDone.hud, true, '开始本赛季后应显示赛季目标 HUD');

    // ---------- 4. 赛季目标结算 ----------
    const settlement = await page.evaluate(() => {
      const stats = { games: 82, pts: 2200, reb: 600, ast: 700, stl: 100, blk: 60, threeM: 250, tov: 200 };
      STATE.career = {
        seasonCount: 0, currentAge: 24, seasons: [], honors: [], totalStats: {},
        expansion: { v: 1, seasons: {} }
      };
      STATE.careerTeam = 'LAL';
      STATE.season = {
        wins: 55, losses: 27, playerStats: stats, awards: ['全明星'],
        playoffBracket: { results: [{ isMySeries: true, teamA: 'LAL', aWon: true, round: 0 }] },
        _ppxGameStats: [{ pts: 40, reb: 5, ast: 6 }, { pts: 22, reb: 11, ast: 10 }]
      };
      const st = PP_EXP.getSeasonState(1);
      st.tactic = 'balanced';
      st.tacticChosen = true;
      st.settled = false;
      st.result = null;
      st.goals = [
        { id: 'wins50', kind: 'wins', icon: '🏆', label: '50 胜', desc: '', target: 50, reward: 40, metric: 'wins' },
        { id: 'ast7', kind: 'ast', icon: '🎯', label: '场均 7 助攻', desc: '', target: 7, reward: 40, metric: 'ast' },
        { id: 'allstar', kind: 'allstar', icon: '⭐', label: '全明星', desc: '', target: 1, reward: 50, metric: 'allstar' }
      ];
      const before = PP_EXP.getMeta();
      const result = PP_EXP.settleSeasonGoals(1);
      const after = PP_EXP.getMeta();
      const second = PP_EXP.settleSeasonGoals(1);
      const afterSecond = PP_EXP.getMeta();
      return {
        beforePoints: before.points,
        result,
        points: after.points,
        freePacks: after.freePacks,
        goals: after.goals,
        second,
        secondPoints: afterSecond.points,
        history: after.goals.history
      };
    });
    assert.equal(settlement.result.achieved, 3, '三个可达成目标应全部结算成功');
    assert.equal(settlement.result.total, 3, '结算结果应包含三个目标');
    assert.equal(settlement.result.allThree, true, '三项目标全完成应触发全清奖励');
    assert.equal(settlement.points, settlement.beforePoints + 170, '三项目标全完成应获得 170 球探点（40+40+50+10+30）');
    assert.equal(settlement.freePacks, 1, '三项目标全完成应奖励 1 个免费卡包');
    assert.equal(settlement.goals.total, 3, '图鉴应累计 3 个目标');
    assert.equal(settlement.goals.achieved, 3, '图鉴应累计 3 个已完成目标');
    assert.equal(settlement.goals.allThree, 1, '图鉴应累计 1 次全清');
    assert.equal(settlement.history.length, 1, '目标历史应记录 1 个赛季');
    assert.equal(settlement.secondPoints, settlement.points, '重复结算不得重复发放奖励');
    assert.equal(settlement.second.points, 170, '重复结算应返回同一结果');

    // ---------- 4b. 战术临时属性必须在一场比赛后完全恢复 ----------
    const boost = await page.evaluate(() => {
      STATE.attrs = {};
      ATTR_KEYS.forEach(key => { STATE.attrs[key] = 80; });
      STATE.finalOVR = 85;
      STATE.position = 'SG';
      STATE.careerTeam = 'LAL';
      STATE.season = { wins: 0, losses: 0, schedule: [{ simulated: false, home: true }] };
      const st = PP_EXP.getSeasonState(1);
      st.tactic = 'offense';
      st.tacticChosen = true;
      st.goals = [];
      const before = Object.assign({}, STATE.attrs);
      const cache = { 'LAL||probe': { a: 1 }, 'BOS||probe': { a: 2 } };
      STATE._lineupCache = cache;
      let error = '';
      let result = null;
      try { result = simulateGameNew('LAL', 'BOS', 0, 1); }
      catch (err) { error = err.message; }
      return {
        error,
        hasResult: !!result,
        restored: ATTR_KEYS.every(key => STATE.attrs[key] === before[key]),
        cacheSame: STATE._lineupCache === cache,
        lalCache: !!(STATE._lineupCache && STATE._lineupCache['LAL||probe']),
        bosCache: !!(STATE._lineupCache && STATE._lineupCache['BOS||probe'])
      };
    });
    assert.equal(boost.error, '', '带战术加成模拟单场比赛不应报错');
    assert.ok(boost.hasResult, '带战术加成应能正常返回比赛结果');
    assert.equal(boost.restored, true, '比赛结束后战术临时属性必须恢复');
    assert.equal(boost.cacheSame, true, '比赛结束后应恢复原阵容缓存对象');
    assert.equal(boost.lalCache, true, '用户球队阵容缓存应被还原');
    assert.equal(boost.bosCache, true, '其他球队阵容缓存不应被清除');

    // ---------- 5. 生涯结局分类 / 记录 / 图鉴 ----------
    const endings = await page.evaluate(() => {
      const legacy = {
        mvp: 5, championships: 6, fmvp: 6, dpoy: 3, allStar: 12,
        points: 32000, seasonsCount: 20, teamCount: 1, hof: true
      };
      const ids = PP_EXP.classifyEndings(legacy);
      const before = PP_EXP.getMeta().endings;
      const recorded = PP_EXP.recordCareerEndings(legacy);
      const after = PP_EXP.getMeta().endings;
      const recordedAgain = PP_EXP.recordCareerEndings(legacy);
      const afterAgain = PP_EXP.getMeta().endings;
      PP_EXP.openVault('endings');
      return {
        ids,
        recorded,
        recordedAgain,
        before: Object.keys(before).length,
        after: Object.keys(after).length,
        afterAgain: Object.keys(afterAgain).length,
        goatCount: after.goat && after.goat.count,
        endingRows: document.querySelectorAll('#ppx-vault-modal .ppx-ending').length,
        unlockedRows: document.querySelectorAll('#ppx-vault-modal .ppx-ending:not(.locked)').length
      };
    });
    assert.equal(endings.ids[0], 'goat', 'GOAT 生涯应优先解锁 GOAT 之神结局');
    assert.ok(endings.ids.includes('dynasty') && endings.ids.includes('one_team'), 'GOAT 生涯应同时解锁王朝与一人一城');
    assert.equal(endings.ids.length, 3, '单次生涯最多记录 3 个结局');
    assert.equal(endings.after, 3, '结局应写入跨周目图鉴');
    assert.equal(endings.goatCount, 1, '结局计数应初始化为 1');
    assert.equal(endings.afterAgain, 3, '同一生涯重复记录不得新增结局');
    assert.equal(endings.recordedAgain.length, 3, '重复记录应返回同一结局列表');
    assert.equal(endings.endingRows, 13, '结局图鉴应展示全部 13 个结局');
    assert.equal(endings.unlockedRows, 3, '结局图鉴应点亮已解锁的 3 个结局');
    await page.evaluate(() => document.querySelector('#ppx-vault-modal [data-ppx-close]').click());

    // ---------- 6. 卡包抽取 / 保底 / 免费包 ----------
    await page.evaluate(() => {
      const meta = PP_EXP.getMeta();
      meta.points = 2000;
      meta.freePacks = 1;
      localStorage.setItem('pp_scout_v1', JSON.stringify(meta));
    });
    await page.reload({ waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => window.PP_EXP && window.PP_EXP.isCardsReady && window.PP_EXP.isCardsReady(), null, { timeout: 25000 });

    const persisted = await page.evaluate(() => {
      const meta = PP_EXP.getMeta();
      return { endings: Object.keys(meta.endings).length, points: meta.points, freePacks: meta.freePacks, allThree: meta.goals.allThree };
    });
    assert.equal(persisted.endings, 3, '刷新后结局图鉴应保持');
    assert.equal(persisted.allThree, 1, '刷新后赛季目标历史应保持');
    assert.equal(persisted.points, 2000, '测试前应写入 2000 球探点');
    assert.equal(persisted.freePacks, 1, '测试前应写入 1 个免费卡包');

    const packs = await page.evaluate(() => {
      const before = PP_EXP.getMeta();
      const modalCounts = [];
      for (let i = 0; i < 10; i++) {
        PP_EXP.buyPack(false);
        modalCounts.push(document.querySelectorAll('#ppx-pack-modal .ppx-pack-card').length);
      }
      const afterPaid = PP_EXP.getMeta();
      const owned = PP_EXP.getCards().filter(card => afterPaid.cards[card.id]);
      const epics = owned.filter(card => card.rarity === 'epic' || card.rarity === 'legend');
      PP_EXP.buyPack(true);
      const afterFree = PP_EXP.getMeta();
      return {
        beforePoints: before.points,
        afterPoints: afterPaid.points,
        totalPacks: afterPaid.totalPacks,
        modalCounts,
        epics: epics.length,
        uniqueOwned: owned.length,
        freePacksAfter: afterFree.freePacks,
        totalPacksAfterFree: afterFree.totalPacks,
        afterFreePoints: afterFree.points,
        freePackCards: document.querySelectorAll('#ppx-pack-modal .ppx-pack-card').length
      };
    });
    assert.deepEqual(packs.modalCounts, [5, 5, 5, 5, 5, 5, 5, 5, 5, 5], '每包应展示 5 张卡牌');
    assert.equal(packs.totalPacks, 10, '10 次付费开包应累计 10 包');
    assert.ok(packs.afterPoints >= packs.beforePoints - 1000, '开包总支出不应超过 1000 球探点');
    assert.ok(packs.afterPoints <= packs.beforePoints, '开包只能消耗或返还球探点');
    assert.ok(packs.epics >= 1, '连续 10 包应触发史诗保底');
    assert.ok(packs.uniqueOwned >= 1, '开包后应拥有至少一张球星卡');
    assert.equal(packs.freePacksAfter, 0, '使用免费卡包后数量应归零');
    assert.equal(packs.totalPacksAfterFree, 11, '免费卡包也应计入开包次数');
    assert.equal(packs.freePackCards, 5, '免费卡包应展示 5 张卡牌');
    const menuAfterPacks = await page.evaluate(() => {
      const meta = PP_EXP.getMeta();
      const owned = PP_EXP.getCards().filter(card => meta.cards[card.id]).length;
      return {
        small: (document.getElementById('ppx-vault-small') || {}).textContent || '',
        coin: (document.querySelector('#ppx-home-panel .ppx-home-coin') || {}).textContent || '',
        owned
      };
    });
    assert.ok(menuAfterPacks.small.indexOf('已收集 ' + menuAfterPacks.owned + ' / 150') >= 0, '开包后主菜单收藏进度应立即刷新');
    assert.ok(menuAfterPacks.coin.indexOf(String(packs.afterFreePoints)) >= 0, '开包后主菜单球探点应立即刷新');
    await sleep(700);
    await page.screenshot({ path: path.join(outputDir, 'perfect-player-expansion-pack.png') });
    await page.evaluate(() => document.querySelector('#ppx-pack-modal [data-ppx-close]').click());

    // ---------- 7. 存档钩子：先阻止未打完的赛季，再结算并写入扩展状态 ----------
    const save = await page.evaluate(() => {
      const stats = {
        games: 82, pts: 2050, reb: 410, ast: 492, stl: 123, blk: 41, tov: 164,
        fgm: 738, fga: 1550, ftm: 410, fta: 492, threeM: 164, threeA: 410, mins: 2460
      };
      STATE.attrs = {};
      ATTR_KEYS.forEach(key => { STATE.attrs[key] = 80; });
      STATE.finalOVR = 88;
      STATE.position = 'SG';
      STATE.careerTeam = 'LAL';
      STATE._careerSaved = false;
      STATE.career = {
        seasonCount: 0, currentAge: 24, contract: 3, retired: false,
        seasons: [], honors: [], totalStats: { games: 0 }, playoffStats: { games: 0 },
        offseasonHistory: [], branchHistory: [], profile: {}, relationships: {}, flags: {},
        mobility: {}, nextSeasonMods: {}, expansion: { v: 1, seasons: {} }
      };
      STATE.season = {
        wins: 50, losses: 32, playerStats: stats, awards: ['全明星'],
        playoffBracket: { results: [{ isMySeries: true, teamA: 'LAL', aWon: true, round: 2 }] },
        playoffStats: { games: 0 }, schedule: [{ simulated: true }, { simulated: false }],
        isPlayoffs: false, playoffsDone: false,
        _ppxGameStats: [{ pts: 30, reb: 8, ast: 7, isPlayoff: false }]
      };
      const st = PP_EXP.getSeasonState(1);
      st.tactic = 'balanced';
      st.tacticChosen = true;
      st.settled = false;
      st.result = null;
      st.goals = [
        { id: 'wins50', kind: 'wins', icon: '🏆', label: '50 胜', desc: '', target: 50, reward: 40, metric: 'wins' },
        { id: 'allstar', kind: 'allstar', icon: '⭐', label: '全明星', desc: '', target: 1, reward: 50, metric: 'allstar' },
        { id: 'playoff', kind: 'playoff', icon: '🏀', label: '季后赛', desc: '', target: 1, reward: 50, metric: 'playoff' }
      ];
      const before = PP_EXP.getMeta().points;
      saveCurrentSeasonToCareer();
      const blocked = { saved: !!STATE._careerSaved, settled: st.settled };
      STATE.season.schedule = [{ simulated: true }];
      saveCurrentSeasonToCareer();
      const after = PP_EXP.getMeta();
      return {
        blocked,
        saved: !!STATE._careerSaved,
        settled: st.settled,
        result: st.result,
        seasonCount: STATE.career.seasonCount,
        seasonRecords: STATE.career.seasons.length,
        wins: STATE.career.seasons[0] && STATE.career.seasons[0].wins,
        beforePoints: before,
        afterPoints: after.points,
        snapshotSettled: !!(STATE.career.expansion && STATE.career.expansion.seasons['1'] && STATE.career.expansion.seasons['1'].settled)
      };
    });
    assert.equal(save.blocked.saved, false, '未打完的赛季不应写入生涯');
    assert.equal(save.blocked.settled, false, '未打完的赛季不应提前结算目标');
    assert.equal(save.saved, true, '打完后应写入生涯');
    assert.equal(save.seasonCount, 1, '存档后生涯赛季数应 +1');
    assert.equal(save.seasonRecords, 1, '存档后应新增 1 条赛季记录');
    assert.equal(save.wins, 50, '赛季记录应保留胜场');
    assert.equal(save.settled, true, '存档钩子应在写入生涯前结算目标');
    assert.equal(save.result.achieved, 3, '存档钩子结算应完成三个目标');
    assert.equal(save.afterPoints, save.beforePoints + 180, '存档钩子结算应发放 180 球探点（40+50+50+10+30）');
    assert.equal(save.snapshotSettled, true, '自动存档快照应包含已结算状态');

    // ---------- 8. 赛季结算页目标卡片 ----------
    const results = await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend',
        '<div id="results-content"><div class="sr-page"><div class="sr-actions"><button>继续</button></div></div></div>');
      PP_EXP.injectResultsGoals();
      const card = document.querySelector('#results-content .ppx-result-goals');
      return {
        exists: !!card,
        rows: card ? card.querySelectorAll('.ppx-result-row').length : 0,
        title: card ? card.querySelector('.sr-section-title').textContent : '',
        vaultBtn: !!(card && card.querySelector('#ppx-result-open-vault'))
      };
    });
    assert.ok(results.exists, '赛季结算页应注入目标卡片');
    assert.equal(results.rows, 4, '目标卡片应展示 3 项目标 + 1 行球探点');
    assert.ok(results.title.indexOf('赛季目标') >= 0, '目标卡片标题应包含“赛季目标”');
    assert.ok(results.vaultBtn, '目标卡片应提供传奇图鉴入口');
    await page.evaluate(() => document.getElementById('results-content').remove());

    assert.deepEqual(errors, [], '页面不应出现脚本错误：' + errors.join(' | '));
    await page.screenshot({ path: path.join(outputDir, 'perfect-player-expansion-smoke.png') });

    console.log(JSON.stringify({
      ok: true,
      cards: catalog.count,
      teams: catalog.teams,
      tactics: goals.length,
      goalsPoints: settlement.points,
      freePacksAwarded: settlement.freePacks,
      endings: endings.after,
      packs: packs.totalPacksAfterFree,
      rareGuarantee: packs.epics >= 1,
      saveSettlement: save.afterPoints - save.beforePoints,
      resultRows: results.rows
    }, null, 2));
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(err => {
  console.error('❌ perfect-player expansion smoke FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
