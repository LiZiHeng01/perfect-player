// Build all 2026-27 runtime files from a fixed 2025-26 baseline and one validated snapshot.
// --refresh fetches updated rosters, stats and fixtures. --dry-run never modifies files.
import assert from 'node:assert/strict';
import { fetchSeason, validateSeason } from './espn-season.mjs';
import { buildPool, serializeCards } from './update_2026_27_build_pool.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOL_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(TOOL_DIR);

const ROSTER_PATH = path.join(ROOT, 'assets/js/hupu/script-01-2678-5hu3djrc-upload-1783494754597-12.js');
const RATINGS_PATH = path.join(ROOT, 'assets/js/current-player-ratings-2026.js');
const HTML_PATH = path.join(ROOT, 'nba-perfect-player.html');
const ESPN_CACHE_PATH = path.join(ROOT, 'assets/data/nba-2026-27-espn-rosters.json');
const DRAFT_CACHE_PATH = path.join(ROOT, 'assets/data/nba-2026-27-draft.json');
const REPORT_PATH = path.join(ROOT, 'assets/data/nba-2026-27-roster-report.json');
const PER_GAME_PATH = path.join(ROOT, 'assets/data/nba-2025-26-per-game.json');

const DRAFT_MANIFEST_PATH = path.join(ROOT, 'assets/data/official-headshot-manifest.json');
const SEASON = '2026-27';
const BASELINE_PATH = path.join(ROOT, 'assets/data/nba-2025-26-rating-baseline.json');
const SCHEDULE_PATH = path.join(ROOT,'assets/js/hupu/script-02-2678-gd4jvxrc-upload-1783494754597-15.js');
const REFRESH = process.argv.includes('--refresh');
const DRY_RUN = process.argv.includes('--dry-run');

const ATTRS = ['threePT', 'MID', 'FIN', 'DNK', 'HAN', 'PAS', 'PDEF', 'IDEF', 'BLK', 'REB', 'ATH', 'STR', 'CLU'];
const TEAM_ORDER = ['ATL','BKN','BOS','CHA','CHI','CLE','DAL','DEN','DET','GSW','HOU','IND','LAC','LAL','MEM','MIA','MIL','MIN','NOP','NYK','OKC','ORL','PHI','PHX','POR','SAC','SAS','TOR','UTA','WAS'];


// Undrafted 2026 players whose Chinese names are not yet in the historical roster CSVs.
const MANUAL_CNAMES = {
  'Trey Lyles':'特雷-莱尔斯', 'Rafael Castro':'拉斐尔-卡斯特罗', 'Michael Ajayi':'迈克尔-阿贾伊', 'Drew Peterson':'德鲁-彼得森',
  'Khalifa Diop':'哈利法-迪奥普', 'Zack Austin':'扎克-奥斯汀', 'John Ukomadu':'约翰-乌科马杜',
  'Tyreke Key':'泰里克-基', 'Jonas Aidoo':'乔纳斯-艾杜', 'Kobe Bufkin':'科比-巴夫金',
  'Cam Thomas':'卡姆-托马斯', 'Tarik Biberovic':'塔里克-比贝罗维奇', 'Bogoljub Markovic':'博戈柳布-马尔科维奇',
  'Kylan Boswell': '凯兰-博斯韦尔',
  'Tobe Awaka': '托比-阿瓦卡',
  'Jaylin Sellers': '杰林-塞勒斯',
  'Ernest Udeh Jr.': '欧内斯特-乌德-二世',
  'Alpha Diallo': '阿尔法-迪亚洛',
  'Graham Ike': '格雷厄姆-艾克',
  'Quadir Copeland': '卡迪尔-科普兰',
  'Lawson Lovering': '劳森-洛弗林',
  'AK Okereke': 'AK-奥克雷克',
  'Carson Cooper': '卡森-库珀',
  'Tre Donaldson': '特雷-唐纳森',
  'Malik Dia': '马利克-迪亚',
  'Jaden Akins': '贾登-阿金斯',
  'Josh Dix': '乔什-迪克斯',
  'Nate Bittle': '内特-比特尔',
  // The legacy roster stored this name in English (his dictionary entry uses "Mohamed Bamba").
  'Mo Bamba': '穆罕默德-班巴',
};

