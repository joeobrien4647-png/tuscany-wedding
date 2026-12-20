// Public milestones use UK time. The on-site guide follows Italian dates.
(function(root){
  'use strict';
  const sj=root.sjFirst;
  const locks=Object.fromEntries(sj.LOCKS.map(l=>[l.key,l.opensMs]));
  const dates=Object.freeze({
    estate:locks.estate, songs:Date.UTC(2027,2,1,8), room:locks.room,
    menu:Date.UTC(2027,3,17,7), film:locks.film, closing:sj.SONGS_CLOSE_MS,
    pass:Date.UTC(2027,4,21,7), today:Date.UTC(2027,4,27,22), photos:null
  });
  const end=Date.UTC(2027,4,31,22);
  const weddingMs=dates.today+86400000;
  const afterPayment=Date.UTC(2027,2,31,23); // Midnight in the UK, after 31 March.
  function paymentDue(now){
    return sj.shareLine(now<afterPayment?'Please send your share by {due}.':'The payment date was {due}.',1);
  }
  // The bank details themselves are only ever read from the database, by a household with a saved villa stay.
  function paymentNote(now,resident=true){
    return paymentDue(now)+(resident?' Our bank details are with your saved stay.':
      ' If you choose the villa, our bank details show with your saved stay.');
  }
  function villaCost(now,resident){
    return sj.shareLine('{share} per person covers all three nights, food and drinks.',1)+' '+paymentNote(now,resident);
  }
  function roomNote(now,ready){
    if(ready)return 'Your room details are ready to view.';
    return now<dates.room?'We’re aiming to share confirmed rooms on '+label('room')+'.':
      'We’ll show your room here once it’s confirmed.';
  }
  const localDay=ms=>Math.floor((ms-dates.today)/86400000);
  const format=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',timeZone:'Europe/London'});
  const label=key=>key==='today'?'28–31 May':key==='photos'?'After the weekend':
    format.format(dates[key]-(key==='closing'?1:0));
  const today=ms=>ms>=dates.today && ms<end;
  const rows=resident=>[
    ['estate','The estate','Come and look around La Conca, from the hills to the pool.'],
    ['songs','Tuscany soundtrack','Pick one song for pizza night, one for the dance floor and one for the pool.'],
    resident?['room','Your room','We’ll show your room here once it’s confirmed.']:
      ['room','Getting there','Plan your journey to La Conca. We’ll confirm the entrance before you set off.'],
    ['menu','Food & drinks','We’ll share the menu once it’s confirmed. Please tell us about any allergies in your RSVP.'],
    ['film','Weekend trailer','A little taste of our four days together. Popcorn optional.'],
    ['closing','Last song requests','Add or change your picks by the end of 15 May, UK time.'],
    ['pass','Travel pass','Save your arrival details on your phone to use without a signal.'],
    ['today','Today at La Conca','See what’s happening each day, in local Italian time.'],
    ['photos','The photos','We’ll share the album here when the photographs are ready.']
  ];
  const highlights=['estate','songs','room','menu','film','pass'];
  function action(key,now,resident,roomReady){
    if(key==='songs')return sj.songsOpen(now)?'Choose your songs':'View your songs';
    if(dates[key]==null || now<dates[key])return '';
    switch(key){
      case 'estate':return 'Explore La Conca';
      case 'room':return !resident?'Plan your arrival':roomReady?'View your room':'';
      case 'pass':return 'Open travel pass';
      case 'today':{
        if(!today(now))return '';
        const i=localDay(now);
        const day=sj.words.weekend.days[i];
        return 'Today: '+(i===3&&!resident?'Goodbyes':day.name);
      }
      default:return '';
    }
  }
  function status(key,now){
    if(key==='photos')return label(key);
    if(key==='closing')return sj.songsOpen(now)?'Deadline '+label(key):'Requests closed';
    if(key==='today')return today(now)?'Today in Tuscany':now>=end?'Weekend complete':label(key);
    if(key==='songs')return !sj.songsOpen(now)?'Requests closed':now<dates.songs?'Open now, featured 1 March':'Open until 15 May';
    if(dates[key]>now)return 'Planned for '+label(key);
    return ({film:'Premiere to follow',menu:'Menu to follow',room:'Details to follow'})[key]||label(key);
  }
  function feature(now,resident,roomReady){
    if(today(now))return 'today';
    if(now>=dates.pass && now<end)return 'pass';
    if(now>=dates.room && now<dates.menu && (roomReady||!resident))return 'room';
    if(now>=dates.songs && sj.songsOpen(now))return 'songs';
    if(now>=dates.estate && now<dates.pass)return 'estate';
    return null;
  }
  // The newest reveal with a page waits, sealed, until this phone opens it. Opening it settles the earlier ones.
  function waiting(now,resident,roomReady,opened){
    if(now>=dates.today)return null;
    const key=highlights.filter(k=>dates[k]<=now && (k!=='songs'||sj.songsOpen(now)) && action(k,now,resident,roomReady)).pop();
    return key && highlights.indexOf(key)>highlights.indexOf(opened)?key:null;
  }
  function nextChange(now){
    if(today(now))return dates.today+(localDay(now)+1)*86400000;
    let release=Object.values(dates).find(time=>time!==null && time>now);
    if(now<afterPayment)release=Math.min(afterPayment,release);
    return sj.repliesOpen(now)?Math.min(release,sj.REPLIES_CLOSE_MS):release;
  }
  // Nine small drawings. All labels and permissions still come from the release rules above.
  const etched={
    estate:'M3 43q18-8 34-3t24-2M3 48q17-6 31-2t26-1 M15 38V23l13-9 13 9v15M12 24l16-11 16 11M41 26h9l5 6H41m12 0v6M25 38v-6a3 3 0 0 1 6 0v6M21 25v3m7-5v3m7-1v3M8 40V26m0 9C-1 33 7 12 8 12s8 21 0 23M46 18a7 7 0 1 0-6-9',
    songs:'M45 38a19 19 0 1 1-9-28 M14 25a13 13 0 0 1 11-10M20 39q5 4 12 1M24 28a4 4 0 1 0 8 0 4 4 0 0 0-8 0M42 32V13l15-5v20M42 18l15-5M42 32c0 4-9 6-9 1s9-6 9-1M57 28c0 4-9 6-9 1s9-6 9-1',
    room:'M31 22a13 13 0 1 0-8 9l4-1 21 20 8-8-5-5-4 4-4-4 4-4-4-4-4 4-8-8ZM12 16a5 5 0 1 0 10 0 5 5 0 0 0-10 0M33 33l13 13M44 9h10m-5-5v10M8 41h6m-3-3v6',
    arrival:'M9 43q12-10 26-2t22-6M8 34q10-13 19-7M43 37c-6-9-13-14-13-22a13 13 0 1 1 26 0c0 8-7 13-13 22ZM38 15a5 5 0 1 0 10 0 5 5 0 0 0-10 0M6 48h44M7 17l14-7-12 1 5 7',
    menu:'M12 8l-2 9q0 7 6 8v22m6-39 1 9q0 7-7 8m0-17v10M32 8h22l-1 11a10 10 0 0 1-20 0ZM33 16q5-3 10 0t10 0M43 29v17m-9 1h18',
    closing:'M48 10A21 21 0 1 0 53 35M29 12v16l10 6M43 16V7h9M9 28h4m16 15v4M49 23h12m-6-6v12',
    pass:'M12 13h37a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V13q0-4 4-5l32-5v9M16 14v34M26 40h17M25 26a10 10 0 1 0 20 0 10 10 0 0 0-20 0ZM35 16q-9 10 0 20 9-10 0-20M25 26h20',
    today:'M4 34h56M17 34a15 15 0 1 1 30 0M32 4v9M12 13l6 6m34-6-6 6M5 25l6 2m48-2-6 2M11 40h42M20 46h24',
    photos:'M12 14h8l5-7h14l5 7h9a5 5 0 0 1 5 5v22a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5V19a5 5 0 0 1 6-5ZM19 29a13 13 0 1 0 26 0 13 13 0 0 0-26 0M24 29q0-8 8-8M48 20h4M10 9h6'
  };
  function arrange(list,{time,resident,next,expanded,answered}){
    const names=['Coming next',answered?'Open now':'After your RSVP','Still to come','Earlier dates'];
    const focus=next || (today(time)?'today':'photos');
    if(focus==='today' && today(time))names[0]='At La Conca';
    if(focus==='songs'||focus==='closing')names[0]=focus==='songs'?'In the spotlight':'Last call';
    if(focus==='photos')names[0]='After the weekend';
    const groups=names.map(()=>[]);
    for(const row of Array.from(list.children)){
      const key=row.dataset.reveal;
      if(key==='menu'&&!sj.repliesOpen(time)){
        row.querySelector('.srj-copy').textContent='We’ll share the menu once it’s confirmed. Please message us directly about changes to allergies or dietary needs.';
      }
      const open=row.querySelector('.srj-open,.srj-room');
      const done=(key==='closing' && time>=dates.closing)||(key==='today' && time>=end);
      const available=open || (!answered && action(key,time,resident,false));
      const group=key===focus?0:available?1:done?3:2;
      groups[group].push(row);
      row.dataset.section=['next','open','later','earlier'][group];
      const stamp=row.querySelector('.srj-stamp');
      const body=row.querySelector('.srj-body');
      if(!answered && key==='songs' && sj.songsOpen(time))body.querySelector('.srj-kicker').textContent='Choose after your RSVP';
      if(open && group===1 && key==='songs' && sj.songsOpen(time)){
        body.querySelector('.srj-copy').textContent='One song for each of the three days.';
      }
      const line=etched[key==='room'&&!resident?'arrival':key];
      if(line){
        stamp.innerHTML='<svg viewBox="0 0 64 56" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="'+line+'"/></svg>';
      }else stamp.querySelector('.srj-number')?.remove();
      if(!open && group!==0){
        const fold=document.createElement('details');
        const tab=document.createElement('summary');
        const copy=body.querySelector('.srj-copy');
        fold.open=expanded.has(key);
        tab.append(stamp,body);
        fold.append(tab,copy);
        row.append(fold);
      }
    }
    const fragment=document.createDocumentFragment();
    groups.forEach((group,i)=>{
      if(!group.length)return;
      const label=document.createElement('div');
      label.className='srj-group';
      label.textContent=names[i];
      group[0].prepend(label);
      fragment.append(...group);
    });
    list.replaceChildren(fragment);
    if(answered)root.sjCalendar.offerDates?.(list,time,resident);
  }

  sj.words.home.countdown='days to our wedding';
  sj.words.home.countdownOne='day to our wedding';
  sj.words.home.today='Our wedding day';
  sj.words.home.step.songs='Choose your three songs';
  root.sjCalendar={dates,rows,highlights,end,weddingMs,afterPayment,paymentDue,paymentNote,villaCost,roomNote,localDay,label,action,status,feature,waiting,today,nextChange,arrange};
})(window);
