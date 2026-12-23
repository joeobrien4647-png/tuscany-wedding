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
    return sj.shareLine(now<afterPayment?'Please send your share by {due}':'The payment date was {due}',1);
  }
  // The bank details themselves are only ever read from the database, by a household with a saved villa stay.
  function paymentNote(now,resident=true){
    return paymentDue(now)+(resident?'. Our bank details are with your saved stay':
      '. If you choose the villa, our bank details show with your saved stay');
  }
  function villaCost(now,resident,ours){
    if(ours)return 'Nothing to pay us. All three nights, food and drinks are included';
    return sj.shareLine('{share} per person covers all three nights, food and drinks.',1)+' '+paymentNote(now,resident);
  }
  function roomNote(now,ready){
    if(ready)return 'Your room details are ready to view';
    return now<dates.room?'We’re aiming to share confirmed rooms on '+label('room'):
      'We’ll show your room here once it’s confirmed';
  }
  const localDay=ms=>Math.floor((ms-dates.today)/86400000);
  const format=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',timeZone:'Europe/London'});
  const label=key=>key==='today'?'28–31 May':key==='photos'?'After the weekend':
    format.format(dates[key]-(key==='closing'?1:0));
  const today=ms=>ms>=dates.today && ms<end;
  const rows=resident=>[
    ['estate','The estate','Come and look around La Conca, from the hills to the pool'],
    ['songs','The playlist','Help us make it: one song for pizza night, one for the dance floor and one for the pool'],
    resident?['room','Your room','We’ll show your room here once it’s confirmed']:
      ['room','Getting there','Plan your journey to La Conca. We’ll confirm the entrance before you set off'],
    ['menu','Food & drinks','We’ll share the menu once it’s confirmed. Please tell us about any allergies in your reply'],
    ['film','Weekend trailer','A little taste of our four days together. Popcorn optional'],
    ['closing','Last song requests','Add or change your picks by the end of 1 May, UK time'],
    ['pass','Travel pass','Save your arrival details on your phone to use without a signal'],
    ['today','Today at La Conca','See what’s happening each day, in local Italian time'],
    ['photos','The photos','We’ll share the album here when the photographs are ready']
  ];
  const highlights=['estate','songs','room','menu','film','pass'];
  // What a reveal is, in a few words: under its sealed letter, then at the top of its own page.
  const about=(key,resident)=>({
    estate:'a first look around La Conca', songs:'a song to pick for each day',
    room:resident?'where you’ll be sleeping':'how to find us at La Conca',
    menu:'what we’ll all be eating and drinking', film:'a little taste of our four days together',
    closing:'your last chance to pick a song', pass:'your weekend details in one place', today:'what’s happening each day',
    photos:'the whole weekend in pictures'
  })[key]||'';
  const SOON='More exciting reveals coming very soon';
  const soon=after=>highlights.some(key=>dates[key]>after)?SOON:'';
  // One line for the top of a page that came out of a letter.
  function welcome(key,now,resident){
    const words=about(key,resident);
    return [words.charAt(0).toUpperCase()+words.slice(1),soon(now)].filter(Boolean).join('. ');
  }
  function action(key,now,resident,roomReady){
    if(key==='songs')return sj.songsOpen(now)?'Add your songs':'View your songs';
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
    if(key==='today')return today(now)?'Today in Tuscany':now>=end?'Thank you for joining us':label(key);
    if(key==='songs')return !sj.songsOpen(now)?'Requests closed':now<dates.songs?'Open now':'Open until 1 May';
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
  // The board's gold emblems: the ones on the home screen's seals, and these drawn to match, each in a box of 200.
  // One wears a padlock, the film's, until there is something to open.
  const drawn={
    songs:'M83.8 125.4 83.6 125.8 83.1 126 80.8 125.4 78.6 125.2 75.8 125.3 73.5 125.7 71.2 126.4 69 127.4 66.9 128.6 65.1 130.1 63.5 131.7 62.2 133.4 61.3 135.2 60.6 137.4 60.5 139.3 60.7 141 61.5 142.9 62.5 144.4 63.6 145.4 64.9 146.2 66.3 146.9 67.9 147.4 70 147.7 71.8 147.8 75.5 147.4 77.8 146.7 79.6 146 82.9 144.1 84.4 142.9 85.9 141.3 87 139.9 87.9 138.5 88.7 136.3 89 134.2 89.5 133.4 89.5 89.7 89.7 89.2 133.2 79 133.6 79.1 133.8 79.6 133.7 114.1 133.4 114.4 133.1 114.5 131.2 114 129.5 113.7 127.2 113.7 125.4 113.9 123.1 114.3 121.2 114.9 117.8 116.6 114.8 118.9 113.5 120.2 112.3 121.9 111.5 123.4 110.9 124.9 110.6 126.3 110.5 128.1 110.8 129.9 111.4 131.2 112.4 132.6 113.6 133.9 114.9 134.7 116.7 135.6 118.8 136.1 120.9 136.3 122.8 136.3 125.1 136 127.4 135.4 129.6 134.5 131.7 133.4 133.7 132 135.4 130.5 136.5 129.1 137.5 127.7 138.2 126.2 138.8 124.4 139 122.8 139.5 121.9 139.5 52.9 139.3 52.3 138.7 52.2 84.3 65 83.9 65.3 83.8 65.7ZM90.3 80.8 89.8 80.7 89.5 80.2 89.5 75.7 89.6 75.4 89.9 75.2 133 65 133.4 65.1 133.7 65.5 133.8 70.1 133.6 70.5 133.3 70.7Z',
    closing:'M67.8 50.4 67 50.6 66 51 65.1 51.7 64.4 52.5 64.1 53.3 63.9 54.4 64 57.4 64.4 58.4 65.1 59.3 65.7 59.8 66.7 60.3 67.8 60.5 72.3 60.5 72.2 66.7 72.5 71.1 73.3 74.7 73.9 76.4 74.8 78.2 76 79.9 78.7 82.5 89.1 90.7 92.2 93.5 93.8 95.4 95.1 97.2 95.7 99.1 95.8 100 95.7 100.9 95.1 102.8 93.8 104.6 92.2 106.5 89.1 109.3 78.7 117.5 76 120.1 74.8 121.8 73.9 123.6 73.3 125.3 72.5 128.9 72.2 133.3 72.3 139.5 67.3 139.6 66 140 65.1 140.7 64.3 141.8 63.9 143.4 63.9 145.9 64.1 146.7 64.6 147.7 65.3 148.5 66.2 149.1 67 149.4 68.1 149.6 131.9 149.6 133.3 149.3 134.3 148.9 135.4 147.7 136 146.4 136.1 143.7 135.9 142.3 135.4 141.3 134.9 140.7 134 140 133.3 139.7 132.2 139.5 127.7 139.5 127.8 133.3 127.5 128.9 126.7 125.3 126.1 123.6 125.2 121.8 124 120.1 121.3 117.5 110.9 109.3 107.8 106.5 106.2 104.6 104.9 102.8 104.3 100.9 104.2 100 104.3 99.1 104.9 97.2 106.2 95.4 107.8 93.5 110.9 90.7 121.3 82.5 124 79.9 125.2 78.2 126.1 76.4 126.7 74.7 127.5 71.1 127.8 66.7 127.7 60.5 132.7 60.4 134 60 134.9 59.3 135.7 58.2 136.1 56.6 136.1 54.1 135.9 53.3 135.4 52.3 134.9 51.7 134 51 133 50.6 131.9 50.4ZM123.2 65.2 123.1 68.9 122.7 71.9 121.8 74.6 120.9 76.3 119.1 78.3 117.3 79.8 109.1 86.2 105.7 89.2 103.4 91.5 101.3 94.4 101.1 92.7 100.8 92.3 100.2 92 101.9 89.8 104.1 87.7 106.5 85.5 116.9 77.3 114.4 77.4 112.4 77.6 109.8 78.3 103.7 80.2 101.9 80.5 100 80.7 98.1 80.5 96.3 80.2 90.2 78.3 87.6 77.6 85.6 77.4 83.1 77.3 93.5 85.5 95.9 87.7 98.1 89.8 99.8 92 99.2 92.3 98.9 92.7 98.7 94.4 96.6 91.5 94.3 89.2 90.9 86.2 82.7 79.8 79.6 76.9 78.8 75.8 77.9 74 77.3 71.9 77 69.7 76.9 64.3 123.1 64.3ZM101.5 106 103.4 108.5 105.7 110.8 109.1 113.8 117.3 120.2 119.1 121.7 120.9 123.7 122.1 126 122.8 128.8 123.1 131.8 123.1 135.7 76.9 135.7 76.9 131.8 77.2 128.8 77.9 126 79.1 123.7 80.9 121.7 82.7 120.2 90.9 113.8 94.3 110.8 96.6 108.5 98.7 105.6 98.7 116.1 97.2 116.5 95.1 117.6 92.3 119.5 85.3 124.8 83.2 126 79.7 127.5 79.2 130.5 79 133.5 121 133.5 120.8 130.5 120.3 127.5 116.8 126 114.7 124.8 107.7 119.5 104.9 117.6 102.8 116.5 101.3 116.1 101.3 105.6Z',
    pass:'M119.9 64.9 119.9 66.2 119.8 67.2 119.4 68.5 118.8 69.6 117.9 70.5 116.9 71.3 116 71.8 114.8 72.2 113.3 72.4 112 72.2 110.8 71.8 109.7 71.2 108.7 70.3 107.9 69.3 107.3 68.2 107 67 52.6 76.6 51.6 76.8 50.2 77.4 49.3 78 48.2 79 47.2 80.2 46.4 82.1 46.1 83.6 46.2 85.6 54.4 131.9 54.8 133.4 55.2 134.3 56.1 135.6 56.8 136.3 58.5 137.5 59.9 138.1 61.4 138.3 62.9 138.3 117.9 128.7 117.8 127.4 117.9 126.1 118.3 124.9 118.9 123.8 119.8 122.8 120.8 122 121.9 121.4 123.2 121.1 124.4 121 125.7 121.2 126.9 121.5 128 122.2 129 123 129.8 124 130.4 125.2 130.7 126.4 147.9 123.3 149.8 122.6 151.1 121.7 151.8 121 153 119.3 153.6 117.9 153.9 116.4 153.8 114.9 145.6 68.1 145.2 66.6 144.8 65.7 143.6 64 142 62.8 140.1 61.9 138.1 61.6 136.5 61.8 119.8 64.7ZM117.5 79.2 117.5 79.9 117.3 80.5 116.8 81 116.2 81.2 115.5 81.3 114.9 81 114.4 80.5 114.1 79.9 114.1 79.2 114.4 78.6 114.8 78.1 115.5 77.8 116.1 77.8 116.8 78.1 117.3 78.6ZM118.7 86 118.7 86.7 118.5 87.3 118 87.8 117.4 88.1 116.7 88.1 116.1 87.9 115.6 87.4 115.3 86.8 115.3 86.1 115.6 85.4 116.1 85 116.7 84.7 117.4 84.7 118 84.9 118.5 85.4ZM119.9 92.8 120 93.5 119.7 94.2 119.3 94.7 118.7 94.9 118 95 117.3 94.7 116.8 94.3 116.6 93.7 116.5 93 116.8 92.3 117.2 91.8 117.8 91.6 118.5 91.5 119.1 91.8 119.6 92.2ZM121.1 99.7 121.2 100.4 120.9 101 120.5 101.5 119.9 101.8 119.2 101.8 118.6 101.6 118.1 101.1 117.8 100.5 117.7 99.8 118 99.2 118.4 98.7 119 98.4 119.7 98.4 120.4 98.6 120.9 99.1ZM126.1 81.3 137.8 79.2 138.8 79.5 139.5 80 139.9 80.8 140.1 81.9 139.7 83.1 139.2 83.6 138.5 83.9 126.7 86 125.9 85.8 125.2 85.3 124.7 84.6 124.5 83.6 124.5 82.9 124.9 82.1 125.5 81.5ZM128.1 92.4 139.8 90.4 140.8 90.6 141.4 91.1 141.8 91.9 142 93 141.9 93.7 141.5 94.3 140.5 95 128.7 97.1 127.8 96.9 127.1 96.4 126.7 95.7 126.5 94.7 126.5 94 126.8 93.3 127.3 92.8ZM122.4 106.6 122.4 107.3 122.1 107.9 121.6 108.4 121 108.7 120.3 108.7 119.7 108.4 119.2 107.9 119 107.3 119 106.6 119.2 106 119.7 105.5 120.3 105.3 121 105.2 121.6 105.5 122.1 106ZM130.1 103.5 135.5 102.6 136.3 102.7 137.2 103.1 137.7 103.8 138 104.9 137.9 105.8 137.4 106.6 136.5 107.2 131 108.2 130.1 108.2 129.3 107.8 128.8 107.2 128.6 106.6 128.4 105.6 128.5 104.9 128.9 104.3 129.4 103.8ZM123.6 113.4 123.6 114.1 123.4 114.7 122.9 115.2 122.3 115.5 121.6 115.5 121 115.3 120.5 114.8 120.2 114.2 120.2 113.5 120.4 112.9 120.8 112.4 121.5 112.1 122.1 112.1 122.8 112.3 123.3 112.8ZM58.6 111.7 58.2 111.2 58.3 110.5 61.5 107.8 68.8 109.5 69.4 109.5 75.4 104.2 75.6 103.8 75.6 103.3 75.3 102.8 60.5 93.2 60.3 92.6 60.5 92.1 64.7 88.3 65.4 88.3 86 94.3 86.6 94.1 93.8 87.6 94.7 87 96 86.7 97.3 86.8 98.5 87.4 99.4 88.5 99.8 89.6 99.9 90.5 99.7 91.5 99.2 92.5 91.6 99.5 91.3 100 95.1 121.4 94.8 122.1 90.7 125.7 90.1 125.8 89.6 125.4 81.7 109.9 81.3 109.5 80.8 109.5 80.4 109.6 74.4 115 74.3 115.6 75.3 123 75.1 123.5 72.4 125.8 72 126.1 71.5 126 71.1 125.6 68.7 120.4 68.2 120.2 67 120.3 66 120.1 65 119.5 64.2 118.8 63.8 118.1 63.5 117.1 63.5 116.2 63.7 115.1 63.4 114.5Z',
    today:'M99.5 57.8 99 57.2 98.4 56.8 97.6 56.6 96.9 56.6 96.1 56.9 95.5 57.3 95.1 57.8 94.7 58.6 93.4 70.6 93.6 71.5 94 72.2 94.7 72.8 95.5 73.1 96.5 73.2 97.5 72.8 98.2 72.1 98.7 71.2 99.9 59.3 99.9 58.6ZM77.2 60.1 75.9 59.9 75.2 60.1 74.5 60.5 73.9 61.1 73.6 61.8 73.5 62.4 73.6 63.3 78.5 74.4 79.1 75 79.8 75.5 80.7 75.6 81.5 75.5 82.5 75 83.1 74.3 83.4 73.3 83.3 72.2 78.5 61.3 78 60.6ZM119.9 66.6 119.7 66 119.3 65.2 118.8 64.7 118.1 64.3 116.7 64.3 115.9 64.6 115.4 65 108.2 74.9 107.9 75.7 107.9 76.5 108.2 77.3 108.7 78 109.6 78.6 110.6 78.8 111.6 78.5 112.5 77.9 119.5 68.3 119.8 67.5ZM59.4 73.4 58.6 73.5 58 73.9 57.5 74.3 57 75.1 56.9 75.7 56.9 76.6 57.2 77.2 57.7 77.9 67.5 85.1 68.3 85.3 69.2 85.3 70 85.1 70.7 84.6 71.2 83.7 71.4 82.7 71.2 81.7 70.6 80.8 60.9 73.8 60.3 73.5ZM132.1 70.3 128.8 81.3 127.2 88.1 126.1 94.9 125.8 100.2 126.2 104.5 126.5 106.2 127.1 107.9 128.8 111.3 132.6 117 136.3 111.3 138 107.9 138.6 106.2 138.9 104.5 139.2 102.1 139.3 99.6 138.8 93.5 137.8 87.2 136 80.3 132.6 68.6ZM113.5 92.6 112 89.3 110.8 87.5 109.5 85.8 108 84.3 106.4 82.9 103.3 80.9 100 79.5 98 78.9 95.8 78.5 92.2 78.3 90.1 78.5 88 78.9 85.9 79.5 83.9 80.3 80.7 82 79 83.3 77.4 84.8 75.1 87.5 73.2 90.6 72.4 92.6 71.7 94.6 71.1 98.2 71 102.2 75.6 101.6 80.3 101.3 85.2 101.4 89.2 101.8 91.5 102.3 94.6 103.2 107 107.9 110.2 108.6 113.2 108.9 114.4 105.3 114.8 103.2 114.9 101 114.9 98.9 114.7 96.7 114.2 94.6ZM50.3 93.8 49.4 94.9 49.2 95.7 49.2 96.4 49.4 97.1 49.9 97.8 50.4 98.2 51.2 98.6 63.3 99.8 64.1 99.7 64.9 99.3 65.4 98.6 65.8 97.8 65.8 96.8 65.5 95.8 64.8 95.1 63.8 94.6 51.9 93.4 51.1 93.5ZM145 104.6 142.3 105.8 141.8 107.9 141 109.9 139.7 112.4 138.3 114.7 135.2 119.4 134.1 120.2 132.7 120.6 132 120.5 131 120.2 129.9 119.4 126.5 114.2 125 111.7 120.4 112.4 116.9 112.8 113.3 112.8 109.6 112.5 106.8 111.9 104 111 92.4 106.7 89.5 105.9 86.8 105.5 83.1 105.3 78.6 105.3 74.2 105.7 69.9 106.5 65.7 107.6 61.3 109.5 56.9 111.8 48.1 117 48.1 126 58 121.7 64.8 119.4 69.6 118.4 72.9 118.1 76.3 118 80.9 118.2 85.5 118.6 98.4 120.4 103.3 121.5 115.1 125.1 119.4 126 123.4 126.3 125.4 126.2 127.5 125.9 131 124.9 134.7 123.6 139.7 121.6 149.1 117.4 150.9 116.7 151.9 116.6 151.9 101.2ZM144.9 123.7 137.5 126.8 132.2 128.7 127 130 124.6 130.2 122.3 130.3 118.8 129.9 115.3 129.2 102.2 125.4 96.5 124.1 87.4 122.8 80.7 122.2 75.3 122 70.1 122.3 65.9 123.2 61.6 124.5 57.4 126.2 48.1 130.2 48.1 137.3 48.8 139.5 49.5 140.7 50.5 141.7 52.4 142.9 54.7 143.4 145.8 143.4 148 142.7 149.5 141.7 151 139.9 151.7 138.2 151.9 136.4 151.9 120.6Z',
    arrival:'M98.2 52.1 95.6 52.4 92.9 53 90.4 53.8 87.9 54.9 85.6 56.2 83.4 57.7 81.4 59.4 79.5 61.3 77.8 63.4 76.4 65.7 75.2 68.1 74.2 70.6 73.4 73.1 73 75.8 72.7 80.2 73 82.9 73.6 86.4 74.5 88.9 75.9 92.2 98.1 131.5 98.9 132.3 100.1 132.6 101.2 132.2 101.9 131.5 124.5 91.4 125.5 88.9 126.6 85.5 127.1 82 127.3 78.4 127 75.8 126.6 73.1 125.8 70.6 124.8 68.1 123.6 65.7 122.2 63.4 120.5 61.3 118.6 59.4 116.6 57.7 114.4 56.2 112.1 54.9 108.8 53.5 106.2 52.8 103.6 52.3 100.9 52.1ZM111.4 80.1 111.1 82.3 110.3 84.4 109.1 86.3 107.5 87.9 105.7 89.2 103.7 90.2 101.5 90.7 99.3 90.7 97 90.4 94.9 89.6 93 88.4 91.4 86.9 90.1 85 89.2 83 88.7 80.8 88.6 78.6 88.9 76.4 89.7 74.3 90.9 72.4 92.5 70.7 94.3 69.4 96.3 68.5 98.5 68 100.7 67.9 103 68.3 105.1 69.1 107 70.2 108.6 71.8 109.9 73.6 110.8 75.6 111.3 77.8ZM143.8 131.5 142.9 129.6 141.2 127.7 138.1 125.5 134.9 123.9 131.1 122.4 125.6 120.8 120.7 119.8 115 118.9 112 124.3 117.6 125 123.2 126.1 127.2 127.1 131 128.6 133.7 130.3 134.9 131.8 135.1 132.4 135.2 133.3 134.9 134.2 134.3 135.1 132.5 136.5 129.9 137.9 125.7 139.3 121.4 140.3 116.6 141.1 111.3 141.7 105.7 142.1 100 142.2 94.3 142.1 88.7 141.7 83.4 141.1 78.6 140.3 74.3 139.3 70.1 137.9 67.5 136.5 65.7 135.1 65.1 134.2 64.8 133.3 64.9 132.4 65.1 131.8 66.3 130.3 69 128.6 72.1 127.4 76.8 126.1 82.4 125 88 124.3 85 118.9 79.3 119.8 73.2 121.1 68.9 122.4 64.2 124.3 60.5 126.4 57.9 128.7 56.6 130.6 56.1 132 56 133 56.2 134.5 56.8 135.9 57.9 137.3 59.3 138.7 61.9 140.5 64.2 141.7 66.9 142.9 69.9 143.9 73.2 144.9 78 146 85.9 147.2 94.3 147.8 102.9 147.9 112.8 147.3 120.7 146.2 127.9 144.6 134 142.5 136.6 141.3 138.8 140.1 140.7 138.7 142.1 137.3 143.2 135.9 143.8 134.5 144 133Z'
  };
  const padlock='<g class="srj-lock" transform="translate(75 71) scale(2.08)"><path d="M8 11.6V8.2a4 4 0 0 1 8 0v3.4M4.6 13.3a2.4 2.4 0 0 1 2.4-2.4h10a2.4 2.4 0 0 1 2.4 2.4v5.5a2.4 2.4 0 0 1-2.4 2.4H7a2.4 2.4 0 0 1-2.4-2.4Z" fill="none" stroke="#0f2433" stroke-opacity=".8" stroke-width="4.6" stroke-linejoin="round"/>'+
    '<path d="M8 11.6V8.2a4 4 0 0 1 8 0v3.4" fill="none" stroke="#f3da9c" stroke-width="2.2" stroke-linecap="round"/><rect x="4.6" y="10.9" width="14.8" height="10.3" rx="2.4" fill="GOLD"/>'+
    '<circle cx="12" cy="15.2" r="1.6" fill="#231a0c"/><path d="M12 15.6v2.6" stroke="#231a0c" stroke-width="1.5" stroke-linecap="round"/></g>';
  function emblem(key,locked){
    const seal=sj.EMBLEMS?.[key], gold='url(#srj-gold-'+key+')';
    return '<svg viewBox="38 38 124 124" focusable="false"><defs><linearGradient id="srj-gold-'+key+'" x1="0" y1="0" x2="1" y2="1">'+
      '<stop offset="0" stop-color="#fff0c9"/><stop offset=".5" stop-color="#e6c178"/><stop offset="1" stop-color="#b98a42"/></linearGradient></defs>'+
      '<path class="srj-emblem" fill="'+gold+'" fill-rule="evenodd"'+(drawn[key]?' d="'+drawn[key]+'"':seal?' transform="'+seal.at+'" d="'+seal.d+'"':'')+'/>'+
      (locked?padlock.replace('GOLD',gold):'')+'</svg>';
  }
  // The villa's name is never split over two lines.
  const oneLine=text=>text.replace(/La Conca/g,'La\u00a0Conca');
  function arrange(list,{time,resident,next,expanded,answered}){
    const names=['Coming next',answered?'Open now':'After your reply','Still to come','Earlier dates'];
    const focus=next || (today(time)?'today':'photos');
    if(focus==='today' && today(time))names[0]='At La Conca';
    if(focus==='songs'||focus==='closing')names[0]=focus==='songs'?'In the spotlight':'Last call';
    if(focus==='photos')names[0]='After the weekend';
    const groups=names.map(()=>[]);
    for(const row of Array.from(list.children)){
      const key=row.dataset.reveal;
      if(key==='menu'&&!sj.repliesOpen(time)){
        row.querySelector('.srj-copy').textContent='We’ll share the menu once it’s confirmed. Please message us directly about changes to allergies or food needs';
      }
      const open=row.querySelector('.srj-open,.srj-room');
      const done=(key==='closing' && time>=dates.closing)||(key==='today' && time>=end);
      const available=open || (!answered && action(key,time,resident,false));
      const group=key===focus?0:available?1:done?3:2;
      groups[group].push(row);
      row.dataset.section=['next','open','later','earlier'][group];
      const stamp=row.querySelector('.srj-stamp');
      const body=row.querySelector('.srj-body');
      const when=body.querySelector('.srj-kicker');
      if(!answered && key==='songs' && sj.songsOpen(time))when.textContent='Add songs after your reply';
      if(open && group===1 && key==='songs'){
        body.querySelector('.srj-copy').textContent=sj.songsOpen(time)?'One song for each of the three days':'You can still see the songs you picked';
      }
      for(const part of ['.srj-title','.srj-copy']){
        const says=body.querySelector(part);
        if(says)says.textContent=oneLine(says.textContent);
      }
      // A deadline is not something to unlock, and the next reveal is the one that is lit.
      stamp.innerHTML=emblem(key==='room'&&!resident?'arrival':key,!open && key!=='closing' && (group===1||group===2));
      when.hidden=when.textContent===names[group];
      if(group<2)row.dataset.wide='';
      if(!open && group!==0){
        const fold=document.createElement('details');
        const tab=document.createElement('summary');
        const copy=body.querySelector('.srj-copy');
        const brief=document.createElement('p');
        const words=about(key,resident);
        fold.open=expanded.has(key);
        brief.className='srj-about';
        brief.textContent=oneLine(words.charAt(0).toUpperCase()+words.slice(1));
        if(group<3)body.append(brief);
        const planned='Planned for ', day=when.textContent;
        if(day.startsWith(planned)){
          const lead=document.createElement('span');
          lead.className='srj-planned';
          lead.textContent=planned;
          when.replaceChildren(lead,day.slice(planned.length));
        }
        tab.append(stamp,body);
        fold.append(tab,copy);
        row.append(fold);
      }
    }
    const fragment=document.createDocumentFragment();
    groups.forEach((group,i)=>{
      if(!group.length)return;
      const label=document.createElement('li');
      label.className='srj-group';
      label.setAttribute('role','presentation');
      label.textContent=names[i];
      if(i>1 && group.length%2)group[group.length-1].dataset.wide='';
      fragment.append(label,...group);
    });
    list.replaceChildren(fragment);
    if(answered)root.sjCalendar.offerDates?.(list,time,resident);
  }

  sj.words.home.countdown='days to our wedding';
  sj.words.home.countdownOne='day to our wedding';
  sj.words.home.today='Our wedding day';
  sj.words.home.step.songs='Add your three songs';
  sj.words.dock.labels[sj.words.dock.labels.indexOf('Songs')]='Playlist';
  root.sjCalendar={dates,rows,highlights,end,weddingMs,afterPayment,paymentDue,paymentNote,villaCost,roomNote,localDay,label,action,status,feature,waiting,today,nextChange,arrange,about,soon,welcome};
})(window);
