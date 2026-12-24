'use strict';
// Three isolated games. Only read the reference rosters, never write into career state.
window.createEightGames=function createEightGames(pickup,era,ratings,totals,random=Math.random) {
  // The same legend can be available on multiple teams. Keep their top-rated card.
  const byLegend=new Map();
  for(const p of pickup.historical) {
    if(!byLegend.has(p.nbaId) || p.ovr>byLegend.get(p.nbaId).ovr) byLegend.set(p.nbaId,p);
  }
  const histories=[...byLegend.values()];
  const kobe={...histories.find(p=>p.nbaId===977),...ratings,id:'kb8',team:'LAL'};
  const legends=[kobe,...histories.filter(p=>p.nbaId!==977)];
  const roster=[...legends,...pickup.current];
  const lookup=new Map(roster.map(p=>[p.id,p]));
  const player=id=>lookup.get(id);
  const choose=list=>list[Math.floor(random()*list.length)];
  const shuffle=list=>{
    const result=list.slice();
    for(let i=result.length-1;i>0;i--) {
      const j=Math.floor(random()*(i+1));
      [result[i],result[j]]=[result[j],result[i]];
    }
    return result;
  };
  const pct=n=>Math.round(Math.max(10,Math.min(93,n)));
  const roll=chance=>random()*100<chance;
  const three=i=>[0,1,2].includes(i);
  const type=id=>id==='kb8'?'8 号 · 2005–06':id.startsWith('h')?'历史巅峰':'现役';

  // Only the first two starting situations use documented scores. The rest are original puzzles.
  // https://www.nba.com/lakers/news/160203_mambamuseum
  const stages=[
    ['右肘的机会','PHX',97,98,61,0,false,'2006 年首轮 G4 加时，湖人落后一分。科比接到跳球，运到右肘命中绝杀。'],
    ['先追平，再决胜','PHX',88,90,79,1,true,'同场第四节，湖人最后 7.9 秒落后两分。抢断后，科比用上篮将比赛拖进加时。'],
    ['挡拆之后','SAS',86,86,106,2,false],
    ['封住外线','SAC',103,101,129,0,true],
    ['落后三分','DAL',100,103,85,1,false],
    ['抢回球权','POR',89,90,153,2,true],
    ['只剩一次出手','HOU',97,99,24,0,false],
    ['逆转 24 秒','BOS',96,100,240,2,false]
  ].map(([title,team,a,b,time,defense,away,fact])=>({title,team,a,b,time,defense,away,fact}));
  const covers=['贴防外线','收缩禁区','夹击持球人'];
  function startClutch(index) {
    const {a,b,time,defense,away}=stages[index];
    return {index,a,b,time,defense,away,timeout:true,late:false,extra:false,log:[],done:false};
  }
  // Integer tenths prevent clock and score drift. Choosing a tactic consumes time, reading does not.
  function options(r) {
    if(r.done) return [];
    if(r.away) return [
      {name:'压迫抢断',hint:'抢下球权，失败可能送罚球',chance:31,cost:14},
      {name:'守住半场',hint:r.a<r.b?'对手领先，可拖完时间':'迫使对手投篮，争取防下',chance:r.a<r.b?0:r.a-r.b>=3?69:61,cost:92},
      {name:'战术犯规',hint:'送对手两罚，尽快换回球权',cost:6}
    ];
    const bonus=(r.timeout?0:6)+(r.late?-4:0);
    return [
      ['突破上篮',2,31,[71,38,47]],
      ['右肘急停',2,19,[53,67,39]],
      ['后撤三分',3,13,[27,47,33]],
      ['分到底角',3,28,[33,36,55]]
    ].map(([name,points,cost,chances])=>({name,points,cost:r.late||r.extra?r.time:cost,
      chance:pct(chances[r.defense]+bonus-Math.max(0,cost-r.time)*1.4)}));
  }
  function pause(r) {
    if(r.done || r.away || !r.timeout) return false;
    r.timeout=false;
    r.defense=(r.defense+1)%3;
    r.log.push('暂停布置掩护，防守变为'+covers[r.defense]+'。本场后续出手 +6%。');
    return true;
  }
  function clutchPlay(r,i) {
    const action=options(r)[i];
    if(!action) return false;
    let used=action.cost,text=action.name;
    if(r.away) {
      if(i===1 && r.a<r.b) {
        used=r.time;
        text+='，对手压完剩余时间。';
      } else if(i===2 || (i===0 && !roll(action.chance))) {
        const made=Number(roll(77))+Number(roll(77));
        r.b+=made;
        text+=(i===0?'失败，犯规':'')+'，对手两罚中 '+made+'。';
      } else if(i===0) {
        text+='成功，湖人拿到球权。';
      } else {
        const needThree=r.a-r.b>=3;
        const points=needThree?3:2;
        const made=!roll(action.chance);
        if(made) r.b+=points;
        text+=made?'，对手命中 '+points+' 分。':'成功，对手投篮不中。';
      }
    } else {
      const made=roll(action.chance);
      if(made) r.a+=action.points;
      text=(r.late?'压哨 · ':'')+text+(made?'命中 '+action.points+' 分。':'未中。');
    }
    r.time=Math.max(0,r.time-used);
    r.away=!r.away;
    r.late=false;
    if(!r.away) r.defense=Math.floor(random()*3);
    r.log.push(`${(r.time/10).toFixed(1)} 秒 · ${text} ${r.a}–${r.b}`);
    if(!r.time) {
      if(r.a===r.b && !r.extra) {
        r.extra=true;r.time=50;r.away=false;r.late=true;
        r.log.push('比分打平，进入 5 秒决胜球。命中即胜，未中则挑战失败。');
      } else r.done=true;
    }
    return true;
  }
  function validClutch(r) {
    return Number.isInteger(r.index) && !!stages[r.index] && three(r.defense) &&
      [r.a,r.b,r.time].every(n=>Number.isInteger(n)&&n>=0) && r.time<=240 &&
      [r.away,r.timeout,r.done,r.late,r.extra].every(x=>typeof x==='boolean') && r.done===(r.time===0) &&
      Array.isArray(r.log) && r.log.every(s=>typeof s==='string');
  }

  const attacks=['变向突破','后仰中投','后撤三分'];
  const guards=['退守禁区','封堵中投','贴防外线'];
  const skills=['FIN','MID','threePT'];
  function startSolo(a=kobe.id,b=legends.find(p=>p.nbaId===947).id,started=false) {
    return {ids:[a,b],started,score:[0,0],energy:[100,100],turn:0,reads:[-1,-1],hint:choose([0,1,2]),log:[]};
  }
  const soloOver=r=>r.score.some(n=>n>=11);
  function odds(r,move,defense) {
    const side=r.turn,attacker=player(r.ids[side]),guard=player(r.ids[1-side]);
    const margin=attacker[skills[move]]-(move===0?guard.IDEF:guard.PDEF);
    return pct([66,58,38][move]+.52*margin+(move===defense?-23:9)
      -(100-r.energy[side])*.23+(100-r.energy[1-side])*.09-(r.reads[side]===move?11:0));
  }
  function soloPlay(r,action) {
    if(!r.started || soloOver(r) || !three(action)) return false;
    const side=r.turn,opponent=1-side;
    // The CPU hints at one choice and sometimes changes it. It cannot see the user's input.
    const ai=roll(68)?r.hint:choose([0,1,2].filter(m=>m!==r.hint));
    const move=side===0?action:ai,defense=side===1?action:ai;
    const chance=odds(r,move,defense);
    const points=roll(chance)?(move===2?2:1):0;
    r.score[side]+=points;
    r.log.push({side,move,defense,points,chance,a:r.score[0],b:r.score[1]});
    r.energy[side]=Math.max(0,r.energy[side]-[17,12,9][move]);
    r.energy[opponent]=Math.min(100,r.energy[opponent]+11);
    r.reads[side]=move;
    r.turn=opponent;
    const cpu=player(r.ids[1]);
    const likely=skills.map(k=>cpu[k]);
    const favorite=likely.indexOf(Math.max(...likely));
    r.hint=roll(40)?(r.turn?favorite:move):choose([0,1,2]);
    return true;
  }
  function validSolo(r) {
    if(typeof r.started!=='boolean' || r.ids.length!==2 || !r.ids.every(id=>player(id)) ||
      player(r.ids[0]).nbaId===player(r.ids[1]).nbaId || !three(r.hint) || r.energy.length!==2 ||
      !r.energy.every(n=>Number.isInteger(n)&&n>=0&&n<=100) || r.score.length!==2 ||
      r.reads.length!==2 || !r.reads.every(n=>n===-1||three(n)) || !Array.isArray(r.log) ||
      r.turn!==r.log.length%2 || (!r.started && r.log.length)) return false;
    const scores=[0,0];
    for(const [i,g] of r.log.entries()) {
      if(scores.some(n=>n>=11) || g.side!==i%2 || !three(g.move) || !three(g.defense) ||
        ![0,g.move===2?2:1].includes(g.points) || !Number.isInteger(g.chance)) return false;
      scores[g.side]+=g.points;
      if(scores[0]!==g.a || scores[1]!==g.b) return false;
    }
    return scores.every((n,i)=>n===r.score[i]);
  }
  const criteria=[
    ['ppg',15,'得分'],['rpg',5,'篮板'],['apg',3,'助攻'],['spg',1,'抢断'],
    ['bpg',.8,'盖帽'],['ppg',20,'得分'],['rpg',7,'篮板'],['apg',5,'助攻'],
    ['ppg',10,'得分'],['spg',1.3,'抢断'],['bpg',.5,'盖帽']
  ].map(([key,min,name])=>({key,min,name}));
  const threshold=[0,1,2,3,4,5,6,7,8,9,10];
  const books={era:legends.filter(p=>era[p.nbaId]),current:pickup.current.filter(p=>totals[p.espnId]?.games>=10)};
  const evidence={era:{},current:{}};
  for(const p of books.era) evidence.era[p.id]=era[p.nbaId];
  for(const p of books.current) {
    const s=totals[p.espnId];
    const avg=k=>Number((s[k]/s.games).toFixed(1));
    evidence.current[p.id]=[{team:p.team,year:2026,gp:s.games,ppg:avg('pts'),apg:avg('ast'),rpg:avg('reb'),spg:avg('stl'),bpg:avg('blk')}];
  }
  const teamPools={};
  for(const key of Object.keys(books)) {
    teamPools[key]={};
    for(const p of books[key]) {
      for(const row of evidence[key][p.id]) {
        const cells=teamPools[key][row.team]??=criteria.map(()=>new Set());
        criteria.forEach(({key:k,min},i)=>{if(row[k]>=min) cells[i].add(p.id);});
      }
    }
  }
  function matches(r,i,id) {
    const team=r.teams[Math.floor(i/3)],{key,min}=criteria[r.columns[i%3]];
    return evidence[r.pool][id]?.filter(s=>s.team===team && s[key]>=min).sort((a,b)=>b[key]-a[key])[0];
  }
  const answerList=(r,i)=>[...teamPools[r.pool][r.teams[Math.floor(i/3)]][r.columns[i%3]]];
  // Bipartite matching keeps all nine cells solvable, including after an optional hint.
  function solution(r) {
    const busy=new Set(r.answers.filter(Boolean)),used=new Map();
    function fill(i,seen) {
      for(const id of answerList(r,i)) {
        if(busy.has(id)||seen.has(id)) continue;
        seen.add(id);
        if(!used.has(id) || fill(used.get(id),seen)) {
          used.set(id,i);
          return true;
        }
      }
      return false;
    }
    for(let i=0;i<9;i++) if(!r.answers[i] && !fill(i,new Set())) return null;
    const result=r.answers.slice();
    for(const [id,i] of used) result[i]=id;
    return result;
  }
  function startGrid(pool='era') {
    const teams=Object.keys(teamPools[pool]);
    const combinations=[];
    for(const i of threshold) for(const j of threshold) for(const k of threshold) {
      if(i>=j||j>=k) continue;
      const cols=[i,j,k];
      if(new Set(cols.map(n=>criteria[n].key)).size!==3) continue;
      const all=teams.filter(t=>cols.every(n=>teamPools[pool][t][n].size>=2));
      if(all.length>=3 && (pool==='current'||all.includes('LAL'))) combinations.push({cols,all});
    }
    for(const {cols,all} of shuffle(combinations)) {
      const first=pool==='era'?'LAL':choose(all);
      const others=shuffle(all.filter(t=>t!==first));
      for(let a=0;a<others.length-1;a++) for(let b=a+1;b<others.length;b++) {
        const r={pool,teams:[first,others[a],others[b]],columns:shuffle(cols),
          answers:Array(9).fill(null),wrong:0,hints:0,cell:0};
        if(solution(r)) return r;
      }
    }
    throw Error('没有可完成的九宫格，请检查赛季快照。');
  }
  const filled=r=>r.answers.filter(Boolean).length;
  const gridOver=r=>r.wrong===3 || filled(r)===9;
  const points=r=>Math.max(0,filled(r)*10-5*r.wrong-10*r.hints);
  function submit(r,id,hint=false) {
    const i=r.cell;
    if(gridOver(r)||r.answers[i]||r.answers.includes(id)||!books[r.pool].includes(player(id))) return 'invalid';
    if(!matches(r,i,id)) {r.wrong++;return 'wrong';}
    r.answers[i]=id;
    if(!solution(r)) {r.answers[i]=null;return 'blocked';}
    if(hint) r.hints++;
    r.cell=Math.max(0,r.answers.indexOf(null));
    return 'correct';
  }
  function validGrid(r) {
    if(!Object.hasOwn(books,r.pool)||r.teams.length!==3||r.columns.length!==3||r.answers.length!==9||
      !Number.isInteger(r.cell)||r.cell<0||r.cell>8 || !Number.isInteger(r.hints)||r.hints<0||r.hints>filled(r)||
      !Number.isInteger(r.wrong)||r.wrong<0||r.wrong>3||new Set(r.teams).size!==3||new Set(r.columns).size!==3||
      !r.teams.every(t=>Object.hasOwn(teamPools[r.pool],t))||!r.columns.every(n=>threshold.includes(n))) return false;
    return new Set(r.answers.filter(Boolean)).size===filled(r) &&
      r.answers.every((id,i)=>id===null||books[r.pool].includes(player(id))&&matches(r,i,id))&&
      (gridOver(r)||!r.answers[r.cell]) && !!solution(r);
  }
  return {player,kobe,legends,roster,type,stages,covers,startClutch,options,pause,clutchPlay,validClutch,
    attacks,guards,startSolo,soloPlay,soloOver,validSolo,books,criteria,solution,matches,startGrid,
    filled,gridOver,points,submit,validGrid};
};
