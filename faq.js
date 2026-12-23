// Private household dashboard. No invitation fields or guest details are copied into this view.
(function (root) {
  'use strict';

  const topics = [
    ['weekend', 'Weekend'], ['stay', 'Your stay'], ['travel', 'Travel'], ['reply', 'Your reply']
  ];

  // Which phone is asking, and on Android which browser: the steps to save the site differ.
  const notChrome = /; wv\)|EdgA|OPR|OPX|Firefox|DuckDuckGo|Vivaldi|YaBrowser|UCBrowser|MiuiBrowser|HuaweiBrowser|HeyTapBrowser|VivoBrowser|FB_IAB|Instagram/;
  function phone(agent = root.navigator?.userAgent || '', touches = root.navigator?.maxTouchPoints || 0) {
    if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touches > 1)) return 'iphone';
    if (!/Android/.test(agent)) return '';
    if (/SamsungBrowser/.test(agent)) return 'samsung';
    return /Chrome\/\d/.test(agent) && !notChrome.test(agent) ? 'android' : 'other';
  }
  // Put the site on a home screen. The icon opens the browser, where the guest is already signed in.
  // The guide on the main screen (save.js) draws the same steps large, so the words are written once, here.
  function saving(kind) {
    const phones = {
      iphone: [
        { title: 'Tap Share', hints: ['It’s the square with the arrow', 'Can’t see it? Tap the three dots first'], draw: 'share' },
        { title: 'Tap Add to Home Screen', hints: ['Scroll down the list to find it'], draw: 'plus' },
        { title: 'Switch off Open as Web App', hints: ['Then tap Add', 'No switch? Just tap Add'], draw: 'switch' }
      ],
      android: [
        { title: 'Tap the three dots', hints: ['They’re at the top of Chrome'], draw: 'dots' },
        { title: 'Tap Add to Home screen', hints: ['Yours might say Install and create shortcut, then Create shortcut'], draw: 'plus' },
        { title: 'Tap Add', hints: ['The name is filled in for you'], draw: 'add' }
      ],
      samsung: [
        { title: 'Tap the menu button', hints: ['It’s three lines or three dots, usually at the bottom'], draw: 'lines' },
        { title: 'Tap Add page to', hints: ['Yours might say Add to Home screen'], draw: 'plus' },
        { title: 'Tap Home screen, then Add', hints: ['If your phone asks again, tap Add once more'], draw: 'add' }
      ],
      other: [
        { title: 'Open your browser’s menu', hints: ['It’s usually three dots or three lines'], draw: 'dots' },
        { title: 'Tap Add to Home screen', hints: ['Yours might say Add to phone, or Install'], draw: 'plus' },
        { title: 'Tap Add', hints: ['Not there? Open the link in our message in Chrome and save it from there'], draw: 'add' }
      ]
    };
    const filmed = ['iphone', 'android'];
    const seal = 'Look for the red seal on your home screen';
    const done = seal + '. One tap and you’re back here, still signed in.';
    const guide = phones[kind];
    if (guide) return {
      body: ['Yes, and it takes ten seconds.'],
      steps: guide.map(({ title, hints }, i) => [String(i + 1), [title, ...hints].join('. ') + '.']),
      after: [done], guide, seal, clip: filmed.includes(kind) ? 'save-' + kind : undefined, action: ['onGuide', 'Show me step by step']
    };
    return {
      body: ['Yes. Open this page on your phone, signed in, then:'],
      steps: [['iPhone', 'Tap Share, then Add to Home Screen. If there’s a switch called Open as Web App, switch it off. Tap Add.'],
        ['Android', 'In Chrome, tap the three dots, then Add to Home screen, then Add.']],
      after: [done]
    };
  }

  function questions({ resident, nothingToPay, now=Date.now, journey, multiple, roomReady, device=phone() }) {
    const site = root.sjFirst;
    const { weekend, travel, questions: advice } = site.words;
    const { guide, days } = weekend;
    const villa = root.sjCalendar.villaCost(now(), !!resident, !!nothingToPay) + '.';
    const assigned = resident && !!roomReady?.();
    const away = guide.alternative + '.';
    const deadline = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Europe/London' })
      .format(site.REPLIES_CLOSE_MS - 1);
    const calendar=root.sjCalendar;
    const plan=key=>calendar.label(key);
    const filmDate=calendar.dates.film;
    const filmPlanned = Number.isFinite(filmDate) && now() < filmDate;
    const ask = 'Please message Sophie or Joe directly, the way you normally would.';
    const edit = site.repliesOpen(now()) ? ['onEdit', 'Change my reply'] : null;
    const canPlan = now() < calendar.dates.today;
    const during = calendar.today(now());
    const over = now() >= calendar.end;
    const beforePayment = now() < calendar.afterPayment;
    const menu = now() < calendar.dates.menu ?
      'We’re aiming to share the food and drinks on '+plan('menu')+'.' :
      'We’ll share the menu here as soon as it’s confirmed.';
    const journeyAction = canPlan ? ['onConfirm', journey?.button || 'Open my travel plan'] : ['onTravel','See travel details'];
    const journeyTip = journey?.state==='changing' ? 'We’ve got your earlier plan. The changes on this phone are still a draft.' :
      journey?.sent ? journey.help + '.' : journey?.state==='draft' ? 'Your plan is on this phone. We’ll get it once you share it.' :
      'Once you know your route and dates, tap Confirm your travel. Check the ticket and choose Share my travel plan. Knowing how everyone will get here gives us peace of mind.';
    const packing = days.slice(0, 3).map(({ date, wear, bring }) => [
      date, wear + '.' + (bring?.length ? ' Bring ' + bring.join(' and ').toLowerCase() + '.' : '')
    ]);
    return [
      {
        id: 'dates', topic: 'weekend', title: 'When should I arrive and leave?',
        body: [
          'Join us at ' + guide.place + ', from ' + site.words.minute.dates + '.',
          resident ? travel.arrival.in + ': ' + travel.arrival.when + '. ' + travel.arrival.out + ': ' + travel.arrival.leave + '.' :
            'Settle into your accommodation on Friday. Join us for pizza and drinks that evening. Please plan your return journey each night.',
          canPlan?'We’ll share exact times before you travel.':'Please check any changes with Sophie or Joe.'
        ],
        action: ['onWeekend', 'See all four days'], keywords: 'dates time check-in check-out checkin checkout departure pizza schedule when starts'
      },
      {
        id: 'ceremony', topic: 'weekend', title: 'When is the wedding?',
        body: ['We’re getting married outdoors on Saturday 29 May in the afternoon. Stay for dinner and dancing that evening. Sunday is for the pool and a BBQ.'],
        action: ['onWeekend', 'See the weekend'], keywords: 'ceremony reception schedule itinerary barbecue time wedding day'
      },
      {
        id: 'wear', topic: 'weekend', title: 'What should I wear each day?',
        body: [], packing, action: ['onWear', 'See what to wear'],
        keywords: 'dress code dresscode clothes outfits themes attire shoes weather grass heels tie sunshine pack bring pool party Friday Saturday Sunday'
      },
      {
        id: 'reveals', topic: 'weekend', title: 'When will we hear more?',
        body: [
          // Songs are open from the moment a household says yes, so a date would be wrong.
          ...calendar.rows(resident).map(([key,title])=>[key==='songs'?calendar.status(key,now()):plan(key),title])
        ],
        action: ['onReveals', 'See all reveals'], keywords: 'unlock dates release calendar album itinerary'
      },
      {
        id: 'trailer', topic: 'weekend', title: 'When can we watch the weekend trailer?',
        body: [
          filmPlanned ? 'We’re planning to premiere the trailer here on ' + plan('film') + '. It’s a little taste of our four days in Tuscany.'
            : 'We’ll share the weekend trailer here as soon as it’s ready.',
          'The film you saw on your first visit is your invitation. To see it again, choose “' + site.words.home.watch + '”.'
        ],
        action: ['onReveals', 'Find the trailer date', 'film'], keywords: 'cinema premiere video movie film ticket popcorn'
      },
      {
        id: 'photos', topic: 'weekend', title: 'When can we see the photos?',
        body: ['We’ll share the album here after the weekend, once the photographs are ready.'],
        action: ['onReveals','See the photo update','photos'], keywords: 'pictures photos gallery photographer photographs album'
      },
      {
        id: 'music', topic: 'weekend', title: site.songsOpen(now())?'Can we add songs to the playlist?':'Where can I see our song requests?',
        body: site.songsOpen(now())?['Yes please. Everyone on your invitation shares three picks: one track for Friday drinks, one for Saturday dancing and one for Sunday by the pool.',
          'Open Playlist to add yours. You can change them until the end of 1 May, UK time.',
          'We’ll put the playlists together, so we can’t promise every request will be played.']:
          ['Requests closed on 1 May. Open Playlist to see any requests you sent and save a picture of your list.'],
        action:['onSongs',site.songsOpen(now())?'Add songs':'View songs'],keywords:'playlist DJ music requests soundtrack dance artist'
      },
      {
        id: 'pass', topic: 'travel', title: 'Can I save my travel details offline?',
        body:[canPlan?'From 21 May you can save your travel pass from Arrival or from What’s to come. Download it before you set off and save it again if your plans change.':
          'Open your travel pass to save a picture, a web page or a text copy on this phone.'],
        action:now()>=calendar.dates.pass?['onPass','Open travel pass']:['onReveals','Find the travel pass','pass'],
        keywords:'offline phone pass directions download internet signal wifi'
      },
      {
        id: 'cost', topic: 'stay', title: resident ? (nothingToPay?'Is there anything to pay for the villa?':beforePayment?'How much is the villa and how do I pay?':'What does the villa contribution cover?') : 'Do I pay you anything if I stay nearby?',
        body: resident ? [villa, 'That’s for Friday, Saturday and Sunday nights, with breakfast on Monday.']
          : ['You don’t owe us anything. ' + away],
        action:['onStay','View your stay'], keywords: 'bed share payment due accommodation money cost price bank transfer pay villa deposit per room each pounds 150'
      },
      {
        id: 'meals', topic: 'stay', title: resident ? 'What if I book my own place?' : 'What does a stay at La Conca include?',
        body: resident ? [away, 'There’s nothing to pay us if you stay nearby.'] : [villa, 'Breakfast at La Conca is for guests staying at the villa.'],
        keywords: 'bedrooms breakfast included accommodation off-site offsite three nights villa cost price'
      },
      {
        id: 'gifts', topic: 'stay', title: 'Is there a gift list?',
        body: ['No gifts expected, honestly. If you’d like to contribute to our honeymoon, we’d really appreciate it.'],
        keywords: 'presents registry gifts'
      },
      {
        id: 'confirm', topic: 'travel', title: canPlan ? (journey?.sent?'Have you received our travel plan?':'How do I confirm my travel?'):'Where are the arrival details?',
        body: canPlan ? [journeyTip, 'Look for Travel shared on the home screen. Choosing a travel preference alone doesn’t send your route or dates.'] :
          ['Open Arrival for the latest details and your travel pass. If your plans change during the weekend, message Sophie or Joe directly.'],
        action: journeyAction,
        keywords: 'confirm send share journey planner trip travelling separately driving train flight flights dates arrival ticket booking booked phone receipt'
      },
      ...(canPlan ? [{
        id: 'later', topic:'travel', title:'What if I haven’t booked yet?',
        body:['Come back once you know how and when you’re getting here. You can still explore the rest of the weekend.',
          'Please arrange your own journey. Sharing a plan here doesn’t book anything.'],
        action:['onTravel','See travel details'],keywords:'wait later not booked yet transport dates route unknown tickets'
      }] : []),
      ...(canPlan && multiple ? [{
        id:'separate',topic:'travel',title:'Can we travel separately?',
        body:journey?.state==='separate'?[journey.help + '.']:['Yes. Share the first plan, then choose “Someone travelling separately?” on that ticket. Pick who’s taking a different route and share their plan too.',
          'Use the phone you shared the first ticket from. Everyone else stays on that first plan.'],
        action:journeyAction,keywords:'two flights airports separately separate arrival different days partner another ticket'
      }] : []),
      {
        id:'rooms',topic:'stay',title:resident?(assigned?'Where is our room?':'When will we know our room?'):'Can we join everyone at the villa?',
        body:resident ? [calendar.roomNote(now(),assigned) + '.','Choose Your invitation, then Your stay to check the details.'] :
        ['Yes, please join us for pizza, the wedding and the BBQ. We’re covering food and drinks at all three. Please arrange your own accommodation, breakfasts, other lunches and travel back each evening.'],
        action:assigned?['onRoom','See your room']:resident?['onStay','View your stay']:['onWeekend','See all four days'],keywords:'villa room find who allocation beds assigned stay onsite offsite hotel nearby'
      },
      {
        id: 'travel', topic: 'travel', title: 'Is transport arranged?',
        body: [travel.arrival.travel + '.', canPlan?'Please let us know once you’ve made your plans. Sharing a journey here doesn’t book transport.':ask],
        action: ['onTravel', 'See travel details'], keywords: 'transfer minibus shuttle flights train lift taxi bus airport hire car'
      },
      {
        id: 'entrance', topic: 'travel', title: 'Which entrance should I use?',
        body: ['La Conca is near Sansepolcro in Tuscany. A postal address alone may take you to the wrong part of the estate.',
          'If you’re unsure which entrance to use, message Sophie or Joe before making the last turn.'],
        action: ['onTravel', 'See travel details'], keywords: 'map venue postcode pin directions address villa parking driving route gate am lost find location'
      },
      {
        id: 'access', topic: 'travel', title: 'Can we talk about access?',
        body: [travel.arrival.access + '.', 'We can talk through what you’ll need before you make plans.'],
        action: edit ? ['onAccess', 'Ask us to get in touch'] : null, keywords: 'mobility wheelchair accessibility step free paths facilities stairs support'
      },
      {
        id: 'reply', topic: 'reply', title: 'Can I change my reply?',
        body: [edit ? 'Please reply for everyone on your invitation by ' + deadline + '. You can update your reply here until then. After that, message us directly.' :
          'The reply deadline was ' + deadline + '. ' + ask],
        action: edit, keywords: 'rsvp deadline attendance name edit change accommodation'
      },
      {
        id: 'menu', topic: 'weekend', title: 'What will we be eating?',
        body: ['Pizza and drinks on Friday evening, the wedding meal on Saturday and a BBQ by the pool on Sunday.',menu,
          edit?'Please add any allergies to your reply now, even if you’re waiting for the menu.':
            'Please message us directly if anyone’s food needs have changed.'],
        action:['onReveals','Find the menu date','menu'], keywords:'menu food drinks meals wine out vegetarian vegan barbecue bbq pizza catering'
      },
      {
        id: 'food', topic: 'reply', title: 'How do I tell you about an allergy?',
        body: [edit ? 'Add allergies and food needs to the reply for each person coming. If someone has none, please say so for them too.' :
          'If anyone’s food needs have changed, please message us directly so we can check the details with you.'],
        action: edit ? ['onFood','Edit food & allergies'] : ['onSaved','Check saved food needs'], keywords: 'change food meals diet dietary requirements allergies vegetarian vegan gluten free dairy free nuts intolerances coeliac celiac sesame shellfish halal kosher wheat peanut allergy'
      },
      {
        id: 'plus-one', topic: 'reply', title: 'Can I bring someone else?',
        body: [advice.bring.a[0] + '. Please ask us directly before making arrangements.'],
        keywords: 'extra guest plus one partner plus-one'
      },
      {
        id: 'login', topic: 'reply', title: 'How do we come back on a different phone?',
        body: ['Tap the link in our message to you. Once one of you has signed in, it opens your invitation on any phone, with nothing to type.',
          'If it asks for an email, use the one you signed in with, and look in your junk folder first.',
          'Anyone with that link can see and change your reply, so please keep it to yourselves. If you’ve lost it, message Sophie or Joe.'],
        keywords: 'forgotten forgot login log in email invite household partner phone device account link lost access sign in again password change address return'
      },
      {
        id: 'save', topic: 'reply', title: 'Can I keep this on my phone like an app?',
        ...saving(device),
        keywords: 'app home screen homescreen icon install shortcut bookmark save add make turn into phone iphone android download seal quick'
      },
      {
        id: 'saved', topic: 'reply', title: 'Where can I check what we’ve sent?',
        body: ['Open Your invitation and choose View saved reply. You can check attendance, food and where you’re staying without changing anything.',
          edit ? 'To make a change, choose Change my reply and save your answers on the last page.' : 'If something has changed, please message us directly.'],
        action:['onSaved','View saved reply'],keywords:'confirmation receipt confirmed submitted saved answers food allergy change update edit rsvp'
      },
      {
        id: 'contact', topic: 'reply', title: during?'What if I’m running late?':'How do I get in touch?',
        body: during?[root.sjVisit.delay + '.']:over?[ask]:[ask,root.sjVisit.delay + '.'],
        keywords: 'contact phone email help ask questions flight delay delayed missed train cancelled late running im tell let know'
      }
    ];
  }

  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    el.className = 'faq-' + cls;
    if (tag === 'button') el.type = 'button';
    if (text) el.textContent = text;
    return el;
  };
  // The short film of the steps. It loads only when a guest plays it.
  function film(name) {
    const clip = document.createElement('video');
    clip.controls = clip.muted = clip.playsInline = true;
    clip.preload = 'none';
    clip.poster = '/images/first/' + name + '.jpg';
    clip.src = '/images/first/' + name + '.mp4';
    clip.setAttribute('aria-label', 'A short clip of these steps');
    return clip;
  }
  const normalise = value => value.toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f’']/g, '').replace(/£\s*(?=\d)/g, '')
    .replace(/\+\s*1\b|\bplus\s*1\b/g,'plus one').replace(/\br[. ]*s[. ]*v[. ]*p\b/g,'rsvp').replace(/\bwi[- ]fi\b/g,'wifi')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  // Words that say nothing about which answer somebody wants.
  const small = /^(a|an|the|i|im|we|were|our|do|does|did|can|could|is|are|am|my|me|to|for|it|its|will|would|should|in|of|on|with|at|us|and|or|if|have|has|be|you|your|there|much|how|what|whats|when|where|wheres|who|which|get|need|please|tell|about|any|some|this|that|go|time)$/;
  // The other ways people say the same thing.
  const same = { money:'pay', much:'cost', married:'wedding', marry:'wedding', wed:'wedding', allergic:'allergies', allergy:'allergies', eat:'food', eating:'menu', start:'when', begin:'when', cab:'taxi', uber:'taxi', coach:'bus', car:'hire', where:'location', gift:'gifts', partner:'partner' };
  const stem = word => word.length>4 ? word.replace(/ies$/,'y').replace(/(ing|ed|es|s)$/,'') : word.replace(/^(.{3})s$/,'$1');
  const list = text => normalise(text).split(' ').filter(Boolean);
  const said = item => [...(item.packing||item.body||[]),...(item.steps||[]),...(item.after||[])].flat().join(' ');
  // Best answer first. A word in the question counts most, then the words we have listed for it, then the answer itself, and a
  // rare word counts for more than a common one. Anything well short of the best is left out.
  function search(items, text) {
    const typed = list(text), phrase = ' '+typed.join(' ')+' ';
    const asked = typed.filter(word => !small.test(word));
    if(/ (how much|what does it cost) /.test(phrase))asked.push('cost');
    if(!asked.length){
      if(/ where /.test(phrase))asked.push('location');
      else if(/ (time|when) /.test(phrase))asked.push('when');
    }
    const words = [...new Set(asked.map(word => stem(same[word]||word)))];
    if(!words.length)return [];
    const pages = items.map(item => ({ id:item.id, title:list(item.title).map(stem), keywords:list(item.keywords||'').map(stem), body:list(said(item)).map(stem) }));
    const hit = (words, word) => words.includes(word) ? 1 : word.length>2 && words.some(one => one.startsWith(word)) ? .6 : 0;
    const worth = words.map(word => Math.log(1+pages.length/Math.max(1,pages.filter(page => hit(page.title,word)||hit(page.keywords,word)).length)));
    const scored = pages.map((page,at) => {
      const each = words.map((word,i) => worth[i]*Math.max(6*hit(page.title,word),4*hit(page.keywords,word),hit(page.body,word)));
      return { id:page.id, at, score:each.reduce((sum,one) => sum+one,0)*(1+each.filter(Boolean).length)/2 };
    }).filter(one => one.score>0).sort((a,b) => b.score-a.score||a.at-b.at);
    return scored.filter(one => one.score>=scored[0].score*.4).slice(0,8).map(one => one.id);
  }
  let current;

  function close() {
    if (current) current();
  }

  function open(options = {}) {
    if (current) close();
    const first = document.getElementById('first');
    const trigger = options.trigger || document.activeElement;
    const dialog = document.createElement('dialog');
    dialog.className = 'sj-faq';
    dialog.setAttribute('aria-labelledby', 'sj-faq-heading');
    const header = make('header', 'header');
    const heading = make('h2', 'heading', 'Your questions');
    heading.id = 'sj-faq-heading';
    const back = make('button', 'close', 'Close');
    header.append(heading, back);

    const filters = make('div', 'filters');
    const field = make('div', 'field');
    const search = make('input', 'search');
    search.type = 'search';
    search.placeholder = 'Search all questions';
    search.setAttribute('aria-label', 'Search questions and answers');
    search.autocomplete = 'off';
    const clear = make('button','clear','Clear');
    clear.type='button';
    clear.setAttribute('aria-label','Clear search');
    clear.hidden=true;
    clear.addEventListener('click',()=>{search.value='';filter();search.focus();});
    field.append(search,clear);
    filters.append(field);
    const count = make('p', 'status');
    count.setAttribute('role', 'status');
    const content = make('div', 'body');
    const choices = make('div','choices');
    choices.setAttribute('role','group');
    choices.setAttribute('aria-label','Browse by topic');
    const quick = ['cost','confirm','saved','dates'];
    const names = {weekend:'Weekend',stay:'Stay',travel:'Travel',reply:'Reply'};
    let selected = 'quick';
    function select(value) {
      selected=value;
      search.value='';
      filter();
    }
    for (const [key] of topics) {
      const choose = make('button','topic');
      choose.dataset.filter=key;
      choose.append(options.ink(key),make('span','label',names[key]));
      choose.addEventListener('click',()=>select(selected===key?'quick':key));
      choices.append(choose);
    }
    if(trigger?.closest('[data-still]'))dialog.setAttribute('data-still','');
    const bar=make('div','bar');
    const headingText=make('p','caption');
    const all=make('button','all');
    all.addEventListener('click',()=>select(selected==='all'?'quick':'all'));
    bar.append(headingText,all);
    content.append(choices,bar);
    const groups = new Map();
    for (const [value, title] of topics) {
      const group = make('section', 'group');
      group.dataset.topic = value;
      group.append(make('h3', 'category', title));
      groups.set(value, group);
      content.append(group);
    }
    const reset = make('button', 'reset', 'Show all questions');
    const noMatch = make('div', 'empty');
    noMatch.append(make('p', 'none', 'We couldn’t find that one. Try a shorter search or choose another topic'), reset);
    const footer = make('div', 'footer');
    if (typeof options.onAsk === 'function') footer.append(...question());
    else footer.append(make('p', 'footer-line', 'Something else on your mind? Message Sophie or Joe directly'));
    const results = make('section', 'group');
    results.hidden = true;
    content.prepend(results);
    content.append(noMatch, footer);
    dialog.append(header, filters, count, content);

    // The question box. A question is sent once and the reply comes by email.
    function question() {
      const line = make('p', 'footer-line', 'Something else on your mind?');
      const start = make('button', 'ask-open', 'Ask Sophie and Joe');
      const form = make('form', 'ask');
      form.hidden = true;
      form.noValidate = true;
      const label = make('label', 'ask-label', 'Your question');
      const box = make('textarea', 'ask-text');
      box.id = 'faq-ask-text';
      box.name = 'question';
      box.rows = 4;
      box.maxLength = 600;
      label.htmlFor = box.id;
      const email = options.email;
      const where = make('p', 'ask-where', email ? 'We’ll reply by email to ' + email : 'We’ll reply by email');
      const send = make('button', 'ask-send', 'Send question');
      send.type = 'submit';
      const cancel = make('button', 'ask-cancel', 'Cancel');
      const said = make('p', 'ask-said');
      said.setAttribute('role', 'status');
      const buttons = make('div', 'ask-buttons');
      buttons.append(send, cancel);
      form.append(label, box, where, buttons);
      const show = open => {
        form.hidden = !open;
        start.hidden = open;
        if (open) { said.textContent = ''; box.focus({ preventScroll: true }); form.scrollIntoView({ block: 'nearest' }); }
      };
      start.addEventListener('click', () => show(true));
      cancel.addEventListener('click', () => { show(false); start.focus({ preventScroll: true }); });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (send.disabled) return;
        if (!box.value.trim()) { said.textContent = 'Please write your question first'; box.focus(); return; }
        send.disabled = true;
        said.textContent = 'Sending';
        try {
          await options.onAsk(box.value);
          if (current !== dismiss) return;
          box.value = '';
          show(false);
          start.textContent = 'Ask another question';
          said.textContent = email ? 'Sent. We’ll reply by email to ' + email : 'Sent. We’ll reply by email';
        } catch {
          if (current !== dismiss) return;
          said.textContent = 'That didn’t send. Please try again, or message Sophie or Joe directly';
        }
        send.disabled = false;
      });
      return [line, start, form, said];
    }

    function dismiss() {
      if (current !== dismiss) return;
      current = null;
      if (dialog.open) dialog.close();
      dialog.remove();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    }

    function entry(item) {
      const row = make('details', 'row');
      row.dataset.faq = item.id;
      const title = make('summary', 'question', item.title);
      const answer = make('div', 'answer');
      const say = line => {
        const p = make('p', 'line');
        if (Array.isArray(line)) p.append(make('strong', 'date', line[0]), document.createTextNode(' ' + line[1]));
        else p.textContent = line;
        answer.append(p);
      };
      (item.packing || item.body).forEach(say);
      if (item.steps) {
        // Numbered steps sit beside their number, not under it.
        const from = answer.children.length;
        item.steps.forEach(say);
        for (const p of Array.from(answer.children).slice(from)) p.classList.add('faq-step');
      }
      (item.after || []).forEach(say);
      if (item.action && typeof options[item.action[0]] === 'function') {
        const [name, label, target] = item.action;
        const button = make('button', 'action', label);
        button.dataset.faqAction = name;
        button.addEventListener('click', () => {
          dismiss();
          options[name](target);
        });
        answer.append(button);
      }
      if (item.clip) {
        const clip = film(item.clip);
        clip.className = 'faq-clip';
        answer.append(clip);
      }
      row.append(title, answer);
      groups.get(item.topic).append(row);
      row.addEventListener('toggle', () => {
        if (!row.open || !dialog.open || row.hidden) return;
        const viewport = content.getBoundingClientRect();
        const box = row.getBoundingClientRect();
        if (box.bottom > viewport.bottom || box.top < viewport.top) {
          content.scrollTop += box.top - viewport.top - 4;
        }
      });
      return { row, id:item.id, topic: item.topic };
    }

    let data = questions(options), entries = data.map(entry);
    dismiss.refresh = () => {
      const updated = questions(options);
      if (JSON.stringify(updated) === JSON.stringify(data)) return;
      const focused = document.activeElement?.closest('[data-faq]')?.dataset.faq;
      const open = new Set(entries.filter(({row}) => row.open).map(({id}) => id));
      const top = content.scrollTop;
      for (const item of entries) item.row.remove();
      data = updated;
      entries = data.map(entry);
      filter();
      for (const item of entries) {
        if (!item.row.hidden && open.has(item.id)) item.row.open = true;
      }
      if (focused) {
        const item = entries.find(({id,row}) => id === focused && !row.hidden);
        (item?.row.querySelector('summary') || back).focus({ preventScroll:true });
      }
      content.scrollTop = top;
    };
    function filter() {
      const time=options.now();
      const {today,end,dates}=root.sjCalendar;
      if(time>=end)quick.splice(0,4,'music','reveals','saved','contact');
      else if(today(time))quick.splice(0,4,'pass','wear',options.resident?'rooms':'entrance','contact');
      else if(time>=dates.pass)quick.splice(0,4,'pass','confirm',options.resident?'rooms':'entrance','wear');
      else if(time>=dates.room)quick.splice(0,4,options.resident?'rooms':'entrance','confirm','menu','wear');
      else quick.splice(0,4,'cost','confirm','saved','dates');
      clear.hidden=!search.value;
      const found=find(data,search.value), searching=!!normalise(search.value);
      choices.hidden=searching;
      all.hidden=searching;
      for(const button of choices.children)button.setAttribute('aria-pressed',String(button.dataset.filter===selected));
      content.toggleAttribute('data-grouped',!searching && selected==='all');
      let matches = 0;
      for (const item of entries) {
        const included = searching ? found.includes(item.id) :
          selected==='quick' ? quick.includes(item.id) : (selected==='all' || selected===item.topic);
        item.row.hidden = !included;
        if (!included) item.row.open = false;
        if (included) matches++;
      }
      // While somebody searches, the best answer sits at the top. Otherwise every question is back in its own place.
      if(searching)found.forEach(id => results.append(entries.find(item => item.id===id).row));
      else for(const item of entries)if(item.row.parentElement!==groups.get(item.topic)){for(const one of entries)groups.get(one.topic).append(one.row);break;}
      results.hidden=!searching;
      for (const group of groups.values()) group.hidden = !group.querySelector('details:not([hidden])');
      noMatch.hidden = matches > 0;
      count.textContent = matches + (matches === 1 ? ' question' : ' questions');
      headingText.textContent=searching||selected==='all'?count.textContent:selected==='quick'?'At a glance':names[selected];
      all.textContent=selected==='all'?'Back to highlights':'All '+entries.length+' questions';
      content.scrollTop = 0;
    }

    search.addEventListener('input', filter);
    reset.addEventListener('click', () => {
      search.value = '';
      selected='all';
      filter();
      search.focus();
    });
    back.addEventListener('click', dismiss);
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    dialog.addEventListener('close', dismiss);
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
    });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        dismiss();
      }
    });
    filter();
    first.append(dialog);
    current = dismiss;
    dialog.showModal();
    back.focus({ preventScroll: true });
    return dismiss;
  }
  const find = search;
  root.sjFAQ = { open, close, search, refresh: () => current?.refresh(), phone, saving, film, questions };
})(window);
