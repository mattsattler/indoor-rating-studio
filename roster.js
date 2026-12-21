'use strict';
/* Team directory from the Northland Nomads roster. No remote player or match data. */
window.createRoster = function createRoster({state,icon,escapeHTML:esc,persist,notify,openReport,newMatch,choosePlayer,dateLabel}){
  const E=window.RatingEngine, S=window.RatingStorage;
  const playerPhotos = Object.freeze({
    'matt-sattler': 'matt-sattler',
    'john-paris': 'john-paris'
  });
  const players = [
    {name:'Matt Sattler',position:'mixed',birthdate:'08/26/2001',hometown:'Kansas City'},
    {name:'Cubarsi Castillo',position:'defender',birthdate:null},
    {name:'Blake Aerni',position:'mixed',birthdate:null},
    {name:'Joe Epperson',position:'mixed',birthdate:null},
    {name:'John Paris',position:'mixed',birthdate:'06/12/2001'},
    {name:'Jason Snowden',position:'defender',birthdate:null},
    {name:'Seth Snowden',position:'mixed',birthdate:null},
    {name:'Jacob Garza',position:'mixed',birthdate:null},
    {name:'Josh Garza',position:'defender',birthdate:null},
    {name:'Michael Morgan',position:'defender',birthdate:null},
    {name:'Alex Finazzo',position:'mixed',birthdate:null},
    {name:'Anthony Valenciano',position:'forward',birthdate:null},
    {name:'Billy Lipp',position:'mixed',birthdate:null},
    {name:'Joe Reina',position:'mixed',birthdate:null},
    {name:'Jackson Williams',position:'mixed',birthdate:null}
  ].map((p,i)=>({ ...p,id:p.name.toLowerCase().replace(/[^a-z0-9]+/g,'-'),index:i,foot:'Right', photo:playerPhotos[p.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')]||null }));
  const root=document.getElementById('rosterRoot'), dialog=document.getElementById('squadDialog');
  const roles={mixed:'Mixed',forward:'Forward',defender:'Defender',keeper:'Goalkeeper',midfielder:'Midfielder'};
  const team='Northland Nomads';
  const byId=id=>players.find(p=>p.id===id);
  const initials=p=>p.name.split(' ').map(x=>x.charAt(0)).join('').slice(0,2);
  const fmt=v=>Number(v).toLocaleString('en-US');
  const percent=(made,total)=>total?Math.round(100*made/total)+'%':'—';
  function sessionOptions(chosen){
    // Include any older assignments in a restored backup without rolling the three sessions forward.
    const ids=new Set(state.seasons.map(s=>s.id));
    if(S.validSeason(chosen))ids.add(String(chosen));
    return [...ids].map(id=>`<option value="${id}" ${chosen===id?'selected':''}>${esc(S.seasonName(id))}</option>`).join('');
  }
  let filter='all', query='', current=null, period='', pair=['matt-sattler','john-paris'],compareYears=['',''],per50=false;
  function avatar(p,large=false){
    const img=p.photo?`<img src="player-photos/${p.photo}${large?'':'-thumb'}.png" alt="" decoding="async">`:esc(initials(p));
    return `<span class="squad-avatar ${p.photo?'with-photo':''} tone-${p.index%5} ${large?'portrait':''}" aria-hidden="true">${img}</span>`;
  }
  function matchAvatar(name){
    const player=byId(S.playerKey(name));
    return player?avatar(player):`<div class="record-avatar">${esc((name||'P').slice(0,2).toUpperCase())}</div>`;
  }
  const options=year=>`<option value="" ${year?'':'selected'}>All sessions</option>${sessionOptions(year)}`;
  function snapshot(player,year){
    // Each manual value supersedes only its own event in its own session.
    const games=state.matches.filter(m=>S.playerKey(m.player)===player.id&&(!year||m.seasonId===year)).sort((a,b)=>b.date.localeCompare(a.date));
    const empty=()=>({appearances:0,minutes:0,...E.defaultStats()});
    const perYear=new Map(),manual=new Set();
    for(const game of games){
      if(!perYear.has(game.seasonId))perYear.set(game.seasonId,empty());
      const bucket=perYear.get(game.seasonId);
      bucket.appearances++;
      bucket.minutes+=game.minutes;
      for(const {key} of E.EVENTS)bucket[key]+=game.stats[key];
    }
    for(const [season,records] of Object.entries(state.manualSeasonStats)){
      if((year&&season!==year)||!records[player.id])continue;
      if(!perYear.has(season))perYear.set(season,empty());
      for(const [key,val] of Object.entries(records[player.id])){
        manual.add(key);perYear.get(season)[key]=val;
      }
    }
    const totals=empty();
    for(const bucket of perYear.values())for(const key of S.manualKeys)totals[key]+=bucket[key];
    const t=totals;
    t.rating=games.length?(games.reduce((sum,m)=>sum+m.rating,0)/games.length).toFixed(1):'—';
    t.onTarget=t.goals+t.shotsOn;
    t.shots=t.onTarget+t.shotBlocked+t.shotsOff+t.bigMisses+t.exceptionalMiss;
    t.shotPct=percent(t.onTarget,t.shots);
    t.passPct=percent(t.passGood,t.passGood+t.passBad);
    t.dribblePct=percent(t.dribbleWon,t.dribbleWon+t.dribbleLost);
    t.lost=t.passBad+t.dribbleLost+t.badTouch+t.posLost;
    t.duelPct=percent(t.duelsWon,t.duelsWon+t.duelsLost);
    t.ga=t.goals+t.assists;
    return {games,totals,manual,empty:!games.length && !manual.size};
  }
  const seasonSelect=()=>`<select id="rosterYear" aria-label="Roster session">${options(period)}</select>`;
  const searchBox=(id,label,value='')=>`<label class="squad-search">${icon('find')}<input type="search" aria-label="${label}" placeholder="${label}" id="${id}" autocomplete="off" value="${esc(value)}"></label>`;
  function card(p,picking){
    const selected=picking&&S.playerKey(state.draft.player)===p.id;
    return `<button type="button" class="squad-row ${selected?'chosen':''}" data-${picking?'pick':'player'}="${p.id}" aria-label="${picking?'Choose':'View'} ${esc(p.name)}${picking?'':' profile'}">
      ${avatar(p)}<span class="squad-identity"><strong>${esc(p.name)}</strong><small>${roles[p.position]}</small></span>
      ${selected?'<span class="chosen-label">Selected</span>':icon('chevron')}
    </button>`;
  }
  function renderList(picking=false){
    const area=picking?dialog:root;
    const term=(picking?area.querySelector('#pickSearch').value:query).trim().toLowerCase().replace(/\s+/g,' ');
    const list=players.filter(p=>(picking||filter==='all'||filter===p.position)&&p.name.toLowerCase().includes(term));
    area.querySelector('.squad-list').innerHTML=list.map(p=>card(p,picking)).join('')||`<div class="no-players">No matching players. <button class="text-link" type="button" data-clear>Clear filters</button></div>`;
    if(!picking)root.querySelector('#squadCount').textContent=`${list.length} player${list.length===1?'':'s'}`;
  }
  function directory(){
    current=null;
    root.innerHTML=`<div class="page-heading"><h1>Roster</h1><button type="button" class="btn btn-primary" data-compare>${icon('compare')}Compare players</button></div>
      <section class="squad-banner">
        <div class="squad-copy"><div class="hero-tag">${icon('shirt')}First team</div><h2>${team}</h2>
        <div class="squad-meta">${icon('players')}${players.length} players<span></span>${icon('pitch')}<span class="indoor-label">Indoor soccer</span></div></div>
        <div class="squad-art" aria-hidden="true">${avatar(players[0],true)}${avatar(players[4],true)}</div>
      </section>
      <section class="surface squad-directory" aria-label="Players">
        <div class="squad-toolbar">
          <div class="squad-filter" role="group" aria-label="Filter by position">
            ${[['all','All players'],['mixed','Mixed'],['forward','Forwards'],['defender','Defenders']].map(([id,title])=>`<button type="button" data-role="${id}" aria-pressed="${filter===id}">${title}</button>`).join('')}
          </div>
          ${searchBox('rosterSearch','Search players',query)}
        </div>
        <span id="squadCount" role="status" class="visually-hidden"></span>
        <div class="squad-list"></div>
      </section>`;
    renderList();
  }
  const backButton=()=>`<button class="btn btn-ghost squad-back" data-back type="button">${icon('chevron')}Roster</button>`;
  const kpi=(label,value,sub)=>`<div><span>${label}</span><strong>${value}</strong><small>${sub}</small></div>`;
  const groups=[
    ['Attacking','target',[['goals','Goals'],['assists','Assists'],['shots','Total shots'],['onTarget','Shots on target'],['shotPct','Shot accuracy']]],
    ['Possession','pass',[['passGood','Passes completed'],['passPct','Pass completion'],['keyPass','Key passes'],['dribblePct','Dribble success'],['lost','Possession lost']]],
    ['Defending','shield',[['tackles','Successful tackles'],['intercepts','Interceptions'],['blocks','Blocked shots'],['recoveries','Ball recoveries'],['duelPct','Duel success']]]
  ];
  const statValue=(snap,k)=>{
    if(snap.empty)return '—';
    const v=snap.totals[k];
    return `${snap.manual.has(k)?'<small class="manual-note">Manual</small>':''}${typeof v==='number'?fmt(v):v}`;
  };
  const details=(g,rows)=>`<details class="squad-details"><summary>${icon('chevron')}${esc(g.title)}<small>${g.events.length} events</small></summary>${rows}</details>`;
  const statRow=(s,k,name)=>`<div class="squad-stat"><span>${esc(name)}</span><strong>${statValue(s,k)}</strong></div>`;
  function profile(p){
    current=p;
    const data=snapshot(p,period),t=data.totals;
    const recent=data.games.slice(0,6).map(m=>`<button class="squad-game" data-game="${esc(m.id)}" type="button"><span><strong>${m.opponent?'vs '+esc(m.opponent):'Opponent unknown'}</strong><small>${esc(dateLabel(m.date))} · ${esc(S.seasonName(m.seasonId))} · ${m.minutes} min</small></span><span class="record-rating ${m.rating<6?'low':''}">${m.rating.toFixed(1)}</span>${icon('chevron')}</button>`).join('');
    const info=[['Position',p.position==='mixed'?'Mixed positions':roles[p.position]],['Preferred foot',p.foot],['Birthdate',p.birthdate||'—'],['Club',team],['Hometown',p.hometown||'—']];
    root.innerHTML=`<div class="page-heading profile-top">${backButton()}<div class="heading-actions"><button type="button" class="btn btn-secondary" data-compare>${icon('compare')}Compare</button>
      <button type="button" class="btn btn-primary" data-start>${icon('plus')}New match</button></div></div>
      <section class="squad-banner player-banner" aria-label="Player profile">
        <div class="player-image">${avatar(p,true)}</div>
        <div class="squad-copy"><h1>${esc(p.name)}</h1>
          <dl>${info.map(([key,val])=>`<div><dt>${key}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl>
        </div>
      </section>
      <div class="section-header season-head"><h3>${icon('chart')}Performance</h3>${seasonSelect()}</div>
      <section class="surface squad-kpis" aria-label="Player totals">
        ${kpi('Average rating',t.rating,data.empty?'No ratings':`${data.games.length} rated ${data.games.length===1?'match':'matches'}`)}
        ${kpi('Appearances',data.empty?'—':fmt(t.appearances),data.empty?'No minutes logged':`${fmt(t.minutes)} minutes`)}
        ${kpi('Goals',data.empty?'—':fmt(t.goals),data.empty?'No shots logged':`${fmt(t.shots)} ${t.shots===1?'shot':'shots'}`)}
        ${kpi('Assists',data.empty?'—':fmt(t.assists),data.empty?'No passes logged':`${fmt(t.keyPass)} key ${t.keyPass===1?'pass':'passes'}`)}
      </section>
      ${data.manual.size?'<p class="small-footnote">Includes manual session totals. Ratings use saved matches only.</p>':''}
      <div class="squad-panels">${groups.map(([title,ico,rows])=>`<section class="surface"><h3>${icon(ico)}${title}</h3>${rows.map(([k,l])=>statRow(data,k,l)).join('')}</section>`).join('')}</div>
      <div class="squad-bottom">
        <section class="surface"><div class="section-header"><h3>All ${E.EVENTS.length} events</h3><button class="btn btn-ghost" type="button" data-edit-totals>${icon('edit')}Edit totals</button></div>
          ${E.GROUPS.map(g=>details(g,g.events.map(([k,l])=>statRow(data,k,l)).join(''))).join('')}
        </section>
        <section class="surface"><div class="section-header"><h3>Recent matches</h3></div>
          ${recent||`<div class="squad-empty">${icon('pitch')}<p>No saved matches ${period?'for '+esc(S.seasonName(period)):'yet'}.</p><button class="text-link" type="button" data-start>Track a match</button></div>`}
        </section>
      </div>`;
  }
  function compare(){
    const stats=pair.map((id,i)=>snapshot(byId(id),compareYears[i]));
    const card=(id,i)=>{
      const p=byId(id),side=i?'Right':'Left';
      return `<div class="compare-pick"><div class="compare-line">${avatar(p)}<div>
        <select aria-label="${side} player" data-compare-player="${i}">${players.map(pl=>`<option value="${pl.id}" ${pl.id===id?'selected':''}>${esc(pl.name)}</option>`).join('')}</select>
        <select aria-label="${side} session" data-compare-year="${i}">${options(compareYears[i])}</select></div></div></div>`;
    };
    function row(key,label){
      const values=stats.map(s=>{
        if(s.empty)return '—';
        const v=s.totals[key];
        if(typeof v!=='number')return v;
        if(!per50||['minutes','appearances'].includes(key))return fmt(v);
        return s.totals.minutes?(50*v/s.totals.minutes).toFixed(2):'—';
      });
      return `<div class="compare-row"><strong>${values[0]}</strong><span>${esc(label)}</span><strong>${values[1]}</strong></div>`;
    }
    const summary=[['rating','Average rating'],['appearances','Appearances'],['minutes','Minutes'],['goals','Goals'],['assists','Assists'],['ga','Goal contributions'],['shotPct','Shot accuracy'],['passPct','Pass completion'],['dribblePct','Dribble success'],['lost','Possession lost'],['duelPct','Duel success']];
    root.innerHTML=`<div class="page-heading profile-top">${backButton()}<div class="squad-filter" aria-label="Event units" role="group">
        <button data-unit="total" aria-pressed="${!per50}">Totals</button><button data-unit="rate" aria-pressed="${per50}">Per 50 min</button></div></div>
      <h1 class="compare-heading">Compare players</h1>
      <section class="surface compare-sheet">
        <div class="compare-players">${pair.map(card).join('')}</div>
        <div class="compare-names"><strong>${esc(byId(pair[0]).name)}</strong><span>vs</span><strong>${esc(byId(pair[1]).name)}</strong></div>
        ${summary.map(([k,l])=>row(k,l)).join('')}
        ${E.GROUPS.map(g=>details(g,g.events.map(([k,l])=>row(k,l)).join(''))).join('')}
        <p class="small-footnote">Ratings use saved matches. ${stats.some(x=>x.manual.size)?'These totals include manual entries. ':''}${per50?'Event counts are shown per 50 minutes. ':''}A dash means there isn’t enough data.</p>
      </section>`;
  }
  const dialogTitle=text=>`<div class="dialog-head"><h3 id="squadTitle">${text}</h3><button type="button" class="icon-btn" data-dismiss aria-label="Close">${icon('close')}</button></div>`;
  function pick(){
    dialog.className='squad-dialog player-picker';
    dialog.innerHTML=`${dialogTitle('Choose a player')}${searchBox('pickSearch','Search roster')}<div class="squad-list"></div>`;
    renderList(true);dialog.showModal();
  }
  function editTotals(year){
    const values=state.manualSeasonStats[year]?.[current.id]||{};
    const input=(k,label)=>`<label class="total-field"><span>${esc(label)}</span>
      <input name="${k}" type="number" min="0" max="999999" step="1" inputmode="numeric" placeholder="Auto" value="${values[k]??''}"></label>`;
    dialog.className='squad-dialog edit-totals';
    dialog.innerHTML=`${dialogTitle('Edit session totals')}
      <div class="edit-context"><strong>${esc(current.name)}</strong><select id="editYear" aria-label="Session to edit">${sessionOptions(year)}</select></div>
      <p>Each value replaces that session’s match total. Leave a field blank to calculate it from saved matches.</p>
      <form id="totalsForm">
        <div class="edit-inputs">${input('appearances','Appearances')}${input('minutes','Minutes played')}
          ${E.GROUPS.map(g=>`<h4>${esc(g.title)}</h4>${g.events.map(([k,l])=>input(k,l)).join('')}`).join('')}
        </div>
        <div class="edit-actions"><button class="btn btn-secondary" data-dismiss type="button">Cancel</button><button class="btn btn-primary" type="submit">${icon('save')}Save totals</button></div>
      </form>`;
    if(!dialog.open)dialog.showModal();
  }
  dialog.addEventListener('submit',event=>{
    event.preventDefault();
    const y=dialog.querySelector('#editYear').value, values={};
    for(const [key,value] of new FormData(event.target))if(value!=='')values[key]=Number(value);
    const all=state.manualSeasonStats;
    if(Object.keys(values).length){all[y]??={};all[y][current.id]=values;}
    else if(all[y]){delete all[y][current.id];if(!Object.keys(all[y]).length)delete all[y];}
    Object.assign(state,S.normalizeSeasonState(state));
    const saved=persist();dialog.close();period=y;profile(current);
    if(saved)notify(`Updated ${S.seasonName(y)} totals for ${current.name}.`);
    else notify('Browser storage is unavailable. Export a JSON backup to keep these totals.',true);
  });
  dialog.addEventListener('change',event=>{
    if(event.target.id==='editYear'){
      const form=dialog.querySelector('form');
      if(Array.from(form.querySelectorAll('input')).some(el=>el.value!==el.defaultValue)&&!window.confirm('Discard unsaved totals and change sessions?')){
        event.target.value=event.target.querySelector('[selected]').value;return;
      }
      editTotals(event.target.value);
    }
  });
  dialog.addEventListener('input',e=>{if(e.target.id==='pickSearch')renderList(true);});
  dialog.addEventListener('click',e=>{
    const btn=e.target.closest('button');if(!btn)return;
    if(btn.hasAttribute('data-dismiss'))dialog.close();
    else if(btn.hasAttribute('data-clear')){dialog.querySelector('#pickSearch').value='';renderList(true);}
    else if(btn.dataset.pick&&choosePlayer(byId(btn.dataset.pick)))dialog.close();
  });
  root.addEventListener('input',e=>{if(e.target.id==='rosterSearch'){query=e.target.value;renderList();}});
  root.addEventListener('change',e=>{
    const el=e.target;
    if(el.id==='rosterYear'){period=el.value;profile(current);root.querySelector('#rosterYear').focus({preventScroll:true});}
    if(el.hasAttribute('data-compare-player')){pair[Number(el.dataset.comparePlayer)]=el.value;compare();}
    if(el.hasAttribute('data-compare-year')){compareYears[Number(el.dataset.compareYear)]=el.value;compare();}
  });
  root.addEventListener('click',e=>{
    const btn=e.target.closest('button');if(!btn)return;
    const d=btn.dataset;
    if(d.role){
      filter=d.role;
      root.querySelectorAll('[data-role]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.role===filter)));
      renderList();return;
    }
    if('clear' in d){filter='all';query='';directory();return;}
    if('start' in d){newMatch(current,period);return;}
    if('editTotals' in d){editTotals(period||state.activeSeasonId);return;}
    if('game' in d){const match=state.matches.find(m=>m.id===d.game);if(match)openReport(match);return;}
    if('unit' in d){per50=d.unit==='rate';compare();return;}
    if('compare' in d){
      if(current){
        pair=[current.id,current.id==='john-paris'?'matt-sattler':'john-paris'];compareYears=[period,period];
      }
      compare();
    }else if('back' in d){directory();}
    else if(d.player){period='';profile(byId(d.player));}
    else return;
    window.scrollTo(0,0);
  });
  return {open:directory,pick,sessionOptions,matchAvatar};
};