// Veterans who are on a 2026-27 roster but were not part of the 2025-26 525-man table.
const VETERAN_PROFILES = {
  'James Harden': {
    ovr: 84, pos: 'PG / SG', type: 'Crafty Offensive Engine',
    overrides: { threePT:86, MID:90, FIN:84, DNK:48, HAN:94, PAS:94, PDEF:62, IDEF:48, BLK:48, REB:58, ATH:70, STR:62, CLU:88 },
  },
  'DeMar DeRozan': {
    ovr: 81, pos: 'SG / SF', type: 'Mid-Range Maestro',
    overrides: { threePT:60, MID:95, FIN:88, DNK:55, HAN:92, PAS:78, PDEF:62, IDEF:48, BLK:40, REB:52, ATH:62, STR:62, CLU:88 },
  },
  'Jonathan Kuminga': {
    ovr: 78, pos: 'SF / PF', type: 'Explosive Two-Way Wing',
    overrides: { threePT:70, MID:74, FIN:88, DNK:93, HAN:80, PAS:62, PDEF:78, IDEF:70, BLK:62, REB:72, ATH:89, STR:79, CLU:70 },
  },
  'Ben Simmons': {
    ovr: 74, pos: 'PG / PF', type: 'Point Forward',
    overrides: { threePT:25, MID:45, FIN:78, DNK:65, HAN:82, PAS:86, PDEF:85, IDEF:82, BLK:68, REB:78, ATH:76, STR:80, CLU:55 },
  },
  'Mario Hezonja': {
    ovr: 72, pos: 'SF / SG', type: 'Versatile Wing',
    overrides: { threePT:80, MID:74, FIN:76, DNK:72, HAN:75, PAS:65, PDEF:68, IDEF:55, BLK:45, REB:60, ATH:72, STR:64, CLU:68 },
  },
  'Georges Niang': {
    ovr: 74, pos: 'PF / SF', type: 'Stretch Forward',
    overrides: { threePT:88, MID:74, FIN:74, DNK:35, HAN:76, PAS:68, PDEF:52, IDEF:52, BLK:42, REB:58, ATH:48, STR:68, CLU:70 },
  },
  'Brandon Williams': {
    ovr: 75, pos: 'PG / SG', type: 'Scoring Guard',
    overrides: { threePT:76, MID:80, FIN:82, DNK:74, HAN:82, PAS:72, PDEF:62, IDEF:50, BLK:42, REB:52, ATH:76, STR:56, CLU:74 },
  },
  'Grant Nelson': {
    ovr: 68, pos: 'PF / SF', type: 'Athletic Forward',
    overrides: { threePT:68, MID:64, FIN:74, DNK:72, HAN:68, PAS:58, PDEF:66, IDEF:64, BLK:62, REB:70, ATH:70, STR:68, CLU:60 },
  },
  'Arthur Kaluma': {
    ovr: 68, pos: 'SF / PF', type: 'Physical Wing',
    overrides: { threePT:70, MID:66, FIN:74, DNK:74, HAN:68, PAS:58, PDEF:68, IDEF:62, BLK:58, REB:66, ATH:72, STR:68, CLU:60 },
  },
  'Pete Nance': {
    ovr: 70, pos: 'PF / C', type: 'Stretch Big',
    overrides: { threePT:78, MID:70, FIN:72, DNK:62, HAN:70, PAS:62, PDEF:58, IDEF:60, BLK:58, REB:66, ATH:58, STR:68, CLU:66 },
  },
  'James Wiseman': {
    ovr: 71, pos: 'C', type: 'Athletic Rim Runner',
    overrides: { threePT:35, MID:55, FIN:82, DNK:80, HAN:65, PAS:40, PDEF:58, IDEF:72, BLK:72, REB:78, ATH:72, STR:78, CLU:60 },
  },
  'Tacko Fall': {
    ovr: 66, pos: 'C', type: 'Paint Protector',
    overrides: { threePT:25, MID:30, FIN:70, DNK:75, HAN:45, PAS:30, PDEF:40, IDEF:65, BLK:80, REB:76, ATH:45, STR:85, CLU:50 },
  },
  'Duop Reath': {
    ovr: 68, pos: 'C', type: 'Stretch Center',
    overrides: { threePT:76, MID:62, FIN:72, DNK:60, HAN:62, PAS:45, PDEF:50, IDEF:66, BLK:64, REB:70, ATH:52, STR:70, CLU:62 },
  },
  'Micah Potter': {
    ovr: 73, pos: 'C / PF', type: 'Stretch Center',
    overrides: { threePT:82, MID:70, FIN:78, DNK:68, HAN:70, PAS:55, PDEF:55, IDEF:72, BLK:70, REB:76, ATH:58, STR:74, CLU:70 },
  },
  'Leaky Black': {
    ovr: 70, pos: 'SF / PF', type: 'Defensive Wing',
    overrides: { threePT:68, MID:64, FIN:74, DNK:72, HAN:68, PAS:60, PDEF:76, IDEF:70, BLK:62, REB:68, ATH:72, STR:68, CLU:62 },
  },
  'Reece Beekman': {
    ovr: 69, pos: 'PG / SG', type: 'Defensive Guard',
    overrides: { threePT:64, MID:66, FIN:74, DNK:66, HAN:76, PAS:76, PDEF:74, IDEF:55, BLK:48, REB:52, ATH:74, STR:58, CLU:62 },
  },
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const number = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const normalizeName = value => String(value || '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[’‘]/g, "'")
  .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '')
  .replace(/[^a-z0-9]/g, '');

function loadDraftClass() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const marker = 'var DRAFT_CLASS_2026 = [';
  const start = html.indexOf(marker);
  if (start < 0) throw new Error('DRAFT_CLASS_2026 not found');
  const arrStart = html.indexOf('[', start);
  const arrEnd = html.indexOf('];', arrStart);
  return new Function('return (' + html.slice(arrStart, arrEnd + 1) + ')')();
}

