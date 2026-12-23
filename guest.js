(() => {
  'use strict';
  const sj=window.sjFirst, access=window.sjAccess;
  const host=document.getElementById('first');
  if(!access){
    host.textContent='Please reconnect and reload your invitation';
    return;
  }
  const {cue,seenKey,request,essentials}=access;
  const now=access.preview?.now || (()=>Date.now());
  let invite, people;
  const $ = (sel, parent=host) => parent.querySelector(sel);
  const el = (tag, cls, value) => {
    const o = document.createElement(tag);
    if (cls) o.className = cls;
    if (value) o.textContent = value;
    return o;
  };
  // Sophie and Joe's names, lettered as in the film (.sj-names in opening.css).
  const names = (tag, cls) => {
    const o = el(tag, cls + ' sj-names');
    o.append('Sophie ', el('span', '', '&'), ' Joe');
    return o;
  };
  // Seen means this person has watched the film here. Opening the link, signing in, or someone else in the household
  // watching it on this phone is not watching it. The household's link makes a new account each time it lets a phone in,
  // so for a phone in by the link it is the invitation that has been watched here.
  // Whoever signs out of an email and then taps the link gets it once more, with a Skip: it could be anybody's hand.
  const watched = () => [access.watchedKey?.() || seenKey, access.linkedKey?.()].filter(Boolean);
  // Until a household's link could open its invitation, one note served the whole phone. Somebody in by email since then,
  // with a reply, has nothing under their own name and is not shown the film again. A sign-in that still owes them the film says 'due'.
  const before = () => {
    const own=access.watchedKey?.();
    return !!(own && state?.profile && !access.linkedKey?.() && localStorage.getItem(own)===null && localStorage.getItem(seenKey)==='yes');
  };
  const seen = () => {
    try { return watched().some(key=>localStorage.getItem(key)==='yes') || before(); } catch { return false; }
  };
  const mark = () => { try { for (const key of [...watched(),seenKey]) localStorage.setItem(key,'yes'); } catch {} };
  const count = data => data.coming.filter(Boolean).length;
  // The reply as this phone loaded it. Saving compares against it, so later refreshes must not touch it.
  const copy = reply => reply ? JSON.parse(JSON.stringify(reply)) : null;
  const stays = {villa:'With us at La Conca',own:'Somewhere nearby',later:'Deciding later'};
  const modes = {flight:'Flying',drive:'Driving',train:'Train',later:'Deciding later'};
  const choices = {none:'No food needs',vegetarian:'Vegetarian',vegan:'Vegan',other:'Allergy or another need'};
  const support = {no:'No, thanks',contact:'Please contact me'};
  let draft, base=null, merged=false, revision, state, frame, disposeReveal = () => {}, pending = false;
  const setView = pane => {
    window.sjFAQ?.close();
    window.sjSave?.close();
    window.sjVisit?.close();
    disposeReveal(); disposeReveal=()=>{};
    window.sjCinema?.cancel();
    sj.cards?.close({quiet:true});
    sj.home?.clear();
    sj.reply?.clear();
    host.replaceChildren(pane);
  };
  function action(label, cls, run) {
    const button = el('button', cls, label);
    button.type='button';
    button.addEventListener('click', () => { if (!pending) run(); });
    return button;
  }
  // Our own messages are plain Errors with no code. Anything else is a fault a guest can do nothing about.
  const said = error => error?.name==='Error' && !error.code && error.message ? error.message :
    'Something went wrong. Please try again, or message Sophie or Joe';
  function fail(message) {
    const notice = $('.gp-error');
    if (notice) {
      notice.hidden=false;notice.textContent=message;notice.focus();
    }
  }
  function playback(cue, next){
    if (window.sjCinema) {
      window.sjCinema.play(access.film(cue)).finished.then(reason=>{
        if(reason!=='cancel'){mark();next();}
      });
      return;
    }
    if (frame) return;
    sj.sound.quiet();
    const holder=el('div','gp-player');
    const retry=action('Continue to your invitation','gp-emergency', finish);
    retry.hidden=true;
    frame=el('iframe','gp-film');
    frame.title='You’re invited to our wedding in Tuscany';
    frame.allow='autoplay; fullscreen';
    frame.src=access.film(cue);
    let ended=false;
    const timer=setTimeout(()=>{ if(frame && !frame.contentWindow.invitedClock) retry.hidden=false; },6000);
    function finish(){
      if (ended) return;
      ended=true;
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      frame.remove();frame=null;holder.remove();
      mark();next();
    }
    function receive(e){
      if(e.origin===location.origin && e.source===frame.contentWindow && e.data?.type==='invited-done') finish();
    }
    window.addEventListener('message',receive);
    holder.append(frame,retry);
    host.append(holder);
    frame.focus();
  }
  function field(form, id, label, opts, value, placeholder='Select an option'){
    const item=el('label','gp-field');
    item.append(el('span','',label));
    const input=el('select');
    input.name=id;input.required=true;
    input.append(new Option(placeholder,''));
    for(const [v,t] of Object.entries(opts)) input.append(new Option(t,v));
    input.value=value||'';
    item.append(input);form.append(item);
    return input;
  }
  function openPlan(key,trigger){
    if(!current || !state?.signedIn || !state.profile || !count(state.profile))return;
    const time=now(),resident=state.profile.stay==='villa';
    const room=$('.fh-my-room:not([hidden])');
    if(!window.sjCalendar.action(key,time,resident,!!room))return;
    if(key==='songs')return sj.cards.open('songs',current,{root:host,from:trigger});
    if(key==='room')return resident?room.click():$('.fh-travel').click();
    window.sjVisit.open(key,{
      trigger,invite,profile:state.profile,household:current.household,now,
      onTravel:()=>$('.fh-travel')?.click(),onWeekend:()=>$('.fh-weekend')?.click()
    });
  }
  function addDateTeaser(parent,resident){
    const row=el('div','gp-later');
    const foot=parent.querySelector(':scope > .gp-account, :scope > .fh-foot');
    if(foot)foot.before(row);else parent.append(row);
    const roomAt=window.sjCalendar?.dates.room;
    let waitingForRooms=resident && now()<roomAt;
    disposeReveal=window.sjReveals.mount(row,{
      now,resident,answered:!!essentials && parent.classList.contains('fh-inner'),
      onRefresh:(time,feature)=>{
        const cost=$('.gp-login-cost',parent);
        if(cost && window.sjCalendar)cost.textContent=window.sjCalendar.villaCost(time);
        current?.updateTravel?.();
        if(feature)current?.updateVisit?.(time,feature);
        if(feature && waitingForRooms && time>=roomAt){
          waitingForRooms=false;
          sj.home.refresh();
        }
      },openPlan,warm:key=>window.sjVisit.warm(key),roomReady:()=>!!$('.fh-my-room:not([hidden])'),
      openRoom:()=>$('.fh-my-room:not([hidden])')?.click(),
      opened:()=>sj.store.openedLetter(invite?.token),onOpened:key=>sj.store.markLetter(invite?.token,key)
    });
    if(current && parent.classList.contains('fh-inner'))current.showReveal=disposeReveal.openAt;
  }
  function show(stage,title,text,submit,next,back,backLabel='Back'){
    const pane=el('div','gp-shell');
    const hero=el('aside','gp-image');
    hero.setAttribute('aria-label','La Conca in Tuscany');
    hero.append(names('div','gp-couple'),el('p','gp-place','La Conca, 28–31 May 2027'));
    const page=el('section','gp-panel'), feed=el('div','gp-page'), progress=el('div','gp-progress');
    const seq=essentials?(stage===5&&!count(draft)?['Sign in','Reply','Check']:['Sign in','Reply','Stay','Food','Check']):
      ['Sign in','Your reply','The details','Check & save'];
    const stepIndex=Math.min(stage,seq.length)-1;
    // The steps belong to the reply: none on the sign-in card.
    if(stage>1){
      for(const [i,t] of seq.entries()){
        const step=el('span',(i===stepIndex?'gp-now':i<stepIndex?'gp-past':''),t);
        if(i===stepIndex) step.setAttribute('aria-current','step');
        progress.append(step);
      }
    }
    const h=el('h1','gp-heading',title); h.tabIndex=-1;
    const form=el('form','gp-form'), main=el('div','gp-fields');
    const error=el('p','gp-error');error.hidden=true;error.tabIndex=-1;error.setAttribute('role','alert');
    const controls=el('div','gp-controls');
    let validate;
    if(back)controls.append(action(backLabel,'gp-back',back));
    if(submit){
      const button=el('button','gp-next',submit);button.type='submit';controls.append(button);
      form.addEventListener('submit',async ev=>{
        ev.preventDefault();if(pending)return;
        error.hidden=true;
        if(validate&&!validate())return;
        pending=true;button.disabled=true;
        // Nothing is being saved when a page is only being opened again.
        const opens=stage===0&&/^(Open|Try)/.test(submit);
        const data=new FormData(form);
        const feedback=setTimeout(()=>{
          if(form.isConnected){
            form.setAttribute('aria-busy','true');
            button.textContent=stage===1||opens?'One moment…':'Saving…';
          }
        },300);
        const stillWaiting=setTimeout(()=>{
          if(form.isConnected){
            error.textContent=opens?'Still trying. Please check your connection':'Still waiting for confirmation. Please check your connection and keep this page open';
            error.hidden=false;
          }
        },7000);
        try{await next(data);}
        catch(e){if(form.isConnected)fail(said(e));}
        finally{
          clearTimeout(feedback);clearTimeout(stillWaiting);
          form.removeAttribute('aria-busy');
          pending=false;button.disabled=false;button.textContent=submit;
        }
      });
    }
    form.append(main,error,controls);
    if(stage>1)feed.append(progress);
    feed.append(h,el('p','gp-lead',text),form);
    const foot=el('div','gp-foot');
    // The film is for signed-in guests: before sign-in the card has nothing else to open.
    if(state?.signedIn)foot.append(action('Watch the invitation','gp-replay',()=>playback('first',()=>h.focus())),
      action('Sign out','gp-signout',signOut));
    feed.append(foot);
    if(access.caption)feed.append(el('p','gp-private',access.caption));
    page.append(feed);pane.append(hero,page);
    if(essentials?.forms)validate=essentials.forms.frame({pane,hero,page,form,progress,stage,el});
    // The sign-in card rises over the film's opening, and the first card after the
    // film over its last shot (cinema.js).
    // After a first yes a card rises over that moment instead (answer.js).
    if(stage===1)window.sjAnswer?.stop();
    const answer=window.sjAnswer?.showing()?window.sjAnswer:null;
    const over=stage===1||!!answer||!!window.sjCinema?.showing?.();
    if(over)pane.classList.add('gp-handoff');
    setView(pane);
    if(over)(answer||window.sjCinema)?.land?.(pane);
    h.focus({preventScroll:true});return main;
  }
  async function signOut(){
    try {
      await request('signout',{});
      draft=state=current=invite=people=null;
      login();
    } catch { boot(); }
  }
  function login(){
    access.preview?.reset();
    if(state?.reconnect){
      const box=show(0,'Let’s reconnect','We couldn’t check your invitation. When you’re back online, try again','Try again',boot);
      box.append(el('p','gp-small','If you’re on work or public Wi-Fi, try mobile data'));
      box.closest('form').append(action('Sign out','gp-signout',signOut));
      return;
    }
    const wrap=access.form({show,el,action,login,fail,boot,complete:async value=>{
      state=value;await afterLogin();
    }});
    if(!wrap)return;
    // The weekend, its costs and the next reveal open behind sign-in.
    $('.gp-shell').classList.add('gp-arrive');
  }
  async function edit(section){
    if(!essentials)return begin();
    if(!sj.repliesOpen(now()))return afterLogin();
    const before=invite;
    try{
      const latest=await request('refresh');
      if(invite!==before||!state?.signedIn)return;
      state=latest;
      if(!state.profile)return afterLogin();
      begin(section);
    }catch{if(invite===before)sj.home.toast('Please check your connection and try again');}
  }
  function begin(section){
    if(!sj.repliesOpen(now()))return afterLogin();
    revision=state.revision;merged=false;base=copy(state.profile);
    draft=state.profile?JSON.parse(JSON.stringify(state.profile)):{name:people.length===1?people[0]:'',coming:people.map(()=>null),food:people.map(()=>''),stay:'',access:'',travel:''};
    if(state.profile && count(draft)){
      if(section==='stay')return details(true,true);
      if(section==='food')return food(true,true);
    }
    reply();
  }
  function reply(editing=false){
    const main=show(2,'Who’s coming?',people.length===1?
      'We’d love to have you with us. Please reply by 28\u00a0February\u00a02027':
      'Please reply for everyone on your invitation by 28\u00a0February\u00a02027','Continue',data=>{
      draft.name=data.get('name');draft.coming=people.map((n,i)=>data.get('attend'+i)==='yes');
      draft.food=draft.food.map((s,i)=>draft.coming[i]?(s==='declined'?'':s):'declined');
      if(count(draft)) details(); else review();
    },editing?review:state.profile?afterLogin:null,editing?'Cancel':'Back');
    const who=field(main,'name','Who’s replying?',Object.fromEntries(people.map(n=>[n,n])),draft.name,'Choose your name');
    if(essentials && people.length===1){
      who.value=people[0];who.parentElement.hidden=true;
    }
    if(essentials && !state.profile){
      main.closest('form').append(el('p','gp-small gp-summary','Once you’ve replied, you can explore the weekend, plan your journey and add songs to the playlist'));
    }
    people.forEach((n,i)=>{
      const line=el('fieldset','gp-who');line.append(el('legend','',n));
      for(const [v,label] of [['yes','Coming'],['no','Can’t make it']]){
        const tag=el('label','gp-choice');
        const input=el('input');input.type='radio';input.name='attend'+i;input.value=v;input.required=true;
        input.checked=draft.coming[i]===(v==='yes');
        tag.append(input,el('span','',label));line.append(tag);
      }
      main.append(line);
    });
    essentials?.forms?.attendance(main,{people,el,action});
  }
  // A section opened from Review only changes the reply once its inputs pass validation.
  function food(editing=false,fromFood=false){
    const working=editing?{...draft,food:draft.food.slice()}:draft;
    return essentials.food({show,el,people,draft:working,editing,fromFood,
      review:()=>{draft=working;review(fromFood?'food':null);},
      back:fromFood?()=>afterLogin():editing?review:details});
  }
  function details(editing=false,fromStay=false){
    if(essentials){
      const working=editing?{...draft}:draft;
      return essentials.details({show,el,people,free:invite.free,draft:working,editing,fromStay,
        next:editing?()=>{draft=working;review(fromStay?'stay':null);}:()=>food(),
        back:fromStay?()=>afterLogin():editing?review:reply});
    }
    const main=show(3,'A few details','Tell us what you know so far. We’ll be in touch about anything you need','Check my reply',review,reply);
    const select=(id,label,options,obj,key)=>{
      const e=field(main,id,label,options,obj[key]);
      e.onchange=()=>{obj[key]=e.value;};
    };
    select('stay','Where will you stay?',stays,draft,'stay');
    const cost=el('p','gp-small');
    const price=()=>{cost.textContent=draft.stay==='own'?sj.words.weekend.guide.alternative:sj.shareLine(sj.words.weekend.guide.cost,1);};
    price();main.append(cost);$('[name="stay"]').addEventListener('change',price);
    for(const [i,n] of people.entries()) if(draft.coming[i])select('food'+i,'Food needs for '+n,choices,draft.food,i);
    select('access','Should we contact you about access?',support,draft,'access');
    select('travel','How are you getting to Italy?',modes,draft,'travel');
    main.append(el('p','gp-small','This helps us plan. No travel or accommodation is booked here'));
  }
  function compareReply(result,section){
    const saved={signedIn:true,profile:result.profile,partial:result.partial,revision:result.revision};
    // Offer a single edit only if attendance and the edited section are unchanged on the other phone.
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const separate=(section==='stay'||section==='food') && saved.profile && base &&
      same(saved.profile.coming,draft.coming) && same(saved.profile[section],base[section]);
    const choice=section==='food'?'food changes':draft.stay==='villa'?'villa choice':'nearby stay';
    const main=show(5,'Your invitation has a newer reply',separate?
      'We’ve kept the reply below. You can review your '+choice+' with the latest answers before saving':
      'We haven’t changed it. Compare the saved reply with your answers on this phone',
      'Keep saved reply',async()=>{state=saved;await afterLogin();});
    const comparison=el('div','gp-conflict');
    const changed=!separate && saved.profile?essentials.merge.differences(saved.profile,draft,people):null;
    const render=(heading,profile)=>{
      comparison.append(el('h3','',heading));
      if(!profile){
        comparison.append(el('p','gp-small','This reply is incomplete. Please check the details with the other people on your invitation'));
        return;
      }
      essentials.forms.receipt(comparison,{draft:profile,people,free:invite.free,foodLine:essentials.foodLine,el,changed});
    };
    const kept=saved.profile || saved.partial;
    const leaving=()=>{
      if(kept)confirmLost(main,essentials.merge.leftOut(base,draft,kept,people),'Don’t save');
    };
    render('Saved reply',saved.profile);
    if(separate){
      main.append(comparison,action('Review just my '+choice,'gp-revise gp-resume',()=>{
        combine(saved);
        review(section);
      }));
      return leaving();
    }
    render('Your answers on this phone',draft);
    main.append(comparison,action('Add my changes','gp-revise gp-resume',()=>{
      combine(saved);merged=true;
      const step=essentials.unanswered(draft);
      if(step==='reply')return reply();
      if(step==='stay')return details();
      return step==='food'?food():review();
    }));
    leaving();
  }
  // Only what was touched on this phone changes. Everyone else’s saved food needs stay.
  function combine(saved){
    const latest=saved.profile || saved.partial;
    draft=essentials.merge.mergeReply(base,draft,latest,people);
    state=saved;revision=saved.revision;base=copy(latest);
  }
  // An allergy never goes without a tick beside that person’s name.
  function confirmLost(main,needs,verb){
    for(const lost of needs){
      const label=el('label','gp-pick gp-remove'), box=el('input');
      box.type='checkbox';box.required=true;box.name='remove';
      label.append(box,el('span','',verb+' '+lost.name+'’s food needs: '+essentials.foodLine(lost)));
      main.append(label);
    }
  }
  function review(section){
    const attending=count(draft)>0;
    const direct=section==='food'||section==='stay';
    const prompt=direct?'Check your '+(section==='stay'?'stay':'food needs')+'. We’ll keep the rest of your answers as shown below':attending?'Check your answers before you send them. You can still change them until 28 February':'Check your answer before you send it. You can still change it until 28 February';
    const submit=direct||merged?'Save my changes':attending?'Send my reply':'Send my regrets';
    const main=show(essentials?5:4,'Your reply',merged?'We’ve added your changes to the saved reply. Please check everyone’s food needs':prompt,
      submit,async()=>{
      const owner=invite;
      if(!sj.repliesOpen(now()))return fail('Replies closed on 28 February. These changes haven’t been sent. Please message Sophie or Joe directly');
      const result=await request('save',{profile:draft,revision});
      if(owner!==invite||!state?.signedIn)return;
      if(result.conflict)return compareReply(result,section);
      if(result.saved && result.reload)return savedGuide(boot);
      const first=!state.profile||!count(state.profile);
      state.profile=result.profile;state.revision=result.revision;merged=false;
      await afterLogin({replied:true,first});
    },direct?()=>section==='food'?food(true,true):details(true,true):attending?(essentials?food:details):reply);
    if(attending&&!(state.profile&&count(state.profile)))window.sjAnswer?.warm();
    if(essentials){
      essentials.forms.receipt(main,{draft,people,free:invite.free,foodLine:essentials.foodLine,el,action,reply,details,food});
      confirmLost(main,essentials.merge.lostNeeds(base,draft,people),'Remove');
      if(attending)main.append(el('p','gp-small gp-summary',essentials.stayNote(draft.stay,undefined,!!sj.nothingToPay?.(people,invite.free))));
      else if(state.profile && count(state.profile))main.append(el('p','gp-small',(people.length===1?'If you can’t come':'If nobody can come')+', we’ll also remove any songs you’ve requested'));
      return;
    }
    const list=el('dl','gp-review');
    function row(title,value){list.append(el('dt','',title),el('dd','',value));}
    row('Reply from',draft.name);
    people.forEach((n,i)=>row(n,draft.coming[i]?'Coming, '+(essentials?essentials.foodLine(draft.food[i]):choices[draft.food[i]]):'Can’t make it'));
    if(attending){
      row('Stay',stays[draft.stay]);row('Travel',modes[draft.travel]);row('Access',support[draft.access]);
    }
    main.append(list);
    if(attending && draft.stay==='villa')main.append(el('p','gp-small',sj.shareLine(sj.words.weekend.guide.cost,1)));
    if(draft.food.includes('other'))main.append(el('p','gp-small','Please add the full details in Reply once your weekend opens'));
  }
  // Signing in opens the film. It plays in full once, then the next card rises
  // over its last shot. Until the household has replied there is no Skip: the film comes before the questions.
  let revealing=false;
  function reveal(options){
    revealing=true;
    const next=()=>afterLogin(options);
    const cinema=window.sjCinema;
    if(!cinema)return playback('first',next);
    (async()=>{
      // The opening may still be playing: if it has not stopped at the names, it carries on.
      const must=!state.profile;
      const film=await cinema.open({must})||cinema.play(access.film('first',must),{must});
      if(!state?.signedIn){revealing=false;return;}
      // Nothing rises over the last shot for a household that can't come, so their film plays right out.
      const end=await (state.profile&&!count(state.profile)?film.finished:film.landing);
      if(end==='cancel'||!state?.signedIn){revealing=false;return;}
      if(end!=='missed')mark();
      next();
    })();
  }
  // An email was refused on a phone the household's link had already let in. They are in as before, and this says why.
  function stillIn(){
    const {notice}=state;
    delete state.notice;
    show(0,'You’re still in',notice,'Open my invitation',()=>afterLogin(),()=>access.byEmail(),'Try another email');
  }
  function afterLogin(options){
    if(!state?.signedIn) return login();
    if(state.notice)return stillIn();
    if(state.profile && access.cameBack?.())mark();
    // Taking a place on the invitation always starts with the film, whoever has replied and whatever this phone has
    // seen before. So does any fresh sign-in until there is a reply.
    if(!revealing){
      if(cue==='first'||!seen()||access.firstTime?.()||(!state.profile&&access.justJoined?.()))return reveal(options);
      // The opening before sign-in waits at the names for the whole film. When that is not coming it must not stay over the page.
      mark();
      window.sjCinema?.stop?.();
    }
    invite=access.invitation();
    people=invite.people;
    if(!state.profile && !sj.repliesOpen(now())) {
      show(0,'Replies have closed','Please get in touch with Sophie or Joe if your plans have changed');
      return;
    }
    if(!state.profile){revision=state.revision;merged=false;base=copy(state.partial);draft=copy(state.partial);return draft ? reply() : begin();}
    if(!count(state.profile)){
      const owner=invite, open=sj.repliesOpen(now());
      // The form and the film's last shot go into the evening first, and this page comes up from there.
      if(window.sjAnswer&&!options?.dimmed&&(options?.replied||window.sjCinema?.showing?.()))
        return window.sjAnswer.dim().then(()=>{
          window.sjAnswer.stop();
          if(owner===invite&&state?.signedIn)return afterLogin({...options,dimmed:true});
        });
      window.sjAnswer?.stop();
      window.sjCinema?.stop?.();
      const main=show(0,'We’ll miss you',open?'Your reply is saved. If your plans change, you can still say yes until 28 February':'Your reply is saved. If your plans change, please message Sophie or Joe',open?'Change my reply':null,begin);
      window.sjAnswer?.no(main.closest('.gp-shell'),window.sjAnswer.named(invite),options?.replied===true);
      return;
    }
    const home=()=>openHome(options?.replied===true);
    if(!options?.first||!essentials)return home();
    // The form goes and this moment covers the wait for whatever comes next. The reply is already saved, so if
    // that cannot open, the guest is told so and can try again.
    const answer=window.sjAnswer;
    answer?.yes(answer.named(invite,state.profile.coming));
    return askOthers(home).catch(error=>{
      if(!answer?.showing())throw error;
      return savedGuide(home);
    });
  }
  // The same link opens for everyone invited, each with their own email, until every place is taken.
  // A household's first reply is followed by asking, by name, for the others' emails, which keeps their places for them.
  async function askOthers(home){
    const owner=invite, {coming,name}=state.profile;
    const places=await within(request('sharers'),8000).then(found=>found.free.length,()=>0);
    if(owner!==invite||!state?.signedIn)return;
    const others=people.filter((person,i)=>coming[i]&&person!==name).slice(0,places);
    if(!others.length)return home();
    await window.sjAnswer?.clear();
    if(owner!==invite||!state?.signedIn)return;
    // One box, however big the household: children and anyone sharing a phone need no email of their own.
    const one=others.length===1?others[0]:'', input=el('input'), kept=el('p','gp-small gp-kept');
    let added=0, going=false;
    async function leave(){
      if(going)return;
      going=true;
      // With a weak signal this can take a while, so the button says so.
      const button=main.closest('form').querySelector('.gp-back');
      const feedback=setTimeout(()=>{if(button.isConnected&&!host.inert)button.textContent='One moment…';},600);
      await home();
      clearTimeout(feedback);
      if(added)sj.home?.toast((one||'They')+' can now sign in. Please forward them our message');
    }
    const main=show(0,one?'Add '+one+'’s email':'Who else wants to sign in?',
      one?one+' can open the same link and sign in with their own email. Add it here to keep their place. We won’t email them, so please forward them our message':
        'Anyone on your invitation can open the same link with their own email. Children don’t need one. Add an email here to keep that person’s place. We won’t email them, so please forward them our message',
      one?'Add '+one:'Add this email',async()=>{
        const email=input.value.trim();
        try{await request('share',{email});}
        catch(error){throw new Error(/permission|network|offline/i.test(error.message)?'We couldn’t add that. Please check your connection and try again':said(error));}
        if(owner!==invite||!state?.signedIn)return;
        if(++added===others.length)return leave();
        kept.textContent=email+' is added. Anyone else?';kept.hidden=false;
        input.value='';input.focus();
        main.closest('form').querySelector('.gp-back').textContent='That’s everyone';
      },leave,'Not now');
    main.classList.add('gp-others');
    // Under Not now it was one slip from being signed out. It is still on the home page, under Your invitation.
    main.closest('form').parentElement.querySelector('.gp-signout')?.remove();
    const label=el('label','gp-field',one?one+'’s email':'Their email');
    input.type='email';input.name='other';input.required=true;input.maxLength=254;input.autocomplete='off';
    input.autocapitalize='none';input.spellcheck=false;
    kept.hidden=true;kept.setAttribute('role','status');
    label.append(input);
    main.append(kept,label,el('p','gp-small','You can also do this later, under Your invitation'));
  }
  let current=null;
  let connected=false;
  function connectGuide(){
    if(connected)return;
    connected=true;
    // The cards and the sign-in form must edit the same reply.
    const showReply=sj.reply.show;
    sj.reply.show=opts=>{
      if(opts.mode==='change' && state?.profile) return edit();
      if(essentials && state?.signedIn)return boot();
      return showReply(opts);
    };
    // The private site always reviews a stay change as part of the full RSVP.
    sj.store.saveStay=async(token,stay)=>{
      if(essentials)return false;
      if(token!==invite.token || !state?.profile || !Object.prototype.hasOwnProperty.call(stays,stay))return false;
      const previous=state;
      const result=await request('save',{profile:{...state.profile,stay}});
      if(state!==previous)return false;
      if(!result.profile){await boot();return false;}
      state.profile=result.profile;
      current?.updateReply?.(state.profile);
      const teaser=$('.fh-inner .gp-later');
      if(teaser){
        disposeReveal();teaser.remove();
        addDateTeaser($('.fh-inner'),stay!=='own');
      }
      return true;
    };
    const basePlay=sj.minute.play;
    sj.minute.play=opts=>{
      if(opts.quick)return basePlay(opts);
      playback('first',()=>current ? sj.home.show({root:host,ctx:current}) : opts.onDone());
    };
    const repaint=sj.home.repaint;
    sj.home.repaint=()=>{repaint();current?.updateTravel?.();};
    const showHome=sj.home.show;
    sj.home.show=opts=>{showHome(opts);current=opts.ctx;addTools();};
  }
  if(!window.sjLoadGuide)connectGuide();
  async function preferences(){
    if(!sj.repliesOpen(now()))return;
    const before=invite;
    try{
      const latest=await request('refresh');
      if(invite!==before||!state?.signedIn)return;
      state=latest;
    }catch{
      sj.home.toast('Please check your connection and try again');return;
    }
    if(!state.profile || !count(state.profile))return afterLogin();
    const main=show(0,'Access & preferences','Both answers are optional. If you need a hand with access, please let us know before booking','Save preferences',async data=>{
      state=await request('preferences',{travel:data.get('travel'),access:data.get('access')});
      await afterLogin();
      sj.home.toast('Preferences saved');
    },afterLogin);
    field(main,'access','Would you like us to contact you about access?',support,state.profile.access,'Leave unanswered').required=false;
    field(main,'travel','How are you getting to Italy?',modes,state.profile.travel,'Leave unanswered').required=false;
    main.append(el('p','gp-small','These answers help us plan. To share your route and dates, choose Confirm your travel on the home screen'));
  }
  function addTools(){
    const inner=$('.fh-inner');
    if(!inner || $('.gp-tools',inner))return;
    const toolbar=el('div','gp-tools');
    const editable=sj.repliesOpen(now());
    if(editable)toolbar.append(action(essentials?'Change my reply':'Your details','gp-edit',edit));
    if(essentials){
      essentials.guide({
        inner,el,names,action,profile:state.profile,ctx:current,
        edit:editable?edit:null,preferences:editable?preferences:null,
        sharing:people.length>1?request:null,said
      });
      const passState=record=>JSON.stringify([record?.reply?.coming,record?.stay?.choice,sj.roomsOf(record)]);
      const journeyState=record=>JSON.stringify([record?.reply?.coming,record?.stay?.choice,invite.remoteTravelAt]);
      let issued=passState(current.household),journey=journeyState(current.household);
      current.onHomeUpdate=household=>{
        if(!inner.isConnected)return;
        const route=journeyState(household);
        if(route!==journey && sj.cards.openKey()==='travel'){
          sj.cards.close();
          sj.home.toast('Your plans have changed. Reopen Arrival to check the latest details');
        }
        journey=route;
        const fresh=passState(household);
        if(fresh===issued)return;
        issued=fresh;
        if($('.sj-visit[data-visit=pass]')){
          window.sjVisit.close(true);
          sj.home.toast('Please reopen your travel pass and save a fresh copy');
        }
        disposeReveal.refresh?.();
      };
    }
    toolbar.append(action('Sign out','gp-signout',signOut));
    (inner.querySelector('.gp-account')||inner).append(toolbar);
    disposeReveal();
    addDateTeaser(inner,current.household?.stay?.choice!=='own');
    access.preview?.mount({inner,el,update:()=>{
      if(!state?.signedIn || !inner.isConnected)return;
      disposeReveal();
      sj.home.show({root:host,ctx:current});
    }});
  }
  async function savedGuide(retry){
    draft=null;
    await window.sjAnswer?.clear();
    if(!state?.signedIn)return;
    show(0,'Your reply is saved','We couldn’t open the weekend guide. Check your connection and try again','Open the guide',retry);
  }
  // Firebase waits for its connection for as long as it takes, so a look-up on the way home gets this long.
  // After that the guest is told, and can try again. Only time with the page awake counts: a phone that was put
  // away meanwhile gets its chance to reconnect.
  function within(work,ms){
    let clock, left=ms/500;
    const late=new Promise((_,fail)=>{clock=setInterval(()=>{if(--left<=0)fail(new Error('network timeout'));},500);});
    return Promise.race([work,late]).finally(()=>clearInterval(clock));
  }
  async function openHome(replied=false){
    const opening=invite, here=()=>opening===invite&&!!state?.signedIn;
    const retry=()=>openHome(replied);
    try{
      if(window.sjLoadGuide){
        await within(window.sjLoadGuide(),20000);
        if(!here())return;
        connectGuide();
      }
      const household=await within(sj.store.load(invite.token),12000);
      if(!here())return;
      if(essentials && (!state.profile || !count(state.profile)))return afterLogin();
      if(!household?.reply)return savedGuide(retry);
      await window.sjAnswer?.clear({leaving:true});
      if(!here())return;
      const layer=el('div','gp-landing');setView(layer);layer.remove();
      sj.minute.play({root:host,quick:true});
      sj.home.show({root:host,ctx:{invite,household,now,openPlan,justReplied:replied===true,weddingMs:window.sjCalendar?.weddingMs}});
      window.sjAnswer?.home();
    }catch(error){
      if(here() && await window.sjFreshen?.(error))return location.reload();
      // The page behind the moment after a reply cannot be used until something is put there.
      if(here())return savedGuide(retry);
    }
  }
  async function boot(){
    try{
      state=await request('state');
      return await afterLogin();
    }catch(e){
      show(0,'One moment','We couldn’t open the invitation. Please try again','Try again',boot);
      fail(said(e));
    }
  }
  access.onRefresh?.(fresh=>{
    if(!state?.signedIn)return;
    const changed=state.profile?.stay!==fresh.profile?.stay;
    state={signedIn:true,...fresh};
    const inner=$('.fh-inner');
    if(!inner){
      // Part way through a reply: say so now. Saving still compares the two.
      const main=$('.gp-progress')?.hasChildNodes() && !$('.gp-conflict') && $('.gp-fields');
      if(main && fresh.revision!==revision && !$('.gp-newer')){
        const notice=el('p','gp-small gp-newer','Someone on your invitation has just updated this reply. You can compare the two before you save');
        notice.setAttribute('role','status');main.prepend(notice);
      }
      return;
    }
    if(!state.profile || !count(state.profile)){afterLogin();return;}
    current?.updateReply?.(state.profile);
    current?.updateTravel?.();
    if(changed){
      window.sjFAQ?.close();window.sjVisit?.close();
      disposeReveal();$('.gp-later',inner)?.remove();
      addDateTeaser(inner,state.profile.stay==='villa');
    }
  });
  access.onLost?.(()=>{draft=state=current=invite=people=null;login();});
  // Signed out, the card waits behind the opening until the names are written.
  boot();
})();
