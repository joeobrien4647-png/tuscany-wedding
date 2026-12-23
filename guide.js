import {receipt} from './forms.js';

// Keep the invitation's live clock, room gate, music status and card handlers in one place.
const lines={
  weekend:'M2 16h20 M5 20h14 M7 16a5 5 0 1 1 10 0 M12 3v3 M3 7l2 2 M21 7l-2 2 M6.5 3.8l1 2 M17.5 3.8l-1 2',
  plane:'M21 3c-1-1-3 0-4 1l-4.5 4.5L4 7 2 9l7 3-3.5 4-2.5-.5L2 17l3.5 1.5L7 22l1.5-1-.5-2.5L12 15l3 7 2-2-1.5-8.5L20 7c1-1 2-3 1-4Z',
  down:'M5 9l7 7 7-7',
  travel:'M3 17c5-9 11 3 17-5 M5 19l-2-2 1-3 M17 14c-2-3-4-5-4-7a4 4 0 0 1 8 0c0 2-2 4-4 7Z M16 7a1 1 0 1 0 2 0 1 1 0 0 0-2 0Z M4 10l5-5M4 6l5 3',
  faq:'M10 19H7l-4 3 1-6A8 8 0 0 1 3 12a9 8 0 1 1 15 6c-2 1-5 2-8 1Z M10 10a2.2 2.2 0 1 1 3 2l-1 1 M12 16h.01',
  songs:'M9 17V6l11-3v12 M9 9l11-3 M9 17c0 3-6 5-6 1 0-3 6-4 6-1Z M20 15c0 3-6 5-6 1 0-3 6-4 6-1Z',
  arrow:'M4 12h15m-6-6 6 6-6 6',
  calendar:'M4 6h16v15H4z M4 10h16 M8 3v5m8-5v5 M9 15h6m-3-3v6',
  tick:'M4 13l5 5L20 6',
  stay:'M2 11 12 3l10 8M5 9v12h14V9M10 21v-6a2 2 0 0 1 4 0v6M9 10h1m4 0h1',
  reply:'M3 5h18v14H3zM3 6l9 7 9-7M3 19l6-7m6 0 6 7'
};
function ink(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('focusable','false');
  svg.classList.add('gp-line');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',lines[name]);
  svg.append(path);
  return svg;
}

function savedReply({ctx,el,action,from,edit,read,foodLine,stayNote}){
  const ours=()=>!!window.sjFirst.nothingToPay?.(ctx.invite?.people,ctx.invite?.free);
  const dialog=el('dialog','gp-record');
  dialog.setAttribute('aria-labelledby','gp-record-heading');
  const head=el('header','gp-record-head');
  const heading=el('h2','','Your saved reply');
  heading.id='gp-record-heading';
  const dismiss=()=>{
    dialog.close();
    dialog.remove();
    dialog.replaceChildren();
    if(from.isConnected)from.focus({preventScroll:true});
  };
  head.append(heading,action('Close','gp-record-close',dismiss));
  const body=el('div','gp-record-body');
  body.tabIndex=0;
  body.setAttribute('role','region');
  body.setAttribute('aria-label','Your saved answers');
  const foot=el('footer','gp-record-foot');
  function paint(){
    const draft=read();
    body.replaceChildren();
    const label=el('p','gp-record-accepted','We’ve got your reply');
    label.prepend(ink('tick'));
    body.append(label);
    receipt(body,{el,draft,foodLine,people:ctx.invite.people,free:ctx.invite.free});
    if(draft.stay)body.append(el('p','gp-record-note',stayNote(draft.stay,ctx.now(),ours())));
  }
  let editing;
  function updateControls(){
    const info=body.querySelector('.gp-record-note');
    if(info)info.textContent=stayNote(read().stay,ctx.now(),ours());
    const enabled=!!edit && window.sjFirst.repliesOpen(ctx.now());
    if(editing===enabled)return;
    editing=enabled;
    const restore=foot.contains(document.activeElement);
    foot.replaceChildren();
    if(enabled){
      foot.append(el('p','','Changes welcome until 28 February'),action('Change my reply','gp-amend',()=>{
        dismiss();
        edit();
      }));
    }else foot.append(el('p','','If your plans change, please get in touch with Sophie or Joe'));
    if(restore)head.querySelector('button').focus({preventScroll:true});
  }
  updateControls();
  dialog.append(head,body,foot);
  dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom)dismiss();
  });
  paint();
  document.getElementById('first').append(dialog);
  dialog.showModal();
  return {dialog,paint,updateControls};
}