function loadChineseNameDictionary() {
  const dict = new Map();
  const files = fs.readdirSync(path.join(ROOT, 'assets/data')).filter(name => /^rosters.*\.csv$/i.test(name));
  for (const file of files) {
    const lines = fs.readFileSync(path.join(ROOT, 'assets/data', file), 'utf8').split(/\r?\n/);
    for (const line of lines.slice(1)) {
      const cols = line.split(';');
      if (cols.length > 2 && cols[1] && cols[2]) {
        dict.set(normalizeName(cols[2]), cols[1].trim());
      }
    }
  }
  return dict;
}

function load2025_26Stats() {
  const perRows = JSON.parse(fs.readFileSync(PER_GAME_PATH, 'utf8')).rows || [];

  const perByName = new Map();

  const group = rows => {
    const map = new Map();
    for (const row of rows) {
      if (!row.player_id) continue;
      if (!map.has(row.player_id)) map.set(row.player_id, []);
      map.get(row.player_id).push(row);
    }
    return map;
  };
  const perGroups = group(perRows);

  for (const rows of perGroups.values()) {
    const total = rows.find(row => /^\d+TM$/.test(row.team_name_abbr || '')) ||
      rows.slice().sort((a, b) => number(b.games) - number(a.games))[0];
    if (total) perByName.set(normalizeName(total.name_display), total);
  }
  return perByName;
}

function positionGroup(pos) {
  const primary = String(pos || 'SF').split('/')[0].trim();
  return ['PG','SG','SF','PF','C'].includes(primary) ? primary : 'SF';
}

