'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const window={};
const ctx=vm.createContext({window});
const read=file=>fs.readFileSync(path.join(__dirname,'../assets/js',file),'utf8');
const league=vm.runInContext(read('hupu/script-01-2678-5hu3djrc-upload-1783494754597-12.js')+';NBA2K_DATA',ctx);
vm.runInContext(read('build-cards.js')+'\n'+read('pickup.js'),ctx);
let seed=20261224;
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const m=window.createPickup(league,window.PP_BUILD_CARDS,rng);
const sample=list=>list[Math.floor(rng()*list.length)];
const all=JSON.stringify([league,window.PP_BUILD_CARDS]);
const identities=ids=>new Set(ids.map(id=>m.player(id).nbaId)).size;
for(const pool of ['current','historical']){
  for(let i=0;i<150;i++){
    const blind=m.blindStart(pool);
    const switches=[0,1,2][i%3];
    for(let j=0;j<5;j++){
      if(j===4) {
        for(let k=0;k<switches;k++) assert(m.reroll(blind));
        if(switches===2) assert.equal(m.reroll(blind),false);
      }
      const p=sample(m.choices(blind));
      const role=sample(p.roles.filter(pos=>!blind.picks[m.positions.indexOf(pos)]));
      assert(m.lock(blind,p.id,role));
      assert(!m.lock(blind,p.id,role));
      assert(m.validBlind(blind));
    }
    assert.equal(identities(blind.picks),5);
    assert.equal(new Set(blind.seen).size,5+switches);
    assert(m.season(blind));
    assert(!m.season(blind));
    assert.equal(blind.games.length,82);
    assert.equal(blind.games.filter(g=>g.home).length,41);
    assert.equal(new Set(blind.games.map(g=>g.team)).size,30);
    assert(m.validBlind(blind));
    const draft=m.draftStart(pool,i%2,i%3===0?0:2);
    assert(m.validDraft(draft));
    assert(!m.playNext(draft));
    while(m.banning(draft)) {
      const id=sample(m.available(draft)).id;
      assert(m.draftPick(draft,id));
      assert(!m.draftPick(draft,id));
    }
    for(const turn of [0,1,1,0,0,1,1,0,0,1]){
      assert.equal(m.turn(draft),turn^draft.first);
      assert(m.draftPick(draft,sample(m.available(draft)).id));
      assert(m.validDraft(draft));
    }
    assert.equal(identities(draft.picks),10);
    assert(m.lineup(draft,0).every(Boolean) && m.lineup(draft,1).every(Boolean));
    while(!m.finished(draft)) assert(m.playNext(draft));
    assert(!m.playNext(draft));
    assert(m.validDraft(draft));
    assert(!m.validDraft({...draft,games:draft.games.concat(draft.games[0])}));
    assert(!m.validDraft({...draft,picks:[...draft.picks.slice(0,9),draft.picks[0]]}));
    assert(!m.validBlind({...blind,picks:draft.picks.slice(0,4)}));
  }
}
assert.equal(m.day(Date.parse('2026-12-24T15:59:59Z')),'2026-12-24');
assert.equal(m.day(Date.parse('2026-12-24T16:00:00Z')),'2026-12-25');
const daily=m.guessStart(true);
assert.equal(daily.target,m.guessStart(true).target);
assert(m.validGuess(daily,true));
assert(!m.validGuess({...daily,date:'2000-01-01'},true));
assert.equal(m.current.find(p=>p.team==='LAL').conf,'西部');
assert.equal(m.current.find(p=>p.team==='BOS').conf,'东部');
assert.equal(new Set(m.current.filter(p=>p.conf==='东部').map(p=>p.team)).size,15);
assert(m.current.every(p=>Number.isInteger(p.cm) && p.cm>150 && p.cm<250));
for(const target of m.current) {
  const r={...m.guessStart(false),target:target.id};
  const wrong=sample(m.current.filter(p=>p.id!==target.id));
  assert(m.guess(r,wrong.id));
  assert(!m.guess(r,wrong.id));
  assert(m.remaining(r).includes(target));
  assert(!m.remaining(r).includes(wrong));
  assert(m.guess(r,target.id));
  assert(m.solved(r) && m.ended(r) && m.validGuess(r,false));
  assert(!m.guess(r,sample(m.current).id));
}
assert.equal(JSON.stringify([league,window.PP_BUILD_CARDS]),all);
console.log('300 blind seasons, 300 drafts, '+m.current.length+' clue targets, input snapshots unchanged');