function panorama(inner,el,names){
  const cover=el('div','gp-view');
  const count=inner.querySelector('.fh-count');
  const label=el('div','gp-view-text');
  const thanks=el('p','gp-thanks','Thank you for being there with us');
  const where=el('p','gp-where');
  where.append(el('span','','La Conca, Tuscany'),' ',el('span','','28–31 May 2027'));
  label.append(names('p','gp-signature'),where,count,thanks);
  cover.append(label);
  inner.before(cover);
  const sound=inner.closest('.fh')?.querySelector('.fh-sound');
  if(sound)cover.append(sound);
  window.sjSave.offer(cover);
  return (place,after)=>{
    thanks.hidden=!after;
    const image=cover.querySelector('.gp-panorama');
    if(image?.dataset.place===place)return;
    const next=window.sjFirst.weekendCard.cover(el,place);
    if(image)image.replaceWith(next);else cover.prepend(next);
    // A whole photograph fades up, so a half-loaded one never shows. It only drifts in if the sparkles are on, and
    // never after a first yes, when the same picture is already on the page (answer.js).
    next.decode().catch(()=>{}).then(()=>{next.dataset.ready=inner.hasAttribute('data-still')||window.sjAnswer?.showing()?'still':'drift';});
  };
}

const fourDays=['fri','sat','sun','mon'];
function todayTicket(feature,el,key,index,resident){
  const day=window.sjFirst.words.weekend.days[index];
  const title=key==='mon'&&!resident?'Goodbyes':day.name;
  const notes={
    fri:resident?'Settle in this afternoon. Pizza and drinks this evening':'Join us for pizza and drinks this evening',
    sat:'This afternoon, then dinner and dancing. Bring a layer for later',
    sun:'Swimwear, shades and flip-flops',
    mon:resident?'One last breakfast before the journey home':'Safe travels home'
  };
  const copy=el('span','gp-day-copy');
  copy.append(el('span','gp-day-date','Today, '+day.date),el('span','gp-day-title',title),el('span','gp-day-note',notes[key]));
  feature.dataset.day=key;
  feature.setAttribute('aria-haspopup','dialog');
  feature.replaceChildren(window.sjFirst.weekendCard.illustration(el,key),copy,ink('arrow'));
}

function travelRequest({el,action,ctx}){
  const {cards,travelCard}=window.sjFirst;
  const request=action('','gp-confirm-travel',()=>{
    const data=travelCard.progress(ctx).remote?'arrival':'confirm';
    cards.open('travel',ctx,{root:document.getElementById('first'),from:request,data});
  });
  request.setAttribute('aria-haspopup','dialog');
  const mark=el('span','gp-stamp');
  const words=el('span','gp-request-copy');
  const title=el('span','gp-request-title');
  const note=el('span','gp-request-note');
  words.append(title,note);
  request.append(mark,words,ink('arrow'));
  ctx.updateTravel=()=>{
    const journey=travelCard.progress(ctx);
    request.hidden=ctx.now()>=window.sjCalendar.dates.today;
    if(request.dataset.state===journey.state && note.textContent===journey.note)return;
    request.dataset.state=journey.state;
    request.toggleAttribute('data-sent',!!journey.sent);
    mark.replaceChildren(ink(journey.sent?'tick':'plane'));
    title.textContent=journey.title;
    note.textContent=journey.note;
  };
  ctx.updateTravel();
  return request;
}

