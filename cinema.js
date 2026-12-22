// First watch and replay share the same controls and a single, cancellable handoff.
// A film can land: on its cue the next card rises over the last shot, which
// moves up with the card and stays behind it. Nothing cross-fades. Before sign-in
// the film is gated: it lands once the guests' names are written.
let film=null, card=null, watch=null, sizes=null, up=false;
const host=()=>document.getElementById('first');
const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const PATIENCE=12000;
// iPhones and iPads that stop at iOS 15 lack the film’s units, so they play a copy without them (older_film.py).
const fitting=url=>CSS.supports('width','1cqw')?url:url.replace('/invitation.','/invitation-older.');
const RISE={duration:1400,easing:'cubic-bezier(.32,.08,.2,1)'};

function cancel(){film?.finish('cancel');}
function stop(){film?.finish('cancel',true);release();}

// Before the first reply the film is a must: no Skip and no Escape. If it cannot load, a guest can
// carry on without it ('missed'), and it plays on their next visit.
function play(url,{gated=false,must=false}={}){
  stop();
  card=null;up=false;
  watch?.disconnect();watch=null;
  window.sjFirst?.sound?.quiet();
  const previous=document.activeElement;
  const stage=document.createElement('div');
  stage.id='sj-cinema';
  stage.className='gp-player';
  stage.setAttribute('role','dialog');
  stage.setAttribute('aria-label','Wedding invitation');
  stage.setAttribute('aria-modal','true');
  const frame=document.createElement('iframe');
  frame.className='gp-film';
  frame.title='You’re invited to our wedding in Tuscany';
  frame.allow='autoplay; fullscreen';
  const direct=document.createElement('button');
  direct.type='button';
  direct.className='gp-emergency';
  direct.textContent=must?'Carry on without the film':'Continue to your invitation';
  direct.hidden=must;
  direct.onclick=()=>finish(me.must?'missed':'skip');
  const reduced=still();
  let resolveReady,resolveEnd,resolveLanding,alive=true,shown=false,alarm;
  const ready=new Promise(resolve=>{resolveReady=resolve;});
  const finished=new Promise(resolve=>{resolveEnd=resolve;});
  const landing=new Promise(resolve=>{resolveLanding=resolve;});
  const me={stage,frame,finish,gated,must,landing:false,landed:false,foot:null,opening:null,
    post:data=>frame.contentWindow?.postMessage(data,location.origin),
    calm:()=>document.removeEventListener('keydown',escape)};
  function show(){
    if(!alive||shown)return;
    shown=true;
    clearTimeout(alarm);
    stage.classList.add('is-playing');
    direct.hidden=true;
    frame.tabIndex=0;
    frame.focus({preventScroll:true});
    resolveReady(frame.contentWindow?.sjLeadReady || true);
  }
  function finish(reason,force){
    // Once it lands, a film outlives view changes, as does the opening before sign-in.
    // Replays and errors still stop it.
    if(!alive||(reason==='cancel'&&(me.landing||me.gated)&&!force))return;
    alive=false;
    me.opening?.(null);
    clearTimeout(alarm);
    window.removeEventListener('message',receive);
    me.calm();
    frame.onload=frame.onerror=null;
    resolveReady(false);
    resolveLanding(reason);
    resolveEnd(reason);
    // A landed film keeps its last frame under the card until the card goes.
    if(me.landed&&!force)return;
    if(film===me)film=null;
    // The final shot becomes the photograph above the login. Never leave playing audio behind.
    if(reason==='finish'&&!reduced){
      const curtain=document.createElement('div');
      curtain.id='sj-finale';
      curtain.setAttribute('aria-hidden','true');
      document.body.append(curtain);
      setTimeout(()=>curtain.remove(),850);
    }
    stage.remove();
    host().inert=false;
    if(reason!=='cancel'&&previous?.isConnected)previous.focus({preventScroll:true});
  }
  function receive(event){
    if(event.origin!==location.origin || event.source!==frame.contentWindow)return;
    if(event.data?.type==='invited-ready'){
      show();
      // A request sent before the film had loaded is sent again.
      if(me.opening)me.post({type:'invited-open',must:me.must});
    }
    if(event.data?.type==='invited-opened'&&alive&&me.gated){
      me.gated=false;
      me.opening?.(me.handle);
    }
    if(event.data?.type==='invited-landing'&&alive&&!me.landing){
      me.landing=true;
      me.foot=Number.isFinite(event.data.foot)?event.data.foot:null;
      me.opening?.(null);
      resolveLanding('landing');
      if(film===me&&card?.isConnected)settle(true);
    }
    if(event.data?.type==='invited-done')finish(event.data.reason==='finish'?'finish':'skip');
  }
  function escape(e){
    if(e.key==='Escape'){e.preventDefault();if(!me.must)finish('skip');}
  }
  function fallback(failed=false){
    if(!alive||shown)return;
    const message=host().querySelector('#opening-status');
    if(message)message.textContent=failed?'The film isn’t available right now':'The film is taking a little longer';
    stage.classList.add('is-slow');
    // A film that must be seen first gets longer to arrive before there is a way round it.
    if(me.must&&!failed&&direct.hidden){alarm=setTimeout(offer,PATIENCE);return;}
    offer();
  }
  function offer(){
    if(!alive||shown)return;
    direct.hidden=false;
    direct.focus({preventScroll:true});
  }
  film=me;
  host().inert=true;
  window.addEventListener('message',receive);
  document.addEventListener('keydown',escape);
  // Keep a route past missing media even if a failed frame never posts a message.
  frame.onload=()=>{
    try{if(frame.contentWindow?.invitedClock)show();else fallback(true);}catch{fallback(true);}
  };
  frame.onerror=()=>fallback(true);
  frame.tabIndex=-1;
  frame.src=fitting(url);
  stage.append(frame,direct);
  document.body.append(stage);
  alarm=setTimeout(fallback,1700);
  me.handle={ready,finished,landing};
  return me.handle;
}

