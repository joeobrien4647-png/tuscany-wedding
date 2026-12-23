// Let people watch or skip while the sign-in service loads. No account is claimed by the film.
import {personal} from './personal-link.js';
import {cinema} from './cinema.js';

const root=document.getElementById('first');
const status=document.getElementById('opening-status');
const retry=document.getElementById('opening-retry');
const seen=()=>{try{return localStorage.getItem(personal.seenKey)==='yes';}catch{return false;}};
const request=new URL(personal.original).searchParams;
const cue=personal.cue(request.has('oobCode')||request.has('attempt'));
// Before sign-in the film plays as far as the household's names and the sign-in
// card rises over it. The whole film is for signed-in guests (guest.js).
const tease=cue==='first'||(cue==='visit'&&!seen());
const timeout=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// Takes over from the page's own reload, which covers these files failing to arrive.
retry.onclick=event=>{
  event.preventDefault();
  // The address bar has already been cleared. Retry a failed module load
  // with the same unconsumed action, held in this tab's memory only.
  if(request.has('oobCode'))location.replace(personal.original);
  else location.reload();
};
// The right link pasted over an open page changes only what follows the #, and no browser reloads for that.
window.addEventListener('hashchange',()=>{if(personal.carries(location.hash))location.reload();});
window.sjCinema=cinema;
// For some minutes after a new version goes out, a phone may still hold a file or two from the last one, and the two do
// not fit together. That is a fault in the code, not the connection: fetch every file afresh, once, and start again.
window.sjFreshen=async error=>{
  const mixed=['SyntaxError','TypeError','ReferenceError'].includes(error?.name) && !/failed to fetch|load failed|error loading|importing a module script failed/i.test(error.message);
  try{
    if(!mixed || Date.now()-Number(sessionStorage.getItem('sj-freshened'))<600000)return false;
    sessionStorage.setItem('sj-freshened',String(Date.now()));
    const ours=performance.getEntriesByType('resource').map(entry=>entry.name.split('?')[0])
      .filter(name=>name.startsWith(location.origin+'/') && /\.(js|css)$/.test(name));
    const all=Promise.all([...new Set(ours)].map(name=>fetch(name,{cache:'reload'}).then(answer=>answer.ok)));
    return (await Promise.race([all,timeout(8000).then(()=>[false])])).every(Boolean);
  }catch{return false;}
};
let attempts=0,codeReady,styleReady;
function guideStyles(){
  if(!styleReady){
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href='/guest-guide.css';
    styleReady=new Promise((resolve,reject)=>{
      link.onload=resolve;
      link.onerror=()=>{link.remove();styleReady=null;reject(new Error('Guide unavailable'));};
      document.head.append(link);
    });
  }
  return styleReady;
}
window.sjLoadGuide=()=>{
  if(!codeReady){
    const source=attempts++?'./guest-guide.js?retry='+attempts:'./guest-guide.js';
    codeReady=import(source).catch(error=>{codeReady=null;throw error;});
  }
  return Promise.all([codeReady,guideStyles()]);
};

async function start(){
  if(personal.missed)throw new Error('Could not connect');
  if(request.has('oobCode'))status.textContent='Checking your sign-in link…';
  if(tease){
    status.textContent='Opening the film…';
    // The film writes the household's names over the first shot. Wait a moment
    // for the names sealed under this link, never for the film itself.
    await Promise.race([personal.sealing,timeout(1200)]);
    window.sjSealedNames=personal.names;
    const show=cinema.play('/invitation.html?gate',{gated:true});
    show.ready.then(on=>{if(on)status.textContent='Opening your invitation…';});
    // The first shot gets a head start, then sign-in loads alongside it: the card
    // waits behind the film until the names are written.
    await Promise.race([show.ready,show.finished,timeout(3000)]);
  }
  await import('./accounts.js');
  await import('./guest.js');
}
start().catch(async error=>{
  if(await window.sjFreshen(error))return retry.click();
  cinema.stop();
  root.inert=false;
  status.textContent='We couldn’t open the invitation. Check your connection and try again';
  retry.classList.add('is-needed');
  retry.focus();
});
