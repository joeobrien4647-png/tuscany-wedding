// The directions and the interactive journey planner use the same guest and close controls.
(() => {
  const sj=window.sjFirst, calendar=window.sjCalendar;
  const planner=sj.travelCard;
  const words=sj.words.travel;
  Object.assign(words.done,{
    title:'Does this look right?',stamp:'Review travel plan',review:'Share with Sophie & Joe?',
    warning:'This sends us your route and dates. It may replace a plan saved on another phone. Nothing is booked',
    confirm:'Share my travel plan',saving:'Sharing your plan…'
  });
  // Only a phone that lost its connection is told to check it.
  Object.defineProperty(words.done,'failed',{configurable:true,enumerable:true,get:()=>window.sjAccess?.ticketRefused?.()?
    'Sorry, that didn’t save. Your plan is still on this phone. Please try again, or message Sophie or Joe':
    'We couldn’t confirm that. Check your connection and try again'});
  Object.assign(words.stamped,{
    title:'Travel shared',hint:'Thank you! We’ve got your plan. You can change it here if you need to',
    change:'Change my travel plan'
  });
  words.stampMark='Shared';
  function progress(ctx){
    const {tickets,draft}=sj.store.travelCopy.read(ctx.invite.token);
    const local=!!tickets[0];
    if(ctx.invite.separateElsewhere)return {
      state:'separate',sent:true,remote:true,
      title:'Travel shared',button:'See travel details',
      note:'We’ve got your separate journeys. Check arrival details here',
      help:'We’ve got more than one journey for your invitation. To change a ticket, use the original phone or message Sophie or Joe'
    };
    if(!local && draft && ctx.invite.travelReceived)return {
      state:'changing',remote:true,
      title:'Finish your changes',button:'Continue my changes',
      note:'We’ve got your earlier plan. Your changes haven’t been sent',
      help:'We’ve still got the plan you sent before. Your changes are only on this phone until you share them'
    };
    if(ctx.invite.newerJourney)return {
      state:'updated',sent:true,remote:true,
      title:'Travel updated',button:'Share a change',
      note:'We’ve got a newer plan from another phone',
      help:'Someone on your invitation has sent a newer plan. Their ticket stays on their phone. Only send another if something has changed'
    };
    const trips=tickets.filter(Boolean), trip=trips.length>1?'We’ve got your separate journeys. View your tickets':local?sj.ticketLine(tickets[0],true):'';
    if(local || ctx.invite.travelReceived)return {
      state:local?'shared':'received',sent:true,remote:!local,
      title:'Travel shared',button:local?'View or change this ticket':'Update our travel plan',
      note:trip || 'We’ve got the plan sent from your other phone',
      help:local?'This is the ticket saved on this phone. If your plans change, please share the new details with us':
        'We’ve got a plan for your invitation. Your ticket stays on the phone you sent it from. You only need to share again if your plans change'
    };
    if(draft)return {
      state:'draft',title:'Finish your travel plan',button:'Finish your travel plan',
      note:'Saved on this phone. Review your plan and share it with us',
      help:'Your draft is on this phone. Choose Share my travel plan at the end so that we get your route and dates'
    };
    return {
      state:'new',title:'Confirm your travel',button:'Confirm your travel',
      note:'Please send us your route and dates. It’ll give us peace of mind',
      help:'Once you know your route and dates, please share them with us. We’d love to know how everyone’s getting to La Conca'
    };
  }
  const ways=[
    ['UK','Flying from the UK','M21 3c-1-1-3 0-4 1l-4.5 4.5L4 7 2 9l7 3-3.5 4-2.5-.5L2 17l3.5 1.5L7 22l1.5-1-.5-2.5L12 15l3 7 2-2-1.5-8.5L20 7c1-1 2-3 1-4Z'],
    ['ROAD','Driving','M3 11h18l-3-7H6z M3 11v8h18v-8M5 19v2m14-2v2M6 15h2m8 0h2'],
    ['TRAIN','By train','M5 16V6q0-4 7-4t7 4v10q0 2-2 2H7q-2 0-2-2ZM5 10h14M8 18l-3 4m11-4 3 4M8 14h.5m7 0h.5M12 3v7'],
    ['ITALY','Already in Italy','M19 10c0 4-7 12-7 12S5 14 5 10a7 7 0 0 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'],
    ['ABROAD','Flying from elsewhere','M2 12h20M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 0c-6 5-6 15 0 20 6-5 6-15 0-20Z']
  ];
  // A hire car and their own are the car above, public transport is the train.
  const line=key=>ways.find(([k])=>k===key)[2];
  const art={
    ...Object.fromEntries(ways.map(([key,,d])=>[key,d])),
    days:'M4 6h16v15H4zM4 11h16M8 3v5m8-5v5',edit:'M4 20l1-4.5 11-11 3.5 3.5-11 11L4 20Zm9.5-13 3.5 3.5',
    hire:line('ROAD'),own:line('ROAD'),public:line('TRAIN'),taxi:'M9 4V2h6v2 '+line('ROAD'),
    lift:'M7 11v10H3V11h4Zm0 0 4-8q3 0 2.6 3.4L13 10h6q2.4 0 2 2.4l-1.4 6.6q-.5 2-2.6 2H7'
  };
  function symbol(d){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    svg.classList.add('gp-line');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',d);
    svg.append(path);
    return svg;
  }
  function departure({el,button}){
    return (tray,{plan,mode,go,choose,airports,ukName,routes})=>{
      const picked=plan.froms;
      if(mode==='ways'||(!picked.length && mode!=='airports')){
        tray.title='How are you getting there?';
        const options=el('div','tc-ways');
        for(const [key,name,line] of ways){
          const on=key==='UK'?picked.length>0:plan.from===key;
          const btn=button('tc-way'+(on?' tc-on':''),'',()=>key==='UK'?go('from','airports'):choose({kind:key}));
          btn.dataset.k='k-'+key;
          btn.setAttribute('aria-pressed',on);
          btn.append(symbol(line),el('span','',name));
          options.append(btn);
        }
        tray.opts.append(options);
        return;
      }
      tray.title='Flying from the UK';
      tray.back=()=>go('from','ways');
      const menu=el('select','tc-airports');
      menu.dataset.k='uk-origin';
      menu.setAttribute('aria-label','Choose a UK airport or region');
      const placeholder=new Option(picked.length?'Add another airport or region':'Choose an airport or region','');
      placeholder.disabled=true;
      placeholder.selected=true;
      menu.add(placeholder);
      const add=(label,list)=>{
        const group=el('optgroup');
        group.label=label;
        for(const [title,codes] of list){
          if(!codes.length)continue;
          const opt=new Option(title,codes.join(','));
          opt.disabled=codes.every(c=>picked.includes(c));
          group.append(opt);
        }
        menu.append(group);
      };
      const ordered=airports.slice().sort((a,b)=>ukName(a).localeCompare(ukName(b)));
      add('Airports',ordered.map(code=>[ukName(code)+' ('+code+')',[code]]));
      add('Compare a region',sj.travel.GROUPS.map(g=>[words.from.groups[g.key],g.codes.filter(c=>airports.includes(c))]));
      menu.addEventListener('change',()=>{
        if(menu.value)choose({froms:[...picked,...menu.value.split(',')]});
      });
      tray.opts.append(menu);
      if(!picked.length){
        tray.opts.append(el('p','tc-note','Choose one airport, or compare a few. You can also tap the map'));
        return;
      }
      const selected=el('div','tc-origin-chips');
      for(const code of picked){
        const remove=button('tc-chip tc-on',code+' ×',()=>choose({froms:picked.filter(c=>c!==code)}));
        remove.dataset.k='remove-'+code;
        remove.setAttribute('aria-label','Remove '+ukName(code));
        selected.append(remove);
      }
      tray.opts.append(selected);
      tray.cta={key:'compare',text:routes===1?'See 1 route':routes?'Compare '+routes+' routes':'Choose where you land',fn:()=>go('route')};
    };
  }
  function partyCopy(ctx,names,index,main,plan){
    const list=names.length>1?names.slice(0,-1).join(', ')+' and '+names[names.length-1]:names[0];
    if(!list)return {
      saved:'Nobody currently coming is on this ticket. Please check your reply',
      title:'Remove this ticket?',remove:'This separate journey will be removed from the plans we’ve received',
      confirm:'Remove separate journey'
    };
    const label=list.length<=24?list:names.length===1?names[0]:names[0]+' + '+(names.length-1);
    const who=list.length<=30?list:names.length===1?list:names.length+' guests';
    const otherPhone=!main && ctx.invite.travelReceived;
    const several=sj.store.travelCopy.read(ctx.invite.token).tickets.filter(Boolean).length>1;
    const effect=index?'Everyone else keeps their plan':otherPhone?'This replaces the route and dates from another phone':
      main?(several?'This updates the main journey':'This updates the plan we’ve already got'):'We’ll get your route and dates';
    const longer=['early','thu'].includes(plan.arrive) || plan.leave==='later';
    return {
      nights:longer && ctx.household?.stay?.choice==='villa'?
        'We have La Conca from Friday 28 to Monday 31 May, so any other nights are yours to arrange':'',
      label,review:'For '+who+'. '+effect+'. Nothing is booked',
      saved:'We’ve got this travel plan for '+list+(calendar.today(ctx.now())?'. '+window.sjVisit.delay:''),
      see:!index && main && ctx.now()<calendar.dates.today?'See you on '+(main.arrive==='sat'?'Saturday 29 May':'Friday 28 May'):'',
      title:'Use the main journey?',
      remove:index && main?'Remove this separate ticket and include '+list+' on the main journey? '+sj.ticketLine(main):'',
      confirm:'Use the main journey'
    };
  }
  function build(card){
    card.pickDeparture=departure(card);
    card.art=key=>symbol(art[key]);
    card.singleReview=true;
    card.ticketCopy=(...args)=>partyCopy(card.ctx,...args);
    card.onClose(()=>card.ctx.updateTravel?.());
    card.finish=()=>card.close();
    if(card.data==='planner'){
      const back=card.finish=()=>{
        sj.cards.open('travel',card.ctx,{
          root:card.host,from:card.host.querySelector('.fh-travel'),data:'arrival'
        });
        return true;
      };
      planner.build(card);
      card.closeLabel('Back to arrival details');
      card.beforeClose(back);
      return;
    }
    if(card.data!=='arrival')return planner.build(card);
    const {el,button,ctx,body,w,host}=card;
    const view=el('div','tc-arrival');
    const frame=body.closest('.fc-card');
    const resident=ctx.household?.stay?.choice==='villa';
    const from=host.querySelector('.fh-travel');
    const arrival=window.sjVisit.arrivalFor(w,resident), place=w.weekend.guide.place;
    const friday=arrival.when, monday=arrival.leave;
    const advice=arrival.travel;
    const details=[place+', Tuscany',w.minute.dates,arrival.in+': '+friday,arrival.out+': '+monday,advice,
      arrival.findingLead+':\n'+arrival.pins.map(pin=>pin.name+': ///'+pin.words).join('\n'),arrival.findingMore,arrival.access,window.sjVisit.delay];
    frame.classList.add('arrival-card');
    body.classList.add('tc-intro');
    card.heading(w.travel.title);
    view.tabIndex=0;
    view.setAttribute('role','region');
    view.setAttribute('aria-label','Arrival and departure');
    const header=el('header','arrival-header');
    const photo=el('img','arrival-photo');
    photo.alt='';
    sj.postcard(photo,'valley','(min-width: 730px) 730px, 100vw');
    header.append(photo,el('p','tc-destination',place),el('p','tc-dates',w.minute.dates));
    const content=el('div','arrival-body');
    const list=el('dl','arrival-dates');
    for(const [title,text] of [[arrival.in,friday],[arrival.out,monday]]){
      const group=el('div');
      group.append(el('dt','',title.replace(/(\d) /,'$1\u00a0')),el('dd','',text));
      list.append(group);
    }
    const showPass=()=>{
      if(!calendar.action('pass',ctx.now(),resident))return;
      card.close({quiet:true});
      ctx.openPlan('pass',from);
    };
    const pass=button('arrival-pass','Open travel pass',showPass);
    const prompt=el('p','arrival-save');
    const share=el('div','arrival-share');
    let timer;
    function schedule(){
      clearTimeout(timer);
      const time=ctx.now(),left=calendar.dates.pass-time,untilArrival=calendar.dates.today-time;
      pass.hidden=left>0 || typeof ctx.openPlan!=='function';
      const wasPlanning=share.contains(document.activeElement);
      share.hidden=untilArrival<=0;
      if(wasPlanning && share.hidden)(pass.hidden?view:pass).focus();
      prompt.hidden=time>=calendar.end;
      prompt.textContent=left>0?'From 21 May you can save a travel pass to use offline':
        untilArrival>0?'Save a copy of your pass on your phone before you set off':window.sjVisit.delay;
      const next=left>0?left:untilArrival>0?untilArrival:calendar.end-time;
      if(next>0)timer=setTimeout(schedule,Math.min(next+80,2000000000));
    }
    schedule();
    document.addEventListener('visibilitychange',schedule);
    card.onClose(()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',schedule);});
    const buttons=el('div','arrival-actions');
    const journey=progress(ctx);
    share.dataset.state=journey.state;
    const plan=button('tc-cta tc-plan',journey.button,()=>{
      sj.cards.open('travel',ctx,{root:host,from,data:'planner'});
    });
    const copy=button('arrival-copy','Copy arrival details',async()=>{
      const text=details.join('\n\n');
      try{
        await navigator.clipboard.writeText(text);
        if(!card.live())return;
        manual.hidden=true;
        report.textContent='Arrival details copied';
      }catch{
        if(!card.live())return;
        manual.hidden=false;
        manual.value=text;
        manual.focus();
        manual.select();
        report.textContent='Select and copy the details below';
      }
    });
    const report=el('p','arrival-status');
    report.setAttribute('role','status');
    const manual=el('textarea','arrival-manual');
    manual.readOnly=true;
    manual.hidden=true;
    manual.setAttribute('aria-label','Your arrival details');
    if(journey.sent)share.append(el('h3','',journey.title));
    share.append(el('p','arrival-why',journey.help));
    if(journey.state!=='separate')share.append(plan);
    if(journey.state==='changing'){
      const keep=button('arrival-keep','Keep the plan I sent',()=>{
        const explain=el('p','arrival-why','Discard the changes on this phone? The plan you sent us will stay as it is');
        const discard=button('arrival-copy','Discard unsent changes',()=>{
          const store=sj.store.travelCopy;
          const {draft,tickets}=store.read(ctx.invite.token);
          if(draft && !tickets[0])store.write(ctx.invite.token,{draft:null,tickets});
          if(store.read(ctx.invite.token).draft){
            explain.textContent='Couldn’t clear this draft. The plan you sent us is safe';
            return;
          }
          sj.cards.open('travel',ctx,{root:host,from,data:'arrival'});
        });
        const cancel=button('arrival-keep','Go back',()=>{
          share.replaceChildren(why,plan,keep);
          keep.focus();
        });
        share.replaceChildren(explain,discard,cancel);
        cancel.focus();
      });
      const why=share.querySelector('.arrival-why');
      share.append(keep);
    }
    buttons.append(copy);
    const pins=el('div','arrival-pins');
    for(const pin of arrival.pins){
      const go=el('a','arrival-pin');
      go.href='https://what3words.com/'+pin.words;
      go.target='_blank';
      go.rel='noopener noreferrer';
      go.append(el('span','arrival-pin-name',pin.name),el('span','arrival-pin-words','///'+pin.words));
      pins.append(go);
    }
    content.append(share,list,pass,prompt,buttons,report,manual,el('p','tc-disclaimer',arrival.note),
      el('h3','',arrival.finding),el('p','',arrival.findingLead),pins,el('p','',arrival.findingMore),
      el('h3','',arrival.heading),el('p','',advice),el('p','',arrival.access));
    if(!resident)content.append(el('p','','Please plan how you’ll get back to your accommodation each evening'));
    view.append(header,content);
    body.append(view);
  }
  sj.travelCard={...planner,build,progress};
})();
