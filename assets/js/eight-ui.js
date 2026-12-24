'use strict';
window.mountEight=function mountEight({mode,main,meta,teamNames,shortName,pic,heading,button,on,page,normalize,readProgress}){
  const era=window.PP_EIGHT_ERA;
  const g=window.createEightGames(window.createPickup(NBA2K_DATA,window.PP_BUILD_CARDS),era,window.PP_KOBE_2006,window.PP_SEASON_TOTALS);
  const {player}=g;
  const names={...teamNames,SEA:'超音速',NJN:'篮网',WSB:'子弹',CHH:'夏洛特黄蜂',NOK:'新奥尔良黄蜂'};
  const title={clutch:'最后 24 秒',solo:'球星单挑',grid:'球员九宫格'}[mode];
  const defaults={clutch:()=>g.startClutch(0),solo:()=>g.startSolo(),grid:()=>g.startGrid()};
  const saved=readProgress(mode);
  let r,notice='',edit=null;
  const best={};
  for(const k of ['wins','losses','streak','record','era','current','cleared']){
    const n=saved?.best?.[k];
    best[k]=Number.isSafeInteger(n)&&n>=0?n:0;
  }
  try {
    const valid={clutch:g.validClutch,solo:g.validSolo,grid:g.validGrid}[mode];
    if(saved?.snapshot===meta.fetchedAt && valid(saved.run)) r=saved.run;
  } catch { /* A damaged game cannot affect a different mode. */ }
  const season=y=>y+'–'+String(y+1).slice(-2);
  const pct=n=>n+'%';
  const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const portrait=p=>p.id==='kb8'?'<img class="portrait kb-photo" alt="8 号科比" src="assets/images/kobe-8-hawaii-2005.jpg">':pic(p);
  const tag=p=>p.id==='kb8'?'科比 · #8':shortName(p);
  const chip=(k,label,checked)=>`<button type="button" data-action="${k}" aria-pressed="${checked}">${label}</button>`;
  const archive=()=>`<details class="panel eight-archive">
    <summary>8 号档案 · 科比的十个赛季</summary>
    <div class="era-lead"><span>BRYANT<b>8</b></span>
    <p>1996–97 至 2005–06 赛季，科比身披湖人 8 号。2006 年 1 月 22 日对阵猛龙，他拿到 81 分，湖人以 122–104 获胜。</p></div>
    <table><caption>常规赛 · 除出场数外均为场均数据</caption><thead><tr><th>赛季</th><th>出场</th><th>得分</th><th>篮板</th><th>助攻</th></tr></thead>
    <tbody>${era[977].map(s=>`<tr><td>${season(s.year)}</td><td>${s.gp}</td><td>${s.ppg.toFixed(1)}</td><td>${s.rpg.toFixed(1)}</td><td>${s.apg.toFixed(1)}</td></tr>`).join('')}</tbody></table>
    <small><a href="https://www.nba.com/lakers/history/alumni/kobe-bryant">湖人球员档案</a> · <a href="https://www.nba.com/lakers/news/kobe_history_060123.html">81 分赛后报道</a> · <a href="https://commons.wikimedia.org/wiki/File:Kobe_Bryant_dunk.jpg">2005 年扣篮照 / Cpl. Megan Stiner</a></small>
    </details>`;
  page(title);
  main.classList.add('eight',mode);
  function render(){
    const open=main.querySelector('.eight-archive')?.open;
    ({clutch,solo,grid})[mode]();
    main.insertAdjacentHTML('beforeend',archive());
    if(open) main.querySelector('.eight-archive').open=true;
  }
  function commit(top=false){
    try{localStorage.setItem('pp_'+mode+'_v1',JSON.stringify({snapshot:meta.fetchedAt,best,run:r}));}
    catch {document.getElementById('notice').textContent='浏览器存储不可用，本局只在当前页面保留。';}
    render();
    if(top) window.scrollTo(0,0);
  }
  function actionLog(entries){
    return entries.length?`<section class="panel actions-log" aria-live="polite"><b>${entries.at(-1)}</b>
      ${entries.length>1?`<details><summary>全部回合 · ${entries.length}</summary>${entries.map(line=>`<p>${line}</p>`).join('')}</details>`:''}</section>`:'';
  }
  function clutch(){
    const s=g.stages[r.index],won=r.a>r.b;
    const progress=g.stages.filter((_,i)=>best.cleared&(1<<i)).length;
    const edge=r.a-r.b;
    const verdict=r.done?(won?'挑战成功':'挑战失败'):r.extra?'决胜球':r.away?'对手球权':'湖人球权';
    const detail=r.done?(edge===0?'决胜球未进':won?'守住了胜利':'再试一套战术'):
      r.away?(edge<0?'落后时留意对手拖时间':'守住这次进攻'):'对手正'+g.covers[r.defense];
    main.innerHTML=heading('CLUTCH TIME   /   KOBE 8',title,'执教 8 号科比的最后一攻。按回合计时，思考时不走表。')+
      `<div class="stage-header"><b>第 ${r.index+1} 关 · ${s.title}</b><small>已通过 ${progress} / 8</small></div>
      <div class="stage-list">${g.stages.map((stage,i)=>`<button data-action="stage${i}" aria-label="第 ${i+1} 关 ${stage.title}" aria-pressed="${r.index===i}">${best.cleared&(1<<i)?'✓':i+1}</button>`).join('')}</div>
      <section class="clock-panel">
        <div class="clock-top"><b>${s.fact?'历史开局':'虚构开局'} · 模拟赛果</b><span>${r.extra?'加时决胜':r.index===0?'加时赛':'第四节'}</span></div>
        <div class="display-score">
          <div>湖人<b>${r.a}</b></div><strong>${(r.time/10).toFixed(1)}<small>剩余秒数</small></strong>
          <div>${names[s.team]}<b>${r.b}</b></div>
        </div>
        <div class="clock-bottom"><b>${verdict}</b><span>${detail}</span></div>
      </section>`;
    if(!r.done) {
      const tactics=g.options(r);
      const choices=tactics.map((o,i)=>`<button data-action="move${i}">
        <b>${o.name}</b>
        <small>${r.away?o.hint:o.points+' 分 · 用时 '+(Math.min(r.time,o.cost)/10).toFixed(1)+' 秒'}</small>
        <strong>${o.chance==null?'两罚':pct(o.chance)}</strong></button>`).join('');
      main.insertAdjacentHTML('beforeend',`<section class="panel clutch-options">
        ${!r.away?`<div class="switches">${r.extra?'<b>决胜球 · 一次出手</b>':chip('fast','尽快出手',!r.late)+chip('late','压哨出手',r.late)}
        <button data-action="pause" ${!r.timeout?'disabled':''}>暂停 · ${Number(r.timeout)}</button></div>`:''}
        <div class="tactic-buttons">${choices}</div>
        <small>${r.away?'百分比为游戏抢断或防守成功率。战术犯规消耗 0.6 秒。':
        '显示模拟命中率。暂停可改变防守并提升命中率。'}${r.extra?' 决胜球未进即负。':' 打平进入 5 秒决胜球。'}</small>
      </section>`);
      on('fast',()=>{r.late=false;commit();});
      on('late',()=>{r.late=true;commit();});
      on('pause',()=>{if(g.pause(r)) commit();});
      tactics.forEach((_,i)=>on('move'+i,()=>{
        if(!g.clutchPlay(r,i)) return;
        if(r.done && r.a>r.b) best.cleared|=1<<r.index;
        commit();
      }));
    } else {
      const next=g.stages.map((_,i)=>(r.index+i+1)%8).find(i=>!(best.cleared&(1<<i)));
      main.insertAdjacentHTML('beforeend',`<div class="panel finish8">
        <h2>${won?(progress===8?'八关全部拿下！':'这一关拿下了！'):'这一次差了一点'}</h2>
        ${button('replay','重试本关','secondary')} ${button('next',next==null?'从第一关重温':'挑战第 '+(next+1)+' 关')}</div>`);
      on('replay',()=>{r=g.startClutch(r.index);commit(true);});
      on('next',()=>{r=g.startClutch(next??0);commit(true);});
    }
    main.insertAdjacentHTML('beforeend',actionLog(r.log.map(escape))+
      (progress===8?`<section class="eight-medal"><span>8 / 8　通关纪念</span><b>BRYANT <em>8</em></b><span>LOS ANGELES　·　1996 – 2006</span></section>`:'')+
      (s.fact?`<div class="panel fact"><b>真实赛况 · 2006 年 4 月 30 日</b><p>${s.fact}</p>
      <a href="https://www.nba.com/lakers/news/160203_mambamuseum">查看湖人官方回顾 ↗</a></div>`:''));
    g.stages.forEach((_,i)=>on('stage'+i,()=>{
      if(i===r.index || (!r.done && r.log.length && !confirm('切换关卡会重置本关进度。已通过的关卡保留，确定切换？'))) return;
      r=g.startClutch(i);commit(true);
    }));
  }
  // Keep the search inside the game. Labels in the list never change the source roster.
  function picker(players,line,select){
    const input=main.querySelector('.find8 input'),results=main.querySelector('.find8-list');
    const search=()=>{
      const q=normalize(input.value);
      const found=players.filter(p=>normalize(p.name+' '+p.cname+' '+(p.id==='kb8'?'科比8号':'' )).includes(q));
      results.innerHTML=found.map(p=>`<button class="pick" data-id="${p.id}">${portrait(p)}
        <span><b>${tag(p)}</b><small>${line(p)}</small></span><i>＋</i></button>`).join('')||'<p class="empty">没有找到这名球员</p>';
      results.scrollTop=0;
    };
    results.onclick=e=>{const btn=e.target.closest('button[data-id]');if(btn) select(btn.dataset.id);};
    input.oninput=search;
    search();
  }
  const searchBox=`<div class="find8"><input type="search" aria-label="搜索球员姓名" placeholder="输入中英文姓名"><div class="find8-list"></div></div>`;
  function solo(){
    const players=r.ids.map(player),over=g.soloOver(r);
    const log=r.log.map((a,i)=>`第 ${i+1} 回合 · ${a.side?'对方':'我方'}${g.attacks[a.move]}，对位${g.guards[a.defense]}，${a.points?'拿下 '+a.points+' 分':'未中'}。${a.a}–${a.b}`);
    main.innerHTML=heading('ONE ON ONE   /   FIRST TO 11',title,'与电脑轮流攻防，先到 11 分获胜。中投、突破算 1 分，远投算 2 分。')+
      `<div class="record8"><span>${r.started?'已打 '+r.log.length+' 回合':'挑选你的对手'}</span><span>${best.wins} 胜 ${best.losses} 负　最佳连胜 ${best.record}</span></div>
      <div class="pair8">${players.map((p,i)=>`<section class="player8">
        <div class="player-top"><span>${i?'电脑':'我方'}</span><strong>${r.started?r.score[i]:'OVR '+p.ovr}</strong></div>
        ${portrait(p)}<h2>${tag(p)}</h2><small>${g.type(p.id)} · ${p.roles[0]}</small>
        ${r.started?`<small>体能 ${r.energy[i]}%</small><meter min="0" max="100" value="${r.energy[i]}"></meter>`:
          `<div class="move-ratings">${['FIN','MID','threePT'].map((k,j)=>`<div><small>${['突破','中投','远投'][j]}</small><b>${p[k]}</b></div>`).join('')}</div>
          ${button('edit'+i,'更换球员','secondary')}`}
        </section>`).join('')}</div>`;
    if(!r.started) {
      if(edit!==null) {
        main.insertAdjacentHTML('beforeend',`<section class="panel finder8"><div class="section-title"><h2>选择${edit?'对手':'我方球员'}</h2>${button('cancel','取消','secondary')}</div>${searchBox}</section>`);
        picker(g.roster.filter(p=>p.nbaId!==players[1-edit].nbaId),p=>g.type(p.id)+' · '+p.roles[0]+' · 总评 '+p.ovr,id=>{
          r.ids[edit]=id;edit=null;commit(true);
        });
        on('cancel',()=>{edit=null;render();});
        main.querySelector('.finder8').scrollIntoView({block:'nearest'});
      } else {
        main.insertAdjacentHTML('beforeend',`<div class="start8">${button('start','开始单挑 →')}
          <small>能力值为游戏评分。8 号科比沿用 2005–06 游戏名单。</small></div>`);
        on('start',()=>{r.started=true;commit(true);});
      }
      [0,1].forEach(i=>on('edit'+i,()=>{edit=i;render();}));
    } else if(over) {
      main.insertAdjacentHTML('beforeend',`<section class="panel finish8">
        <h2>${r.score[0]>=11?'你赢了！':'对手拿下本场'} · ${r.score[0]}–${r.score[1]}</h2>
        ${button('change','重选球员','secondary')} ${button('again','原班再战')}</section>`);
      on('again',()=>{r=g.startSolo(...r.ids,true);commit(true);});
      on('change',()=>{r=g.startSolo(...r.ids);commit(true);});
    } else {
      const moves=r.turn?g.guards:g.attacks;
      main.insertAdjacentHTML('beforeend',`<section class="panel play8">
        <h2>${r.turn?'轮到你防守':'轮到你进攻'}</h2>
        <p>观察对手 · 可能${(r.turn?g.attacks:g.guards)[r.hint]}</p>
        <div class="choices8">${moves.map((m,i)=>button('move'+i,m+'<small>'+(r.turn?['防突破','防中投','防远投'][i]:[1,1,2][i]+' 分 · 体能 −'+[17,12,9][i])+'</small>','move8')).join('')}</div>
        <small>对手有时会变招。连续使用同一进攻动作或体能下降，命中率会降低。防守回合恢复 11 点体能。</small>
        </section>`);
      moves.forEach((_,i)=>on('move'+i,()=>{
        if(!g.soloPlay(r,i)) return;
        if(g.soloOver(r)) {
          if(r.score[0]>=11){best.wins++;best.streak++;best.record=Math.max(best.record,best.streak);}
          else {best.losses++;best.streak=0;}
        }
        commit();
      }));
    }
    main.insertAdjacentHTML('beforeend',actionLog(log));
    if(r.started&&!over) {
      main.insertAdjacentHTML('beforeend',`<div class="end8">${button('forfeit','认输并重选','secondary')}</div>`);
      on('forfeit',()=>{if(confirm('认输会记一场负场，并结束连胜。确定退出？')){
        best.losses++;best.streak=0;r=g.startSolo(...r.ids);commit(true);
      }});
    }
  }
  function grid(){
    const old=r.pool==='era',done=g.gridOver(r),complete=g.filled(r)===9;
    const answers=done?g.solution(r):r.answers;
    const column=i=>g.criteria[r.columns[i%3]];
    const team=i=>names[r.teams[Math.floor(i/3)]];
    const description=old?'从 '+g.books.era.length+' 名历史卡球员中选。1996–97 至 2005–06 任一赛季为该队出场至少 20 场，场均达标即可。':
      '按 '+meta.generated+' 快照的现役归属与赛季场均出题，至少出场 10 场，含转队前统计。';
    const view=r.columns.map(i=>g.criteria[i]);
    function evidence(id,i) {
      const row=g.matches(r,i,id),c=column(i);
      return `${season(row.year)} · ${team(i)} · 场均${c.name} ${row[c.key].toFixed(1)}`;
    }
    const row=(i)=>`<div class="team-cell">${team(i*3)}</div>`+[0,1,2].map(j=>{
      const idx=i*3+j,p=player(answers[idx]);
      return `<button data-action="cell${idx}" aria-label="${team(idx)} 场均${column(idx).name}至少 ${column(idx).min} ${p?tag(p):'待填'}"
        class="square8 ${p?(r.answers[idx]?'right8':'solution8'):idx===r.cell?'selected8':''}" ${p?'disabled':''}>
        ${p?portrait(p)+'<span>'+tag(p)+'</span>':'＋'}</button>`;
    }).join('');
    main.innerHTML=heading('HOOPS GRID   /   3 × 3',title,'球队和场均数据交叉出题，九格用九名不同球员。选中空格，再点姓名作答。')+
      `<div class="switches">${chip('era','8 号年代',old)}${chip('current','现役赛季',!old)}</div>
      <p class="grid-rule">${description}</p>
      <div class="record8"><span>已填 ${g.filled(r)} / 9　容错 ${3-r.wrong} 次</span><span>${g.points(r)} 分 · 最佳 ${best[r.pool]}</span></div>
      <div class="grid-layout8"><div>
        <div class="puzzle8"><small>场均</small>${view.map(c=>`<div>${c.name}<b>≥ ${c.min}</b></div>`).join('')}
          ${[0,1,2].map(row).join('')}</div>
        <p class="notice8" role="status">${notice || '每格 10 分，答错扣 5 分。提示代填一格，不加分。'}</p>
      </div><div class="grid-controls"></div></div>`;
    function restart(pool) {
      if(!done && (g.filled(r)||r.wrong) && !confirm('将重开这局九宫格，历史最高分保留。继续吗？')) return;
      r=g.startGrid(pool);notice='';commit(true);
    }
    for(const key of ['era','current']) on(key,()=>{if(r.pool!==key) restart(key);});
    const controls=main.querySelector('.grid-controls');
    if(!done) {
      const i=r.cell,t=column(i);
      controls.innerHTML=`<section class="panel finder8"><div class="section-title">
        <h2>${team(i)} · ${t.name} ≥ ${t.min}</h2>${button('hint','提示填入','secondary')}</div>
        ${searchBox}</section>`;
      function attempt(id,hint=false) {
        const result=g.submit(r,id,hint);
        if(result==='invalid') return;
        notice=result==='correct'?(hint?'提示 · ':'答对 · ')+tag(player(id))+' · '+evidence(id,i):
          result==='blocked'?'符合本格条件，但会让另一格无解。请换一名球员，本次不扣分。':
          tag(player(id))+' 不符合本格条件，剩 '+(3-r.wrong)+' 次机会。';
        if(g.gridOver(r)) best[r.pool]=Math.max(best[r.pool],g.points(r));
        commit();
        main.querySelector('.record8').scrollIntoView({block:'start'});
      }
      for(let idx=0;idx<9;idx++) on('cell'+idx,()=>{
        if(r.answers[idx]) return;
        r.cell=idx;notice='';commit();
        main.querySelector('.record8').scrollIntoView({block:'start'});
      });
      picker(g.books[r.pool].filter(p=>!r.answers.includes(p.id)),p=>p.name,id=>attempt(id));
      on('hint',()=>attempt(g.solution(r)[r.cell],true));
    } else {
      controls.innerHTML=`<div class="panel finish8"><h2>${complete?'九格集齐！':'本局结束'} · ${g.points(r)} 分</h2>
        <small>${complete?'答错 '+r.wrong+' 次 · 提示 '+r.hints+' 次':'金色格为参考答案，可在下方查看依据。'}</small>
        ${button('again','下一张题板')}</div>`;
      on('again',()=>restart(r.pool));
    }
    if(answers.some(Boolean)) main.insertAdjacentHTML('beforeend',`<details class="panel grid-proof" ${done?'open':''}>
      <summary>查看每格依据</summary>${answers.map((id,i)=>id?`<p><b>${tag(player(id))}</b>　${evidence(id,i)}</p>`:'').join('')}</details>`);
    if(!done) {
      main.insertAdjacentHTML('beforeend',`<div class="end8">${button('shuffle','换一张题板','secondary')}</div>`);
      on('shuffle',()=>restart(r.pool));
    }
  }
  if(!r) {r=defaults[mode]();commit();} else render();
};
