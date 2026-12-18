// The fragment goes to the browser, not to the web server. It is never a household read grant.
const rawURL=new URL(location.href);
const params=rawURL.searchParams;
const valid=/^([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9_-]{43})$/;
const temporary='sj-joining-';
const attempt=params.get('attempt')||'';
const supplied=rawURL.hash.startsWith('#invite=');
const recalled=!supplied && !attempt && history.state?.pending;
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
function recover(id){
  try{
    const item=JSON.parse(sessionStorage.getItem(temporary+id));
    return item?.until>Date.now()?item.invite:'';
  }catch{return '';}
}
let value=supplied?rawURL.hash.slice(8):recalled?recover(recalled):'';
const match=valid.exec(value);
const slot=match ? (recalled||nonce()) : null;
if(match){
  try{
    sessionStorage.setItem(temporary+slot,JSON.stringify({invite:value,until:Date.now()+3600000}));
  }catch{}
}
history.replaceState(slot?{pending:slot}:null,'',rawURL.pathname);

async function digest(text){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
const tag=match?await digest(value):'';
// The household's names, sealed under this link by seal_names.py. Only the
// link's own proof opens them; anything else greets "friends".
const utf8=text=>new TextEncoder().encode(text);
const named=text=>typeof text==='string' && !!text.trim() && text===text.trim();
async function openNames(link){
  const ref=await digest('sj-names-id\ninvite='+link);
  const response=await fetch('/names/'+ref[0]+'.json',{cache:'no-store'});
  const box=response.ok?(await response.json())[ref]:null;
  if(typeof box!=='string')return null;
  const bytes=Uint8Array.from(atob(box),c=>c.charCodeAt(0));
  const raw=await crypto.subtle.digest('SHA-256',utf8('sj-names-key\ninvite='+link));
  const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:utf8(ref)},key,bytes.slice(12));
  const found=JSON.parse(new TextDecoder().decode(plain));
  const fits=named(found?.display) && found.display.length<=80 && Array.isArray(found.people) &&
    found.people.length<=12 && found.people.every(p=>named(p) && p.length<=40);
  return fits?Object.freeze({display:found.display,people:Object.freeze([...found.people])}):null;
}
let sealed=null;
const sealing=(match?openNames(value).catch(()=>null):Promise.resolve(null)).then(found=>sealed=found);
const invalid=(supplied||!!recalled) && !match;
const seenKey=tag?'sj-invite-seen-'+tag:'sj-invitation-played';
const emailPrefix='sj-request-';
function clearOldRequests(){
  try{
    const expired=Object.keys(localStorage).filter(k=>k.startsWith(emailPrefix) &&
      !(JSON.parse(localStorage.getItem(k))?.until>Date.now()));
    expired.forEach(key=>localStorage.removeItem(key));
  }catch{}
}
clearOldRequests();
export const personal={
  original:rawURL.href,
  invalid,
  seenKey,
  get key(){return value && match?.[1];},
  get proof(){return value && match?.[2];},
  get names(){return value?sealed:null;},
  sealing,
  cue(callback){
    if(callback||params.has('signin')||invalid)return 'reply';
    if(params.has('film'))return 'first';
    return 'visit';
  },
  begin(){
    const id=nonce();
    const callback=new URL(rawURL.pathname,rawURL.origin);
    callback.searchParams.set('attempt',id);
    if(value && match)callback.hash='invite='+value;
    return {id,url:callback.href};
  },
  remember(id,email){
    try{
      localStorage.setItem(emailPrefix+id,JSON.stringify({email,tag,until:Date.now()+3600000}));
    }catch{}
  },
  email(){
    if(!/^[0-9a-f]{32}$/.test(attempt))return '';
    try{
      const item=JSON.parse(localStorage.getItem(emailPrefix+attempt));
      localStorage.removeItem(emailPrefix+attempt);
      if(item?.until>Date.now() && item.tag===tag)return item.email;
    }catch{}
    return '';
  },
  // A verified tab tells only its originating request. Never share an email,
  // invitation, action code or grant with the other window.
  onOpened(ids,fn){
    function opened(event){
      if(event.newValue!=='yes' || !ids.some(id=>event.key==='sj-opened-'+id))return;
      cancel();
      fn();
    }
    function cancel(){window.removeEventListener('storage',opened);}
    window.addEventListener('storage',opened);
    return cancel;
  },
  opened(){
    if(!/^[0-9a-f]{32}$/.test(attempt))return;
    try{
      const key='sj-opened-'+attempt;
      localStorage.setItem(key,'yes');
      localStorage.removeItem(key);
    }catch{}
  },
  clear(){
    value='';
    try{
      if(slot)sessionStorage.removeItem(temporary+slot);
      localStorage.setItem('sj-invitation-played','yes');
    }catch{}
    history.replaceState(null,'',rawURL.pathname);
  }
};