// Signed in, the opening carries on as the full film if it has not yet stopped
// at the names. Resolves with the film, or null when a new film must start.
function open({must=false}={}){
  const me=film;
  if(!me?.gated||me.landing)return Promise.resolve(null);
  return new Promise(resolve=>{
    me.opening=value=>{me.opening=null;resolve(value);};
    me.must=must;
    me.post({type:'invited-open',must});
  });
}
function showing(){return !!film;}

// How far the film moves up: the villa at the foot of its last shot ends just above
// the card. A film that names where its villa ends moves only as far as needed.
function lift(sheet){
  const height=sheet.getBoundingClientRect().height, most=innerHeight*.58;
  const foot=film?.foot;
  if(foot==null)return Math.round(Math.min(height,most));
  return Math.round(Math.min(Math.max(0,foot*innerHeight-(innerHeight-height)),most));
}
function settle(animate){
  const {stage,frame}=film, sheet=card.querySelector('.gp-panel');
  const first=!film.landed;
  card.classList.remove('is-still');
  card.classList.add('is-over-film');
  document.documentElement.classList.add('sj-landed');
  stage.classList.add('is-landed');
  for(const name of ['role','aria-modal','aria-label'])stage.removeAttribute(name);
  stage.setAttribute('aria-hidden','true');
  stage.inert=true;
  host().inert=false;
  film.calm();
  const before=frame.style.transform||'none', after='translateY('+(-lift(sheet))+'px)';
  frame.style.transform=after;
  if(animate&&!still()){
    sheet.animate([{transform:'translateY(100%)'},{transform:'none'}],{...RISE,fill:'backwards'});
    frame.animate([{transform:before},{transform:after}],{...RISE,fill:'backwards'});
  }
  sizes?.disconnect();
  sizes=new ResizeObserver(()=>{if(film?.landed&&sheet.isConnected)frame.style.transform='translateY('+(-lift(sheet))+'px)';});
  sizes.observe(sheet);
  if(first){
    film.landed=true;
    film.post({type:'invited-land'});
    card.querySelector('h1')?.focus({preventScroll:true});
  }
  up=true;
}
function rest(animate){
  // No film to land on: the card rises once over the still of the same night.
  card.classList.remove('is-over-film');
  card.classList.add('is-still');
  if(animate&&!still())card.querySelector('.gp-panel')?.animate(
    [{transform:'translateY(100%)'},{transform:'none'}],{...RISE,duration:900,fill:'backwards'});
  up=true;
}
// The sign-in card calls this each time it is shown.
function land(pane){
  card=pane;
  watch?.disconnect();
  watch=new MutationObserver(()=>{if(!card?.isConnected)release();});
  watch.observe(host(),{childList:true,subtree:true});
  requestAnimationFrame(()=>{
    if(card!==pane||!pane.isConnected)return;
    if(film?.landing)settle(!film.landed);
    else if(!film)rest(!up);
    // A film still playing settles the card when it lands.
  });
}
function release(){
  watch?.disconnect();watch=null;
  sizes?.disconnect();sizes=null;
  document.documentElement.classList.remove('sj-landed');
  if(film?.landed){
    const kept=film;
    film=null;
    kept.finish('cancel',true);
    kept.stage.remove();
  }
  if(card?.isConnected){
    card.classList.remove('is-over-film');
    card.classList.add('is-still');
  }else{card=null;up=false;}
}
export const cinema={play,cancel,stop,land,open,showing};
