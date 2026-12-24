// Standalone short games. Inputs are read-only snapshots. Saves contain IDs and results only.
'use strict';
window.createPickup = function createPickup(league, cards, random = Math.random) {
  const positions=['PG','SG','SF','PF','C'];
  const teams=Object.keys(league);
  const east=new Set('ATL BOS BKN CHA CHI CLE DET IND MIA MIL NYK ORL PHI TOR WAS'.split(' '));
  const pick=list=>list[Math.floor(random()*list.length)];
  function shuffle(list) {
    const copy=list.slice();
    for(let i=copy.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [copy[i],copy[j]]=[copy[j],copy[i]];
    }
    return copy;
  }
  const rank=(a,b)=>b.ovr-a.ovr;
  const current=Object.values(league).flat().map(p=>{
    const [feet,inches]=p.height.match(/\d+/g).map(Number);
    return {...p,id:'n'+p.nbaId,cm:Math.round((feet*12+inches)*2.54),
      conf:east.has(p.team)?'东部':'西部',roles:p.pos.split('/').map(s=>s.trim())};
  }).sort(rank);
  const byId=new Map(current.map(p=>[p.id,p]));
  const player=id=>byId.get(id);
  const historical=Object.values(cards.teams).flatMap(team=>{
    const code=player('n'+team.players[0]).team;
    return team.historicalPlayers.map(p=>{
      const a=p.attrs;
      const roles=[...new Set([positions[p.pos-1],positions[p.pos2-1]].filter(Boolean))];
      return {id:'h'+p.uid,nbaId:p.nbaId,name:p.nameEn,cname:p.nameCn,roles,team:code,photoLocal:p.photoLocal,
        ovr:p.rating,threePT:a.shotExt,MID:a.shotInt,PAS:a.pass,FIN:Math.round((a.shotInt+a.physique)/2),REB:a.reb,
        PDEF:Math.round((a.stl+a.speed)/2),IDEF:Math.round((a.blk+a.reb)/2),ATH:Math.round((a.speed+a.physique)/2)};
    });
  }).sort(rank);
  for(const p of historical) byId.set(p.id,p);
  const pools={current,historical};
  const poolNames={current:'现役球员',historical:'历史巅峰'};
  const inPool=(pool,id)=>Object.hasOwn(pools,pool) && pools[pool].includes(player(id));
  const different=ids=>new Set(ids.map(id=>player(id).nbaId)).size===ids.length;

  // A short-game model for five starters. Neither a change to career ratings nor an NBA result.
  const strategies=['外线投射','冲击篮下','防守反击'];
  function strength(ids,style) {
    const five=ids.map(player);
    const avg=k=>five.reduce((sum,p)=>sum+p[k],0)/five.length;
    const scheme=[.72*avg('threePT')+.28*avg('PAS'),.68*avg('FIN')+.32*avg('REB'),
      (avg('PDEF')+avg('IDEF')+avg('ATH'))/3][style];
    return Math.round((.7*avg('ovr')+.3*scheme)*10)/10;
  }
  function match(a,b,home,planA,planB) {
    const edge=planA===planB?0:(planA+1)%3===planB?3:-3;
    const diff=strength(a,planA)-strength(b,planB)+edge+(home?2:-2);
    const score=margin=>Math.round(111+margin*.78+20*(random()+random()-1));
    let left=score(diff),right=score(-diff);
    const ot=left===right;
    if(ot) {
      const win=random()<.5;
      left+=win?11:8;
      right+=win?8:11;
    }
    return {left,right,home,ot,planA,planB};
  }
  const validGame=g=>[g.left,g.right].every(v=>Number.isInteger(v)&&v>0) && g.left!==g.right &&
    [g.planA,g.planB].every(n=>Number.isInteger(n)&&n>=0&&n<3) && typeof g.home==='boolean';
  const wins=games=>games.filter(g=>g.left>g.right).length;

  // Blind picks accept either listed position. Repeated historical identities are excluded.
  function choices(r,team=r.team) {
    const used=r.picks.filter(Boolean).map(id=>player(id).nbaId);
    return pools[r.pool].filter(p=>p.team===team && !used.includes(p.nbaId) &&
      p.roles.some(role=>!r.picks[positions.indexOf(role)]));
  }
  function nextTeam(r) {
    const eligible=teams.filter(t=>!r.seen.includes(t) && choices(r,t).length);
    r.team=pick(eligible);
    r.seen.push(r.team);
  }
  function blindStart(pool) {
    const r={pool,picks:Array(5).fill(null),seen:[],team:null,rerolls:2,style:0,games:[]};
    nextTeam(r);
    return r;
  }
  function reroll(r) {
    if(!r.team || r.rerolls<=0) return false;
    r.rerolls--;
    nextTeam(r);
    return true;
  }
  function lock(r,id,role) {
    const i=positions.indexOf(role);
    if(i<0 || r.picks[i] || !choices(r).some(p=>p.id===id && p.roles.includes(role))) return false;
    r.picks[i]=id;
    if(r.picks.includes(null)) nextTeam(r);
    else r.team=null;
    return true;
  }
  function season(r) {
    if(r.team || r.games.length || r.picks.some(id=>!id)) return false;
    const picked=new Set(r.picks.map(id=>player(id).nbaId));
    const rivals={};
    for(const team of teams) {
      const rest=current.filter(p=>p.team===team && !picked.has(p.nbaId));
      const starters=positions.map(role=>{
        const i=rest.findIndex(p=>p.roles.includes(role));
        return rest.splice(Math.max(0,i),1)[0].id;
      });
      const plan=[0,1,2].sort((a,b)=>strength(starters,b)-strength(starters,a))[0];
      rivals[team]={starters,plan};
    }
    const fixtures=shuffle([...teams,...teams,...shuffle(teams).slice(0,22)]);
    r.games=fixtures.map((team,i)=>{
      const {starters,plan}=rivals[team];
      return {...match(r.picks,starters,i%2===0,r.style,plan),team};
    });
    return true;
  }
  function validBlind(r) {
    if(!Object.hasOwn(pools,r.pool) || ![0,1,2].includes(r.rerolls) || ![0,1,2].includes(r.style) ||
       r.picks.length!==5 || !r.picks.every((id,i)=>id===null || (inPool(r.pool,id) && player(id).roles.includes(positions[i])))) return false;
    const ids=r.picks.filter(Boolean);
    const chosen=ids.map(id=>player(id).team);
    return different(ids) && new Set(chosen).size===ids.length && chosen.every(t=>r.seen.includes(t)) &&
      new Set(r.seen).size===r.seen.length && r.seen.every(t=>teams.includes(t)) &&
      r.seen.length===Math.min(ids.length+1,5)+2-r.rerolls &&
      (ids.length===5 ? r.team===null : r.team===r.seen.at(-1) && !chosen.includes(r.team) && choices(r).length>0) &&
      (r.games.length===0 || (ids.length===5 && r.games.length===82 && r.games.every(g=>validGame(g) && teams.includes(g.team))));
  }

  // Two captains. Each position has six eligible players even before the optional bans.
  const order=[0,1,1,0,0,1,1,0,0,1];
  const finished=r=>wins(r.games)===4 || r.games.length-wins(r.games)===4;
  const banning=r=>r.bans.length<r.banCount;
  const turn=r=>r.first^(banning(r)?r.bans.length:order[r.picks.length]);
  function draftStart(pool,first,banCount) {
    const board=[],used=new Set();
    for(const role of positions) {
      const candidates=pools[pool].filter(p=>p.roles[0]===role && !used.has(p.nbaId));
      // Keep a mix of stars and role players. Multiple career stints count as one person.
      const list=[...shuffle(candidates.slice(0,7)),...shuffle(candidates.slice(7,24)),...candidates.slice(24)];
      let count=0;
      for(const p of list) {
        if(used.has(p.nbaId) || (count>=2 && candidates.indexOf(p)<7)) continue;
        used.add(p.nbaId);
        board.push(p.id);
        if(++count===6) break;
      }
    }
    return {pool,first,banCount,board,bans:[],picks:[],games:[],plans:[0,0]};
  }
  function lineup(r,side) {
    const ids=r.picks.filter((_,i)=>(order[i]^r.first)===side);
    return positions.map(role=>ids.find(id=>player(id).roles[0]===role));
  }
  function available(r) {
    if(r.picks.length===10) return [];
    const taken=lineup(r,turn(r));
    return r.board.filter(id=>!r.bans.includes(id) && !r.picks.includes(id) &&
      !taken[positions.indexOf(player(id).roles[0])]).map(player).sort(rank);
  }
  function draftPick(r,id) {
    if(!available(r).some(p=>p.id===id)) return false;
    (banning(r)?r.bans:r.picks).push(id);
    return true;
  }
  function playNext(r) {
    if(r.picks.length!==10 || finished(r)) return false;
    const home=[0,1,4,6].includes(r.games.length) === (r.first===1);
    r.games.push(match(lineup(r,0),lineup(r,1),home,...r.plans));
    return true;
  }
  function validDraft(r) {
    if(![0,1].includes(r.first) || ![0,2].includes(r.banCount) || r.board.length!==30 ||
       !r.board.every(id=>inPool(r.pool,id)) || !different(r.board) ||
       !positions.every(role=>r.board.filter(id=>player(id).roles[0]===role).length===6) ||
       r.plans.length!==2 || !r.plans.every(s=>[0,1,2].includes(s)) || r.bans.length>r.banCount ||
       r.picks.length>10 || r.games.length>7 || (r.games.length && r.picks.length!==10)) return false;
    const replay={...r,bans:[],picks:[],games:[]};
    for(const id of r.bans) if(!draftPick(replay,id)) return false;
    if(r.picks.length && banning(replay)) return false;
    for(const id of r.picks) if(!draftPick(replay,id)) return false;
    for(const g of r.games) {
      if(finished(replay) || !validGame(g)) return false;
      replay.games.push(g);
    }
    return true;
  }

  // Use one Beijing date and a stable player order for every daily challenge.
  const day=(now=Date.now())=>new Date(now+8*3600000).toISOString().slice(0,10);
  const dailyPool=current.slice().sort((a,b)=>a.nbaId-b.nbaId);
  const dailyId=date=>dailyPool[(Date.parse(date)/86400000*137+19)%dailyPool.length].id;
  const clues=(p,target)=>[p.team===target.team,p.conf===target.conf,p.roles[0]===target.roles[0],
    Math.sign(target.age-p.age),Math.sign(target.cm-p.cm)];
  const solved=r=>r.attempts.includes(r.target);
  const ended=r=>solved(r) || r.attempts.length===8;
  function guessStart(daily,previous) {
    const date=daily?day():null;
    return {date,target:daily?dailyId(date):pick(current.filter(p=>p.id!==previous)).id,attempts:[],assisted:false};
  }
  function guess(r,id) {
    if(ended(r) || r.attempts.includes(id) || !inPool('current',id)) return false;
    r.attempts.push(id);
    return true;
  }
  function remaining(r) {
    const feedback=r.attempts.map(id=>[player(id),clues(player(id),player(r.target))]);
    return current.filter(p=>!r.attempts.includes(p.id) &&
      feedback.every(([past,shown])=>clues(past,p).every((v,i)=>v===shown[i])));
  }
  function validGuess(r,daily) {
    return inPool('current',r.target) && r.attempts.length<=8 && typeof r.assisted==='boolean' &&
      new Set(r.attempts).size===r.attempts.length && r.attempts.every(id=>inPool('current',id)) &&
      (!solved(r) || r.attempts.at(-1)===r.target) &&
      (daily ? r.date===day() && dailyId(r.date)===r.target : r.date===null);
  }
  return {positions,strategies,player,current,historical,poolNames,strength,wins,choices,blindStart,reroll,lock,season,validBlind,
    draftStart,available,draftPick,playNext,lineup,turn,banning,finished,validDraft,
    day,clues,solved,ended,guessStart,guess,remaining,validGuess};
};
