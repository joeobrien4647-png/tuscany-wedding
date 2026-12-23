// The fragment goes to the browser, not to the web server. It is never a household read grant.
const rawURL=new URL(location.href);
const params=rawURL.searchParams;
const valid=/^([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9_-]{43})$/;
// A short link carries a code in place of the long invitation: #k7Qm-Xp2R-9hTw-Lc4d
const brief=/^#((?:[A-Za-z0-9]{4}-?){3}[A-Za-z0-9]{4})$/;
const temporary='sj-joining-';
const attempt=params.get('attempt')||'';
const supplied=rawURL.hash.startsWith('#invite=');
const typed=brief.exec(rawURL.hash)?.[1];
// Until somebody signs in the tab keeps the code. A page stopped by a weak signal, or one a phone put to sleep
// for longer than the invitation itself is kept, opens the same invitation again.
// The address an iPhone's home-screen icon keeps says that it is one, so the button to save the site stays away (save.js).
// The same address in a tab that still has the guide open is not somebody arriving from the icon.
if(params.has('saved') && !history.state?.sjLent){
  try{localStorage.setItem('sj-saved-to-phone','yes');}catch{}
}
const held=supplied||typed||attempt?null:history.state;
const recalled=held?.pending;
// A sign-in email carries the household's link, and a mistyped address can send it to anybody. In a browser that did not ask
// for the email that link opens nothing by itself (accounts.js), and a reload remembers so: only confirming an email does.
// A new email asked for from such a page is no better, so its request says so (remember).
const emailPrefix='sj-request-';
const askedHere=()=>{
  try{
    const item=JSON.parse(localStorage.getItem(emailPrefix+attempt));
    return !!item && !item.unasked;
  }catch{return false;}
};
const unasked=attempt?!askedHere():!!held?.unasked;
const short=(typed||held?.short||'').replaceAll('-','');
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
const utf8=text=>new TextEncoder().encode(text);
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
export const digest=async text=>hex(await crypto.subtle.digest('SHA-256',utf8(text)));
function recover(id){
  try{
    const item=JSON.parse(sessionStorage.getItem(temporary+id));
    return item?.until>Date.now()?item.invite:'';
  }catch{return '';}
}
// seal_links.py sealed each long invitation under its short code, stretched the same way.
async function openShort(short){
  const base=await crypto.subtle.importKey('raw',utf8(short),'PBKDF2',false,['deriveBits']);
  const seed=hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:utf8('sj-short-link-v1'),iterations:150000},base,256));
  const ref=await digest('sj-link-id\n'+seed);
  const response=await fetch('/links/'+ref[0]+'.json',{cache:'no-store'});
  if(!response.ok)throw new Error('Not reached');
  const box=(await response.json())[ref];
  if(typeof box!=='string')return '';
  const bytes=Uint8Array.from(atob(box),c=>c.charCodeAt(0));
  const key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',utf8('sj-link-key\n'+seed)),'AES-GCM',false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:utf8(ref)},key,bytes.slice(12));
  return new TextDecoder().decode(plain).trim();
}
let value=supplied?rawURL.hash.slice(8):recalled?recover(recalled):'';
const code=value?'':short;
let missed=false;  // the signal dropped, which says nothing about the link
if(code){
  history.replaceState({short:code},'',rawURL.pathname);  // the code leaves the address bar before anything waits
  value=await openShort(code).catch(()=>{missed=true;return '';});
}
const match=valid.exec(value);
const slot=match ? (recalled||nonce()) : null;
if(match){
  try{
    sessionStorage.setItem(temporary+slot,JSON.stringify({invite:value,until:Date.now()+3600000}));
  }catch{}
}
history.replaceState(slot?{pending:slot,...(short&&{short}),...(unasked&&{unasked})}:missed?{short}:null,'',rawURL.pathname);

const tag=match?await digest(value):'';
// The household's names, sealed under this link by seal_names.py. Only the
// link's own proof opens them; anything else greets "friends".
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
  return fits?Object.freeze({display:written(found.display,found.people),people:Object.freeze([...found.people])}):null;
}
// The invitations hold first names in capitals, for an envelope. In handwriting they are written the usual way, each
// as that person spells it: "WREN AND ROBIN" is "Wren & Robin".
export function written(display,people){
  if(display!==display.toUpperCase())return display;
  const own=new Map(people.flatMap(person=>person.split(/\s+/)).map(name=>[name.toUpperCase(),name]));
  const usual=name=>name.toLowerCase().replace(/(^|[-'\u2019])(\p{L})/gu,(_,before,letter)=>before+letter.toUpperCase());
  return display.replace(/\s+AND\s+/g,' & ').replace(/[^\s&,]+/g,name=>own.get(name)||usual(name));
}
let sealed=null;
const sealing=(match?openNames(value).catch(()=>null):Promise.resolve(null)).then(found=>sealed=found);
// Only a link or code that came in the address can be broken. What this tab kept and has since run out is no invitation at all.
const invalid=(supplied||(!!code&&!recalled)) && !match && !missed;
const seenKey=tag?'sj-invite-seen-'+tag:'sj-invitation-played';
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
  // Asked for the email card by name, so the link must not open the invitation by itself.
  byEmail:params.has('signin'),
  unasked,
  invalid,
  missed,
  carries:hash=>brief.test(hash)||hash.startsWith('#invite='),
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
      localStorage.setItem(emailPrefix+id,JSON.stringify({email,tag,until:Date.now()+3600000,...(unasked&&{unasked})}));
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
