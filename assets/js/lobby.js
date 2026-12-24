(() => {
  'use strict';
  const main = document.getElementById('main');
  const meta = window.NBA_2026_27_ROSTERS_META;
  const totals = window.PP_SEASON_TOTALS;
  const mode = new URLSearchParams(location.search).get('mode');
  const teamNames = {
    ATL:'老鹰',BKN:'篮网',BOS:'凯尔特人',CHA:'黄蜂',CHI:'公牛',CLE:'骑士',DAL:'独行侠',DEN:'掘金',
    DET:'活塞',GSW:'勇士',HOU:'火箭',IND:'步行者',LAC:'快船',LAL:'湖人',MEM:'灰熊',MIA:'热火',
    MIL:'雄鹿',MIN:'森林狼',NOP:'鹈鹕',NYK:'尼克斯',OKC:'雷霆',ORL:'魔术',PHI:'76人',PHX:'太阳',
    POR:'开拓者',SAC:'国王',SAS:'马刺',TOR:'猛龙',UTA:'爵士',WAS:'奇才'
  };
  const players = Object.values(NBA2K_DATA).flat().sort((a,b) => b.ovr-a.ovr);
  const byId = new Map(players.map(p => [p.nbaId,p]));
  const sample = p => totals[p.espnId];
  const avg = (p,k) => sample(p) ? (sample(p)[k]/sample(p).games).toFixed(1) : '—';
  const shortName = p => p.cname.replaceAll('-', '·');
  const normalize = s => s.toLowerCase().normalize('NFD').replace(/[\s.·’'\u0300-\u036f-]/g,'');
  const pic = p => `<img class="portrait" alt="" src="${p.photoLocal}" loading="lazy">`;
  const shuffle = list => {
    const result = list.slice();
    for (let i=result.length-1; i>0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [result[i],result[j]] = [result[j],result[i]];
    }
    return result;
  };
  const heading = (tag,title,description) => `<div class="intro"><div class="tag">${tag}</div><h1>${title}</h1><p>${description}</p></div>`;
  const button = (action,text,cls='primary') => `<button type="button" class="${cls}" data-action="${action}">${text}</button>`;
  const on = (key, fn) => {
    const el = main.querySelector('[data-action="'+key+'"]');
    if (el) el.onclick=fn;
  };
  function page(title) {
    document.title = title + ' · 完美球员';
    const a = document.getElementById('nav-action');
    a.href='index.html';
    a.textContent='‹ 玩法大厅';
  }
  function readProgress(key) {
    try { return JSON.parse(localStorage.getItem('pp_'+key+'_v1')); } catch { return null; }
  }
  function lobby() {
    const manager=readProgress('manager'), quiz=readProgress('quiz');
    const ongoing=key=>{
      const s=readProgress(key);
      return s?.snapshot===meta.fetchedAt && s.run;
    };
    const blind=ongoing('blind'),draft=ongoing('draft'),daily=ongoing('daily');
    const today=new Date(Date.now()+28800000).toISOString().slice(0,10);
    const photo=(id,team)=>byId.get(id)?.photoLocal || NBA2K_DATA[team][0].photoLocal;
    const additions=[
      ['BLIND FIVE','随机球队盲选','五支随机球队，<br>你能拿下多少胜？','?mode=blind','assets/images/Player/historical-nba/shaquille-o-neal.png',
        blind?.pool?(blind.games?.length?'查看战绩':'继续盲选'):'抽取球队'],
      ['WHO AM I','猜猜我是谁','利用五条线索，<br>八次猜出一名球员。','?mode=guess',null,
        daily?.date===today && daily.attempts?.length ? '今日挑战' : '开始推理'],
      ['DRAFT DUEL','双人选秀大战','同屏轮流选人，<br>七场四胜定冠军。','?mode=draft','assets/images/Player/historical-nba/kobe-bryant.png',
        draft?.pool?'回到对局':'双人开局']
    ];
    const modes = [
      ['CAREER','生涯模式','抽取 13 项属性，<br>从选秀打到退役。','nba-perfect-player.html',photo(201939,'GSW'),'进入生涯'],
      ['LEGENDS','巨星模式','从名人堂球员中抽卡，<br>每季加速成长。','nba-perfect-player.html?mode=superstar','assets/images/Player/historical-nba/michael-jordan.png','挑战传奇'],
      ['FRONT OFFICE','限薪组队','用 100 点组建首发，<br>五战拿下三胜。','?mode=gm',photo(203999,'DEN'),
        manager?.snapshot===meta.fetchedAt && Array.isArray(manager.run?.picks) && manager.run.picks.some(Boolean) ? (manager.run.games?.length===5?'查看战绩':'继续挑战') : '组建阵容'],
      ['HIGHER OR LOWER','数据竞猜','看球员猜场均，<br>十题能答对几道？','?mode=quiz',photo(1628983,'OKC'),
        quiz?.snapshot===meta.fetchedAt && quiz.run?.answers?.length ? (quiz.run.index===10?'查看成绩':'继续竞猜') : '开始竞猜']
    ];
    const cards=list=>list.map(([tag,title,desc,href,photo,cta]) =>
      `<a class="mode" href="${href}">
        <span class="mode-tag">${tag}</span><h2>${title}</h2><p>${desc}</p>
        <span class="cta">${cta} <span>→</span></span>${photo?`<img src="${photo}" alt="">`:'<span class="mystery" aria-hidden="true">?</span>'}
      </a>`).join('');
    const special=[
      ['ONE ON ONE','球星单挑','8 号科比首发，<br>攻防轮换抢 11 分。','?mode=solo', 'assets/images/Player/historical-nba/allen-iverson.png',
        ongoing('solo')?.started?'回到球场':'选择对手'],
      ['HOOPS GRID','球员九宫格','球队交叉场均数据，<br>填入九名不同球员。','?mode=grid',photo(2544,'LAL'),
        ongoing('grid')?'回到题板':'开始填格']
    ];
    main.innerHTML = heading('GAME ROOM   /   '+meta.season,'完美球员','十种玩法独立存档。生涯和巨星按赛季保存，其他玩法随时续玩。') +
      `<div class="modes featured">
        <a class="mode eight-hero" href="?mode=clutch">
          <span class="mode-tag"><b>#8</b> KOBE BRYANT　/　1996 – 2006</span>
          <h2>最后 <em>24</em> 秒</h2><p>把球交给 8 号科比。<br>八道关卡，最后一攻由你定。</p>
          <span class="cta">${ongoing('clutch')?'继续挑战':'进入挑战'} <span>→</span></span>
          <span class="eight-number" aria-hidden="true">8</span>
        </a>
        ${cards(special)}
      </div>
      <h2 class="shelf">快速挑战</h2><div class="modes new-modes">${cards(additions)}</div>
        <h2 class="shelf">经典玩法</h2><div class="modes">${cards(modes)}</div>
        <a class="data-link panel" href="?mode=players"><span><b>${meta.season} 球员资料库</b>
        <small>30 支球队 · ${meta.players} 人 · ${meta.generated} 更新</small></span><strong>查看数据 →</strong></a>`;
  }
  function directory() {
    page('球员资料库');
    main.innerHTML = heading(meta.season+'   /   '+meta.generated,'球员资料库',
      `NBA 名单共 ${meta.players} 人，${meta.seasonMatches} 人有 ESPN 常规赛统计。以下为现实场均，游戏总评由模型估算。`) +
      `<details class="sources panel"><summary>数据来源与评分规则</summary>
      <p>名单、年龄和球龄取自 <a href="https://www.nba.com/players">NBA 官网</a>。位置为游戏主位置。统计来自 <a href="https://www.espn.com/nba/stats/player">ESPN</a>，按赛季总数除以出场数，含转队前数据。快照日期为 ${meta.generated}，不会实时更新。</p>
      <p>评分以上赛季表现、新秀顺位或球员模板为起点。本季至少出场 60 分钟的 ${meta.blended} 人会按样本量调整总评及部分属性。历史巅峰卡、模拟赛果、后续新秀和限薪点数均为游戏设定。</p></details>
      <div class="filters"><input type="search" aria-label="搜索球员" placeholder="搜索中英文姓名"><select aria-label="球队">
      <option value="">全部球队</option>${Object.entries(teamNames).map(([id,t])=>`<option value="${id}">${t} · ${id}</option>`).join('')}</select></div>
      <div class="views" aria-label="统计类别"><button aria-pressed="true">得分与组织</button><button aria-pressed="false">防守与失误</button></div>
      <div class="panel directory"><div class="line head"></div><div id="results"></div></div>`;
    const input=main.querySelector('input'), team=main.querySelector('select');
    const groups=[{pts:'得分',reb:'篮板',ast:'助攻'},{stl:'抢断',blk:'盖帽',tov:'失误'}];
    let group=groups[0];
    const views=main.querySelectorAll('.views button');
    views.forEach((b,i)=>b.onclick=()=>{
      group=groups[i];
      views.forEach(v=>v.setAttribute('aria-pressed',String(b===v)));
      filter();
    });
    function filter() {
      const q=normalize(input.value);
      const visible=players.filter(p=>(!team.value || team.value===p.team) && normalize(p.name+p.cname).includes(q));
      main.querySelector('.line.head').innerHTML=`<span>${visible.length} 名球员</span><span>出场</span>${Object.values(group).map(label=>'<span>'+label+'</span>').join('')}<span>总评</span>`;
      document.getElementById('results').innerHTML=visible.map(p=>
        `<div class="line"><div class="person">${pic(p)}<div><b>${shortName(p)}</b><small>${teamNames[p.team]} · ${p.age} 岁 · ${p.pos.split(' ')[0]}</small></div></div>
        ${sample(p) ? '<span>'+sample(p).games+'</span>'+Object.keys(group).map(k=>'<span>'+avg(p,k)+'</span>').join('') : '<small class="no-sample">本季暂无样本</small>'}
        <b title="${sample(p)?.mins>=60?'已按本季数据调整':'沿用基础估值'}">${p.ovr}</b></div>`
      ).join('') || '<p class="empty">没有匹配的球员，试试其他名字或球队。</p>';
    }
    input.oninput=filter;
    team.onchange=filter;
    filter();
  }

  // No shared mutable state or career engine. Keep high scores when a data refresh invalidates a round.
  function challenge(key,create,valid,render) {
    const storageKey='pp_'+key+'_v1';
    const saved=readProgress(key);
    const state={best:Number.isInteger(saved?.best) ? saved.best : 0, snapshot:meta.fetchedAt, run:null};
    try { if (saved?.snapshot===state.snapshot && valid(saved.run)) state.run=saved.run; } catch {}
    if (!state.run) state.run=create();
    function commit() {
      try { localStorage.setItem(storageKey,JSON.stringify(state)); }
      catch { document.getElementById('notice').textContent='浏览器存储不可用，本局仅在当前页面保留。'; }
      render(state,commit);
      on('again',()=> { state.run=create(); commit(); window.scrollTo(0,0); });
    }
    commit();
  }

  function quiz() {
    page('数据竞猜');
    const metrics={pts:'得分',reb:'篮板',ast:'助攻',stl:'抢断',blk:'盖帽'};
    function create() {
      const eligible=players.filter(p=>sample(p)?.games>=10 && sample(p).mins/sample(p).games>=15);
      const pool=shuffle(eligible);
      const questions=[];
      for (let i=0;i<10;i++) {
        const k=Object.keys(metrics)[i%5];
        if (eligible.length<2) return null;
        if (pool.length<2) pool.push(...shuffle(eligible));
        const a=pool.pop();
        const j=pool.findIndex(b=>avg(a,k)!==avg(b,k));
        const b=j<0 ? eligible.find(b=>avg(a,k)!==avg(b,k)) : pool.splice(j,1)[0];
        if (!b) return null;
        questions.push({k,ids:[a.nbaId,b.nbaId]});
      }
      return {questions:shuffle(questions),answers:[],index:0};
    }
    const valid=r=>r.questions.length===10 && r.questions.every(q=>Object.hasOwn(metrics,q.k) &&
      q.ids.length===2 && q.ids.every(id=>byId.has(id) && sample(byId.get(id))) &&
      avg(byId.get(q.ids[0]),q.k)!==avg(byId.get(q.ids[1]),q.k)) && Number.isInteger(r.index) && r.index>=0 && r.index<=10 &&
      [r.index,r.index+1].includes(r.answers.length) && r.answers.every((id,i)=>r.questions[i].ids.includes(id));
    const winner=q=>q.ids.reduce((a,b)=>+avg(byId.get(a),q.k)>+avg(byId.get(b),q.k)?a:b);
    challenge('quiz',create,valid,(state,commit)=>{
      const {run:r,best}=state;
      if(!r) {
        main.innerHTML=heading(meta.season,'数据竞猜','暂时没有足够的本季样本，待统计数据更新后再试。');
        return;
      }
      const score=r.answers.filter((id,i)=>id===winner(r.questions[i])).length;
      const done=r.index===10;
      const q=r.questions[r.index], answered=r.answers.length>r.index;
      const top=`<div class="scoreboard"><strong>答对 ${score} / 10</strong><span>最佳 ${best} / 10</span></div>
        <div class="progress">${r.questions.map((t,i)=>`<i class="${i<r.answers.length?(r.answers[i]===winner(t)?'right':'wrong'):i===r.index?'active':''}"></i>`).join('')}</div>`;
      main.innerHTML=heading('HIGHER OR LOWER   /   '+meta.season,'数据竞猜',
        `ESPN 常规赛场均 · ${meta.generated} 快照 · 至少出场 10 场，场均 15 分钟`)+top;
      if (done) {
        main.innerHTML+=`<section class="panel result"><h2>本局答对 ${score} 题</h2>${button('again','再来十题')}</section>`;
        return;
      }
      main.innerHTML+=`<section class="panel quiz"><small>第 ${r.index+1} 题 / 共 10 题</small>
        <h2>谁的场均${metrics[q.k]}更多？</h2>
        <div class="duel">${q.ids.map(id=>{
          const p=byId.get(id);
          return `<button data-action="vote${id}" class="option ${answered?(winner(q)===id?'correct':'miss'):''}" ${answered?'disabled':''}>
            <small>${teamNames[p.team]} · ${sample(p).games} 场</small>${pic(p)}<b>${shortName(p)}</b>
            <strong>${answered?avg(p,q.k):'?'}</strong></button>`;
        }).join('')}</div>
        <div role="status">${answered?`<p>${r.answers[r.index]===winner(q)?'答对了！':'这题没猜中。'}${shortName(byId.get(winner(q)))}的场均${metrics[q.k]}更高。</p>
        ${button('next',r.index===9?'查看成绩':'下一题 →')}`:'<p>点选任一球员，揭晓双方数据。</p>'}</div></section>`;
      for(const id of q.ids) on('vote'+id,()=>{
        if (r.answers.length!==r.index) return;
        r.answers.push(id); state.best=Math.max(best,score+Number(id===winner(q)));
        commit();
      });
      on('next',()=>{ r.index++; commit(); });
    });
  }
  function manager() {
    page('限薪组队');
    const slots=['PG','SG','SF','PF','C'];
    const strategy=['外线投射','冲击篮下','防守反击'];
    const cost=p=>Math.max(9,p.ovr-64);
    const spent=r=>r.picks.reduce((sum,id)=>sum+(id?cost(byId.get(id)):0),0);
    const eligible=pos=>players.filter(p=>p.pos.split(' ')[0]===pos);
    function create() {
      // Five salary tiers per position. The cheapest five always fit.
      const board=slots.map(pos=>{
        const pool=eligible(pos);
        return [0,.16,.33,.52,.75].map((start,i)=>{
          const end=[.16,.33,.52,.75,1][i];
          return shuffle(pool.slice(Math.floor(pool.length*start),Math.floor(pool.length*end)))[0].nbaId;
        });
      });
      return {board,picks:Array(5).fill(null),slot:0,opponents:shuffle(NBA2K_TEAMS).slice(0,5),games:[]};
    }
    const valid=r=>Number.isInteger(r.slot) && slots[r.slot] && r.board.length===5 && r.picks.length===5 &&
      new Set(r.board.flat()).size===25 && new Set(r.opponents).size===5 &&
      r.board.every((row,i)=>row.length===5 && row.every(id=>byId.has(id) && byId.get(id).pos.split(' ')[0]===slots[i]) &&
        (r.picks[i]===null || row.includes(r.picks[i]))) &&
      spent(r)<=100 && r.opponents.length===5 && r.opponents.every(t=>NBA2K_TEAMS.includes(t)) && Array.isArray(r.games) &&
      r.games.length<=5 && (!r.games.length || r.picks.every(Boolean)) && r.games.every(g=>Number.isInteger(g.us)&&Number.isInteger(g.them)&&strategy[g.plan]);
    function strength(team,plan) {
      const mean=k=>team.reduce((s,p)=>s+p[k],0)/team.length;
      const specialty=[mean('threePT')*.7+mean('PAS')*.3,mean('FIN')*.6+mean('STR')*.4,
        (mean('PDEF')+mean('IDEF')+mean('REB')+mean('ATH'))/4][plan];
      return mean('ovr')*.72+specialty*.28;
    }
    const opponent=(t,picks)=>NBA2K_DATA[t].filter(p=>!picks.includes(p.nbaId)).sort((a,b)=>b.ovr-a.ovr).slice(0,5);
    const bestPlan=team=>[0,1,2].sort((a,b)=>strength(team,b)-strength(team,a))[0];
    function match(r,plan) {
      const us=r.picks.map(id=>byId.get(id)), them=opponent(r.opponents[r.games.length],r.picks);
      const counter=bestPlan(them);
      // Perimeter beats interior, interior beats transition, transition beats perimeter.
      const bonus=plan===counter?0:(plan+1)%3===counter?4:-4;
      const edge=strength(us,plan)-strength(them,counter)+bonus;
      const points=diff=>Math.round(111+diff*.65+12*(Math.random()+Math.random()-1));
      const game={us:points(edge),them:points(-edge),plan};
      if (game.us===game.them) {
        const win=Math.random()<.5;
        game.us+=win?10:7;
        game.them+=win?7:10;
        game.ot=true;
      }
      return game;
    }
    challenge('manager',create,valid,(state,commit)=>{
      const r=state.run;
      const i=r.games.length, locked=i>0, ready=r.picks.every(Boolean);
      const wins=r.games.filter(g=>g.us>g.them).length;
      const budget=100-spent(r);
      main.innerHTML=heading('FRONT OFFICE   /   5 ON 5','限薪组队','用 100 点签下五名首发，五战三胜即过关。点数按游戏总评定价，与真实薪资无关。')+
        `<div class="scoreboard"><strong>剩余 ${budget} 点</strong><span>战绩 ${wins} 胜 ${i-wins} 负 · 最佳 ${state.best} 胜</span></div>
        <div class="five">${slots.map((pos,j)=>{
          const p=byId.get(r.picks[j]);
          return `<button data-action="slot${j}" class="slot ${!locked&&r.slot===j?'chosen':''}" ${locked?'disabled':''}>
            <b>${pos}</b>${p?pic(p):'<strong>+</strong>'}
            <small>${p?shortName(p):'待签约'}</small></button>`;
        }).join('')}</div>`;
      if (ready && i<5) {
        const rival=opponent(r.opponents[i],r.picks),plan=bestPlan(rival);
        main.innerHTML+=`<section class="panel game"><small>第 ${i+1} 战 · 对方战术为${strategy[plan]}</small>
          <h2>迎战${teamNames[r.opponents[i]]}</h2><p>${rival.map(shortName).join(' / ')}</p>
          <div class="plans">${strategy.map((t,j)=>button('plan'+j,t)).join('')}</div>
          <small>外线克内线，内线克反击，反击克外线。战术也受阵容属性影响。${!locked?'开赛后锁定阵容。':''}</small></section>`;
      }
      if (!locked) {
        const remaining=r.board.reduce((total,ids,j)=>total+(r.slot===j||r.picks[j]?0:Math.min(...ids.map(id=>cost(byId.get(id))))),0);
        const available=budget+(r.picks[r.slot]?cost(byId.get(r.picks[r.slot])):0)-remaining;
        main.innerHTML+=`<section class="panel board"><h2>签约 ${slots[r.slot]}</h2>
          <small>点上方位置可以换人。已为其余空位预留 ${remaining} 点。</small>
          ${r.board[r.slot].map(id=>{
            const p=byId.get(id);
            return `<button data-action="pick${id}" class="pick" ${available<cost(p)?'disabled':''}>
              ${pic(p)}<span><b>${shortName(p)}</b><small>${teamNames[p.team]} · 三分 ${p.threePT} / 终结 ${p.FIN} / 篮板 ${p.REB}</small></span>
              <b>${p.ovr}<small>总评</small></b><strong>${r.picks[r.slot]===id?'已签':cost(p)+' 点'}</strong></button>`;
          }).join('')}</section>`;
      }
      if (i===5) main.innerHTML+=`<section class="panel result"><h2>${wins} 胜 ${5-wins} 负 · ${wins>=3?'挑战成功':'未能过关'}</h2>${button('again','重新组队')}</section>`;
      if (i) main.innerHTML+=`<section class="panel history"><h2>比赛记录</h2>${r.games.map((g,j)=>
        `<div><b>G${j+1}　${teamNames[r.opponents[j]]}</b><span>${strategy[g.plan]}</span><strong>${g.us} – ${g.them} ${g.ot?'OT ':''}${g.us>g.them?'胜':'负'}</strong></div>`
      ).reverse().join('')}</section>`;
      if (!locked) {
        slots.forEach((_,j)=>on('slot'+j,()=>{r.slot=j;commit();}));
        r.board[r.slot].forEach(id=>on('pick'+id,()=>{
          r.picks[r.slot]=id;
          if (r.picks.includes(null)) r.slot=r.picks.indexOf(null);
          commit();
          if(r.picks.every(Boolean)) main.querySelector('.game').scrollIntoView({block:'nearest'});
        }));
      }
      if(ready && i<5) strategy.forEach((_,plan)=>on('plan'+plan,()=>{
        if(r.games.length!==i) return;
        r.games.push(match(r,plan));
        state.best=Math.max(state.best,r.games.filter(g=>g.us>g.them).length);
        commit();
      }));
    });
  }

  const pickup=['blind','draft','guess'].includes(mode);
  const eight=['clutch','solo','grid'].includes(mode);
  const ui={mode,main,meta,teamNames,shortName,pic,heading,button,on,page,normalize,readProgress};
  if (eight) window.mountEight(ui);
  else if (pickup) window.mountPickup(ui);
  else if (mode==='players') directory();
  else if (mode==='quiz') quiz();
  else if (mode==='gm') manager();
  else lobby();

  // A page restored by browser Back can predate a newer save on the same site.
  window.addEventListener('pageshow',event=>{
    if (!event.persisted) return;
    if (mode==='gm' || mode==='quiz' || pickup || eight) location.reload();
    else if (mode!=='players') lobby();
  });
})();
