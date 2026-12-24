// Normalize both sides of every game before publishing a new static snapshot.
import assert from 'node:assert/strict';

const base = 'https://site.web.api.espn.com/apis/';
const teamsUrl = base + 'site/v2/sports/basketball/nba/teams';
const statsUrl = base + 'common/v3/sports/basketball/nba/statistics/byathlete?season=2027&seasontype=2&limit=1000&isqualified=false';
const abbr = a => ({ GS:'GSW', NO:'NOP', NY:'NYK', SA:'SAS', UTAH:'UTA', WSH:'WAS' }[a] || a);
const eastern = new Intl.DateTimeFormat('sv-SE', { timeZone:'America/New_York' });

async function getJson(url) {
  const r = await fetch(url, { signal:AbortSignal.timeout(30000), headers:{ Accept:'application/json' } });
  if (!r.ok) throw Error(url + ' HTTP ' + r.status);
  return r.json();
}

function requireSeason(s) {
  assert.equal(s?.year, 2027, 'Unexpected ESPN season');
  assert.equal(Number(s.type?.id ?? s.type), 2, 'Expected regular season');
}

function extractStats(payload) {
  requireSeason(payload.requestedSeason);
  assert.equal(payload.pagination.pages, 1);
  assert.equal(payload.pagination.count, payload.athletes.length);
  const columns = new Map(payload.categories.map(c => [c.name, c.names]));
  const stats = {};
  for (const row of payload.athletes) {
    const id = row.athlete.id;
    assert(!Object.hasOwn(stats, id), 'Duplicate stat line ' + id);
    const v = {};
    for (const c of row.categories) {
      const names = columns.get(c.name);
      assert.equal(names.length, c.values.length);
      names.forEach((key, i) => v[key] = c.values[i]);
    }
    stats[id] = {
      games:v.gamesPlayed, mins:v.minutes, pts:v.points, reb:v.rebounds, ast:v.assists,
      stl:v.steals, blk:v.blocks, tov:v.turnovers, fgm:v.fieldGoalsMade, fga:v.fieldGoalsAttempted,
      threeM:v.threePointFieldGoalsMade, threeA:v.threePointFieldGoalsAttempted,
      ftm:v.freeThrowsMade, fta:v.freeThrowsAttempted
    };
  }
  return stats;
}

const teamCodes = 'ATL BOS CLE NOP CHI DAL DEN GSW HOU LAC LAL MIA MIL MIN BKN NYK ORL IND PHI PHX POR SAC SAS OKC TOR UTA MEM WAS DET CHA'.split(' ');
const normalized = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/\b(jr|sr|ii|iii|iv)\b/g,'').replace(/[^a-z0-9]/g,'');

async function getNbaTeam(code) {
  const url = 'https://www.nba.com/team/' + (1610612737 + teamCodes.indexOf(code)) + '/roster';
  const response = await fetch(url, { signal:AbortSignal.timeout(30000), headers:{'User-Agent':'Mozilla/5.0'} });
  if (!response.ok) throw Error(url + ' HTTP ' + response.status);
  const data = (await response.text()).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]+?)<\/script>/);
  assert(data, 'Missing NBA team data for ' + code);
  return JSON.parse(data[1]).props.pageProps.team;
}

// NBA membership takes priority. Do not transfer stats across ambiguous names or teams.
export function reconcileRosters(snapshot, nbaTeams) {
  const excluded = [];
  for (const [team, list] of Object.entries(snapshot.teams)) {
    const {info, roster} = nbaTeams[team];
    assert.equal(info.TEAM_ABBREVIATION, team);
    assert.equal(info.SEASON_YEAR, '2026-27');
    const used = new Set();
    snapshot.teams[team] = roster.map(p => {
      const matches = list.filter(a => normalized(a.name) === normalized(p.PLAYER));
      assert(matches.length === 1, 'Review ESPN identity for ' + team + ' ' + p.PLAYER);
      const a = matches[0];
      used.add(a.espnId);
      return {espnId:a.espnId, nbaId:p.PLAYER_ID, name:a.name, nbaName:p.PLAYER,
        age:p.AGE, height:p.HEIGHT.replace('-', "'") + '"', pos:p.POSITION,
        exp:p.EXP === 'R' ? 0 : Number(p.EXP), debut:a.debut, headshot:a.headshot};
    }).sort((a,b) => a.name.localeCompare(b.name, 'en'));
    for (const a of list) if (!used.has(a.espnId)) excluded.push({team, name:a.name, espnId:a.espnId});
  }
  Object.assign(snapshot._meta, { source:'NBA team rosters + ESPN statistics and schedule',
    nbaRosterUrl:'https://www.nba.com/team/{teamId}/roster',
    nbaTeamIds:Object.fromEntries(teamCodes.map((team,i) => [team,1610612737+i])), espnOnly:excluded });
  return snapshot;
}

