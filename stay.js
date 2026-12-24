// Your stay is a record of the household's reply. A change always goes back through RSVP review.
(() => {
  const calendar=window.sjCalendar;
  const first=window.sjFirst;

  function build(card,{showRooms,note}){
    const {ctx,el,button,body}=card;
    const frame=body.closest('.fc-card');
    frame.classList.add('stay-card');
    const resident=ctx.household.stay?.choice==='villa';
    const ours=!!first.nothingToPay?.(ctx.invite?.people,ctx.invite?.free);
    const told=resident||ctx.household.stay?.choice==='own';
    card.heading(resident?'Staying at La Conca':told?'Staying nearby':'Where you’ll stay',told?'Your saved stay':'Not saved yet');
    const heading=frame.querySelector('#fc-h');
    body.tabIndex=0;
    body.setAttribute('role','region');
    body.setAttribute('aria-labelledby','fc-h');
    const panel=el('section','stay-book');
    panel.dataset.stay=resident?'villa':'own';
    const cover=el('div','stay-landscape');
    const photo=el('img','stay-photo');
    photo.alt='';
    first.postcard(photo,resident?'hero-drone':'valley','(min-width: 600px) 530px, 100vw');
    cover.append(photo,el('p','stay-date','28–31 May 2027'));
    const badge=el('span','stay-badge');
    badge.setAttribute('aria-hidden','true');
    const key='M30 32a13 13 0 1 1 5-6l18 18-6 6-5-5-4 4-5-5 4-4-7-8ZM24 21a4 4 0 1 1-8 0 4 4 0 1 1 8 0M44 10v11m-5-5h10M13 41v9m-4-4h8';
    const caseMark='M12 19h38a4 4 0 0 1 4 4v22a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V23a4 4 0 0 1 4-4M23 18v-5h16v5M17 19v29m28 0V19M14 48v3m33-3v3M24 29l9-2 2 7-9 2zM33 41l6-1';
    badge.innerHTML='<svg viewBox="0 0 62 62" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="'+(resident?key:caseMark)+'"/></svg>';
    cover.append(badge);
    const details=el('div','stay-details');
    const nights=el('p','stay-nights');
    const price=el('h3','stay-amount');
    const includes=el('p','stay-includes');
    const payment=el('p','stay-payment');
    const bank=el('div','stay-bank');
    bank.hidden=true;
    function showBank(saved,failed){
      if(!card.live())return;
      bank.replaceChildren(el('h3','','Paying your share'));
      bank.hidden=false;
      if(saved?.byEmail){
        // This phone opened from the link alone, which anybody could pass on.
        bank.append(el('p','stay-bank-wait','To keep our bank details private, they only show once you’ve signed in with your email'),
          button('stay-bank-copy stay-bank-email','Sign in with my email',()=>window.sjAccess.byEmail()));
        return;
      }
      if(failed){
        const again=button('stay-bank-again','Try again',()=>{
          again.disabled=true;
          again.textContent='Trying again';
          loadBank().then(()=>{if(card.live())(bank.querySelector('button')||heading).focus({preventScroll:true});});
        });
        const why=el('p','stay-bank-wait','We couldn’t load our bank details. Check your connection and try again, or message Sophie or Joe');
        why.setAttribute('role','status');
        bank.append(why,again);
        return;
      }
      if(!saved){bank.append(el('p','stay-bank-wait','Our bank details will show here shortly'));return;}
      const rows=el('dl','stay-bank-rows');
      const said=el('p','stay-bank-said');
      said.setAttribute('role','status');
      for(const [label,value,copies] of [['Name on the account',saved.accountName],['Sort code',saved.sortCode,true],
        ['Account number',saved.accountNumber,true],['Reference','Your surname']]){
        if(!value)continue;
        const row=el('div','stay-bank-row');
        row.append(el('dt','',label),el('dd','',value));
        if(copies&&navigator.clipboard)row.append(button('stay-bank-copy','Copy',async()=>{
          try{await navigator.clipboard.writeText(value);said.textContent=label+' copied';}
          catch{said.textContent='Press and hold the number to copy it';}
        }));
        rows.append(row);
      }
      bank.append(rows,said);
    }
    function loadBank(){
      return Promise.resolve(window.sjAccess?.bank?.()).then(saved=>showBank(saved),()=>showBank(null,true));
    }
    const room=el('div','stay-room');
    const roomNote=el('p','stay-room-note');
    const assigned=button('stay-assigned','See your room',()=>{
      const opener=card.host.querySelector('.fh-my-room:not([hidden])');
      if(!opener || !first.home.roomReady(ctx.now(),ctx.household)){refresh();return;}
      card.close({quiet:true});
      opener.click();
    });
    const tour=button('stay-tour','Tour the rooms',showRooms);
    room.append(el('h3','','Your room'),roomNote,assigned,tour);
    const plan=button('stay-arrival','See travel details',()=>{
      const travel=card.host.querySelector('[data-link=travel]');
      card.close({quiet:true});
      travel?.click();
    });
    if(resident)details.append(nights,price,includes,payment,bank,room);
    else details.append(nights,price,includes,plan);
    panel.append(cover,details);
    const amend=button('stay-change','Change where you’ll stay',()=>{
      if(!first.repliesOpen(ctx.now())||!ctx.editStay){refresh();return;}
      card.close();
      ctx.editStay();
    });
    const closed=el('p','stay-closed','For a change of plans, please message Sophie or Joe');
    body.append(panel,note,amend,closed);

    function refresh(){
      const count=first.comingCount(ctx.household);
      const now=ctx.now();
      const canEdit=first.repliesOpen(now)&&!!ctx.editStay;
      const hasRoom=resident && first.home.roomReady(now,ctx.household);
      const restore=(!canEdit && document.activeElement===amend) || (!hasRoom && document.activeElement===assigned);
      nights.textContent=resident?'Three nights, '+(count===1?'one guest':count+' guests'):told?'Your own accommodation':'Three nights';
      if(resident){
        const came=ctx.household?.reply?.coming, bill=first.stayCost(came?.length?came:[true],ctx.invite?.people,ctx.invite?.free), children=first.freeLine(bill.free);
        price.textContent=ours?'Nothing to pay us':bill.total+(count===1?' for the weekend':' in total');
        includes.textContent=(ours?'':children?(bill.shares>1?first.shareLine('{share} per adult, and ',1):'')+children+'. ':count>1?first.shareLine('{share} each. ',1):'')+'Your bed, meals and drinks are included, right through to Monday breakfast';
        payment.textContent=ours?'':calendar.paymentDue(now);
        payment.hidden=ours;
        roomNote.textContent=calendar.roomNote(now,hasRoom);
        assigned.hidden=!hasRoom;
      }else if(!told){
        price.textContent='We don’t have your choice yet';
        includes.textContent='Please message Sophie or Joe and we’ll add it here';
      }else{
        price.textContent='Nothing to pay us';
        includes.textContent='Pizza night, the wedding and Sunday’s BBQ are on us. Please arrange your own accommodation, breakfasts, other lunches and a way back each evening';
      }
      // The rooms are part of the 1 February reveal, so their tour opens with it.
      tour.hidden=now<calendar.dates.estate;
      amend.hidden=!canEdit;
      closed.hidden=canEdit;
      if(restore)heading.focus({preventScroll:true});
    }
    refresh();
    if(resident&&!ours)loadBank();
    ctx.refreshStay=refresh;
    card.onClose(()=>{if(ctx.refreshStay===refresh)delete ctx.refreshStay;});
    return tour;
  }
  first.stayCard={build};
})();
