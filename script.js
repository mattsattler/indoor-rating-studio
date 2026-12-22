/* Indoor Rating Studio — self-contained browser application, no build step. */
(function () {
  'use strict';
  const E = window.RatingEngine;
  const S = window.RatingStorage;
  const $ = id => document.getElementById(id);
  const q = (selector, root=document) => root.querySelector(selector);
  const loaded = S.load();
  const state = loaded.state;
  const recoveryNeeded = !loaded.available;
  const hasRecoveryData = typeof loaded.recoveryData === 'string';
  const today = S.TODAY();
  const escapeHTML = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const nfmt = (value, digits=2) => (value >= 0 ? '+' : '') + Number(value).toFixed(digits);
  const pct = value => Math.min(100,Math.max(0,value));
  const text = (v, max=90) => String(v||'').slice(0,max);
  let activeGroup='attack';
  let reportMatch=null;
  let storageWarningShown=false;
  let toastTimeout=null;
  let currentView='studio';
  let advancedPassingOpen=false;
  const icon = name => `<svg class="icon i-${name}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const groupIcons={attack:'target', passing:'pass', defense:'shield', discipline:'flag', goalkeeping:'goal'};
  const groupTone={attack:'#f38a52',passing:'#8883ec',defense:'#26b586',discipline:'#e3b741',goalkeeping:'#4999eb'};
  const countLabel = (count, noun) => count+' '+noun+(count===1?'':'s');
  const setExpanded=(trigger,expanded)=>{
    trigger.setAttribute('aria-expanded',String(expanded));
    $(trigger.getAttribute('aria-controls')).hidden=!expanded;
  };
  function revealDetails(){setExpanded($('toggleSetup'),true);}
  function setMenu(open){
    $('menu').setAttribute('aria-expanded', String(open));
    $('navigation').classList.toggle('is-open',open);
  }
  ['toggleSetup','scoreHelp'].forEach(id=>$(id).addEventListener('click',e=>{
    setExpanded(e.currentTarget,e.currentTarget.getAttribute('aria-expanded')!=='true');
  }));
  $('menu').addEventListener('click',()=>setMenu(!$('navigation').classList.contains('is-open')));
  document.addEventListener('click',e=>{if(!e.target.closest('#menu,#navigation'))setMenu(false);});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&$('navigation').classList.contains('is-open')){setMenu(false);$('menu').focus();}
  });
  $('theme').setAttribute('aria-pressed',String(document.documentElement.classList.contains('dark')));
  $('theme').addEventListener('click',()=>{
    const dark=document.documentElement.classList.toggle('dark');
    $('theme').setAttribute('aria-pressed',String(dark));
    try{localStorage.setItem('studio-theme',dark?'dark':'light');}catch(_){}
  });
  $('editPlayer').addEventListener('click',()=>{
    revealDetails();$('player').focus();$('player').select();
    $('toggleSetup').scrollIntoView({block:'center'});
  });
  // Tick marks span a 270-degree sweep. The visible rating is out of ten.
  const ticks=60;
  $('gauge').innerHTML=Array.from({length:ticks},(_,i)=>
    `<path d="M90 7v12" transform="rotate(${-135+270*i/(ticks-1)} 90 90)"/>`).join('');
  const marks = Array.from($('gauge').children);
  function freshDraft(last) {
    return { id:null, seasonId:S.validSeason(last?.seasonId)||state.activeSeasonId, player:(last && last.player)||'Zava', team:(last && last.team)||'Northland Nomads', opponent:'', date:today,
      position:(last && last.position)||'midfielder', positionShares:E.cleanPositionShares(last && last.positionShares), minutes:25, result:'none', stats:E.defaultStats() };
  }
  if (!state.draft || typeof state.draft!=='object') state.draft = freshDraft();
  state.draft = { ...freshDraft(), ...state.draft, positionShares:E.cleanPositionShares(state.draft.positionShares), stats:E.cleanStats(state.draft.stats) };
  state.weights = E.cleanWeights(state.weights);
  const fields=['player','team','opponent','date','position','minutes','result'];

  function notify(message, isError=false) {
    const toast=$('toast');toast.textContent=message;toast.classList.toggle('error',isError);toast.hidden=false;
    clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>{toast.hidden=true;},4900);
  }
  function persist() {
    const okay = S.save(state);
    const label=$('saveState');
    label.textContent=okay?'Saved locally':recoveryNeeded?'Saving paused':'Export backup';
    label.parentNode.title=okay?'Saved locally on this device':recoveryNeeded?'Saved data could not be fully read. Saving is paused to protect it.':'Storage unavailable. Export a backup.';
    label.parentElement.classList.toggle('warn',!okay);
    $('storageIndicator').textContent=okay?'Browser storage available':recoveryNeeded?'Saving paused to protect data':'Browser storage unavailable';
    $('storageIndicator').classList.toggle('warn',!okay);
    if(!okay && !storageWarningShown) {storageWarningShown=true;notify(recoveryNeeded?'Saved data could not be fully read. Saving is paused to protect it.':'This browser may not allow local-file storage. Export JSON to avoid losing your records.',true);}
    return okay;
  }
  function hydrateFields() {
    fields.forEach(id=>{const input=$(id);if(input)input.value=state.draft[id] ?? '';});
    const chosen=S.validSeason(state.draft.seasonId)||state.activeSeasonId;
    $('matchSeason').innerHTML=roster.sessionOptions(chosen);
    $('matchSeason').value=chosen;
    $('minutes').value=state.draft.minutes;
    $('date').value=state.draft.date;
    E.POSITION_KEYS.forEach(k=>{$('split-'+k).value=state.draft.positionShares[k];});
    renderPositionSplit();
    $('editingNotice').textContent=state.draft.id?'Editing a saved match. Save to update the report.':'Preview the full breakdown before saving.';
    q('#saveMatchTop>span').firstChild.textContent=state.draft.id?'Update':'Save';
    $('saveMatch').lastChild.textContent=state.draft.id?'Update & view report':'Save & view report';
  }
  function readFields() {
    state.draft.seasonId=$('matchSeason').value;
    fields.forEach(id=>{let val=$(id).value; if(id==='minutes')val=Math.max(0,Math.min(50,Number(val)||0));state.draft[id]=val;});
    if(!['forward','midfielder','defender','keeper','mixed'].includes(state.draft.position))state.draft.position='midfielder';
    if(!['win','draw','loss','none'].includes(state.draft.result))state.draft.result='none';
  }
  function formatPosition(position, shares){
    if(position!=='mixed')return position.charAt(0).toUpperCase()+position.slice(1);
    const split=E.cleanPositionShares(shares);
    const names={forward:'FWD',midfielder:'MID',defender:'DEF',keeper:'GK'};
    const parts=E.POSITION_KEYS.filter(k=>split[k]>0).map(k=>`${names[k]} ${split[k]}%`);
    return 'Mixed' + (parts.length ? ' · '+parts.join(' / ') : '');
  }
  function renderPositionSplit(){
    const mixed=state.draft.position==='mixed';
    $('mixedPositionPanel').hidden=!mixed;
    if(!mixed)return;
    const shares=E.cleanPositionShares(state.draft.positionShares);
    const sum=E.positionShareTotal(shares);
    $('mixedPositionTotal').textContent=sum+'% allocated';
    $('mixedPositionTotal').classList.toggle('invalid',sum!==100);
    $('mixedPositionPanel').classList.toggle('invalid',sum!==100);
    const names={forward:'Forward',midfielder:'Midfielder',defender:'Defender',keeper:'Goalkeeper'};
    E.POSITION_KEYS.forEach(k=>{$('splitBar-'+k).style.width=(sum>0 ? shares[k]/sum*100 : 0)+'%';});
    const minutes=Number(state.draft.minutes)||0;
    const segments=E.POSITION_KEYS.filter(k=>shares[k]>0).map(k=>`${names[k]} ${shares[k]}% (${(minutes*shares[k]/100).toFixed(1)} min)`);
    $('mixedPositionSummary').textContent=sum===100?(segments.join(' · ')||'Assign time to a position'):'Allocate exactly 100% before saving. Live rating is provisional.';
  }
  function validPositionSplit(){
    if(state.draft.position!=='mixed')return true;
    if(E.positionShareTotal(state.draft.positionShares)===100)return true;
    showView('studio');
    revealDetails();$('split-forward').focus();
    notify('Mixed positions must add up to exactly 100% before saving or generating a report.',true);
    return false;
  }
  function renderTabs() {
    $('eventTabs').innerHTML=E.GROUPS.map(g=>`<button type="button" role="tab" aria-controls="eventGrid" aria-selected="${g.id===activeGroup}" tabindex="${g.id===activeGroup?0:-1}" data-tab="${g.id}" class="event-tab ${g.id===activeGroup?'selected':''}">${icon(groupIcons[g.id])}${escapeHTML(g.short)}</button>`).join('');
  }
  function eventRow(key,label,hint,group) {
    const val=state.draft.stats[key];const weight=state.weights[key];
    const impact=val*weight*E.positionFactors(state.draft.position,state.draft.positionShares)[group.id];
    return `<div class="event-item${val?' counted':''}" title="${escapeHTML(hint)}"><div class="event-label"><strong>${escapeHTML(label)}</strong><small>${weight>=0?'+':''}${weight.toFixed(3)} / event${val ? ` · ${nfmt(impact)} impact` : ''}</small></div><div class="counter"><button type="button" aria-label="Subtract ${escapeHTML(label)}" data-minus="${key}">−</button><input type="number" min="0" max="99999" step="1" inputmode="numeric" aria-label="${escapeHTML(label)} count" data-count="${key}" value="${val}"><button type="button" class="plus" aria-label="Add ${escapeHTML(label)}" data-plus="${key}">+</button></div></div>`;
  }
  function renderEvents() {
    const group=E.GROUPS.find(g=>g.id===activeGroup);
    $('groupTitle').textContent=group.title;
    $('groupSubtitle').textContent=group.description;
    if(activeGroup==='passing') {
      // Keep legacy through-ball and crossing data accessible without crowding the four core passing controls.
      const core=group.events.slice(0,4);
      const optional=group.events.slice(4);
      $('eventGrid').innerHTML=core.map(([key,label,weight,hint])=>eventRow(key,label,hint,group)).join('') +
        `<details id="extraPassing" class="extra-events" ${advancedPassingOpen?'open':''}><summary>Additional passing events <span>Through balls &amp; crosses</span></summary><div class="extra-events-grid">${optional.map(([key,label,weight,hint])=>eventRow(key,label,hint,group)).join('')}</div></details>`;
    } else {
      $('eventGrid').innerHTML=group.events.map(([key,label,weight,hint])=>eventRow(key,label,hint,group)).join('');
    }
    renderTabs();
    renderEfficiency();
  }
  function renderEfficiency(result) {
    const r=result||calculate();
    const el=$('completionPanel');
    // Accuracy and success meters now live in the top dashboard, not a duplicated panel below Attack / Passing.
    if(activeGroup==='discipline') {
      el.innerHTML=`<div class="efficiency-heading"><strong>POSSESSION LOST</strong><span>Automatically calculated</span></div><div class="turnover-total"><strong>${r.totalPossessionLost}</strong><span>TOTAL TURNOVERS</span></div><p class="efficiency-note">${r.stats.passBad} inaccurate passes + ${r.stats.dribbleLost} failed dribbles + ${r.stats.badTouch} unsuccessful touches + ${r.stats.posLost} dispossessions. This total is informational, not an extra penalty.</p>`;
    } else el.innerHTML='';
  }
  function refreshEventDescriptions() {
    const group=E.GROUPS.find(g=>g.id===activeGroup);
    for(const [key] of group.events){
      const row=q(`[data-count="${key}"]`);
      if (!row) continue;
      const impact=state.draft.stats[key]*state.weights[key]*E.positionFactors(state.draft.position,state.draft.positionShares)[group.id];
      row.closest('.event-item').classList.toggle('counted',state.draft.stats[key]>0);
      row.closest('.event-item').querySelector('small').textContent=`${state.weights[key]>=0?'+':''}${state.weights[key].toFixed(3)} / event${state.draft.stats[key] ? ` · ${nfmt(impact)} impact` : ''}`;
    }
  }
  function calculate() { return E.calculate(state.draft.stats,state.draft.position,state.weights,state.draft.positionShares); }
  function renderLive() {
    const r=calculate();
    $('ratingNumber').textContent=r.rating.toFixed(1);
    $('ratingGrade').textContent=r.grade;
    marks.forEach((mark,i)=>mark.classList.toggle('lit',i<Math.round(ticks*r.rating/10)));
    $('heroName').textContent=String(state.draft.player||'').trim()||'Unnamed player';
    const nameLength = $('heroName').textContent.length;
    $('heroName').title=$('heroName').textContent;
    $('heroName').className=nameLength>17?'long-name':nameLength>11?'medium-name':nameLength>6?'full-name':'';
    const minutes = Math.max(0,Math.min(50,Number(state.draft.minutes)||0));
    $('minuteFill').style.width=minutes*2+'%';
    $('minuteFill').parentNode.title=minutes+' of 50 minutes ('+(minutes*2)+'%)';
    $('heroTeam').textContent=state.draft.team;
    $('teamLine').hidden=!String(state.draft.team||'').trim();
    $('heroPosition').textContent=state.draft.position==='mixed'?'Mixed positions':formatPosition(state.draft.position);
    renderPositionSplit();
    $('heroOpponent').hidden=!String(state.draft.opponent||'').trim();
    $('heroOpponent').textContent='vs '+state.draft.opponent;
    $('kpiGA').textContent=r.goalContributions;
    $('kpiGADetail').textContent=countLabel(r.stats.goals,'goal')+' · '+countLabel(r.stats.assists,'assist');
    function meter(id,rate,made,total,unit){
      $('kpi'+id).textContent=rate===null?'—':rate+'%';
      $('kpi'+id+'Detail').textContent=rate===null?'No '+unit+' yet':made+' of '+total;
      $('kpi'+id+'Fill').style.width=(rate||0)+'%';
      $('kpi'+id+'Fill').parentNode.hidden=rate===null;
    }
    meter('Pass',r.passAccuracy,r.stats.passGood,r.passAttempts,'passes');
    meter('Shot',r.shotAccuracy,r.shotsOnTarget,r.shotAttempts,'shots');
    meter('Dribble',r.dribbleAccuracy,r.stats.dribbleWon,r.dribbleAttempts,'dribbles');
    $('kpiLost').textContent=r.totalPossessionLost;
    $('kpiLostDetail').textContent=r.totalPossessionLost===1?'Turnover':'Turnovers';
    $('netImpact').textContent=nfmt(r.net);
    $('netImpact').className=r.net<0?'negative':r.net>0?'positive':'';
    $('sideRating').textContent=r.rating.toFixed(1);
    $('actionCount').textContent=countLabel(r.totalActions,'event');
    $('kpiLost').classList.toggle('large-count',r.totalPossessionLost>9999);
    $('kpiGA').classList.toggle('large-count',r.goalContributions>9999);
    $('breakdownRows').innerHTML=r.groups.map(g=>`
      <button type="button" class="breakdown-row" data-group="${g.id}" title="Log ${escapeHTML(g.title.toLowerCase())} events" style="--tone:${groupTone[g.id]}">
        <span class="breakdown-title"><i></i>${escapeHTML(g.title)}</span>
        <span class="breakdown-track"><i style="width:${pct(Math.abs(g.subtotal)/2*100)}%;background:${g.subtotal<0?'var(--red)':'var(--tone)'}"></i></span>
        <strong class="${g.subtotal<0?'negative':g.subtotal>0?'positive':''}">${nfmt(g.subtotal)}</strong>
      </button>`).join('');
    const group=r.groups.find(g=>g.id===activeGroup);
    $('groupTotal').textContent=nfmt(group.subtotal)+' pts';
    $('groupTotal').classList.toggle('negative',group.subtotal<0);
    refreshEventDescriptions();
    renderEfficiency(r);
  }
  function renderWeights() {
    $('weightList').innerHTML=E.GROUPS.map(g=>`<div class="weight-category" style="--tone:${groupTone[g.id]}"><span></span>${escapeHTML(g.title)}</div>${g.events.map(([key,label])=>`<div class="weight-row"><label for="weight-${key}">${escapeHTML(label)}</label><input class="weight-input" id="weight-${key}" data-weight="${key}" type="number" min="-10" max="10" step="0.005" value="${state.weights[key]}"></div>`).join('')}`).join('');
  }
  // Concrete definitions and operational tracking rules. Exactly one entry per engine event.
  // Glossary is UI-only; changing descriptions must never mutate event weights or saved data.
  const EVENT_GUIDE = {
    goals: ['A legal goal scored by this player into the opposing net.', 'Count once when credited as the scorer. A saved shot or off-target shot cannot also be a goal.', 'Goal is itself one on-target attempt; do not add another shooting outcome.'],
    assists: ['The final credited attacking pass to a teammate who scores.', 'Count when the teammate scores directly following the player’s intentional pass, consistent with your league’s assist rule.', 'Do not count a chance that was not converted, or an earlier pass in the sequence.'],
    shotsOn: ['An attempted shot on goal prevented by the opposing goalkeeper.', 'Count a direct attempt that was on target and saved; exclude goals.', 'A shot stopped by an outfield defender belongs under Shots blocked (attempts), not here.'],
    shotsOff: ['A regular shot attempt that misses the goal.', 'Count missed shots that are not classified as a clear or exceptional missed chance.', 'A keeper save, goal or defender block is a different shot outcome.'],
    shotBlocked: ['An attacking shot attempt stopped by an opposing outfield defender.', 'Count once when your shot is blocked before reaching the goal.', 'This is not a defensive block made by your player; do not also log as an off-target shot.'],
    bigChances: ['A clear, high-probability scoring opportunity created for a teammate.', 'Count when this player’s deliberate action puts a teammate in an unusually favorable position to score, whether or not they shoot.', 'It may also qualify as a key pass if the teammate takes a shot; that overlap is intentional.'],
    bigMisses: ['A clear, high-quality goal opportunity that the player sends off target.', 'Use for an obvious missed scoring chance, such as an uncontested close-range attempt, when it goes wide or over.', 'This replaces ordinary Shots off target for that attempt. A saved attempt is Shots on target (saved).'],
    exceptionalMiss: ['An unusually clear scoring opportunity missed off target.', 'Reserve for rare near-certain chances, such as an uncontested open-net miss at very close range.', 'Use instead of both ordinary and big missed-shot categories; not in addition.'],
    dribbleWon: ['A successful one-versus-one take-on while controlling the ball.', 'Count when the player beats an opponent on the dribble and keeps possession or productively advances it.', 'Routine ball carrying in open space is not a completed dribble.'],
    dribbleLost: ['An attempted one-versus-one take-on that fails and loses possession.', 'Count when the opponent wins the ball during the player’s attempted dribble.', 'Already contributes to possession lost; do not also count Dispossessed or Unsuccessful touches.'],
    passGood: ['A deliberate pass received successfully by a teammate.', 'Count one for every completed pass, including successful key passes, crosses, through balls and long balls.', 'Counting a pass in a subtype does not create an additional pass attempt.'],
    passBad: ['A pass attempt that does not successfully reach a teammate.', 'Count intercepted, misdirected or out-of-reach passes when your player is responsible for the failed delivery.', 'Already contributes to possession lost; do not also count Dispossessed for the same mistake.'],
    keyPass: ['A completed pass that immediately sets up a teammate’s shot.', 'Count once for the final pass before a teammate attempts a shot, whether the teammate scores or misses.', 'Already included in Passes completed; it is a bonus for chance creation, not another pass attempt.'],
    longGood: ['A completed long-distance distribution pass.', 'Use a consistent team rule for “long” across matches (suggestion: intentional passes about 15 m or more). Count only those received by a teammate.', 'Already included in Passes completed; the 15 m cutoff is a Studio suggestion, not an MASL standard.'],
    through: ['A completed pass directed through or behind the defense into a teammate’s path.', 'Count only when a teammate receives the line-breaking pass.', 'It can also be a key or long pass, but remains one completed pass.'],
    crossGood: ['A successful pass played from a wide attacking area toward a teammate in the central scoring area.', 'Count when the cross reaches a teammate successfully.', 'Crosses can be key passes, but are already part of Passes completed.'],
    tackles: ['A successful challenge that stops an opponent’s controlled attack or wins the ball.', 'Count when a deliberate tackle cleanly halts possession or makes the ball available to your team.', 'Do not count an interception of a pass as a tackle unless a separate challenge occurs.'],
    tackleLost: ['An attempted tackle that fails to stop the opponent.', 'Count a genuine defensive challenge where the attacker retains possession and escapes.', 'Do not record every unsuccessful press or jockey as a failed tackle.'],
    intercepts: ['Preventing an opponent pass from reaching its intended target.', 'Count when you intentionally cut out or redirect a live opponent pass.', 'If you also secure the loose ball, a Ball recovery can be recorded as a separate follow-up action.'],
    blocks: ['A shot taken by an opponent that this player blocks.', 'Count each shot stopped by a defender before it reaches the goalkeeper or goal.', 'Not the same as your own attacking Shots blocked (attempts).'],
    clearances: ['A deliberate action that removes the ball from an immediate defensive danger area.', 'Count an intentional kick, header or other legal clearance that relieves immediate pressure.', 'Routine passes out of defense are not clearances.'],
    duelsWon: ['An individually contested challenge for control of the ball that this player wins.', 'Count a physical or technical challenge resulting in the player winning possession or the ball for their team.', 'A tackle may also be a duel won; track each duel only once, not each touch within it.'],
    duelsLost: ['An individually contested challenge for the ball that this player loses.', 'Count when an opponent prevails in a direct contested challenge.', 'Do not use for unchallenged inaccurate passes or missed shots.'],
    recoveries: ['Securing a loose ball that neither side clearly controls.', 'Count when the player gains possession of a rebound, deflection or other unpossessed ball.', 'An opponent pass intentionally cut out is an interception; count a recovery as well only if the ball becomes loose and is subsequently secured.'],
    dribbledPast: ['An opponent beats the player while actively defending a dribble.', 'Count when the defender is directly bypassed by the attacker’s controlled take-on.', 'Do not count if the opponent simply passes around the defender.'],
    posLost: ['Losing a controlled ball directly to an opponent outside a dribble attempt.', 'Count when an opponent strips or dispossesses the player who had secure control, e.g., while shielding.', 'Do not also enter the same turnover as a failed dribble, inaccurate pass or unsuccessful touch.'],
    badTouch: ['A poor first touch or ball-control mistake that causes a turnover.', 'Count when the player miscontrols an otherwise playable ball and opponents gain it.', 'Do not count a touch that the player recovers or a ball taken by a defender from established control (Dispossessed).'],
    foulsWon: ['A foul committed by the opponent against this player.', 'Count a referee-awarded foul drawn while the player is involved in the action.', 'An ordinary bump with no foul decision is not recorded.'],
    fouls: ['A foul committed by this player.', 'Count each foul called by the referee against the player.', 'If a card is also shown, record the foul and card as separate consequences.'],
    yellow: ['A yellow disciplinary card shown to this player.', 'Count the actual caution cards shown, up to the app’s two-yellow limit.', 'Do not estimate based on rough challenges alone.'],
    red: ['A red card or equivalent sending-off issued to this player.', 'Enter 1 only when the player is formally sent off.', 'If the dismissal results from a second yellow, record the actual two yellows and red consistently throughout the session.'],
    errors: ['A clear outfield-player mistake leading directly to an opponent goal.', 'Count when an identifiable preventable error directly causes the goal, not merely because the player was on the court.', 'Avoid also using this for the same own goal unless an additional separate error occurred.'],
    ownGoals: ['A goal officially credited into the player’s own net.', 'Count only when the scoring authority designates an own goal.', 'Do not count a routine defensive deflection as an own goal unless officially recorded as one.'],
    saves: ['An ordinary goalkeeper save preventing a shot on target from becoming a goal.', 'Count each opposing on-target attempt stopped by the keeper, including penalty saves.', 'Goalkeeper catches of non-shot passes belong under Successful claims, not Saves.'],
    greatSaves: ['An exceptional save judged significantly more difficult than a routine stop.', 'Count as a bonus for a standout diving, reflex or one-on-one save, in addition to its ordinary Save.', 'Use a consistent difficulty threshold; this bonus is subjective and can stack with Saves.'],
    conceded: ['A goal conceded by the team while this goalkeeper is on the court.', 'Count each opponent goal scored during this goalkeeper’s playing time.', 'Do not count goals conceded before entering or after being substituted off.'],
    cleanSheet: ['A complete goalkeeper shutout with no opposing goals allowed.', 'Enter 1 only if this goalkeeper plays the full qualifying match and no goals are conceded.', 'Partial-minute relief appearances should not receive this reward.'],
    penSaved: ['A penalty-kick attempt stopped by the goalkeeper.', 'Count each penalty shot saved during play.', 'Also count as an ordinary Save; this is an extra reward for a difficult/high-stakes stop.'],
    claims: ['A dangerous cross, lofted pass or loose ball securely gathered by the goalkeeper.', 'Count when the keeper safely captures or smothers a non-shot ball and establishes control.', 'A shot caught by the keeper is a Save, not an additional Successful claim.'],
    gkErrors: ['A clear goalkeeper mistake leading directly to an opposing goal.', 'Count preventable distribution, handling or positioning mistakes directly responsible for the goal.', 'A difficult goal conceded without an identifiable goalkeeper error is not this stat.']
  };
  function renderMethodology(){
    const positions=[['Forward','forward'],['Midfielder','midfielder'],['Defender','defender'],['Goalkeeper','keeper']];
    $('methodFactorGrid').innerHTML=`<div class="factor-grid-head"><span>POSITION</span><span>ATTACK</span><span>PASSING</span><span>DEFENSE</span><span>OTHER</span><span>KEEPER</span></div>`+positions.map(([label,pos])=>{
      const f=E.FACTORS[pos];return `<div class="factor-grid-row"><strong>${label}</strong>${['attack','passing','defense','discipline','goalkeeping'].map(k=>`<span class="${f[k]!==1?'factor-accent':''}">${f[k].toFixed(2)}×</span>`).join('')}</div>`;
    }).join('')+`<div class="factor-grid-row mixed-factor-note"><strong>Mixed positions</strong><span style="grid-column:span 5">Time-weighted average of each position’s multipliers; e.g. 60% forward + 40% defender.</span></div>`;
    const derived=[
      ['SHOT ACCURACY','(goals + saved/on-target shots) ÷ all six shot outcomes','Goals and saved/on-target shots count as accurate. Blocked attempts and all three missed-shot categories count in the denominator. This is not goal conversion.','#ff7d89'],
      ['PASS COMPLETION','completed passes ÷ (completed + inaccurate passes)','Key, long, through and cross categories are subsets of completed passes; they do not increase total attempts.','#9585ff'],
      ['DRIBBLE COMPLETION','completed dribbles ÷ (completed + unsuccessful dribbles)','A dispossession outside a take-on does not count as an unsuccessful dribble.','#34dabb'],
      ['POSSESSION LOST','inaccurate passes + unsuccessful dribbles + unsuccessful touches + dispossessed','A derived count for reporting only; it carries no second rating penalty.','#ffd16f'],
      ['GOAL CONTRIBUTIONS','goals + assists','This sum counts direct scoring involvement. Goals and assists each separately affect the rating.','#64b7ff'],
      ['DUEL SUCCESS','duels won ÷ (duels won + duels lost)','Calculated for reports when duel attempts are recorded. No attempts means no rate rather than 0%.','#e6a7fa']
    ];
    $('methodDerived').innerHTML=derived.map(([title,formula,detail,tone])=>`<article class="derived-card" style="--tone:${tone}"><span>${title}</span><strong>${formula}</strong><p>${detail}</p></article>`).join('');
    const search=$('methodSearch').value.trim().toLowerCase();
    const priorOpen=new Set([...$('methodGroups').querySelectorAll('details[open][data-method-group]')].map(x=>x.dataset.methodGroup));
    let matched=0;
    $('methodGroups').innerHTML=E.GROUPS.map((g,i)=>{
      const events=g.events.filter(([key,label])=>{
        const guide=EVENT_GUIDE[key];return !search||[label,...guide,g.title].join(' ').toLowerCase().includes(search);
      });
      if(!events.length)return '';
      matched+=events.length;
      const expanded=search||priorOpen.has(g.id)||(!$('methodGroups').dataset.initialized&&i===0);
      return `<details class="method-group" data-method-group="${g.id}" style="--tone:${groupTone[g.id]}" ${expanded?'open':''}><summary><span class="method-group-dot"></span><div><strong>${escapeHTML(g.title)}</strong><small>${escapeHTML(g.description)}</small></div><span class="method-group-count">${events.length} EVENTS</span><span class="method-chevron">⌄</span></summary><div class="method-event-list">${events.map(([key,label])=>{
        const [definition,record,avoid]=EVENT_GUIDE[key];const w=state.weights[key];
        return `<article class="method-event"><div class="method-event-title"><strong>${escapeHTML(label)}</strong><span class="method-event-weight ${w<0?'negative':''}">${nfmt(w,3)} / event</span></div><p class="method-definition">${escapeHTML(definition)}</p><div class="method-event-details"><div><b>WHEN TO COUNT</b><p>${escapeHTML(record)}</p></div><div><b>AVOID / OVERLAP</b><p>${escapeHTML(avoid)}</p></div></div></article>`;
      }).join('')}</div></details>`;
    }).join('')||'<div class="method-empty">No matching statistics. Try a different keyword.</div>';
    $('methodGroups').dataset.initialized='true';
    $('methodMatches').textContent=matched+' definition'+(matched===1?'':'s');
  }
  function showView(view) {
    if(!['studio','roster','library','analytics','data','methodology'].includes(view))return;
    currentView=view;
    setMenu(false);
    document.querySelectorAll('.view').forEach(el=>{el.hidden=el.id!=='view-'+view;el.classList.toggle('active',!el.hidden);});
    document.querySelectorAll('.nav-link,.settings-btn').forEach(btn=>{
      btn.classList.toggle('selected',btn.dataset.view===view);
      if(btn.dataset.view===view)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current');
    });
    if(view==='roster')roster.open();
    if(view==='library')renderLibrary();
    if(view==='analytics')renderAnalytics();
    if(view==='data')renderWeights();
    if(view==='methodology')renderMethodology();
    window.scrollTo({top:0,behavior:'instant'});
  }
  function resetEvents() {
    if(E.EVENTS.some(e=>state.draft.stats[e.key]) && !window.confirm('Clear every recorded event in this match?'))return;
    state.draft.stats=E.defaultStats();renderEvents();renderLive();persist();notify('Event counts cleared.');
  }
  function newMatch(player=null,year='') {
    if(state.draft.stats && E.EVENTS.some(e=>state.draft.stats[e.key]) && !window.confirm('Create a new match? Export or save the current performance first if you need it.'))return;
    const last=state.draft;
    activeGroup='attack';
    revealDetails();
    state.draft=freshDraft(last);
    if(player){
      state.draft.player=player.name;
      state.draft.team='Northland Nomads';
      state.draft.position=player.position;
      state.draft.seasonId=S.validSeason(year)||state.draft.seasonId;
      state.draft.positionShares=E.cleanPositionShares();
    }
    hydrateFields();renderEvents();renderLive();persist();showView('studio');notify('New match ready.');

  }
  function buildMatch() {
    readFields();
    if(!validPositionSplit())return null;
    if(!state.draft.player.trim()) {showView('studio');revealDetails();$('player').focus();notify('Enter a player name before saving.',true);return null;}
    const old=state.matches.find(m=>m.id===state.draft.id);
    const now=new Date().toISOString();
    return S.normalizeMatch({ ...state.draft, id:state.draft.id||S.uniqueId(),
      stats:{...state.draft.stats}, weights:{...state.weights},createdAt:old?old.createdAt:now,updatedAt:now });
  }
  function saveMatch() {
    const match=buildMatch();if(!match)return;
    const index=state.matches.findIndex(item=>item.id===match.id);
    if(index>=0) state.matches[index]=match;else state.matches.unshift(match);
    state.draft.id=match.id;
    Object.assign(state,S.normalizeSeasonState(state));
    hydrateFields();const saved=persist();openReport(match);
    notify(saved?(index>=0?'Match updated and report ready.':'Match saved and report ready.'):'Report ready, but not saved locally. Export the match JSON or a backup before closing.',!saved);
  }
  function previewMatch() {
    readFields();
    if(!validPositionSplit())return;
    const match=S.normalizeMatch({...state.draft,id:state.draft.id||S.uniqueId(),weights:{...state.weights},stats:{...state.draft.stats}});
    persist();openReport(match);
  }
  function slug(str) { return String(str||'match').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,42)||'match'; }
  function reportFilename(ext) {return `${slug(reportMatch.player)}-${reportMatch.date}-rating-${reportMatch.rating}.${ext}`;}
  let priorFocus=null;
  function openReport(input) {
    priorFocus=document.activeElement;
    reportMatch=S.normalizeMatch(input);
    const m=reportMatch;const r=E.calculate(m.stats,m.position,m.weights,m.positionShares);
    const meta=[['TEAM',m.team||'—'],['OPPONENT',m.opponent||'—'],['MATCH DATE',dateLabel(m.date)],['POSITION',formatPosition(m.position,m.positionShares)],['MINUTES',m.minutes+' / 50'],['RESULT',m.result==='none'?'Not recorded':m.result.toUpperCase()],['GOALS + ASSISTS',r.goalContributions],['EVENTS TRACKED',`${E.EVENTS.length} types`]];
    const rate=v=>v===null?'—':v+'%';
    const keyMetrics=`<div class="report-efficiency"><div><span>SHOT ACCURACY</span><strong>${rate(r.shotAccuracy)}</strong><small>${r.shotsOnTarget} / ${r.shotAttempts} shots on target</small><div class="report-metric-bar"><i style="width:${r.shotAccuracy||0}%;background:#ff7d89"></i></div></div><div><span>PASS COMPLETION</span><strong>${rate(r.passAccuracy)}</strong><small>${r.stats.passGood} / ${r.passAttempts} passes</small><div class="report-metric-bar"><i style="width:${r.passAccuracy||0}%;background:#7667df"></i></div></div><div><span>DRIBBLE COMPLETION</span><strong>${rate(r.dribbleAccuracy)}</strong><small>${r.stats.dribbleWon} / ${r.dribbleAttempts} dribbles</small><div class="report-metric-bar"><i style="width:${r.dribbleAccuracy||0}%;background:#14a887"></i></div></div><div><span>POSSESSION LOST</span><strong>${r.totalPossessionLost}</strong><small>Total turnovers</small></div></div>`;
    const sections=E.GROUPS.map(g=>{
      const factor=r.factors[g.id];const rowData=g.events.map(([key,label])=>{
        const impact=r.impact[key];
        return `<tr><td>${escapeHTML(label)}</td><td class="${m.stats[key]===0?'zero':''}">${m.stats[key]}</td><td>${nfmt(m.weights[key],3)}</td><td>${factor.toFixed(3)}×</td><td class="${impact>0?'plus':impact<0?'minus':'zero'}">${nfmt(impact,3)}</td></tr>`;
      }).join('');
      const subtotal=r.groups.find(x=>x.id===g.id).subtotal;
      return `<section class="report-section"><div class="report-section-head"><strong>${escapeHTML(g.title)}</strong><span>${nfmt(subtotal)} pts</span></div><table class="report-table"><thead><tr><th>TRACKED EVENT</th><th>COUNT</th><th>WEIGHT</th><th>POS.</th><th>IMPACT</th></tr></thead><tbody>${rowData}</tbody></table></section>`;
    }).join('');
    $('reportBody').innerHTML=`<div class="report-brand"><img src="icons/icon-192.webp" alt="" width="26" height="26"> Indoor Studio</div><div class="report-hero"><div><h2>${escapeHTML(m.player)}</h2><p>${escapeHTML(S.seasonName(m.seasonId))}</p></div><div class="report-score"><strong>${r.rating.toFixed(1)}</strong><span>${escapeHTML(r.grade.toUpperCase())}</span></div></div><div class="report-meta">${meta.map(([label,val])=>`<div><span>${label}</span><strong>${escapeHTML(val)}</strong></div>`).join('')}</div>${keyMetrics}${sections}<div class="report-final"><div><b>Final match rating</b><small>6.5 baseline ${nfmt(r.net)} event points · capped at 3.0–10.0</small></div><strong>${r.rating.toFixed(1)} / 10</strong></div><div class="report-disclaimer">This report includes all ${E.EVENTS.length} event types, including zero counts. Each impact is the count multiplied by the saved weight and position factor. Accuracy and turnover totals are derived from recorded actions. Indoor Studio uses independent scoring weights.</div>`;
    $('reportModal').hidden=false;
    document.querySelectorAll('body>header,body>main,body>footer').forEach(x=>x.inert=true);
    document.body.style.overflow='hidden';
    $('reportBody').scrollTop=0;
    $('reportClose').focus();
  }
  function closeReport(){
    $('reportModal').hidden=true;
    document.querySelectorAll('body>header,body>main,body>footer').forEach(x=>x.inert=false);
    document.body.style.overflow='';reportMatch=null;
    if(priorFocus)priorFocus.focus({preventScroll:true});
  }
  function summaryHTML(label,value,detail) {return `<div class="summary-tile"><span>${label}</span><strong>${value}</strong><small>${detail}</small></div>`;}
  function avgRating(list) {return list.length?(list.reduce((t,m)=>t+m.rating,0)/list.length).toFixed(1):'—';}
  function totals() {
    return {matches:state.matches.length,goals:state.matches.reduce((n,m)=>n+m.stats.goals,0),assists:state.matches.reduce((n,m)=>n+m.stats.assists,0),minutes:state.matches.reduce((n,m)=>n+m.minutes,0)};
  }
  function dateLabel(d){const parsed=new Date(d+'T12:00:00');return Number.isNaN(parsed.getTime())?d:parsed.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});}
  function renderLibrary() {
    const t=totals();
    $('libraryStats').innerHTML=summaryHTML('TOTAL MATCHES',t.matches,'Saved performances')+summaryHTML('AVERAGE RATING',avgRating(state.matches),'Across saved matches')+summaryHTML('TOTAL GOALS',t.goals,'Recorded goals')+summaryHTML('TOTAL ASSISTS',t.assists,'Recorded assists');
    $('libraryCount').textContent=state.matches.length===1?'1 match':state.matches.length+' matches';
    let matches=state.matches.filter(m=>`${m.player} ${m.team} ${m.opponent} ${S.seasonName(m.seasonId)}`.toLowerCase().includes($('librarySearch').value.toLowerCase().trim()));
    const sort=$('librarySort').value;
    matches=[...matches].sort((a,b)=>sort==='oldest'?a.date.localeCompare(b.date):sort==='rating'?b.rating-a.rating:sort==='player'?a.player.localeCompare(b.player):b.date.localeCompare(a.date));
    $('libraryList').innerHTML=matches.length?matches.map(m=>`<div class="library-item"><div class="library-item-main">${roster.matchAvatar(m.player)}<div><div class="record-title">${escapeHTML(m.player)} <span class="versus">vs ${escapeHTML(m.opponent||'Unknown')}</span></div><div class="record-sub">${dateLabel(m.date)} · ${escapeHTML(S.seasonName(m.seasonId))} · ${escapeHTML(formatPosition(m.position,m.positionShares))} · ${m.minutes} min · ${m.stats.goals}G ${m.stats.assists}A</div></div></div><div class="record-right"><strong class="record-rating ${m.rating<6?'low':''}">${m.rating.toFixed(1)}</strong><button class="small-btn" type="button" data-report="${escapeHTML(m.id)}">Report</button><button class="small-btn" type="button" data-edit="${escapeHTML(m.id)}">Edit</button><button class="small-btn delete" type="button" data-delete="${escapeHTML(m.id)}">Delete</button></div></div>`).join(''):`<div class="empty-state"><div class="empty-orbit">${icon('library')}</div>${t.matches?'<strong>No results</strong><p>Try another player, team or opponent.</p>':'<strong>No saved matches</strong><p>Save your first match or import a backup from settings.</p><button class="btn btn-primary" type="button" id="emptyNewMatch">Open studio</button>'}</div>`;
    const empty=$('emptyNewMatch');if(empty)empty.addEventListener('click',()=>showView('studio'));
  }
  function renderAnalytics() {
    const t=totals();
    const all=state.matches;const scored=all.filter(m=>m.rating>=7).length;
    $('analyticsKpis').innerHTML=summaryHTML('AVERAGE RATING',avgRating(all),'All saved games')+summaryHTML('HIGH-RATED GAMES',scored,'Ratings of 7.0 or higher')+summaryHTML('GOAL INVOLVEMENTS',t.goals+t.assists,countLabel(t.goals,'goal')+' · '+countLabel(t.assists,'assist'))+summaryHTML('MINUTES PLAYED',t.minutes,'Across all saved games');
    const recent=[...all].sort((a,b)=>a.date.localeCompare(b.date)).slice(-12);
    $('ratingChart').innerHTML=recent.length?recent.map(m=>{const h=pct((m.rating-3)/7*100);return `<div class="chart-col" title="${escapeHTML(m.player)} · ${m.rating.toFixed(1)} vs ${escapeHTML(m.opponent||'Unknown')}"><span class="chart-value">${m.rating.toFixed(1)}</span><div class="chart-bar ${m.rating>=7?'green':''}" style="--h:${Math.max(2,h)}%"></div><div class="chart-label">${escapeHTML(m.player.split(' ')[0])}</div></div>`;}).join(''):'<div class="empty-state"><strong>No rating history yet</strong><p>Save matches to build your rating history.</p></div>';
    const best=[...all].sort((a,b)=>b.rating-a.rating).slice(0,5);
    $('topPerformances').innerHTML=best.length?best.map(m=>`<div class="top-record"><div><strong>${escapeHTML(m.player)}</strong><small>${dateLabel(m.date)} · ${escapeHTML(m.opponent||'Unknown opponent')}</small></div><div class="top-record-score">${m.rating.toFixed(1)}</div></div>`).join(''):'<div class="empty-state"><p>Top performances will appear here.</p></div>';
  }
  function exportAllJSON(){S.download('indoor-rating-studio-backup.json',JSON.stringify(S.exportBackup(state),null,2),'application/json');notify('Full JSON backup exported. Keep this file somewhere safe.');}
  function exportAllCSV(){S.download('indoor-rating-studio-library.csv',S.exportLibraryCSV(state.matches),'text/csv;charset=utf-8');notify('Library CSV exported with every statistic and saved weight.');}
  async function performImport(file) {
    if(!file)return;
    if(file.size>10*1024*1024){notify('This file is over 10 MB. Select a smaller backup.',true);return;}
    try{
      const parsed=S.importData(await file.text(),file.name);
      const hasTotals=Object.keys(parsed.manualSeasonStats||{}).length>0;
      if(!parsed.matches.length && !hasTotals){notify('The backup contains no matches or manually recorded totals.',true);return;}
      const replace=$('importMode').value==='replace';
      if(replace && !window.confirm(`Replace your ${state.matches.length} saved matches and manual session totals with the contents of this file? Export a backup first if needed.`))return;
      if(replace){
        state.matches=parsed.matches;
        if(parsed.weights)state.weights=parsed.weights;
        state.draft.id=null;
        Object.assign(state,S.normalizeSeasonState(parsed));
      } else {
        const byId=new Map(state.matches.map(m=>[m.id,m]));
        parsed.matches.forEach(m=>byId.set(m.id,m));
        state.matches=[...byId.values()];
        const manual=state.manualSeasonStats;
        for(const [year,players] of Object.entries(parsed.manualSeasonStats||{})){
          manual[year]??={};
          for(const [player,stats] of Object.entries(players))manual[year][player]={...(manual[year][player]||{}),...stats};
        }
        Object.assign(state,S.normalizeSeasonState({...state,seasons:[...state.seasons,...(parsed.seasons||[])]}));
      }
      hydrateFields();
      state.matches.sort((a,b)=>b.date.localeCompare(a.date));
      renderEvents();renderLive();const saved=persist();showView('library');
      notify(`Imported ${parsed.matches.length===1?'1 match':parsed.matches.length+' matches'}${hasTotals?' and manual totals':''} from ${parsed.source}.${saved?'':' Not saved locally; export a backup before closing.'}`,!saved);
    }catch(error){notify('Import failed: '+error.message,true);}
    finally{$('importFile').value='';}
  }
  const roster=window.createRoster({
    state, icon, escapeHTML, persist, notify, openReport, newMatch, dateLabel,
    choosePlayer(player){
      // Picking a player for a draft keeps the events and match context in place.
      const prev=S.playerKey(state.draft.player);
      if(state.draft.id && prev!==player.id && !window.confirm('Change the player on this saved match? Saving will update the existing record.'))return false;
      state.draft.player=player.name;
      state.draft.team='Northland Nomads';
      if(prev!==player.id){
        state.draft.position=player.position;
        state.draft.positionShares=E.cleanPositionShares();
      }
      hydrateFields();renderEvents();renderLive();persist();
      return true;
    }
  });
  $('pickPlayer').addEventListener('click',roster.pick);
  $('matchSeason').addEventListener('change',()=>{readFields();persist();});
  document.querySelectorAll('[data-view]').forEach(btn=>btn.addEventListener('click',()=>showView(btn.dataset.view)));
  $('openGlossary').addEventListener('click',()=>{$('methodSearch').focus();q('.method-glossary').scrollIntoView({block:'start'});});
  $('methodSearch').addEventListener('input',renderMethodology);
  $('methodExpand').addEventListener('click',()=>$('methodGroups').querySelectorAll('details').forEach(d=>d.open=true));
  $('methodCollapse').addEventListener('click',()=>$('methodGroups').querySelectorAll('details').forEach(d=>d.open=false));
  fields.forEach(id=>$(id).addEventListener('input',()=>{
    readFields();if(id==='minutes'&&$('minutes').value!==''){$('minutes').value=state.draft.minutes;}
    renderLive();renderEvents();persist();
  }));
  $('minutes').addEventListener('blur',()=>$('minutes').value=state.draft.minutes);
  $('mixedPositionPanel').addEventListener('input',event=>{
    const key=event.target.dataset.positionShare;
    if(!key)return;
    const value=Math.max(0,Math.min(100,Math.round(Number(event.target.value)||0)));
    state.draft.positionShares[key]=value;
    renderLive();renderEvents();persist();
  });
  $('mixedPositionPanel').addEventListener('change',event=>{
    const key=event.target.dataset.positionShare;
    if(key)event.target.value=state.draft.positionShares[key];
  });
  function selectGroup(id,scroll=false) {
    activeGroup=id;renderEvents();renderLive();
    q('[data-tab="'+id+'"]').focus({preventScroll:true});
    if(scroll)q('.event-section').scrollIntoView({block:'start'});
  }
  $('breakdownRows').addEventListener('click',e=>{
    const btn=e.target.closest('[data-group]');
    if(btn)selectGroup(btn.dataset.group,true);
  });
  $('eventTabs').addEventListener('click',e=>{
    const btn=e.target.closest('[data-tab]');
    if(btn)selectGroup(btn.dataset.tab);
  });
  $('eventTabs').addEventListener('keydown',e=>{
    const i=E.GROUPS.findIndex(g=>g.id===activeGroup),n=E.GROUPS.length;
    const next={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key];
    if(next!==undefined){e.preventDefault();selectGroup(E.GROUPS[next].id);}
  });
  $('eventGrid').addEventListener('toggle',event=>{if(event.target.id==='extraPassing')advancedPassingOpen=event.target.open;},true);
  $('eventGrid').addEventListener('click',event=>{
    const button=event.target.closest('[data-plus],[data-minus]');if(!button)return;
    const key=button.dataset.plus||button.dataset.minus;
    const direction=button.dataset.plus?1:-1;
    let value=state.draft.stats[key]+direction;
    if(key==='cleanSheet'||key==='red')value=Math.min(1,value);
    if(key==='yellow')value=Math.min(2,value);
    state.draft.stats[key]=Math.max(0,Math.min(99999,value));
    q(`[data-count="${key}"]`).value=state.draft.stats[key];
    renderLive();persist();
  });
  $('eventGrid').addEventListener('input',event=>{
    const key=event.target.dataset.count;if(!key)return;
    const maximum=(key==='cleanSheet'||key==='red')?1:key==='yellow'?2:99999;
    state.draft.stats[key]=Math.max(0,Math.min(maximum,Math.floor(Number(event.target.value)||0)));
    renderLive();persist();
  });
  $('eventGrid').addEventListener('change',event=>{if(event.target.dataset.count)event.target.value=state.draft.stats[event.target.dataset.count];});
  $('weightList').addEventListener('input',event=>{
    const key=event.target.dataset.weight;if(!key)return;
    const num=Number(event.target.value);
    if(Number.isFinite(num))state.weights[key]=Math.max(-10,Math.min(10,num));
    renderLive();persist();
  });
  $('weightList').addEventListener('change',event=>{if(event.target.dataset.weight){event.target.value=state.weights[event.target.dataset.weight];renderEvents();}});
  $('resetWeights').addEventListener('click',()=>{state.weights=E.defaultWeights();renderWeights();renderEvents();renderLive();persist();notify('Default weights restored. Saved reports remain unchanged.');});
  $('clearEvents').addEventListener('click',resetEvents);
  $('newMatch').addEventListener('click',()=>newMatch());$('libraryNew').addEventListener('click',()=>newMatch());
  $('saveMatch').addEventListener('click',saveMatch);$('saveMatchTop').addEventListener('click',saveMatch);
  $('previewReport').addEventListener('click',previewMatch);
  $('librarySearch').addEventListener('input',renderLibrary);$('librarySort').addEventListener('change',renderLibrary);
  $('libraryList').addEventListener('click',event=>{
    const btn=event.target.closest('[data-edit],[data-report],[data-delete]');if(!btn)return;
    const id=btn.dataset.edit||btn.dataset.report||btn.dataset.delete;
    const m=state.matches.find(x=>x.id===id);if(!m)return;
    if(btn.dataset.report){openReport(m);return;}
    if(btn.dataset.edit){revealDetails();state.draft={...m,positionShares:E.cleanPositionShares(m.positionShares),stats:{...m.stats}};state.weights={...m.weights};hydrateFields();renderEvents();renderLive();persist();showView('studio');notify('Performance loaded for editing.');return;}
    if(btn.dataset.delete){if(!window.confirm(`Permanently delete ${m.player}'s match vs ${m.opponent||'Unknown'}? Export a backup first if needed.`))return;state.matches=state.matches.filter(x=>x.id!==id);if(state.draft.id===id){state.draft.id=null;hydrateFields();}persist();renderLibrary();notify('Match deleted.');}
  });
  if(recoveryNeeded){
    $('storageRecovery').hidden=false;
    $('storageRecoveryMessage').textContent=hasRecoveryData
      ? (loaded.rejected ? `${loaded.rejected} saved match(es) could not be read. Other readable matches are shown. ` : 'Saved records could not be read. ')+'The original data has not been overwritten. Download it for recovery; new changes must be exported separately before closing.'
      : 'Browser storage could not be read. Saving is paused. Reload to retry, or export any new work before closing.';
    $('downloadRecovery').hidden=!hasRecoveryData;
    $('downloadRecovery').addEventListener('click',()=>{
      if(hasRecoveryData){
        S.download('indoor-studio-original-storage.txt',loaded.recoveryData,'text/plain;charset=utf-8');
        notify('Original saved data exported. Keep it somewhere private.');
      }
    });
  }
  $('exportJSON').addEventListener('click',exportAllJSON);$('sideExport').addEventListener('click',exportAllJSON);
  $('exportCSV').addEventListener('click',exportAllCSV);$('libraryExportCSV').addEventListener('click',exportAllCSV);
  $('importButton').addEventListener('click',()=>$('importFile').click());
  $('importFile').addEventListener('change',event=>performImport(event.target.files[0]));
  $('reportClose').addEventListener('click',closeReport);
  $('reportModal').addEventListener('click',event=>{if(event.target===$('reportModal'))closeReport();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('reportModal').hidden)closeReport();});
  $('reportCSV').addEventListener('click',()=>{if(!reportMatch)return;S.download(reportFilename('csv'),S.exportReportCSV(reportMatch),'text/csv;charset=utf-8');notify('Complete event-by-event report CSV exported.');});
  $('reportJSON').addEventListener('click',()=>{if(!reportMatch)return;S.download(reportFilename('json'),JSON.stringify({type:'indoor-rating-studio-match',version:1,exportedAt:new Date().toISOString(),match:reportMatch},null,2),'application/json');notify('Match JSON exported. You can import this file later.');});
  $('reportPrint').addEventListener('click',()=>window.print());
  q('.nav-link.selected').setAttribute('aria-current','page');
  hydrateFields();renderEvents();renderLive();renderLibrary();renderAnalytics();persist();
  if (loaded.migratedWeights) notify(`Updated ${loaded.migratedWeights} legacy default weights to the V3 Beta indoor calibration. Saved match reports were not changed.`);
})();