// Everyone invited can open the same link and sign in with their own email. Whoever is in can
// also add an email for another person, which keeps that person's place for them.
function shareAccess({el,action,sharing,said,ours}){
  if(window.sjAccess?.linked?.()){
    const simple=el('details','gp-sharing');
    simple.append(el('summary','','Sign in with my email'),
      el('p','gp-share-lead','Your invitation link opened this for you. Signing in with your email as well '+(ours?'':'shows our bank details and ')+'lets you send us a question'),
      action('Sign in with my email','gp-share-add',()=>window.sjAccess.byEmail()));
    return simple;
  }
  const box=el('details','gp-sharing'), list=el('ul','gp-sharers'), says=el('p','gp-share-says');
  const form=el('form','gp-share-form'), label=el('label','','Their email'), input=el('input'), add=el('button','gp-share-add','Add email');
  says.setAttribute('role','status');
  input.type='email';input.name='share';input.required=true;input.maxLength=254;input.autocomplete='off';
  input.autocapitalize='none';input.spellcheck=false;
  add.type='submit';label.append(input);form.append(label,add);form.hidden=true;
  function paint({list:people,free}){
    list.replaceChildren(...people.map(one=>{
      const row=el('li');
      row.append(el('span','gp-sharer',one.email||'Someone on your invitation'));
      if(one.joined)row.append(el('span','gp-shared',one.you?'You':'Signed in'));
      else{
        const off=action('Remove','gp-share-off',()=>run(()=>sharing('unshare',{seat:one.seat}),'Removed'));
        off.setAttribute('aria-label','Remove '+one.email);row.append(off);
      }
      return row;
    }));
    form.hidden=!free.length;
  }
  let busy=false;
  async function run(work,done){
    if(busy)return;
    busy=true;add.disabled=true;says.textContent='';
    try{paint(await work());says.textContent=done||'';return true;}
    catch(error){says.textContent=/permission|network|offline/i.test(error.message)?'We couldn’t change that. Please check your connection and try again':said(error);}
    finally{busy=false;add.disabled=false;}
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();event.stopPropagation();
    if(await run(()=>sharing('share',{email:input.value}),'Added. They can now sign in. Please forward them our message'))input.value='';
  });
  box.addEventListener('toggle',()=>{if(box.open)run(()=>sharing('sharers'));});
  box.append(el('summary','','Add another email'),
    el('p','gp-share-lead','Everyone on your invitation can sign in on their own phone. They open the same link you were sent and use their own email. Adding an email here keeps a place for that person. We won’t email them, so please forward them our message'),list,form,says);
  return box;
}

