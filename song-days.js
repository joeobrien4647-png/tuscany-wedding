// Song requests belong to one invitation. The shared board receives IDs only.
(function(root){
  'use strict';
  const lib=root.sjFirst.songs;
  const days=[
    {id:'fri',name:'Friday',label:'Pizza & drinks',prompt:'What would you put on as the sun sets over the pool?'},
    {id:'sat',name:'Saturday',label:'Dancing',prompt:'Which song would get you straight onto the dance floor?'},
    {id:'sun',name:'Sunday',label:'By the pool',prompt:'What should we play by the pool while the BBQ gets going?'}
  ];
  const key=s=>lib.songKey(s.title,s.artist);
  async function manual(title,artist){
    const clean=s=>String(s).replace(/[\u0000-\u001f\u007f\u200b]/g,' ').replace(/\s+/g,' ').trim();
    const track={title:clean(title),artist:clean(artist)};
    if(!track.title || !track.artist || track.title.length>200 || track.artist.length>200)return null;
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key(track)));
    const id='m_'+Array.from(new Uint8Array(hash).slice(0,12),a=>a.toString(16).padStart(2,'0')).join('');
    return {id,...track};
  }
  // Applied again to the latest list on a competing phone's write.
  function revise(list,{day,expected,song,assign,removeLegacy}){
    if(removeLegacy){
      if(!list.some(s=>s.id===removeLegacy && !s.day))return {error:'changed'};
      return {list:list.filter(s=>s.id!==removeLegacy)};
    }
    if(!days.some(item=>item.id===day))return {error:'day'};
    const old=list.find(s=>s.day===day);
    if((old?.id||null)!==(expected||null))return {error:'changed'};
    const keep=list.filter(s=>s.day!==day);
    if(assign){
      const found=keep.find(s=>!s.day && s.id===assign);
      if(!found || old)return {error:'changed'};
      return {list:keep.map(s=>s===found?{...s,day}:s)};
    }
    if(!song)return {list:keep};
    const chosen=lib.cleanSong({...song,day});
    if(!chosen?.day)return {error:'invalid'};
    if(keep.some(s=>s.id===chosen.id || key(s)===key(chosen)))return {error:'repeat'};
    if(keep.length>=3)return {error:'full'};
    return {list:keep.concat(chosen)};
  }
  root.sjPicks={days,manual,revise};
})(typeof window==='undefined'?globalThis:window);