export async function fetchSeason(order) {
  const teams = (await getJson(teamsUrl)).sports[0].leagues[0].teams.map(e => e.team);
  assert.deepEqual(teams.map(t => abbr(t.abbreviation)).sort(), order.slice().sort());
  const fixtures = new Map();
  const rosters = {};
  const nbaTeams = {};
  const teamIds = {};
  const pending = teams.slice();
  async function worker() {
    while (pending.length) {
      const team = pending.shift();
      const code = abbr(team.abbreviation);
      const url = teamsUrl + '/' + team.id;
      const roster = await getJson(url + '/roster');
      nbaTeams[code] = await getNbaTeam(code);
      requireSeason(roster.season);
      assert.equal(abbr(roster.team.abbreviation), code);
      teamIds[code] = team.id;
      rosters[code] = roster.athletes.map(p => ({
        espnId:String(p.id), name:p.fullName, age:p.age, pos:p.position.abbreviation,
        height:p.displayHeight, exp:p.experience?.years ?? null, debut:p.debutYear ?? null,
        headshot:p.headshot?.href || ''
      }));
      const schedule = await getJson(url + '/schedule?season=2027&seasontype=2');
      requireSeason(schedule.season);
      for (const event of schedule.events) {
        const c = event.competitions[0];
        if (c.notes?.some(n => n.headline === 'NBA Cup Championship')) continue;
        assert.equal(Number(event.seasonType.id), 2);
        const side = kind => abbr(c.competitors.find(t => t.homeAway === kind).team.abbreviation);
        const game = { id:event.id, date:eastern.format(new Date(event.date)), home:side('home'), away:side('away') };
        if (!fixtures.has(game.id)) fixtures.set(game.id, { game, teams:[] });
        const match = fixtures.get(game.id);
        assert.deepEqual(match.game, game);
        match.teams.push(code);
      }
    }
  }
  await Promise.all(Array.from({ length:4 }, worker));
  const games = Array.from(fixtures.values(), ({game,teams}) => {
    assert.deepEqual(teams.sort(), [game.home, game.away].sort());
    return game;
  }).sort((a,b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const stats = extractStats(await getJson(statsUrl));
  const ordered = obj => Object.fromEntries(order.map(k => [k, obj[k]]));
  return reconcileRosters({
    _meta:{season:'2026-27', source:'ESPN', sourceUrl:teamsUrl, statsUrl,
      schedulePath:'/{teamId}/schedule?season=2027&seasontype=2', timeZone:'America/New_York',
      fetchedAt:new Date().toISOString(), teamIds:ordered(teamIds)},
    teams:ordered(rosters), stats, games
  }, nbaTeams);
}

export function validateSeason({ _meta, teams, stats, games }, order) {
  assert.equal(_meta.season, '2026-27');
  assert(Number.isFinite(Date.parse(_meta.fetchedAt)));
  assert.deepEqual(Object.keys(teams).sort(), order.slice().sort());
  const ids = new Set();
  const nbaIds = new Set();
  for (const roster of Object.values(teams)) {
    assert(roster.length >= 12 && roster.length <= 25, 'Invalid roster size');
    for (const p of roster) {
      assert(typeof p.espnId === 'string' && /^[1-9]\d*$/.test(p.espnId) && !ids.has(p.espnId), 'Invalid or duplicate player ' + p.name);
      assert(p.name && p.age >= 18 && p.age <= 50 && p.pos && p.height, 'Incomplete player ' + p.name);
      assert(Number.isInteger(p.nbaId) && p.nbaId > 0 && !nbaIds.has(p.nbaId), 'Invalid NBA ID ' + p.name);
      assert(Number.isInteger(p.exp) && p.exp >= 0 && p.exp < 30);
      nbaIds.add(p.nbaId);
      ids.add(p.espnId);
    }
  }
  assert(Object.keys(stats).filter(id => ids.has(id)).length >= ids.size * .75, 'Incomplete stat coverage');
  const statKeys = ['games','mins','pts','reb','ast','stl','blk','tov','fgm','fga','threeM','threeA','ftm','fta'];
  for (const [id, s] of Object.entries(stats)) {
    assert(statKeys.every(k => Number.isInteger(s[k]) && s[k] >= 0), 'Invalid totals for ' + id);
    assert(s.games > 0 && s.games <= 85 && s.mins <= s.games * 75);
    assert(s.threeM <= s.threeA && s.threeM <= s.fgm && s.fgm-s.threeM <= s.fga-s.threeA && s.ftm <= s.fta);
    assert.equal(s.pts, 2*s.fgm+s.threeM+s.ftm, 'Inconsistent points for ' + id);
  }
  assert.equal(games.length, 1230);
  assert.equal(new Set(games.map(g => g.id)).size, games.length);
  const schedule = Object.fromEntries(order.map(team => [team, []]));
  for (const g of games) {
    assert(typeof g.id === 'string' && /^[1-9]\d*$/.test(g.id) && Number.isSafeInteger(Number(g.id)), 'Invalid fixture ID');
    assert(/^\d{4}-\d{2}-\d{2}$/.test(g.date) && new Date(g.date).toISOString().slice(0,10) === g.date, 'Invalid fixture date');
    assert(g.home !== g.away && order.includes(g.home) && order.includes(g.away));
    const day = (Date.parse(g.date) - Date.parse(games[0].date)) / 86400000;
    assert(Number.isInteger(day) && day >= 0 && g.date >= '2026-10-01' && g.date < '2027-05-01');
    for (const team of [g.home,g.away]) {
      const list = schedule[team];
      assert(!list.length || list.at(-1).day < day, 'Duplicate or unsorted game for ' + team + ' ' + g.date);
      list.push({ opponent:team === g.home ? g.away : g.home, home:team === g.home,
        day, gameNum:Number(g.id), isB2B:list.at(-1)?.day === day - 1 });
    }
  }
  for (const list of Object.values(schedule)) {
    assert.equal(list.length, 82);
    // Cup knockout fixtures can shift a team to 40 or 42 home dates.
    assert(Math.abs(list.filter(g => g.home).length - 41) <= 1);
  }
  return schedule;
}
