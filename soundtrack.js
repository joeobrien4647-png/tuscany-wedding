// The private invitation uses day-specific requests with the established catalogue and board.
(function(root){
  'use strict';
  const first=root.sjFirst, api=first.songsCard, lib=first.songs, {days,manual}=root.sjPicks;
  const messages={
    changed:'That choice changed on another phone. Check the latest picks before trying again',
    repeat:'You’ve already picked that song. Choose a different track for this day',
    invalid:'Enter both a song title and an artist',
    full:'Give your earlier songs a day or remove one before adding another',
    closed:'Song requests closed on 1 May',
    failed:'We couldn’t save your choice. Check your connection and try again'
  };
  function build(card){
    const {ctx,el,button}=card, token=ctx.invite.token;
    const catalog=!root.sjLocalInbox;
    const view=()=>lib.songsView(ctx.household,ctx.now());
    const canEdit=()=>view().state==='open';
    const tracks=()=>view().mine;
    const picked=day=>tracks().find(s=>s.day===day);
    const prompt=()=>days.find(d=>!picked(d.id))||days[0];
    const complete=()=>days.every(d=>picked(d.id));
    let overview=complete(), closed=false, pictureURL, displayed;
    let active=prompt(), busy=false, sequence=0, timer, cutoff, hidden={}, known={}, board;
    const wires={store:first.store,apple:catalog?first.apple:{lookup:async()=>({})}};
    card.heading('The playlist');
    card.body.classList.add('mix');
    if(card.host.querySelector('.fh-inner[data-still]'))card.body.setAttribute('data-still','');
    const intro=el('p','mix-intro');
    intro.setAttribute('aria-live','polite');
    const scroll=el('div','sg-scroll mix-scroll'), tabs=el('div','mix-days');
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Choose a day');
    const panel=el('section','mix-panel'), earlier=el('section','mix-legacy'), shared=el('section','sg-part');
    const status=el('p','mix-status');
    status.setAttribute('role','status');status.tabIndex=-1;
    const drafts=new Map();
    const stop=()=>{if(!document.hidden)checkTime();};
    function release(){
      const url=pictureURL;
      pictureURL=null;
      if(url)setTimeout(()=>URL.revokeObjectURL(url),30000);
    }
    document.addEventListener('visibilitychange',stop);
    card.onClose(()=>{sequence++;clearTimeout(timer);clearTimeout(cutoff);release();document.removeEventListener('visibilitychange',stop);});
    card.beforeClose(()=>busy);
    card.body.append(intro,scroll,status);scroll.append(tabs,panel,earlier,shared);
    if(catalog)scroll.append(api.badge(el,card.w.songs.badge));
    function tell(text,isError=false){
      status.textContent=text;
      status.classList.toggle('mix-problem',isError);
      status.hidden=!text;
    }
    function checkTime(){
      clearTimeout(cutoff);
      const remaining=first.SONGS_CLOSE_MS-ctx.now();
      if(remaining<=0){
        if(!busy&&!closed){
          const editing=card.body.contains(document.activeElement);
          render();tell('');
          if(editing)focusDay();
        }
        return;
      }
      cutoff=setTimeout(checkTime,Math.min(remaining+10,2147483647));
    }
    function paintDays(){
      tabs.replaceChildren();
      days.forEach(d=>{
        const song=picked(d.id);
        const b=button('mix-day','',()=>{if(busy||active===d)return;active=d;render();tell('');focusDay();});
        b.dataset.day=d.id;b.setAttribute('aria-pressed',String(d===active));
        b.append(el('strong','',d.name),el('span','',d.label),el('small','',song?'✓ Chosen':'Add a song'));
        tabs.append(b);
      });
    }
    function focusDay(){
      scroll.scrollTop=0;
      (overview ? panel.querySelector('.mix-album-title') : tabs.querySelector('[aria-pressed=true]'))?.focus({preventScroll:true});
    }
    function controlsLocked(value){
      busy=value;
      card.body.setAttribute('aria-busy',String(value));
      scroll.inert=value;
    }
    async function save(intent){
      if(busy || !card.live())return;
      if(!canEdit()){render();tell(messages.closed);return;}
      const selected=active, previous=intent.day&&picked(intent.day);
      let moveFocus=false;
      controlsLocked(true);tell('Saving…');
      try{
        const result=await api.queueChange(()=>root.sjAccess.changeSong(token,intent));
        if(!result.ok){
          if(result.error==='changed'){
            const fresh=await first.store.load(token);
            if(fresh)ctx.household=fresh;
            if(card.live())render();
          }
          if(card.live())tell(messages[result.error]||messages.failed,true);
          return;
        }
        ctx.household=result.household;
        if(!card.live())return;
        first.home.repaint();
        if(intent.day)drafts.delete(intent.day);
        const removed=!!intent.removeLegacy || (!intent.song && !intent.assign);
        if(!removed && !intent.expected)active=days.find(d=>!picked(d.id))||selected;
        overview=complete();
        render();moveFocus=true;
        tell(removed?'Song removed':selected.name+' saved. '+tracks().filter(s=>s.day).length+' of 3 days chosen');
        if(!result.synced)tell('Saved for Sophie and Joe. Everyone’s requests will refresh when you reopen the playlist');
        if(removed && previous && canEdit()){
          const undo=button('mix-text mix-undo','Undo',()=>save({day:previous.day,song:previous}));
          undo.setAttribute('aria-label','Undo removing '+previous.title);
          status.append(undo);
        }
        refreshBoard();
      }catch{if(card.live())tell(canEdit()?messages.failed:messages.closed,true);}
      finally{
        controlsLocked(false);
        if(card.live()&&!canEdit())render();
        if(card.live()&&moveFocus)focusDay();
      }
    }
    function listen(text,track){
      const url=track?.link;
      if(!url || !/^https:\/\/(?:music|itunes)\.apple\.com\//i.test(url) || text.querySelector('a'))return;
      const link=el('a','mix-text mix-listen','Apple Music ↗');
      link.setAttribute('aria-label','Listen to '+track.title+' on Apple Music, opens a new tab');
      link.target='_blank';link.rel='noopener noreferrer';link.href=url;
      text.append(link);
    }
    function songLine(track,action,info){
      const row=el('div','mix-track'), text=el('div','mix-desc');
      text.append(el('strong','',track.title),el('span','',track.artist));
      if(info)text.append(el('small','',info));
      if(catalog && lib.APPLE_ID.test(track.id)){
        text.dataset.track=track.id;
        listen(text,known[track.id]||track);
      }
      row.append(text);if(action)row.append(action);return row;
    }
    function album(open){
      const header=el('header','mix-album');
      const record=el('div','mix-disc');
      record.setAttribute('aria-hidden','true');
      const saved=tracks();
      const entries=days.flatMap(day=>saved.filter(song=>song.day===day.id).map(song=>({day,song})));
      for(const song of saved)if(!song.day)entries.push({song});
      const empty=ctx.now()>=root.sjCalendar.end?'Our weekend in music':'Save us a dance';
      const title=el('h3','mix-album-title',[empty,'Your song','Your two songs','Your three songs'][entries.length]);
      title.tabIndex=-1;
      const copy=el('div','mix-album-copy');
      copy.append(el('p','','La Conca, May 2027'),title);
      header.append(record,copy);
      const setlist=el('ol','mix-tracklist');
      const print=[];
      panel.append(header);
      if(!entries.length)return;
      entries.forEach(({day:d,song},i)=>{
        const name=d?.name||'Earlier request';
        print.push({day:name,title:song.title,artist:song.artist});
        const item=el('li','mix-cut');
        if(d)item.dataset.day=d.id;
        const label=el('p','mix-label','0'+(i+1)+'  /  '+name+(d?': '+d.label:''));
        const edit=open?button('mix-text mix-edit','Edit',()=>{
          overview=false;active=d;render();tell('');focusDay();
        }):null;
        if(edit)edit.setAttribute('aria-label','Change '+d.name+'’s song');
        item.append(label,songLine(song,edit));
        setlist.append(item);
      });
      const help=el('p','mix-note');
      help.setAttribute('role','status');
      const backup=el('details','mix-print');
      const image=el('img');
      image.alt=entries.length===1?'A picture of the song listed above':'A picture of the songs listed above';
      backup.append(el('summary','','View the picture here'),image);
      backup.hidden=true;
      const download=button('mix-print-button','Save your songs as a picture',async()=>{
        if(download.disabled)return;
        download.disabled=true;
        download.setAttribute('aria-busy','true');
        backup.hidden=true;backup.open=false;release();
        help.textContent='Preparing your picture…';
        try{
          const picture=await root.sjPicks.print(print);
          if(!card.live()||!download.isConnected)return;
          if(!picture)throw new Error();
          pictureURL=URL.createObjectURL(picture);
          image.src=pictureURL;backup.hidden=false;
          help.textContent='Picture ready. On a phone, you can also open the picture below and press and hold to save it';
          const link=el('a');
          if('download' in link){
            link.href=pictureURL;
            link.download='Sophie and Joe - Wedding playlist.png';
            backup.append(link);link.click();link.remove();
          }else backup.open=true;
        }catch{help.textContent='Your requests are saved. We couldn’t make the picture just now';}
        finally{download.disabled=false;download.removeAttribute('aria-busy');}
      });
      panel.append(setlist,download,help,backup);
    }
    function choice(track,fromBoard=false){
      const mine=tracks().some(s=>s.id===track.id || lib.songKey(s.title,s.artist)===lib.songKey(track.title,track.artist));
      if(mine)return el('span','mix-yours','Chosen');
      if(!canEdit())return null;
      // A phone can refresh the household while a search is open. Replace only what was shown.
      const {day,expected}=displayed;
      const add=button('sg-btn mix-pick',expected?'Replace':fromBoard?'Me too':'Add',()=>save({day,expected,song:track}));
      add.setAttribute('aria-label',(expected?'Replace with ':'Add ')+track.title+' for '+active.name);
      return add;
    }
    function paintBoard(){
      const expanded=!!shared.querySelector('details[open]');
      shared.replaceChildren();shared.hidden=true;
      if(!catalog || !board)return;
      const rows=lib.boardRows(board,ctx.household.pub,tracks(),known).filter(s=>lib.APPLE_ID.test(s.id));
      if(!rows.length)return;
      const drawer=el('details','mix-board');
      drawer.open=expanded;
      drawer.append(el('summary','','Everyone’s requests ('+rows.length+')'));
      rows.forEach(s=>drawer.append(songLine(s,overview?null:choice(s,true),s.n===1?'1 request':s.n+' requests')));
      shared.append(drawer);
      shared.hidden=false;
    }
    async function refreshBoard(){
      const read=await api.readBoard(wires,ctx.household,token,ctx.now());
      if(!card.live())return;
      board=read.board;hidden=board?.hidden||{};known={...known,...read.known};paintBoard();
      panel.querySelectorAll('[data-track]').forEach(text=>listen(text,known[text.dataset.track]));
    }
    function search(draft){
      const input=el('input','sg-search'), results=el('div','sg-results');
      input.type='search';input.placeholder='Search by song or artist';input.maxLength=100;
      input.setAttribute('aria-label','Search for '+active.name);input.autocomplete='off';
      results.setAttribute('aria-live','polite');
      input.addEventListener('input',()=>{
        clearTimeout(timer);const id=++sequence;
        results.replaceChildren();draft.term=input.value;
        if(input.value.trim().length<2)return;
        timer=setTimeout(async()=>{
          results.textContent='Looking for songs…';
          const found=await first.apple.search(input.value).catch(()=>undefined);
          if(id!==sequence || !card.live())return;
          results.replaceChildren();
          const matches=lib.uniqueSongs(found).filter(s=>!hidden[s.id]);
          if(!matches.length)results.textContent=found?'No matches. You can type the details below':'Search is unavailable. Enter the song below';
          for(const track of matches){
            known[track.id]=track;results.append(songLine(track,choice(track)));
          }
        },360);
      });
      panel.append(input,results);
      if(draft.term){input.value=draft.term;input.dispatchEvent(new Event('input'));}
    }
    function editor(day,old){
      const draft=drafts.get(day.id)||{};drafts.set(day.id,draft);
      if(catalog)search(draft);
      const form=el('form','mix-form');
      function input(name,label){
        const field=el('label','mix-field',label), box=el('input');
        box.name=name;box.autocomplete='off';box.maxLength=200;box.required=true;box.value=draft[name]||'';
        box.oninput=()=>{draft[name]=box.value;};
        field.append(box);form.append(field);return box;
      }
      const title=input('title','Song title'), artist=input('artist','Artist');
      const submit=el('button','mix-save',(old?'Replace':'Save')+' '+day.name+'’s song');
      submit.type='submit';form.append(submit);
      form.onsubmit=async e=>{
        e.preventDefault();if(busy)return;
        const song=await manual(title.value,artist.value);
        if(day!==active||!card.live())return;
        if(!song){tell(messages.invalid,true);return;}
        await save({day:day.id,expected:old?.id,song});
      };
      if(catalog){
        const details=el('details','mix-type');
        details.append(el('summary','','Can’t find it? Type your own'),form);panel.append(details);
      }else panel.append(form);
    }
    function render(){
      release();sequence++;clearTimeout(timer);
      const open=canEdit();
      closed=!open;
      if(closed || !complete())overview=closed;
      const [lead,note]=closed?[messages.closed]:overview?
        ['Thank you, your three songs are in','You can change them until the end of 1 May, UK time']:
        ['Help us make the wedding playlist with a song for each day','One song a day per invitation, by the end of 1 May, UK time'];
      intro.replaceChildren(el('strong','',lead));
      if(note)intro.append(el('span','',note));
      tabs.hidden=overview;
      tabs.replaceChildren();panel.replaceChildren();earlier.replaceChildren();
      if(overview){
        earlier.hidden=true;
        album(open);paintBoard();
        return;
      }
      paintDays();
      if(complete())panel.append(button('mix-text mix-return','Back to your three songs',()=>{
        overview=true;render();tell('');focusDay();
      }));
      const day=active, old=picked(day.id);
      displayed={day:day.id,expected:old?.id};
      const head=el('div','mix-cover');
      head.dataset.day=day.id;
      head.append(el('h3','',day.name+': '+day.label),el('p','',day.prompt));
      panel.append(head);
      if(old){
        const remove=button('sg-btn mix-remove','Remove',()=>save({day:day.id,expected:old.id}));
        panel.append(songLine(old,remove,'Saved for '+day.name));
      }
      const unassigned=tracks().filter(s=>!s.day);
      if(old||tracks().length<3)editor(day,old);
      if(unassigned.length){
        earlier.append(el('h3','mix-sub','Earlier requests'));
        earlier.append(el('p','mix-note','Choose an empty day above, then give an earlier song its place'));
        unassigned.forEach(s=>{
          const actions=el('div','mix-assign');
          if(!old)actions.append(button('sg-btn mix-link-day','Use for '+day.name,()=>save({day:day.id,assign:s.id})));
          actions.append(button('mix-text mix-forget','Remove',()=>save({removeLegacy:s.id})));
          earlier.append(songLine(s,actions));
        });
      }
      earlier.hidden=!unassigned.length;paintBoard();
    }
    tell('');render();checkTime();refreshBoard();
  }
  api.build=build;
})(window);
