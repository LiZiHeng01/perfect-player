import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {eraScript} from '../tools/build-eight-era.mjs';

const read=file=>fs.readFileSync(new URL('../assets/js/'+file,import.meta.url),'utf8');
assert.equal(read('eight-era.js').replaceAll('\r\n','\n'),eraScript());
const ctx=vm.createContext({window:{}});
const league=vm.runInContext(read('hupu/script-01-2678-5hu3djrc-upload-1783494754597-12.js')+';NBA2K_DATA',ctx);
for(const f of ['current-player-ratings-2026','build-cards','pickup','eight-era','eight-games']) vm.runInContext(read(f+'.js'),ctx);
const w=ctx.window;
let seed=8181;
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const snapshot=()=>JSON.stringify([league,w.PP_BUILD_CARDS,w.PP_EIGHT_ERA,w.PP_SEASON_TOTALS]);
const before=snapshot();
const make=roll=>w.createEightGames(w.createPickup(league,w.PP_BUILD_CARDS),w.PP_EIGHT_ERA,w.PP_KOBE_2006,w.PP_SEASON_TOTALS,roll);
const g=make(rng);
const pick=arr=>arr[Math.floor(rng()*arr.length)];
assert.equal(g.kobe.nbaId,977);
assert.equal(g.kobe.ovr,92);
for(const p of g.roster) {
  for(const k of ['FIN','MID','threePT','PDEF','IDEF']) assert(Number.isFinite(p[k]),p.name+' '+k);
}
const all=w.createPickup(league,w.PP_BUILD_CARDS).historical;
for(const p of g.legends.slice(1)) {
  assert.equal(p.ovr,Math.max(...all.filter(v=>p.nbaId===v.nbaId).map(v=>v.ovr)));
}
assert.equal(w.PP_EIGHT_ERA[977].length,10);
const sure=make(()=>0);
const tied=sure.startClutch(6);
tied.late=true;
assert(sure.clutchPlay(tied,1));
assert(tied.extra && !tied.done && tied.time===50);
assert(sure.clutchPlay(tied,1));
assert(tied.done && tied.a>tied.b && !sure.clutchPlay(tied,0));
const miss=make(()=>.999);
const lastShot=miss.startClutch(2);
lastShot.late=true;
assert(miss.clutchPlay(lastShot,1) && lastShot.extra && !lastShot.done);
assert(miss.clutchPlay(lastShot,0) && lastShot.done && lastShot.a===lastShot.b);
assert(!miss.clutchPlay(lastShot,1));
const results=Array.from({length:8},()=>new Set());
for(let j=0;j<200;j++) for(let i=0;i<8;i++){
  const r=g.startClutch(i);
  assert(g.validClutch(r));
  if(!r.away) {
    assert(g.pause(r));
    assert(!g.pause(r));
  }
  while(!r.done) {
    const clock=r.time,extra=r.extra,score=r.a+r.b;
    if(!r.away && !extra) r.late=rng()<.3;
    const options=g.options(r);
    const k=Math.floor(rng()*options.length);
    assert(g.clutchPlay(r,k));
    assert(r.time<clock || (!extra && r.extra));
    assert(r.a+r.b-score>=0 && r.a+r.b-score<=3);
    assert(g.validClutch(r));
    assert(r.log.length<50);
  }
  assert.equal(r.time,0);
  results[i].add(r.a>r.b);
}
assert(results.every(set=>set.size===2));
const versions=g.roster.filter(p=>p.nbaId===2544);
assert(versions.length>1);
assert(!g.validSolo(g.startSolo(versions[0].id,versions[1].id)));
for(let i=0;i<300;i++){
  const a=pick(g.roster),b=pick(g.roster.filter(p=>p.nbaId!==a.nbaId));
  const r=g.startSolo(a.id,b.id,true);
  while(!g.soloOver(r)){
    const side=r.turn;
    assert(g.soloPlay(r,pick([0,1,2])));
    assert.equal(r.turn,1-side);
    assert(g.validSolo(r));
    assert(r.log.length<200);
  }
  assert(Math.max(...r.score)>=11 && Math.max(...r.score)<=12);
  assert(!g.soloPlay(r,0));
}
let checkedBlocked=false;
for(const pool of ['current','era']) {
  const patterns=new Set();
  for(let i=0;i<100;i++){
    const r=g.startGrid(pool);
    patterns.add([r.teams,r.columns].join());
    assert(g.validGrid(r));
    if(pool==='era') assert.equal(r.teams[0],'LAL');
    const sol=g.solution(r);
    assert.equal(new Set(sol).size,9);
    assert.equal(new Set(sol.map(id=>g.player(id).nbaId)).size,9);
    const wrong=g.books[pool].find(p=>!g.matches(r,0,p.id));
    assert.equal(g.submit(r,wrong.id),'wrong');
    assert.equal(r.wrong,1);
    for(let j=0;j<9;j++){
      const id=sol[j],e=g.matches(r,j,id),rule=g.criteria[r.columns[j%3]];
      if(!checkedBlocked) {
        for(const candidate of g.books[pool]) {
          if(!g.matches(r,j,candidate.id)||r.answers.includes(candidate.id)) continue;
          const probe=structuredClone(r);
          const before=structuredClone(probe);
          if(g.submit(probe,candidate.id)==='blocked') {
            assert.deepEqual(probe,before);
            checkedBlocked=true;
            break;
          }
        }
      }
      assert.equal(e.team,r.teams[Math.floor(j/3)]);
      assert(e[rule.key]>=rule.min && e.gp>=(pool==='era'?20:10));
      assert.equal(g.submit(r,id,j===8),'correct');
      assert(g.validGrid(r));
      assert.equal(g.submit(r,id),'invalid');
    }
    assert(g.gridOver(r));
    assert.equal(g.points(r),75);
  }
  assert(patterns.size>20);
}
assert(checkedBlocked);
assert.equal(snapshot(),before);
console.log('8 levels / 1600 endings, 300 duels, 200 solvable grids, source data unchanged');
