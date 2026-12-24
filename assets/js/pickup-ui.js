// The lobby supplies display helpers only. No career or manager state is accessed here.
window.mountPickup = function mountPickup(ui) {
  'use strict';
  const {mode,main,meta,teamNames,shortName,pic,heading,button,on,page,normalize,readProgress}=ui;
  const game=window.createPickup(NBA2K_DATA,window.PP_BUILD_CARDS);
  const {positions,player,strategies}=game;
  const daily=mode==='guess' && new URLSearchParams(location.search).get('play')!=='free';
  const key=mode==='guess'?(daily?'daily':'freeguess'):mode;
  const saved=readProgress(key);
  const counts=['current','historical','a','b','streak','best','wins','played','lastFirst'];
  const records=Object.fromEntries(counts.map(k=>[k,Number.isSafeInteger(saved?.records?.[k]) && saved.records[k]>=0?saved.records[k]:0]));
  let r=null;
  try {
    if(saved?.snapshot===meta.fetchedAt && saved.run){
      const valid=mode==='blind'?game.validBlind(saved.run):mode==='draft'?game.validDraft(saved.run):game.validGuess(saved.run,daily);
      if(valid) r=saved.run;
    }
  } catch { /* A broken round must not prevent access to other saves. */ }
  function store() {
    try { localStorage.setItem('pp_'+key+'_v1',JSON.stringify({snapshot:meta.fetchedAt,records,run:r})); }
    catch { document.getElementById('notice').textContent='无法访问浏览器存储，本局仅在当前页保留。'; }
  }
  const title={blind:'随机球队盲选',draft:'双人选秀大战',guess:'猜猜我是谁'}[mode];
  page(title);
  main.classList.add('pickup',mode);
  const label=side=>side===0?'A 队':'B 队';
  const lines=(name,description)=>heading(name,title,description);
  const stats=p=>`三分 ${p.threePT}　终结 ${p.FIN}　篮板 ${p.REB}`;
  const roleNames=['控卫','分卫','小前','大前','中锋'];
  const grid=(ids,active=false)=>`<div class="roster5">${positions.map((pos,i)=>{
    const p=player(ids[i]);
    return `<div class="roster-slot ${p?'filled':''}"><small>${pos}${p?' · '+p.ovr:''}</small>
      ${p?pic(p):'<span aria-hidden="true">'+(active?'＋':'·')+'</span>'}
      <b>${p?shortName(p):roleNames[i]}</b></div>`;
  }).join('')}</div>`;
  const sides=['a','b'];
  const chip=(text,id,active)=>`<button type="button" data-action="${id}" aria-pressed="${active}">${text}</button>`;
  const plans=(ids,chosen,side)=>`<div class="plan-select" aria-label="战术">${strategies.map((plan,i)=>
    chip(plan+'<small>战力 '+game.strength(ids,i).toFixed(1)+'</small>','strategy'+side+i,chosen===i)).join('')}</div>`;
  const tactics='<small class="rule-note">外线克内线，内线克反击，反击克外线。战力结合阵容总评与战术属性计算，赛果为游戏模拟。</small>';
  const record=(left,right)=>`<strong>${left} <em>–</em> ${right}</strong>`;
  function history(series) {
    return `<div class="history game-log">${r.games.map((g,i)=>
      `<div><span>G${i+1} · ${series?label(g.home?0:1)+'主场':(g.home?'主场':'客场')+' · '+teamNames[g.team]}</span>
        <small>${series?strategies[g.planA]+' / ':''}${strategies[g.planB]}</small>
        <b class="${g.left>g.right?'won':'lost'}">${g.left}–${g.right}${g.ot?' OT':''} ${series?label(g.left>g.right?0:1):''}${series||g.left>g.right?'胜':'负'}</b></div>`
    ).reverse().join('')}</div>`;
  }
  let pool='current',first=records.lastFirst===1?1:0,banCount=2,tab=0;
  const draft=mode==='draft';
  function setup() {
    const example=pool==='current'?'从本季名单挑选，使用游戏主位置和球员评分。':'从 150 张巅峰卡挑选，同一球员的不同球队版本只可使用一次。';
    main.innerHTML=lines(draft?'DRAFT DUEL   /   2 PLAYERS':'BLIND FIVE   /   82 GAMES',
      draft?'两人共用一台设备，轮流选出首发五人，再打七场四胜的系列赛。':'每轮揭晓一支随机球队，选定球员和位置就不能更换。组建五人首发，挑战 82 胜。')+
      `<section class="panel setup">
      <div class="section-title"><h2>选择卡池</h2><small>${draft?'同屏双人':'单人挑战'}</small></div>
      <div class="pool-options">${Object.keys(game.poolNames).map((kind,i)=>{
        const p=player(i?'h'+window.PP_BUILD_CARDS.teams[4].historicalPlayers[0].uid:game.current[0].id);
        return chip(`<span>${game.poolNames[kind]}<small>${i?'巅峰卡 · 150 张':meta.season+' · '+game.current.length+' 人'}</small></span>${pic(p)}`,'pool'+kind,pool===kind);
      }).join('')}</div><p>${example}</p>
      ${draft?`<div class="rule-row"><b>先选球队</b><div>${sides.map((_,i)=>chip(label(i),'first'+i,first===i)).join('')}</div></div>
        <div class="rule-row"><b>选前禁用</b><div>${[2,0].map(n=>chip(n?'各禁一人':'不禁用','ban'+n,banCount===n)).join('')}</div></div>
        <p>每个位置随机发 6 名候选，按主位置选人。${label(first)}先选 1 人，之后轮流连选 2 人，最后一人归${label(1-first)}。后选方拥有系列赛主场优势。</p>
        <div class="stat-strip"><span>历史系列赛胜场</span><b>A 队 ${records.a}　/　B 队 ${records.b}</b></div>`:
        `<div class="rule-row"><b>每局 2 次换队</b><small>已抽过的球队不再出现</small></div>
        <p>球员可放在标注的主位置或副位置。保留换队次数，给最后的空位多一次机会。</p>
        <div class="stat-strip"><span>${game.poolNames[pool]} · 个人最佳</span><b>${records[pool]} 胜</b></div>`}
      ${button('start',draft?'开始选秀 →':'抽取第一支球队 →')}</section>`;
    for(const kind of Object.keys(game.poolNames)) on('pool'+kind,()=>{pool=kind;setup();});
    [0,1].forEach(i=>on('first'+i,()=>{first=i;setup();}));
    [2,0].forEach(n=>on('ban'+n,()=>{banCount=n;setup();}));
    on('start',()=>{
      r=draft?game.draftStart(pool,first,banCount):game.blindStart(pool);
      tab=0;
      commit(true);
    });
  }

  function commit(top=false) {
    store();
    render();
    if(top) window.scrollTo(0,0);
  }
  function render() {
    if(!r) { setup(); return; }
    if(mode==='guess') { guessing(); return; }
    if(draft) duel();
    else blind();
    const done=draft?game.finished(r):r.games.length>0;
    main.insertAdjacentHTML('beforeend',`<div class="restart">${button('reset',done?'再来一局':'重新开局',done?'primary':'secondary')}</div>`);
    on('reset',()=>{
      if(!done && !confirm('确定放弃本局进度？历史成绩将保留，其他玩法不受影响。')) return;
      pool=r.pool;
      if(draft) {first=1-r.first;banCount=r.banCount;}
      r=null;
      commit(true);
    });
  }

  // Selecting a row previews a choice. Only the explicit position or confirmation button commits it.
  function candidates(list,side) {
    const area=document.getElementById('choices');
    area.innerHTML=list.map(p=>`<div class="candidate">
      <button class="pick" data-id="${p.id}" aria-expanded="false">${pic(p)}
        <span><b>${shortName(p)}</b><small>${draft?teamNames[p.team]+' · '+p.roles[0]:p.roles.join(' / ')}</small></span>
        <b class="skills">${stats(p)}</b><strong>${p.ovr}<small>总评</small></strong><i>＋</i>
      </button><div class="confirm-pick" hidden></div></div>`).join('');
    area.querySelectorAll('.pick').forEach((row,index)=>row.onclick=()=>{
      const p=list[index],open=row.getAttribute('aria-expanded')==='true';
      for(const old of area.querySelectorAll('[aria-expanded="true"]')) {
        old.setAttribute('aria-expanded','false');
        old.nextElementSibling.hidden=true;
      }
      if(open) return;
      row.setAttribute('aria-expanded','true');
      const el=row.nextElementSibling;
      el.hidden=false;
      el.innerHTML=`<small>${stats(p)}</small><div>${draft?
        button('confirm',label(side)+(game.banning(r)?' 禁用该球员':' 签下该球员')) :
        p.roles.filter(role=>!r.picks[positions.indexOf(role)]).map(role=>button('lock'+role,'锁定 '+role)).join('')}</div>`;
      if(draft) el.querySelector('button').onclick=()=>{
        if(side!==game.turn(r) || !game.draftPick(r,p.id)) return;
        commit(true);
      };
      else el.querySelectorAll('button').forEach(b=>b.onclick=()=>{
        if(game.lock(r,p.id,b.dataset.action.slice(4))) commit(true);
      });
      row.parentNode.scrollIntoView({block:'nearest'});
    });
  }
  function blind() {
    const count=r.picks.filter(Boolean).length;
    main.innerHTML=lines('BLIND FIVE   /   '+game.poolNames[r.pool],r.team?'锁定一人后揭晓下一队，每个位置只能使用一次。':'对阵 30 支现役球队的模拟首发，每队交手两到三次。')+
      `<div class="scoreboard"><strong>${r.team?'第 '+(count+1)+' / 5 轮':'首发已就位'}</strong><span>个人最佳 ${records[r.pool]} 胜</span></div>`+
      grid(r.picks,true);
    if(r.team) {
      main.insertAdjacentHTML('beforeend',`<section class="panel market">
        <div class="section-title"><h2><em>${r.team}</em> ${teamNames[r.team]}</h2>
          <button data-action="reroll" ${r.rerolls?'':'disabled'}>换队 · 剩 ${r.rerolls} 次</button></div>
        <small>仅列出能填补空位的球员。点选后确认位置。</small>
        <div id="choices"></div></section>`);
      on('reroll',()=>{if(game.reroll(r)) commit(true);});
      candidates(game.choices(r));
      return;
    }
    if(!r.games.length) {
      main.insertAdjacentHTML('beforeend',`<section class="panel setup"><h2>选择赛季战术</h2>
        ${plans(r.picks,r.style,0)}${tactics}${button('season','模拟 82 场常规赛 →')}</section>`);
      strategies.forEach((_,i)=>on('strategy0'+i,()=>{r.style=i;commit();}));
      on('season',()=>{
        if(!game.season(r)) return;
        records[r.pool]=Math.max(records[r.pool],game.wins(r.games));
        commit(true);
      });
    } else {
      const w=game.wins(r.games);
      main.insertAdjacentHTML('beforeend',`<section class="panel finish">
        <small>${strategies[r.style]} · 模拟常规赛</small>
        <h2>${w} 胜　${82-w} 负</h2><p>${w===82?'全胜赛季！':w===records[r.pool]?'个人最佳战绩':'距离个人最佳还差 '+(records[r.pool]-w)+' 胜'}</p>
        <div class="season-grid">${r.games.map((g,i)=>`<i class="${g.left>g.right?'win':'loss'}" title="G${i+1} ${teamNames[g.team]} ${g.left}–${g.right}">${g.left>g.right?'胜':'负'}</i>`).join('')}</div>
        <details><summary>展开全部 82 场比分</summary>${history(false)}</details>
        </section>`);
    }
  }
  function compareTeams(teams,done) {
    return `<details class="panel compare" ${done?'open':''}>
      <summary>首发对位 · 查看双方能力</summary>
      <small>下方依次为三分、终结、篮板评分</small>
      ${positions.map((pos,i)=>{
        const pair=teams.map(ids=>{
          const p=player(ids[i]);
          return `<div>${pic(p)}<span><b>${shortName(p)}</b><small>${p.threePT} / ${p.FIN} / ${p.REB}</small></span></div>`;
        });
        return `<div class="matchup">${pair[0]}<strong>${pos}</strong>${pair[1]}</div>`;
      }).join('')}
    </details>`;
  }
  function duel() {
    const ready=r.picks.length===10,done=game.finished(r),side=game.turn(r);
    const a=game.wins(r.games),b=r.games.length-a;
    const ban=game.banning(r);
    const active=ban?'禁用球员':'选择球员';
    const step=ban?`第 ${r.bans.length+1} / 2 禁`:`第 ${r.picks.length+1} / 10 签`;
    const teams=sides.map((_,i)=>game.lineup(r,i));
    const head=ready?`<div class="duel-score"><span>A 队</span>${record(a,b)}<span>B 队</span></div>`:
      `<div class="scoreboard turn side${side}" aria-live="polite"><strong>${label(side)} · ${active}</strong><span>${step}</span></div>`;
    main.innerHTML=lines('DRAFT DUEL   /   '+game.poolNames[r.pool],
      ready?'七场四胜。每场赛前，两队都可以调整战术。':'每名球员只能选一次。'+label(r.first)+'先选一人，之后轮流连选两人。')+
      head+`<div class="captains">${teams.map((ids,i)=>`<div class="captain side${i} ${!ready&&side===i?'turning':''}">
        <b>${label(i)}</b>${grid(ids,!ready&&side===i)}</div>`).join('')}</div>`;
    if(!ready) {
      const list=game.available(r);
      const counts=positions.map(role=>list.filter(p=>p.roles[0]===role).length);
      if(!counts[tab]) tab=counts.findIndex(n=>n>0);
      main.insertAdjacentHTML('beforeend',`<section class="panel market">
        <div class="section-title"><h2>${ban?'禁用后双方都不能选':'候选球员'}</h2><small>剩 ${r.board.length-r.bans.length-r.picks.length} 人</small></div>
        ${r.bans.length?`<small>已禁用 · ${r.bans.map(id=>shortName(player(id))).join('、')}</small>`:''}
        <div class="positions">${positions.map((role,i)=>`<button data-action="tab${i}" aria-pressed="${i===tab}" ${counts[i]?'':'disabled'}>${role}<small>${counts[i]?counts[i]+' 人':'已满'}</small></button>`).join('')}</div>
        <div id="choices"></div></section>`);
      positions.forEach((_,i)=>on('tab'+i,()=>{tab=i;duelTab();}));
      function duelTab() {
        main.querySelectorAll('.positions button').forEach((btn,i)=>btn.setAttribute('aria-pressed',i===tab));
        candidates(list.filter(p=>p.roles[0]===positions[tab]),side);
      }
      duelTab();
      return;
    }
    if(!done) main.insertAdjacentHTML('beforeend',compareTeams(teams,false));
    if(done){
      main.insertAdjacentHTML('beforeend',`<section class="panel finish">
        <small>系列赛结束 · ${r.games.length} 场</small><h2>${label(a>b?0:1)}夺冠</h2>
        <p>累计系列赛胜场　A 队 ${records.a}　/　B 队 ${records.b}</p></section>`);
    } else {
      const home=[0,1,4,6].includes(r.games.length)?1-r.first:r.first;
      main.insertAdjacentHTML('beforeend',`<section class="panel setup">
        <h2>第 ${r.games.length+1} 场 · ${label(home)}主场</h2>
        ${teams.map((ids,i)=>`<div class="coach side${i}"><b>${label(i)}</b>${plans(ids,r.plans[i],i)}</div>`).join('')}
        ${tactics}${button('play',r.games.length?'模拟下一场 →':'开打系列赛 →')}</section>`);
      teams.forEach((_,i)=>strategies.forEach((_,j)=>on('strategy'+i+j,()=>{r.plans[i]=j;commit();})));
      on('play',()=>{
        if(!game.playNext(r)) return;
        if(game.finished(r)) {
          records[game.wins(r.games)===4?'a':'b']++;
          records.lastFirst=1-r.first;
        }
        commit(true);
      });
    }
    if(r.games.length) main.insertAdjacentHTML('beforeend',`<section class="panel"><h2>比赛记录</h2>${history(true)}</section>`);
    if(done) main.insertAdjacentHTML('beforeend',compareTeams(teams,true));
  }

  function guessing() {
    const target=player(r.target),done=game.ended(r),won=game.solved(r);
    const attempts=r.attempts.map(player);
    const tabs=`<div class="guess-tabs">
      <a href="?mode=guess" ${daily?'aria-current="page"':''}>每日一题</a>
      <a href="?mode=guess&amp;play=free" ${!daily?'aria-current="page"':''}>无限练习</a></div>`;
    const labels=['球队','分区','主位置','年龄','身高'];
    const board=attempts.slice().reverse().map((p,i)=>{
      const values=[teamNames[p.team],p.conf,p.roles[0],p.age+' 岁',p.cm+' cm'];
      const row=game.clues(p,target);
      return `<div class="guess-row"><div>${pic(p)}<b>${shortName(p)}</b><small>第 ${attempts.length-i} 次</small></div>
        <div class="tiles">${row.map((v,j)=>{
          const same=j<3?v:v===0;
          const feedback=same?'✓':j<3?'×':v>0?'↑':'↓';
          return `<div class="${same?'match':j>=3?'direction':'other'}"><small>${labels[j]}</small><b>${values[j]}</b><span>${feedback}</span></div>`;
        }).join('')}</div></div>`;
    }).join('');
    const hint=`<section class="panel clues"><h2>线索板</h2><small>✓ 相符　× 不符　↑ 目标更大　↓ 目标更小</small>
      ${board || '<div class="mystery-empty"><b>?</b><p>每次猜测会得到五条线索。</p><small>先选一名熟悉的球员，试着缩小范围。</small></div>'}</section>`;
    const answer=done?`<section class="panel reveal ${won?'success':''}">
      <div>${pic(target)}<div><small>${won?'第 '+attempts.length+' 次猜中！':'八次机会用完了，答案是'}</small><h2>${shortName(target)}</h2>
        <small>${teamNames[target.team]} · ${target.conf} · ${target.roles[0]} · ${target.age} 岁 · ${target.cm} cm</small></div></div>
      <div class="choices-row">${daily?'<a class="primary" href="?mode=guess&amp;play=free">去无限练习</a>':button('nextguess','再猜一人')}
      ${button('share','复制战绩','secondary')}</div><small id="copy-status" role="status"></small></section>`:'';
    const hints=attempts.length?`<label class="assist"><input type="checkbox" ${r.assisted?'checked':''}> 只看符合全部线索的球员</label>`:'';
    const list=`<section class="panel search"><h2>猜一名球员</h2>
      <input type="search" placeholder="搜索姓名、球队或英文缩写" aria-label="搜索球员">
      ${hints}<small id="matches" role="status"></small><div id="suggestions"></div></section>`;
    main.innerHTML=lines('WHO AM I   /   '+meta.season,'八次机会猜出现役球员。使用 '+meta.generated+' 名单，位置按游戏主位置。')+tabs+
      `<div class="scoreboard"><strong>${done?(won?'挑战成功':'挑战结束'):'剩余 '+(8-attempts.length)+' 次'}</strong>
        <span>${daily?r.date+' · 北京时间':'连胜 '+records.streak+' · 最佳 '+records.best}</span></div>
      ${answer}
      ${daily && done?`<small class="daily-tally">每日挑战已猜中 ${records.wins} / ${records.played} 题 · 北京时间零点更新</small>`:''}
      <div class="guess-layout ${done?'completed':''}">${hint}${done?'':list}</div>`;
    if(done) {
      on('nextguess',()=>{r=game.guessStart(false,r.target);commit(true);});
      on('share',async()=>{
        const text=[`完美球员 · 猜猜我是谁 · ${daily?r.date:'无限练习'}  ${won?attempts.length:'X'}/8`,
          ...attempts.map(p=>game.clues(p,target).map((v,j)=>j<3?(v?'🟩':'⬜'):v===0?'🟩':v>0?'⬆️':'⬇️').join('')),
          location.protocol.startsWith('http')?location.href:''].join('\n');
        const status=document.getElementById('copy-status');
        try { await navigator.clipboard.writeText(text);status.textContent='已复制，战绩中不含答案。'; }
        catch {status.textContent=text;status.style.whiteSpace='pre-wrap';}
      });
      return;
    }
    const search=main.querySelector('input[type=search]'),assist=main.querySelector('.assist input');
    const eligible=game.remaining(r);
    function refresh() {
      const q=normalize(search.value.trim());
      const matches=(r.assisted?eligible:game.current).filter(p=>!r.attempts.includes(p.id) &&
        normalize([p.cname,p.name,p.team,teamNames[p.team]].join(' ')).includes(q));
      document.getElementById('matches').textContent=matches.length+' 名候选 · 点选即猜';
      const results=document.getElementById('suggestions');
      results.scrollTop=0;
      results.innerHTML=matches.map(p=>`<button class="pick guess-pick" data-id="${p.id}">
        ${pic(p)}<span><b>${shortName(p)}</b><small>${teamNames[p.team]} · ${p.roles[0]} · ${p.age} 岁 · ${p.cm} cm</small></span><i>猜</i></button>`).join('') ||
        '<p class="empty">没有找到球员，请更换关键词或检查筛选条件。</p>';
    }
    if(assist) assist.onchange=()=>{ r.assisted=assist.checked;store();refresh(); };
    search.oninput=refresh;
    document.getElementById('suggestions').onclick=e=>{
      const btn=e.target.closest('button[data-id]');
      if(!btn) return;
      if(daily && r.date!==game.day()) { location.reload();return; }
      if(!game.guess(r,btn.dataset.id)) return;
      if(game.ended(r)){
        records.played++;
        if(game.solved(r)) {records.wins++;records.streak++;}
        else records.streak=0;
        records.best=Math.max(records.best,records.streak);
      }
      commit();
      main.querySelector('.scoreboard').scrollIntoView({block:'start'});
    };
    refresh();
  }
  if(mode==='guess' && !r) { r=game.guessStart(daily);store(); }
  if(daily) {
    const roll=()=>{ if(game.day()!==r.date) {r=game.guessStart(true);commit(true);} };
    document.addEventListener('visibilitychange',roll);
    window.setInterval(roll,30000);
  }
  render();
};
