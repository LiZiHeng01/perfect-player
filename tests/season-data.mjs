// Offline checks for the snapshot and all published projections of it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { validateSeason, reconcileRosters } from '../tools/espn-season.mjs';
import { buildPool, serializeCards } from '../tools/update_2026_27_build_pool.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));
const read = name => fs.readFileSync(path.join(root,'assets',name),'utf8');
const json = name => JSON.parse(read('data/'+name+'.json'));
const snapshot = json('nba-2026-27-espn-rosters');
const report = json('nba-2026-27-roster-report');
const teams = Object.keys(snapshot.teams);
assert.equal(teams.length,30);
const schedule = validateSeason(snapshot,teams);

function invalid(change) {
  const broken = structuredClone(snapshot);
  change(broken);
  assert.throws(()=>validateSeason(broken,teams));
}
invalid(s => s.teams.ATL.push({...s.teams.BOS[0]}));
invalid(s => s.teams.ATL[0].nbaId = s.teams.BOS[0].nbaId);
invalid(s => s.games.pop());
invalid(s => s.games[0].id = s.games[1].id);
invalid(s => s.games[0].away = s.games[0].home);
invalid(s => s.games[0].date = '2026-11-31');
invalid(s => s._meta.season = '2025-26');
invalid(s => Object.values(s.stats)[0].pts++);
invalid(s => delete Object.values(s.stats)[0].ast);
invalid(s => s.stats = {});
const duplicateNames = {teams:{ATL:[{name:'Player Jr.'},{name:'Player'}]}};
assert.throws(()=>reconcileRosters(duplicateNames,{ATL:{
  info:{TEAM_ABBREVIATION:'ATL',SEASON_YEAR:'2026-27'}, roster:[{PLAYER:'Player'}]
}}),/Review ESPN identity/);

const context = {window:{}};
const runtime = vm.runInNewContext([
  read('js/hupu/script-01-2678-5hu3djrc-upload-1783494754597-12.js'),
  read('js/hupu/script-02-2678-gd4jvxrc-upload-1783494754597-15.js'),
  read('js/current-player-ratings-2026.js'),
  'JSON.stringify({roster:NBA2K_DATA, schedule:NBA2K_SCHEDULE, ...window})'
].join('\n'),context);
const data = JSON.parse(runtime);
assert.deepEqual(data.schedule,schedule);
assert.deepEqual(data.NBA_2026_27_ROSTERS_META,report._meta);
assert.deepEqual(report._meta.sources,snapshot._meta);
assert.equal(data.NBA_2026_27_ROSTERS_META.fetchedAt,snapshot._meta.fetchedAt);
const active = Object.values(data.roster).flat();
assert.equal(active.length,report._meta.players);
assert.equal(active.length,Object.values(snapshot.teams).flat().length);
assert.equal(new Set(active.map(p=>p.nbaId)).size,active.length);
const idsWithStats=active.filter(p=>snapshot.stats[p.espnId]).map(p=>p.espnId);
assert.deepEqual(data.PP_SEASON_TOTALS,Object.fromEntries(idsWithStats.map(id=>[id,snapshot.stats[id]])));
assert.equal(report.missingSeasonStats.length,active.length-idsWithStats.length);
for(const p of active) {
  const row=snapshot.teams[p.team].find(a=>a.nbaId===p.nbaId);
  assert(row && row.espnId===p.espnId && row.age===p.age && row.exp===p.experience);
  const totals=snapshot.stats[p.espnId];
  assert.equal(p.ratingBasis==='2026-27-blended',totals?.mins>=60);
  assert.equal(p.ratingSampleGames,totals?.games || 0);
  for(const k of ['ovr','threePT','MID','FIN','DNK','HAN','PAS','PDEF','IDEF','BLK','REB','ATH','STR','CLU']) {
    assert(Number.isInteger(p[k]) && p[k]>=0 && p[k]<=99,p.name+' '+k);
  }
}
const pool = buildPool(data.roster,snapshot._meta.fetchedAt);
assert.deepEqual(pool,json('perfect-player-pool'));
assert.equal(serializeCards(pool),read('js/build-cards.js'));
console.log({teams:teams.length,active:active.length,realSamples:idsWithStats.length,games:snapshot.games.length,rejectedInvalidInputs:11});
