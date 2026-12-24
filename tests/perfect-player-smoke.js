'use strict';

/**
 * 完美球员模式浏览器冒烟测试
 * 大厅、存档隔离、数据来源、组队和竞猜完整局、赛季模拟与读档回归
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
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Users\\46676\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1208\\chrome-headless-shell-win64\\chrome-headless-shell.exe'
  ].filter(Boolean).find(p => fs.existsSync(p));
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForHttp(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
      lastErr = new Error(`${url} returned ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    await sleep(250);
  }
  throw lastErr || new Error(`Timed out waiting for ${url}`);
}

async function main() {
  const { chromium } = loadPlaywright();
  const port = parseInt(argValue('--port', '8031'), 10);
  const chromePath = argValue('--chrome', '') || findChrome();
  assert.ok(chromePath, 'Chrome or Edge executable should exist');

  fs.mkdirSync(path.join(root,'output'),{recursive:true});
  const published=process.argv.includes('--published');
  const server=published?null:spawn('python',['tools/serve.py',String(port)],{cwd:root,windowsHide:true,stdio:'ignore'});
  const url=published?'https://liziheng01.github.io/perfect-player/':'http://127.0.0.1:'+port+'/';
  let browser;
  try {
    if(!published) await waitForHttp(url);
    browser=await chromium.launch({executablePath:chromePath,headless:true});
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200));});
    page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
    page.setDefaultTimeout(published?45000:10000);
    const snapshot=require('../assets/data/nba-2026-27-espn-rosters.json');
    const players=Object.values(snapshot.teams).flat();
    const storage=key=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    const visit=async route=>{
      await page.goto(url+route);
      assert.equal(await page.evaluate(()=>window.NBA_2026_27_ROSTERS_META?.fetchedAt),snapshot._meta.fetchedAt);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow at '+route);
    };
    const capture=name=>page.screenshot({path:path.join(root,'output',(published?'published-':'')+name+'.png'),fullPage:true});
    await visit('');
    await capture('mobile-lobby');
    assert.equal(await page.locator('.mode').count(),10);
    await page.setViewportSize({width:1260,height:900});
    await visit('');
    await capture('desktop-lobby');
    await page.setViewportSize({width:360,height:820});
    await page.click('#nav-action');
    assert.equal(await page.locator('#results .line').count(),players.length);
    await page.selectOption('select','LAL');
    await page.fill('input','Doncic');
    assert.equal(await page.locator('#results .line').count(),1);
    const luka=snapshot.stats['3945274'];
    assert((await page.innerText('#results')).includes((luka.pts/luka.games).toFixed(1)));
    await page.fill('input','东契奇');
    assert.equal(await page.locator('#results .line').count(),1);
    await page.click('.views button:last-child');
    assert.equal(await page.locator('#results .line>span').nth(1).innerText(),(luka.stl/luka.games).toFixed(1));
    await capture('mobile-directory');
    await visit('?mode=gm');
    const gm='pp_manager_v1', quiz='pp_quiz_v1';
    await page.click('.pick:enabled');
    const first=await storage(gm);
    await visit('?mode=quiz');
    await capture('mobile-quiz');
    const answer=async()=>{
      const {run:r}=await storage(quiz);
      const q=r.questions[r.index];
      const value=id=>{
        const t=snapshot.stats[players.find(p=>p.nbaId===id).espnId];
        return +(t[q.k]/t.games).toFixed(1);
      };
      assert.notEqual(value(q.ids[0]),value(q.ids[1]));
      const correct=q.ids.sort((a,b)=>value(b)-value(a))[0];
      await page.click('[data-action=vote'+correct+']');
      assert.equal(await page.locator('.option:enabled').count(),0);
    };
    await answer();
    await page.reload();
    assert.equal(await page.locator('.option.correct').count(),1);
    const pending=await storage(quiz);
    await visit('?mode=gm');
    assert.deepEqual(await storage(gm),first);
    for(let i=1;i<5;i++) await page.click('.pick:enabled');
    const picks=(await storage(gm)).run.picks;
    assert.equal(new Set(picks).size,5);
    assert(await page.evaluate(()=>Number(document.querySelector('.scoreboard strong').textContent.match(/\d+/)[0])>=0));
    await page.click('[data-action=plan1]');
    await page.reload();
    assert.equal(await page.locator('.pick').count(),0);
    assert.equal(await page.locator('.history>div').count(),1);
    for(let i=0;i<4;i++) await page.click('[data-action=plan'+(i%3)+']');
    assert.equal(await page.locator('.history>div').count(),5);
    assert.deepEqual(await storage(quiz),pending);
    await capture('mobile-manager');
    const completed=await storage(gm);
    await visit('?mode=quiz');
    await page.click('[data-action=next]');
    for(let i=1;i<10;i++) {await answer();await page.click('[data-action=next]');}
    assert.equal((await storage(quiz)).best,10);
    assert.deepEqual(await storage(gm),completed);
    await page.click('[data-action=again]');
    assert.equal((await storage(quiz)).run.answers.length,0);
    assert.equal((await storage(quiz)).best,10);
    const replay=await storage(quiz);
    const pickup=await require('./pickup-browser')({page,visit,storage,capture});
    const otherSaves=await Promise.all(pickup.rounds.map(storage));
    const eight=await require('./eight-browser')({page,visit,storage,capture});
    const newSaves=await Promise.all(eight.rounds.map(storage));

    // Exercise the real tactics dialog, including non-automated mode, with season events disabled.
    await page.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{get:()=>false}));
    const career='nba-perfect-player.html';
    await visit(career);
    assert.equal(await page.evaluate(()=>PP_MODE),'current');
    const dataProbe=await page.evaluate(()=>{
      const attrs=['threePT','MID','FIN','DNK','HAN','PAS','PDEF','IDEF','BLK','REB','ATH','STR','CLU','height','ovr'];
      for (const t of NBA2K_TEAMS) {
        for (const card of getBuildPlayerPool(t)) {
          const record=NBA2K_DATA[t].find(p=>p.nbaId===card.nbaId);
          if (!record || attrs.some(k=>card[k]!==record[k])) throw Error('Card mismatch '+card.name);
        }
      }
      return NBA2K_TEAMS.flatMap(t=>NBA2K_DATA[t].map(p=>[t,p.nbaId,p.photoLocal]));
    });
    assert.equal(dataProbe.length,players.length);
    for (const [t,id,photo] of dataProbe) {
      assert(snapshot.teams[t].some(row=>row.nbaId===id));
      assert(fs.statSync(path.join(root,photo)).size>5000);
    }
    await page.evaluate(()=>{
      STATE.careerTeam='LAL'; STATE.position='PG'; STATE.finalOVR=82;
      ATTR_KEYS.forEach(k=>STATE.attrs[k]=82);
      checkRandomEvents=()=>null; checkSeasonBranchEvent=()=>null;
      const later=window.setTimeout;
      window.setTimeout=(fn,ms,...args)=>later(fn,ms===120?0:ms,...args);
      startSeason();
      STATE.season.events.injuryGamesLeft=3;
    });
    await page.click('#ppx-brief-confirm');
    await page.click('#ppx-brief-start');
    await page.waitForSelector('#simActions',{timeout:35000});
    const season=await page.evaluate(()=>{
      const s=STATE.season;
      function verify(result) {
        for(const [i,rows] of Object.values(result.boxScore).entries()) {
          const score=i?result.scoreB:result.scoreA;
          const sum=k=>rows.reduce((n,r)=>n+r[k],0);
          if(sum('pts')!==score || sum('mins')!==240+25*result.ot) throw Error('Team totals');
          if((i?result.qScoresB:result.qScoresA).reduce((a,b)=>a+b)!==score) throw Error('Quarter totals');
          for(const r of rows) {
            if(r.pts!==2*r.fgm+r.threeM+r.ftm || r.ftm<0 || r.ftm>r.fta || r.threeM>r.fgm ||
              r.threeM>r.threeA || r.fgm-r.threeM>r.fga-r.threeA) throw Error('Shot mismatch '+JSON.stringify(r));
          }
        }
      }
      for (const g of s.games) {
        verify(g.result);
        const row=g.result.boxScore.LAL.find(p=>p.isUser);
        if (g.stats ? (!row || g.stats.pts!==row.pts || g.stats.mins!==row.mins) : row) throw Error('Player or absence mismatch');
      }
      const summary={logged:s._loggedGames,games:s.games.length,user:s.playerStats.games,awardSource:s.awardVoting.source,
        wins:Object.values(s.standings).reduce((a,b)=>a+b.wins,0),all82:Object.values(s.standings).every(r=>r.wins+r.losses===82)};
      const original=STATE.finalOVR;
      STATE.finalOVR=65;
      for(let i=0;i<25;i++) {
        const g=simulateKeyGameNew('LAL','BOS',{teamAHome:false});
        verify(g);
        const actual=g.boxScore.LAL.find(r=>r.isUser);
        const stat=generatePlayerStatsNew(STATE.attrs,g,true);
        if(!actual || actual.pts!==stat.pts || actual.mins!==stat.mins) throw Error('Live stats overwritten');
      }
      const hurt=simulateGameNew('LAL','BOS');
      generatePlayerStatsNew({...STATE.attrs,_injurySeverity:'major'},hurt,false);
      verify(hurt);
      STATE.finalOVR=original;
      const sorted=getConferenceSorted('WEST');
      const pi={gameAResult:{winner:sorted[7].team,loser:sorted[6].team}};
      const bracket=buildPlayoffBracket('WEST',pi);
      if (new Set(bracket.teams.map(t=>t.team)).size!==8 || bracket.teams[6].team!==sorted[7].team) throw Error('Duplicate playoff seed');
      const home=Array.from({length:7},(_,i)=>playoffHome(sorted[1].team,sorted[0].team,i));
      if(home.join()!=='false,false,true,true,false,true,false') throw Error('Home court '+home);
      return summary;
    });
    assert.deepEqual(season,{logged:1230,games:82,user:79,awardSource:'box-scores',wins:1230,all82:true});
    await page.evaluate(async()=>{
      // Simulate a failed write and retry without awarding points or seasons twice.
      const original=storageSet;
      storageSet=async()=>false;
      try {
        STATE.season.playoffsDone=true;
        showSeasonResults();
        if (await seasonWrites.get(STATE.season)!==false) throw Error('Reported save success after failure');
      } finally { storageSet=original; }
    });
    await page.click('#season-save-status button');
    await page.waitForSelector('#season-lobby:visible');
    assert.equal(await page.evaluate(()=>STATE.career.seasonCount),1);
    assert.equal(await page.locator('#season-save-status').textContent(),'本赛季已自动保存');
    const save=async team=>page.evaluate(async team=>{
      STATE.careerTeam=team;
      STATE.position='PG'; STATE.finalOVR=82; ATTR_KEYS.forEach(k=>STATE.attrs[k]=82);
      STATE.career.offseasonEventSeason=0;
      STATE.career.seasonCount=1; STATE._careerSaved=true;
      STATE.season.playerStats.games ||= 70;
      STATE.season.wins ||= 40; STATE.season.losses ||= 42;
      if(!await autoSaveGame()) throw Error('Autosave failed');
      return [MANUAL_SAVE_KEYS[0],CAREER_ARCHIVE_KEY,ppModeKey('pp_scout_v1'),ppModeKey('pp_achievements_v1')];
    },team);
    const current=await page.evaluate(()=>[MANUAL_SAVE_KEYS[0],CAREER_ARCHIVE_KEY,ppModeKey('pp_scout_v1'),ppModeKey('pp_achievements_v1')]);
    await visit(career+'?mode=superstar');
    assert.equal(await page.evaluate(()=>PP_MODE),'superstar');
    assert.equal(await page.evaluate(async()=>!!await readModeSave()),false);
    assert(await page.evaluate(()=>NBA2K_TEAMS.every(t=>{
      const cards=drawBuildPlayers(getBuildPlayerPool(t),5,t);
      return new Set(cards.map(c=>c.name)).size===5 && cards.every(c=>c._historicalTier==='hall-of-fame');
    })));
    const star=await save('BOS');
    assert(star.every((v,i)=>v!==current[i]));
    for(const [query,team] of [['','LAL'],['?mode=superstar','BOS']]) {
      await visit(career+query);
      await page.evaluate(()=>manualLoadGame(1));
      assert.equal(await page.evaluate(()=>STATE.careerTeam),team);
      assert.equal(await page.evaluate(()=>STATE.career.seasonCount),1);
      assert(await page.isVisible('#screen-results.active'));
    }
    await page.evaluate(async()=>{
      const original=await readModeSave();
      await storageSet('lenf_auto_slot',original);
      await storageSet(MANUAL_SAVE_KEYS[0],null);
      if(!await readModeSave()) throw Error('Legacy save missing');
      await clearAutoSaveStorage();
    });
    await page.waitForFunction(async()=>!(await readModeSave()));
    await visit(career);
    assert(await page.evaluate(async()=>!!await readModeSave()));
    await page.evaluate(async()=>{
      const s=STATE.season;
      initStandings();
      const sorted=getConferenceSorted('WEST');
      STATE.position='PG'; STATE.finalOVR=85; ATTR_KEYS.forEach(k=>STATE.attrs[k]=85);
      for(const seed of [7,8,9,10]) {
        STATE.careerTeam=sorted[seed-1].team;
        s.playoffBracket=null;
        s.playInState=null;
        s.playoffsDone=s.playoffEliminated=false;
        s.events={suspensionGamesLeft:1};
        renderPlayoffs();
        const pi=s.playInState;
        const own=seed<=8?'gameAResult':'gameBResult';
        const other=seed<=8?'gameBResult':'gameAResult';
        await new Promise(resolve=>setTimeout(resolve,320));
        if(pi[own] || !pi[other] || !s.events.suspensionGamesLeft) throw Error('Auto-played user play-in');
        const play=()=>document.querySelector('.playin-game button[onclick^="simPlayInGame"]').click();
        play();
        const box=pi[own].keyGame.boxScore[STATE.careerTeam];
        if(s.events.suspensionGamesLeft!==0 || box.some(p=>p.isUser)) throw Error('Suspended player participated');
        if (!pi.playoffSeed && !pi.isEliminated) play();
        if (pi.isEliminated) {
          if(!s.playoffsDone || !s.playoffEliminated) throw Error('No elimination');
        } else {
          renderPlayoffs();
          if(!pi.playoffSeed || s.playoffBracket.teams[pi.playoffSeed-1].team!==STATE.careerTeam) throw Error('Wrong play-in seed');
          if(new Set(s.playoffBracket.teams.map(t=>t.team)).size!==8) throw Error('Duplicate bracket entry');
        }
      }
    });
    assert.deepEqual(await storage(gm),completed);
    assert.deepEqual(await storage(quiz),replay);
    assert.deepEqual(await Promise.all(pickup.rounds.map(storage)),otherSaves);
    assert.deepEqual(await Promise.all(eight.rounds.map(storage)),newSaves);
    assert.deepEqual(errors,[]);
    console.log({url,lobbyModes:10,quiz:10,gm:5,pickup,eight,players:players.length,season,errors});
  } finally {
    if(browser)await browser.close();
    server?.kill();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
