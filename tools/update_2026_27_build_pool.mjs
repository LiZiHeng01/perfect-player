/* ============================================================
 * Refresh the build-phase current-player pool to 2026-27.
 *
 * The 150 historical peak cards stay untouched. Only each team's
 * 12 current players are rebuilt from the generated NBA2K_DATA.
 *
 * Selection:
 *   - top two players at each of PG/SG/SF/PF/C
 *   - fill the remaining two slots with the best available players
 *   - sort the final 12 by OVR
 *
 * Usage:
 *   node tools/update_2026_27_build_pool.mjs
 *   node tools/update_2026_27_build_pool.mjs --dry-run
 * ============================================================ */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOL_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(TOOL_DIR);
const POOL_PATH = path.join(ROOT, 'assets/data/perfect-player-pool.json');
const ROSTER_PATH = path.join(ROOT, 'assets/js/hupu/script-01-2678-5hu3djrc-upload-1783494754597-12.js');
const SEASON = '2026-27';
const DRY_RUN = process.argv.includes('--dry-run');

const TEAM_ID_TO_ABBR = {
  1: 'BOS', 2: 'BKN', 3: 'NYK', 4: 'PHI', 5: 'TOR',
  6: 'CHI', 7: 'CLE', 8: 'DET', 9: 'IND', 10: 'MIL',
  11: 'ATL', 12: 'CHA', 13: 'MIA', 14: 'ORL', 15: 'WAS',
  16: 'DEN', 17: 'MIN', 18: 'OKC', 19: 'POR', 20: 'UTA',
  21: 'GSW', 22: 'LAC', 23: 'LAL', 24: 'PHX', 25: 'SAC',
  26: 'DAL', 27: 'HOU', 28: 'MEM', 29: 'NOP', 30: 'SAS',
};

const POS_TO_NUM = { PG: 1, SG: 2, SF: 3, PF: 4, C: 5 };
const num = (value, fallback = 50) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

function loadRoster() {
  const source = fs.readFileSync(ROSTER_PATH, 'utf8');
  const start = source.indexOf('const NBA2K_DATA =');
  const end = source.indexOf('const NBA2K_TEAMS', start);
  if (start < 0 || end < 0) throw new Error('NBA2K_DATA not found');
  return JSON.parse(source.slice(source.indexOf('{', start), end).replace(/;?\s*$/, ''));
}

function selectCurrentRoster(roster) {
  const sorted = roster.filter(player => player && player.name).slice().sort((a, b) => num(b.ovr) - num(a.ovr));
  const picked = [];
  const used = new Set();
  for (const position of ['PG', 'SG', 'SF', 'PF', 'C']) {
    let count = 0;
    for (const player of sorted) {
      if (count >= 2) break;
      if (used.has(player.name)) continue;
      const primary = String(player.pos || '').split('/')[0].trim();
      if (primary !== position) continue;
      picked.push(player);
      used.add(player.name);
      count++;
    }
  }
  for (const player of sorted) {
    if (picked.length >= 12) break;
    if (used.has(player.name)) continue;
    picked.push(player);
    used.add(player.name);
  }
  return picked.slice(0, 12).sort((a, b) => num(b.ovr) - num(a.ovr));
}

function positionNumbers(pos) {
  const parts = String(pos || 'SF').split('/').map(part => part.trim()).filter(Boolean);
  const primary = POS_TO_NUM[parts[0]] || 3;
  const secondary = POS_TO_NUM[parts[1]] || primary;
  return { pos: primary, pos2: secondary };
}


export function buildPool(league, generatedAt) {
  const pool = JSON.parse(fs.readFileSync(POOL_PATH, 'utf8'));
  const historical = JSON.parse(fs.readFileSync(path.join(ROOT,pool.rules.historicalPeakTable),'utf8')).rows;
  const ids = new Set();
  let rookies = 0;
  for (const [id, team] of Object.entries(pool.teams)) {
    const code = TEAM_ID_TO_ABBR[id];
    const picked = selectCurrentRoster(league[code]);
    team.historicalPlayers = historical.filter(p=>p.teamId === Number(id));
    if (picked.length !== 12 || team.historicalPlayers.length !== 5) throw Error('Incomplete pool ' + code);
    team.players = picked.map(p => {
      if (ids.has(p.nbaId)) throw Error('Duplicate NBA player ' + p.name);
      ids.add(p.nbaId);
      if (!p.experience) rookies++;
      return {
        id:p.nbaId, uid:'current_' + p.nbaId, identity:'nba:' + p.nbaId, espnId:p.espnId,
        name:p.cname, nameCn:p.cname, nameEn:p.name, teamId:Number(id),
        ...positionNumbers(p.pos), rating:p.ovr, age:p.age, yearsLeague:p.experience,
        photoLocal:p.photoLocal, photoUrl:p.photoUrl, photoSource:p.photoSource, nbaId:p.nbaId,
        source:{kind:'current',code:1,year:2026,label:SEASON,file:'NBA.com team rosters'},
        ratingBasis:p.ratingBasis
      };
    });
  }
  if (ids.size !== 360) throw Error('Expected 360 unique current players');
  pool.version = 3;
  pool.generatedAt = generatedAt;
  pool.rules.currentSource = 'NBA.com team rosters';
  pool.seasons[0].file = 'NBA.com team rosters';
  pool.currentPoolReport = {season:SEASON,teams:30,current:ids.size,rookies,generatedAt};
  return pool;
}

export function serializeCards(pool) {
  const teams = Object.fromEntries(Object.entries(pool.teams).map(([id,t]) => [id,{
    name:t.name, players:t.players.map(p=>p.nbaId),
    historicalPlayers:t.historicalPlayers.map(({nbaId,nameEn,nameCn,pos,pos2,attrs,rating,starScore,source,uid,photoLocal,historicalTier,historicalPeak,peakSource}) =>
      ({nbaId,nameEn,nameCn,pos,pos2,attrs,rating,starScore,source,uid,photoLocal,historicalTier,historicalPeak,peakSource}))
  }]));
  return '/* Generated by tools/update_2026_27_build_pool.mjs */\nwindow.PP_BUILD_CARDS = '+JSON.stringify({season:SEASON,teams})+';\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const date = JSON.parse(fs.readFileSync(path.join(ROOT,'assets/data/nba-2026-27-espn-rosters.json'),'utf8'))._meta.fetchedAt;
  const pool = buildPool(loadRoster(),date);
  if (!DRY_RUN) {
    const cards = serializeCards(pool);
    fs.writeFileSync(POOL_PATH, JSON.stringify(pool,null,2)+'\n');
    fs.writeFileSync(path.join(ROOT,'assets/js/build-cards.js'),cards);
  }
  console.log(pool.currentPoolReport);
}