function parseHeightInches(height) {
  const match = String(height || '').match(/(\d+)\s*['′]\s*(\d+)/);
  if (!match) return 0;
  return number(match[1]) * 12 + number(match[2]);
}

function normalizeHeight(height) {
  const inches = parseHeightInches(height);
  if (!inches) return String(height || '').replace(/\s+/g, '');
  return Math.floor(inches / 12) + "'" + (inches % 12) + "'";
}

function newPlayerPosition(espnPos, draftPos, height) {
  const inches = parseHeightInches(height);
  const kind = draftPos === '后卫' || espnPos.startsWith('G') ? 'G'
    : draftPos === '中锋' || espnPos.startsWith('C') ? 'C'
    : draftPos === '前锋' || espnPos === 'F' ? 'F'
    : 'F';
  if (kind === 'C') return 'C';
  if (kind === 'G') return inches >= 78 ? 'SG / PG' : 'PG / SG';
  if (inches >= 83) return 'PF / C';
  if (inches >= 82) return 'PF / SF';
  return 'SF / PF';
}

function archetypeFor(pos) {
  const group = positionGroup(pos);
  if (group === 'PG') return 'Floor General';
  if (group === 'SG') return 'Shot Creator';
  if (group === 'SF') return 'Two-Way Wing';
  if (group === 'PF') return 'Modern Forward';
  return 'Rim Protector';
}

function draftPickOvr(pick) {
  if (pick <= 1) return 82;
  if (pick <= 3) return 83 - pick;       // 2 -> 81, 3 -> 80
  if (pick <= 8) return 79;
  if (pick <= 15) return 78;
  if (pick <= 22) return 77;
  if (pick <= 30) return 76;
  if (pick <= 40) return 73;
  if (pick <= 50) return 70;
  if (pick <= 60) return 68;
  return 67;
}

function undraftedOvr(age) {
  if (age <= 21) return 66;
  if (age <= 23) return 67;
  if (age <= 25) return 68;
  if (age <= 28) return 69;
  return 70;
}

function hashText(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return function random() {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildAttributes(targetOvr, pos, seedText, pool, overrides) {
  const group = positionGroup(pos);
  const candidates = pool
    .filter(player => positionGroup(player.pos) === group)
    .sort((a, b) => Math.abs(a.ovr - targetOvr) - Math.abs(b.ovr - targetOvr))
    .slice(0, 12);
  const random = mulberry32(hashText(seedText));
  const picked = [];
  const working = candidates.slice();
  while (picked.length < Math.min(3, working.length)) {
    const index = Math.floor(Math.pow(random(), 1.4) * working.length);
    picked.push(working.splice(index, 1)[0]);
  }
  const base = picked.length ? picked : candidates;
  const attrs = {};
  for (const key of ATTRS) {
    if (!base.length) {
      attrs[key] = clamp(Math.round(targetOvr - 3 + (random() * 6 - 3)), 25, 99);
    } else {
      const average = base.reduce((sum, player) => sum + number(player[key], targetOvr - 3), 0) / base.length;
      attrs[key] = clamp(Math.round(average + (random() * 5 - 2.5)), 25, 99);
    }
  }
  if (overrides) {
    for (const [key, value] of Object.entries(overrides)) {
      if (key in attrs) attrs[key] = clamp(Math.round(value), 25, 99);
    }
  }
  return attrs;
}

const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const json = obj => JSON.stringify(obj,null,2) + '\n';
const aliases = { egordemin:'egordmin', trevonscott:'trescott', ronaldholland:'ronholland', adamabal:'adamaalphabal' };

function priorStats(row) {
  if (!row || !Number(row.games)) return null;
  const attempts = Number(row.fga_per_g) + .44 * Number(row.fta_per_g);
  if (!attempts) return null;
  return {
    games:+row.games, minutes:+row.mp_per_g, pts:+row.pts_per_g, reb:+row.trb_per_g,
    ast:+row.ast_per_g, stl:+row.stl_per_g, blk:+row.blk_per_g, tov:+row.tov_per_g,
    ts:Number((row.pts_per_g / (2 * attempts)).toFixed(4))
  };
}

// Game tuning, never a reported NBA rating. Shrink low-volume estimates toward the fixed baseline.
function adjustRating(p, s) {
  if (!s || s.mins < 60) return;
  const weight = s.mins / (s.mins + 600);
  function blend(key, target, confidence=weight) {
    p[key] = clamp(Math.round(p[key] + confidence * clamp(target - p[key], -12, 12)), key === 'ovr' ? 65 : 25, 99);
  }
  const per36 = k => s[k] * 36 / s.mins;
  const impact = (s.pts + .65*s.reb + .95*s.ast + 1.4*(s.stl+s.blk) - .85*s.tov) / s.games;
  blend('ovr', 65 + .78 * impact);
  blend('REB', 38 + 4.4 * per36('reb'));
  blend('PAS', 42 + 5.8 * per36('ast'));
  blend('BLK', 36 + 23 * per36('blk'));
  if (s.threeA > 0) {
    blend('threePT', 35 + 95*s.threeM/s.threeA + 1.9*per36('threeA'), s.threeA/(s.threeA+160));
  }
  const twoA = s.fga - s.threeA;
  if (twoA > 0) blend('FIN', 22 + 92*(s.fgm-s.threeM)/twoA + .8*per36('fga'), twoA/(twoA+200));
}

async function setPhoto(player, athlete, draftPhoto, files) {
  const nbaPath = 'assets/images/Player/nba-official/' + athlete.nbaId + '.png';
  const espnPath = 'assets/images/Player/espn-current/' + athlete.espnId + '.png';
  const nbaUrl = 'https://cdn.nba.com/headshots/nba/latest/260x190/' + athlete.nbaId + '.png';
  const choices = [
    ...(draftPhoto ? [[draftPhoto.photoLocal,draftPhoto.photoUrl,'nba-official-draft-profile']] : []),
    [nbaPath,nbaUrl,'nba-official-headshot'], [espnPath,athlete.headshot,'espn-headshot']
  ];
  let selected = choices.find(([file]) => fs.existsSync(path.join(ROOT,file)));
  if (!selected && REFRESH) {
    for (const option of choices) {
      const [file,url] = option;
      if (!url || !/^https:\/\/(cdn\.nba\.com|a\.espncdn\.com)\//.test(url)) continue;
      const res = await fetch(url, {signal:AbortSignal.timeout(20000)});
      if (!res.ok) continue;
      const bytes = Buffer.from(await res.arrayBuffer());
      if (bytes.length < 5000 || bytes.length === 12430 || bytes.toString('hex',0,8) !== '89504e470d0a1a0a') continue;
      files.set(path.join(ROOT,file),bytes);
      selected = option;
      break;
    }
  }
  assert(selected, 'No local photo for ' + athlete.name + '. Run with --refresh');
  [player.photoLocal,player.photoUrl,player.photoSource] = selected;
}

async function main() {
  const snapshot = REFRESH ? await fetchSeason(TEAM_ORDER) : read(ESPN_CACHE_PATH);
  const schedule = validateSeason(snapshot,TEAM_ORDER);
  const baseline = read(BASELINE_PATH);
  assert.equal(baseline.length,525);
  const previous = new Map(baseline.map(p => [normalizeName(p.name),p]));
  const stats = load2025_26Stats();
  const cn = loadChineseNameDictionary();
  const draft = loadDraftClass();
  const picks = read(DRAFT_CACHE_PATH).picks;
  const photos = read(DRAFT_MANIFEST_PATH).draft2026;
  assert.equal(new Set(picks.map(p => p.pick)).size,60);
  const files = new Map();
  const teams = {}, samples = {}, priors = {}, missing = [], newPlayers = [];
  for (const team of TEAM_ORDER) {
    teams[team] = [];
    for (const a of snapshot.teams[team]) {
      const key = normalizeName(a.name);
      const old = previous.get(key);
      const profile = VETERAN_PROFILES[a.name];
      const photo = photos.find(p => p.nbaId === a.nbaId);
      const pick = photo && picks.find(p => p.pick === photo.pick);
      if (photo) assert.equal(normalizeName(pick.name),key,'Draft identity mismatch for ' + a.name);
      const info = pick && draft[pick.pick-1];
      const name = old?.name || a.name;
      const cname = MANUAL_CNAMES[a.name] || old?.cname || info?.cn || cn.get(key) || name;
      const pos = old?.pos || profile?.pos || newPlayerPosition(a.pos,info?.pos,a.height);
      const ovr = old?.ovr ?? profile?.ovr ?? (pick ? draftPickOvr(pick.pick) + (a.age>=23 ? 1 : a.age<=19 ? -1 : 0) : undraftedOvr(a.age));
      const ratings = old ? Object.fromEntries(ATTRS.map(k => [k,old[k]]))
        : buildAttributes(ovr,pos,a.espnId,baseline,profile?.overrides);
      const s = snapshot.stats[a.espnId];
      const prior = a.exp ? priorStats(stats.get(aliases[key] || key)) : null;
      if (prior) priors[a.espnId] = prior;
      if (s) samples[a.espnId] = s;
      else missing.push({ team, name, espnId:a.espnId });
      const player = {
        team, name, cname, pos, height:normalizeHeight(a.height), type:old?.type || profile?.type || archetypeFor(pos),
        ovr, ...ratings, age:a.age, _age:a.age, _enterYear:a.exp ? (a.debut || 2026-a.exp) : 2026,
        experience:a.exp, espnId:a.espnId, nbaId:a.nbaId, draftPick:pick?.pick,
        ratingSeason:SEASON, ratingBasis:s?.mins >= 60 ? '2026-27-blended' : (old?.ratingBasis || (pick ? 'draft-estimate' : 'profile-estimate')),
        ratingSampleGames:s?.games || 0, ratingSampleMinutes:s?.mins || 0
      };
      adjustRating(player,s);
      if (!old) newPlayers.push({team,name,cname,ovr:player.ovr,basis:player.ratingBasis});
      await setPhoto(player,a,photo,files);
      teams[team].push(player);
    }
    teams[team].sort((a,b) => b.ovr-a.ovr);
  }
  const all = Object.values(teams).flat();
  const meta = {
    season:SEASON, generated:snapshot._meta.fetchedAt.slice(0,10), fetchedAt:snapshot._meta.fetchedAt,
    players:all.length, teams:TEAM_ORDER.length, rookies:all.filter(p=>p.experience===0).length,
    games:snapshot.games.length, firstDate:snapshot.games[0].date,
    seasonMatches:Object.keys(samples).length, noSeasonGames:missing.length,
    blended:all.filter(p=>p.ratingBasis==='2026-27-blended').length,
    priorMatches:Object.keys(priors).length, returningPlayers:all.length-newPlayers.length,
    sources:snapshot._meta
  };
  const pool = buildPool(teams, meta.fetchedAt);
  files.set(ESPN_CACHE_PATH,json(snapshot));
  files.set(REPORT_PATH,json({ _meta:meta, teams:Object.fromEntries(TEAM_ORDER.map(t=>[t,teams[t].length])),
    missingSeasonStats:missing, newPlayers, espnOnly:snapshot._meta.espnOnly }));
  const header = '/* Generated by tools/update_2026_27_rosters.mjs */\n';
  files.set(ROSTER_PATH,header+'const NBA2K_DATA = '+JSON.stringify(teams,null,2)+';\nconst NBA2K_TEAMS = Object.keys(NBA2K_DATA);\n');
  files.set(RATINGS_PATH,header+'window.NBA_CURRENT_RATINGS_2026_META = window.NBA_2026_27_ROSTERS_META = '+JSON.stringify(meta,null,2)+';\n'+
    'window.PP_SEASON_TOTALS = '+JSON.stringify(samples)+';\nwindow.PP_PRIOR_SEASON = '+JSON.stringify(priors)+';\nwindow.NBA_2026_27_ROSTERS_APPLIED = true;\n');
  files.set(SCHEDULE_PATH,header+'const NBA2K_SCHEDULE = '+JSON.stringify(schedule,null,2)+';\n');
  files.set(path.join(ROOT,'assets/data/perfect-player-pool.json'),json(pool));
  files.set(path.join(ROOT,'assets/js/build-cards.js'),serializeCards(pool));
  // Pin all data scripts to this snapshot, including multiple updates on the same day.
  const version = Date.parse(meta.fetchedAt);
  for (const page of [HTML_PATH,path.join(ROOT,'index.html')]) {
    const html = fs.readFileSync(page,'utf8');
    let referenced = 0;
    const updated = html.replace(/src="(assets\/js\/[^"?]+\.js)(?:\?v=\d+)?"/g,(match,src) => {
      if (!files.has(path.join(ROOT,src))) return match;
      referenced++;
      return 'src="'+src+'?v='+version+(src==='assets/js/build-cards.js'?'2':'')+'"';
    });
    assert.equal(referenced,page===HTML_PATH?4:3,'Missing data scripts in '+page);
    if (html!==updated) files.set(page,updated);
  }
  if (!DRY_RUN) {
    for (const [file,content] of files) fs.writeFileSync(file+'.tmp',content);
    for (const file of files.keys()) fs.renameSync(file+'.tmp',file);
  }
  const {sources,...summary} = meta;
  console.log(DRY_RUN?'Validated, no writes':'Updated', summary);
}
await main();