export function guide({inner,el,names,action,ctx,profile,edit,preferences,foodLine,stayNote,sharing,said}){
  const find=selector=>inner.querySelector(selector);
  const grid=find('.fh-ready-list');
  if(!grid)return;
  // The old cards rose into place separately. Their new, shared row must stay still while it lights up.
  for(const motion of inner.getAnimations({subtree:true})){
    if(motion.effect?.getTiming().iterations===1)motion.cancel();
  }
  const showCover=panorama(inner,el,names);
  // The travel ticket and the saved pictures keep the script, which nothing on this page uses: have it ready.
  document.fonts?.load('24px Italianno').catch(()=>{});
  const hello=find('.fh-hello');
  if(ctx.justReplied){
    hello.querySelector('.fm-kicker').textContent='Thank you';
    hello.classList.add('gp-acknowledged');
    ctx.justReplied=false;
  }
  const calendar=find('.fh-add-weekend');
  calendar.setAttribute('aria-label','Add the wedding weekend to my calendar');
  calendar.prepend(ink('calendar'));
  hello.append(find('.fh-my-room'));
  find('.fh-launch-row').remove();

  const weekend=find('.fh-weekend'),travel=find('.fh-travel');
  const dock=find('.fh-dock');
  const [,stay,,,songs]=dock.querySelectorAll('.fh-dk');
  const request=travelRequest({el,action,ctx});
  ctx.editStay=edit?()=>edit('stay'):null;
  const status=el('span','gp-response');
  status.setAttribute('role','status');
  const faq=action('','fh-faq',()=>window.sjFAQ.open({
    trigger:faq,now:ctx.now,resident:status.dataset.stay==='villa',nothingToPay:!!window.sjFirst.nothingToPay?.(ctx.invite?.people,ctx.invite?.free),ink,
    get journey(){return window.sjFirst.travelCard.progress(ctx);},
    get multiple(){return profile.coming.filter(Boolean).length>1;},
    roomReady:()=>window.sjFirst.home.roomReady(ctx.now(),ctx.household),
    onStay:()=>window.sjFirst.cards.open('stay',ctx,{root:document.getElementById('first'),from:faq}),
    onRoom:()=>ctx.openPlan('room',faq),
    onSaved:()=>showRecord(faq),
    onTravel:()=>travel.click(),onConfirm:()=>request.hidden?travel.click():request.click(),onWeekend:()=>weekend.click(),onWear:()=>window.sjFirst.cards.open('weekend',ctx,{root:document.getElementById('first'),from:faq,data:'guide'}),
    onPass:()=>ctx.openPlan('pass',faq),onSongs:()=>songs.click(),onEdit:edit,onAccess:preferences,
    onFood:()=>edit('food'),onReveals:key=>ctx.showReveal(key,faq),
    onGuide:window.sjSave.phone()?()=>window.sjSave.open(faq):undefined,
    onAsk:window.sjAccess?.linked?.()?undefined:window.sjAccess?.ask,get email(){return window.sjAccess?.asker?.()||'';}
  }));
  // Keep the live music status and the original handler for each destination.
  const shortcut=(button,key,title)=>{
    const icon=el('span','fh-ico');
    icon.append(ink(key));
    const label=button.querySelector('.fh-dk-t')||el('span','gp-item-title',title);
    button.classList.remove('fh-shortcut');
    button.dataset.link=key;
    button.setAttribute('aria-haspopup','dialog');
    button.replaceChildren(icon,label);
    return button;
  };
  travel.setAttribute('aria-label','Arrival and directions to La Conca');
  dock.setAttribute('aria-label','Explore our weekend');
  dock.replaceChildren(shortcut(weekend,'weekend','Weekend'),
    shortcut(travel,'travel','Arrival'),shortcut(songs,'songs','Playlist'),shortcut(faq,'faq','FAQs'));
  grid.replaceWith(request);

  const account=el('details','gp-account');
  const toggle=el('summary','gp-manage');
  const label=el('span','gp-manage-label','Your invitation');
  toggle.append(label,status,ink('down'));
  const foot=find('.fh-foot');
  foot.firstElementChild.remove();
  const replay=foot.querySelector('.fh-link');
  if(preferences)foot.prepend(action('Access & preferences','fh-link gp-preferences',preferences));
  let record;
  function showRecord(from){
    record=savedReply({ctx,el,action,from,edit,read:()=>profile,foodLine,stayNote});
  }
  const view=action('View saved reply','gp-read-reply',()=>showRecord(view));
  view.setAttribute('aria-haspopup','dialog');
  view.prepend(ink('reply'));
  stay.dataset.account='stay';
  stay.replaceChildren(el('span','','Your stay'),stay.lastChild);
  stay.firstChild.id='gp-stay';
  stay.prepend(ink('stay'));
  stay.setAttribute('aria-labelledby','gp-stay');
  foot.prepend(view,stay);
  const pause=action('','gp-lights',()=>{
    setStill(!inner.hasAttribute('data-still'));
    try{localStorage.setItem('sj-still-rings',String(inner.hasAttribute('data-still')));}catch{}
  });
  function setStill(still){
    inner.toggleAttribute('data-still',still);
    pause.textContent=still?'Play sparkles':'Pause sparkles';
  }
  let still=false;
  try{still=localStorage.getItem('sj-still-rings')==='true';}catch{}
  setStill(still);
  foot.append(calendar,pause);
  if(sharing || window.sjAccess?.linked?.())foot.append(shareAccess({el,action,sharing,said,ours:!!window.sjFirst.nothingToPay?.(ctx.invite?.people,ctx.invite?.free)}));
  account.append(toggle,foot);
  account.addEventListener('toggle',()=>{
    if(account.open)account.scrollIntoView({block:'nearest'});
  });
  inner.append(account);
  ctx.updateVisit=(time,feature)=>{
    if(!inner.isConnected)return;
    const plan=window.sjCalendar;
    const index=plan.localDay(time);
    const day=fourDays[index];
    const after=time>=plan.end;
    showCover(day || (after?'mon':'estate'),after);
    calendar.hidden=after;
    const closed=!window.sjFirst.repliesOpen(time);
    for(const control of inner.querySelectorAll('.gp-edit,.gp-preferences')){
      if(closed && document.activeElement===control)toggle.focus({preventScroll:true});
      control.hidden=closed;
    }
    if(record?.dialog.open)record.updateControls();
    window.sjFAQ.refresh();
    ctx.refreshStay?.();
    if(day){
      if(feature.parentElement!==inner)request.before(feature);
      todayTicket(feature,el,day,index,profile.stay==='villa');
    }else{
      const later=find('.gp-later');
      if(feature.parentElement!==later)later.prepend(feature);
      delete feature.dataset.day;
    }
    if(after && replay.parentElement===foot){
      replay.classList.add('gp-revisit');
      request.before(replay);
    }else if(!after && replay.parentElement===inner){
      replay.classList.remove('gp-revisit');
      calendar.before(replay);
    }
  };
  ctx.updateReply=fresh=>{
    if(!fresh || !account.isConnected)return;
    profile=fresh;
    const count=profile.coming.filter(Boolean).length;
    const stay=profile.stay===''?'':profile.stay==='villa'?', staying at La Conca':', staying nearby';
    status.replaceChildren(ink('tick'),'Reply saved, '+count+' coming'+stay);
    status.dataset.stay=profile.stay;
    if(record?.dialog.open)record.paint();
  };
  ctx.updateReply(profile);
}
