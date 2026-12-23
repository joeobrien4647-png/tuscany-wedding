import './invitation-core.js';
import {readProfile,replyUpdate,essentials} from './essentials.js';
import {personal,written} from './personal-link.js';
import {initializeApp} from './firebase-app.js';
import {initializeAuth,browserLocalPersistence,browserSessionPersistence,inMemoryPersistence,
  connectAuthEmulator,onAuthStateChanged,signOut,sendSignInLinkToEmail,isSignInWithEmailLink,signInWithEmailLink} from './firebase-auth.js';


(() => {
  'use strict';
  const sj = window.sjFirst;
  const app=initializeApp(window.sjWeb);
  const auth=initializeAuth(app,{persistence:[browserLocalPersistence,browserSessionPersistence,inMemoryPersistence]});
  window.sjConnectLocal?.(auth,connectAuthEmulator);
  let db,at,ref,get,set,update,remove,onValue,runTransaction,goOffline,goOnline,storeAttempts=0;
  // Only verified sessions need a database connection. Import failures can be retried.
  async function openStore(){
    if(db)return;
    const source=storeAttempts++?'./firebase-database.js?retry='+storeAttempts:'./firebase-database.js';
    const sdk=await import(source);
    if(db)return;
    // Live sockets only. After one broken connection, or if the browser refuses storage,
    // Firebase would start with scripts from the database host instead. The site's policy
    // blocks those, so the guest would be locked out.
    sdk.forceWebSockets();
    const store=sdk.getDatabase(app);
    window.sjConnectStore?.(store,sdk.connectDatabaseEmulator);
    ({ref,get,set,update,remove,onValue,runTransaction,goOffline,goOnline}=sdk);
    at=sdk.serverTimestamp();
    db=store;
    window.addEventListener('offline',()=>sdk.goOffline(store));
    window.addEventListener('online',()=>sdk.goOnline(store));
  }
  // Firebase waits for its connection for as long as it takes. On a network that never lets one open,
  // that would leave a guest on the opening screen for good, so sign-in gives each step this long.
  let stalled=false;
  function within(work,ms=12000){
    let timer;
    const late=new Promise((_,refuse)=>{
      timer=setTimeout(()=>{stalled=true;refuse(new Error('network timeout'));},ms);
    });
    return Promise.race([work,late]).finally(()=>clearTimeout(timer));
  }
  // A phone can report 'online' while the old socket is still down. Wait for a
  // real connection before starting a write, so a retry can't queue a stale RSVP.
  async function connected(){
    const owner=check(member?.token);
    if(!navigator.onLine)throw new Error('You’re offline. Reconnect and try again. Your answers are still here');
    let stop,timer;
    try{
      await new Promise((resolve,reject)=>{
        timer=setTimeout(()=>reject(new Error('Still reconnecting. Your answers are here. Please try again')),5500);
        stop=onValue(ref(db,'.info/connected'),s=>{if(s.val())resolve();});
      });
    }finally{clearTimeout(timer);stop?.();}
    if(check(owner.token)!==owner)throw new Error('Please sign in to your invitation again');
  }
  const demo = window.sjLocalInbox;
  let link=isSignInWithEmailLink(auth,personal.original)?personal.original:'';
  const cue=personal.cue(!!link);
  let member, listener, lost, refreshed, problem, retryVerification;
  const travelReceipt='sj-travel-received-at';
  const readCopy=sj.store.travelCopy.read;
  function rememberReceipt(value){
    try{
      if(value)localStorage.setItem(travelReceipt,value);
      else localStorage.removeItem(travelReceipt);
    }catch{/* The household receipt still works without local storage. */}
  }
  function observeReceipt(owner,received,group){
    if(owner.sendingTravel || received===undefined || group===undefined)return;
    owner.travelReceived=Number.isFinite(received);
    owner.travelVersion=group?.version||0;
    const mark=group?'v'+group.version:String(received);
    let saved;
    try{saved=localStorage.getItem(travelReceipt);}catch{}
    const tickets=readCopy(owner.token).tickets;
    const remote=owner.travelReceived && mark!==saved;
    if(remote)owner.remoteTravelAt=mark;
    owner.newerJourney=remote && !!tickets[0];
    owner.separateElsewhere=!!group?.separate && (remote || !tickets[0] || !tickets.slice(1).some(Boolean));
  }
  // A newer submission on a different device supersedes this phone’s old copy.
  // Keep the actual itinerary write-only. The replacement starts with a blank ticket.
  sj.store.travelCopy.read=key=>{
    const copy=readCopy(key);
    return member?.newerJourney && member.token===key?{draft:copy.draft,tickets:[]}:copy;
  };
  const ready = new Promise(resolve => {
    onAuthStateChanged(auth,user => {
      resolve();
      if (member && user?.uid !== member.uid) invalidate(false);
    });
  });
  function reset(retainLocal=false){
    if (listener) listener();
    listener = null;
    member = undefined;
    if(retainLocal)return;
    retryVerification=undefined;
    sj.store.travelCopy.clear();
    rememberReceipt(null);
  }
  function invalidate(endSession=true){
    reset();
    problem = 'Please sign in again to open your invitation';
    lost?.();
    if(endSession)signOut(auth).catch(()=>{});
  }
  async function exit(){
    reset();
    personal.clear();
    await signOut(auth);
  }
  async function read(path){
    return (await get(ref(db,path))).val();
  }
  // Bank details are read fresh each time and never kept on the phone.
  async function bank(){
    if(!member)return null;
    const saved=await read('members/payment').catch(()=>null);
    const text=v=>typeof v==='string'?v.trim().slice(0,60):'';
    const out={accountName:text(saved?.accountName),sortCode:text(saved?.sortCode),accountNumber:text(saved?.accountNumber)};
    return out.sortCode&&out.accountNumber?out:null;
  }
  // One question for the hosts. It is sent once, and they reply by email to the address that signed in.
  async function ask(text){
    const owner=member;
    const body=String(text||'').trim().slice(0,600);
    if(!owner||!auth.currentUser?.email)throw new Error('Please sign in to your invitation again');
    if(!body)throw new Error('Please write your question first');
    const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const id=[...crypto.getRandomValues(new Uint8Array(20))].map(n=>letters[n%64]).join('');
    await set(ref(db,'household/'+owner.token+'/asked/'+id),{text:body,from:auth.currentUser.email,at});
  }
  function check(key){
    if (!member || member.uid !== auth.currentUser?.uid || member.token !== key)
      throw new Error('Please sign in to your invitation again');
    return member;
  }
  async function load(key){
    const owner = check(key);
    const path = 'household/'+key+'/';
    // The authenticated receipt has no route, people or travel dates.
    const receipt=Promise.all(['travelReceived','travelGroup'].map(
      key=>read(path+key).catch(()=>undefined)));
    const fields = ['reply','stay','food','songs','pub','answers'];
    const data = Object.fromEntries(await Promise.all(fields.map(async part=>[part,await read(path+part)])));
    const opens = sj.LOCKS.find(l=>l.key==='room').opensMs;
    if (Date.now() >= opens && data.stay?.choice === 'villa' && data.reply?.answer === 'yes'){
      data.rooms = await read(path+'rooms').catch(()=>null);
    }
    const [received,group]=await receipt;
    if (check(key)!==owner) throw new Error('Your sign-in has changed');
    observeReceipt(owner,received,group);
    return data;
  }
  // A second phone may have saved a newer reply while this form was open.
  // Unrelated music and journey updates never invalidate an RSVP draft.
  function revision(raw){
    return [raw.reply?.at,raw.stay?.at,raw.food?.at].map(at=>at??'-').join('/');
  }
  const replyCheck=raw=>({
    reply:raw.reply?.at||0, stay:raw.stay?.at||0, food:raw.food?.at||0, answers:raw.answers?.at||0
  });
  // What this page has been told, so the watch below only speaks up about someone else’s save.
  function told(raw){
    const now=householdProfile(raw);
    member.revision=now.revision;
    return now;
  }
  // A page left open hears about a reply saved on another phone.
  function watchReply(key){
    const owner=member, parts=['reply','stay','food'], marks={};
    let timer;
    const look=async()=>{
      if(member!==owner || owner.saving || parts.some(part=>!(part in marks)))return;
      if(parts.map(part=>marks[part]).join('/')===owner.revision)return;
      try{
        const raw=await load(key);
        if(member===owner && !owner.saving)refreshed?.(told(raw));
      }catch{/* The next change, or saving, looks again. */}
    };
    const stops=parts.map(part=>onValue(ref(db,'household/'+key+'/'+part+'/at'),s=>{
      marks[part]=s.val()??'-';
      clearTimeout(timer);timer=setTimeout(look,250);
    },()=>{}));
    return ()=>{clearTimeout(timer);stops.forEach(stop=>stop());};
  }
  function householdProfile(raw){
    return {...readProfile(raw,member.people),revision:revision(raw)};
  }
  async function latest(){
    const {token}=check(member?.token);
    return {signedIn:true,...told(await load(token))};
  }
  async function membership(user,verifiedNow){
    const path='guestAccess/'+user.uid;
    const getGrant=async()=>{
      try{return await read(path);}
      catch(error){
        if(!/permission.denied/i.test(error.message+' '+error.code)) throw error;
        return null;
      }
    };
    let grant=await getGrant();
    // Only a completed email sign-in can begin a claim. Opening the invite has no side effects.
    if(!grant && verifiedNow && personal.key){
      const key=personal.key;
      // The hosts' own account may write anywhere, so the database cannot refuse it a place that is taken.
      // For that account alone the page looks first, and leaves alone what the database would have refused.
      const host=await read('admins/'+user.uid).then(value=>value!=null,()=>false);
      const empty=async target=>(await read(target).catch(()=>null))==null;
      const mine=String(user.email||'').toLowerCase();
      const free=async seat=>{
        if(!host)return true;
        const kept=await read('inviteEmails/'+key+'/'+seat).catch(()=>null);
        return (kept==null || kept===mine) && await empty('inviteJoins/'+key+'/'+seat)
          && !(await empty('welcome/'+key+'/people/'+seat)) && !(await empty('inviteClaims/'+key));
      };
      const batch={
        [path]:{inviteKey:key,email:user.email},
        ['inviteClaims/'+key]:{uid:user.uid,proof:personal.proof,at}
      };
      try{if(!host || await empty('inviteClaims/'+key))await update(ref(db),batch);}
      catch(error){
        // A second tab for this same account may already have won.
        if(!/permission.denied/i.test(error.message+' '+error.code))throw error;
      }
      grant=await getGrant();
      // Someone is in already. Take a place of their own: the one kept for this email if it was added, or else a free one.
      // The database allows one place for each other person invited, so a full household refuses here.
      for(let seat=1;!grant && seat<8;seat++){
        if(!(await free(seat)))continue;
        try{
          await update(ref(db),{
            [path]:{inviteKey:key,email:user.email,seat:String(seat)},
            ['inviteJoins/'+key+'/'+seat]:{uid:user.uid,proof:personal.proof,at}
          });
        }catch(error){
          if(!/permission.denied/i.test(error.message+' '+error.code))throw error;
          continue;
        }
        grant=await getGrant();
        // Tell the household who joined. Never wait on it: being in matters more than the label.
        if(grant)set(ref(db,'inviteJoins/'+key+'/'+seat+'/email'),user.email).catch(()=>{});
      }
    }
    // No place and a link, but no sign-in just now: only the email is missing. No place otherwise: refused.
    if(!grant)throw new Error(personal.key && !verifiedNow?'Unfinished':'Membership');
    // This email has a place, on a different invitation from the link on this page.
    if(personal.key && grant.inviteKey!==personal.key)throw new Error('Elsewhere');
    return grant;
  }
  async function open(verifiedNow){
    const user=auth.currentUser;
    if(!user) return {signedIn:false};
    if(!user.emailVerified) throw new Error('Unverified');
    if(!navigator.onLine)throw new Error('Offline');
    await within(openStore(),20000);
    if(auth.currentUser?.uid!==user.uid)throw new Error('Session changed');
    // After a try that ran out of time, start the connection again now, not when Firebase next gets round to it.
    if(stalled){stalled=false;goOffline(db);goOnline(db);}
    const accessPath = 'guestAccess/'+user.uid;
    const access=await within(membership(user,verifiedNow));
    const key=access?.inviteKey;
    if(!/^[A-Za-z0-9_-]{16,64}$/.test(key||'') || access.email!==user.email) throw new Error('Membership');
    const welcome=await within(read('welcome/'+key));
    const people=welcome?.people;
    if (!Array.isArray(people) || !people.length || people.length>8 || !people.every(n=>typeof n==='string' && n.trim())) throw new Error('Invite');
    if(auth.currentUser?.uid!==user.uid)throw new Error('Session changed');
    personal.clear();
    // Places on this invitation that aren't charged for the villas: children. Anything else in the list is ignored.
    const free=Object.values(welcome.free&&typeof welcome.free==='object'?welcome.free:{}).filter(i=>Number.isInteger(i)&&i>=0&&i<people.length);
    member={uid:user.uid,token:key,people,free,justJoined:verifiedNow===true,display:welcome.display?written(welcome.display,people):people.join(' & ')};
    const raw=await within(load(key));
    const membershipRef=ref(db,accessPath);
    const observe=s=>{if(s.val()?.inviteKey!==key || s.val()?.email!==user.email) invalidate();};
    listener?.();
    const profile=told(raw);
    const stops=[onValue(membershipRef,observe,()=>invalidate()),watchReply(key)];
    listener=()=>stops.forEach(stop=>stop());
    if(verifiedNow)personal.opened();
    return {signedIn:true,...profile};
  }
  const refused=error=>['Membership','Elsewhere','Unfinished'].includes(error.message) || /permission.denied/i.test(error.message+' '+error.code);
  const dropped=error=>!navigator.onLine || /offline|network|unavailable|disconnected|failed to fetch|importing a module|load failed|module script/i.test(error.message+' '+error.code);
  async function inspect(verifiedNow=false){
    await ready;
    if(personal.invalid){
      link='';
      problem='This invitation looks incomplete. Please open the full link from Sophie and Joe';
      return {signedIn:false};
    }
    if(link){
      const expected=personal.email();
      if(expected)return finish(expected);
      // Someone already signed in on this phone has opened a sign-in email this page did not ask for, most often
      // an old one. It is simply their way back in: their own session opens, the link goes unused and nothing
      // is claimed. If that session has no place on this invitation, the link still waits for its email.
      const here=auth.currentUser;
      if(here?.emailVerified){
        try{
          const found=await open(false);
          link='';
          return found;
        }catch(error){
          reset(true);
          if(!refused(error) && dropped(error) && here===auth.currentUser)return {signedIn:false,reconnect:true};
        }
      }
      return {signedIn:false};
    }
    const user=auth.currentUser;
    const confirmed=verifiedNow || (!!user && user===retryVerification);
    retryVerification=undefined;
    try{return await open(confirmed);}
    catch(error){
      const unavailable=refused(error), elsewhere=error.message==='Elsewhere';
      if(!unavailable && dropped(error) && user?.emailVerified && user===auth.currentUser){
        // Keep device-only items through a failed read. No household UI without a fresh access check.
        if(confirmed)retryVerification=user;
        reset(true);
        return {signedIn:false,reconnect:true};
      }
      // An email that opens a different invitation stays signed in to its own, with what this phone keeps for it.
      reset(elsewhere);
      if(confirmed && !elsewhere)await signOut(auth);
      problem=elsewhere ? (confirmed?'That email already opens a different invitation. Please use another email for this one, or message Sophie or Joe and we’ll sort it out':'')
        : error.message==='Unfinished' ? 'Please pop your email in once more to finish opening your invitation'
        : !unavailable ? 'We couldn’t open the invitation. Please check your connection and try again'
        : personal.key ? 'We couldn’t open this invitation with that email. Everyone invited on it may already have signed in. If you’ve signed in before, use that same email. Or ask whoever replied first to check the email they added for you, under Your invitation. Otherwise please message Sophie or Joe and we’ll sort it out'
        : 'For your first visit, open the link in our message to you. If you’ve already joined, use the email you signed in with';
      return {signedIn:false};
    }
  }
  async function finish(email){
    const url=link;
    link='';
    try{
      await signInWithEmailLink(auth,email,url);
    }catch(error){
      if(error.code==='auth/network-request-failed'){
        link=url;
        problem='Check your connection and enter the same email to try this link again';
        return {signedIn:false};
      }
      // A used or expired link from someone still signed in here with that same email: open what they have.
      const here=auth.currentUser;
      if(here?.emailVerified && String(here.email||'').toLowerCase()===String(email).toLowerCase()){
        const found=await inspect();
        if(found.signedIn || found.reconnect || problem)return found;
      }
      problem='That email link couldn’t be used. Please request a new one below';
      return {signedIn:false};
    }
    return inspect(true);
  }
  function sendProblem(error){
    if(error.code==='auth/quota-exceeded')return 'We’ve sent as many sign-in emails as we can today. Use the newest one you have, try again tomorrow, or message Sophie or Joe';
    if(error.code==='auth/too-many-requests')return 'Please wait before asking for another link. Check your latest email, including junk';
    if(error.code==='auth/network-request-failed')return 'Please check your connection and try again';
    return 'We couldn’t send a link. Check the address and try again shortly';
  }
  // Draw the envelope with the same gold ink as the home controls.
  function addressed(main,email,el){
    const pane=main.closest('.gp-shell');
    pane.classList.add('gp-sent');
    const line=pane.querySelector('.gp-lead');
    const mark=el('span','gp-mail-mark');
    mark.setAttribute('aria-hidden','true');
    mark.innerHTML='<svg viewBox="0 0 66 57" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" focusable="false">'+
      '<path d="M5 22 31 4q2-1 4 0l25 18v26H5z" fill="#102832"/>'+
      '<g class="gp-mail-paper"><path d="M12 9h41v32H12z" stroke-width="1" fill="#ffedc5"/><path d="M19 16h20m-20 5h26m-26 5h15" stroke="#9b7746" stroke-width="1.3"/></g>'+
      '<path d="M5 22l27 15 28-15v26H5z" fill="#173841"/><path d="m5 48 21-14m34 14L39 34"/>'+
      '<path class="gp-mail-star" d="m56 1 1.6 6L64 9l-6.4 2L56 17l-1.6-6L48 9l6.4-2Z" fill="#ffdfa0" stroke="none"/>'+
      '<path d="M3 8v6m-3-3h6m45 42h10" stroke-width="1.25"/></svg>';
    const address=el('span','gp-mail-address');
    address.append(el('span','','Sign-in link sent to'),el('bdi','',email));
    line.replaceChildren(mark,address);
    line.id='gp-mail-destination';
    pane.querySelector('h1').setAttribute('aria-describedby',line.id);
  }
  let stopWaiting;
  function form({show,el,action,login,fail,boot,complete}){
    stopWaiting?.();
    const confirming=!!link, joining=!!personal.key;
    // An iPhone home-screen copy opened as its own app keeps its own storage, and the
    // sign-in email opens in the browser, so nobody can finish signing in from here.
    const apart=!confirming && !joining && window.navigator.standalone===true;
    // Joining, the card greets the household the film just named.
    const title=confirming?'Confirm your email':joining?(personal.names?.display||'Dear friends'):'Welcome back';
    const intro=confirming?'Enter the same email you used to request this link':
      joining?'Pop your email in and we’ll send you a link to open your invitation':
      apart?'This icon opened as its own app, and sign-in emails open in your browser instead. Please use your browser for now. To mend the icon, remove it, then add it again with Open as Web App switched off':
      'Use the email you signed in with. For your first visit, open the link in our message to you';
    const wrap=show(1,title,intro,confirming?'Open my invitation':joining?'Send my link':'Email me a sign-in link',async fields=>{
      const email=String(fields.get('email')).trim().toLowerCase();
      if(confirming) return complete(await finish(email));
      if(demo && !demo.allowed(email))throw new Error('For this preview please use an address ending in @example.com.');
      if(!navigator.onLine)throw new Error('You’re offline. Reconnect to request your sign-in link');
      const request=personal.begin();
      try{
        await sendSignInLinkToEmail(auth,email,{url:request.url,handleCodeInApp:true});
      }catch(error){throw new Error(sendProblem(error));}
      personal.remember(request.id,email);
      const main=show(1,'Check your email','','Use a different email',()=>{
        login();
        const field=document.querySelector('#first .gp-form [name=email]');
        if(field){
          field.value=email;
          field.focus();
          field.select();
        }
      });
      addressed(main,email,el);
      if(demo)await demo.mount(main,email,request.id);
      else{
        const ids=[request.id];
        stopWaiting=personal.onOpened(ids,()=>{
          if(main.isConnected)show(1,'You’re signed in','Carry on in the window your email opened, or pick up here','Continue here',boot);
        });
        // Joe's own sign-in email went to junk (20 Dec): say so before anyone goes looking.
        // The name and sender are the real email's own (Firebase adds the time after the name).
        const junk=el('p','gp-mail-junk','It will most likely land in your junk or spam folder, so please look there first');
        junk.append(el('span','gp-mail-title','The email is called “Sign in to Sophie and Joe’s wedding”'));
        const way=el('p','gp-mail-way','Open the link in your email. Carry on in the window it opens. If asked, use the address above');
        const inbox=el('details','gp-mail-help');
        const advice=['Is the address above right? If not, tap Use a different email',
          'Look in junk or spam for an email from noreply@mail.sophieandjoe2027.com',
          'If its link won’t open there, move the email to your inbox and tap it again'].map(line=>el('p','gp-small',line));
        const help=el('p','gp-small','If you ask for another link, open the newest email');
        const heading=el('summary','','Can’t find the email?');
        const resend=action('Send another link','gp-back gp-resend',async()=>{
          if(resend.disabled)return;
          resend.disabled=true;
          help.textContent='Requesting another link…';
          const again=personal.begin();
          try{
            await sendSignInLinkToEmail(auth,email,{url:again.url,handleCodeInApp:true});
            ids.push(again.id);
            personal.remember(again.id,email);
            help.textContent='A fresh link is on its way. Use the newest email to sign in';
          }catch(error){help.textContent=sendProblem(error);}
          finally{resend.disabled=false;}
        });
        help.setAttribute('role','status');
        inbox.append(heading,...advice,help,resend);
        main.append(junk,way,inbox);
      }
    });
    if(joining&&!confirming){
      wrap.closest('.gp-shell').querySelector('h1').classList.add('gp-names');
    }
    const label=el('label','gp-field','Your email');
    const input=el('input');input.type='email';input.name='email';input.autocomplete='email';input.required=true;input.maxLength=254;
    input.autocapitalize='none';input.spellcheck=false;input.inputMode='email';
    input.placeholder=demo?'you@example.com':'Email address';
    label.append(input);wrap.append(label);
    if(demo){
      const hint=el('p','gp-small gp-demo-help',demo.help);
      hint.id='demo-hint';input.setAttribute('aria-describedby',hint.id);
      wrap.append(hint);
    }
    if(confirming)wrap.append(action('Request a new link','gp-back',()=>{link='';login();}));
    if(problem){fail(problem);problem='';}
    return confirming?null:wrap;
  }
  // The signal can go after the database takes a reply and before this phone hears so. The same answers coming back
  // are what this guest sent, not somebody else’s newer reply.
  function clash(raw,profile){
    const now=told(raw);
    const same=now.profile && !essentials.merge.differences(now.profile,profile,member.people).size;
    return same?now:{conflict:true,...now};
  }
  async function save(profile,expected){
    const {token:key,people}=check(member?.token);
    const previous=await load(key);
    if(expected!==revision(previous))return clash(previous,profile);
    const data=replyUpdate(profile,people,previous,at);
    // A partner can commit between the read above and this write. The rules compare
    // all four timestamps in the same commit as the reply, including on a decline.
    data.replyCheck=replyCheck(previous);
    try{
      if(data.reply.answer==='no' && (previous.songs || previous.pub)){
        const changes=Object.fromEntries(Object.entries({...data,songs:null}).map(
          ([leaf,value])=>['household/'+key+'/'+leaf,value]));
        const pub=sj.songs.cleanPub(previous.pub);
        if(pub)changes['board/picks/'+pub]=null;
        await update(ref(db),changes);
      }else await update(ref(db,'household/'+key),data);
    }catch(error){
      if(String(error.code).toLowerCase()!=='permission_denied')throw error;
      const fresh=await load(key), checkNow=replyCheck(fresh);
      if(Object.keys(checkNow).some(k=>checkNow[k]!==data.replyCheck[k]))
        return clash(fresh,profile);
      throw error;
    }
    // The write is acknowledged. A failed follow-up read must never re-enable Submit.
    try{
      const saved=told(await load(key));
      if(saved.profile)return saved;
    }catch{/* Recheck membership on retry. */}
    return {saved:true,reload:true};
  }
  // Place 0 is whoever opened the household first. Each other person invited has one place of their own:
  // kept for an email somebody added, or taken by whoever opened the link and signed in.
  async function sharers(){
    const {token,people,uid}=check(member?.token);
    const [listed,mine]=await Promise.all([read('inviteEmails/'+token),read('guestAccess/'+uid+'/seat')]);
    const places=await Promise.all(people.slice(1).map(async(_,i)=>{
      const seat=String(i+1), base='inviteJoins/'+token+'/'+seat+'/';
      const joined=!!await read(base+'at');
      let email=listed?.[seat]||'';
      if(joined && !email)email=await read(base+'email').catch(()=>'')||'';
      if(joined && !email && mine===seat){
        email=auth.currentUser.email;
        set(ref(db,base+'email'),email).catch(()=>{});
      }
      return {seat,email,joined,you:mine===seat};
    }));
    // Whoever signed in first has no place of their own to look up, and only they may read their own email.
    const first={seat:'0',email:mine?'':auth.currentUser.email,joined:true,you:!mine};
    return {list:[first,...places.filter(one=>one.email||one.joined)],free:places.filter(one=>!one.email&&!one.joined).map(one=>one.seat)};
  }
  async function share(raw){
    const {token}=check(member?.token);
    const email=String(raw||'').trim().toLowerCase();
    if(demo && !demo.allowed(email))throw new Error('For this preview please use an address ending in @example.com.');
    if(email.length>254 || !/^[^ @]+@[^ @]+\.[^ @]+$/.test(email))throw new Error('Please check that email address');
    const now=await sharers();
    if(email===auth.currentUser.email.toLowerCase() || now.list.some(one=>one.email.toLowerCase()===email))throw new Error('That email is already on your invitation');
    if(!now.free.length)throw new Error('Everyone on your invitation already has an email');
    await set(ref(db,'inviteEmails/'+token+'/'+now.free[0]),email);
    return sharers();
  }
  async function unshare(seat){
    const {token}=check(member?.token);
    await remove(ref(db,'inviteEmails/'+token+'/'+seat));
    return sharers();
  }
  async function request(route,body){
    if(route==='state')return inspect();
    if(route==='signout')return exit();
    await connected();
    if(route==='refresh')return latest();
    if(route==='sharers')return sharers();
    if(route==='share')return share(body.email);
    if(route==='unshare')return unshare(body.seat);
    if(route==='preferences'){
      try{
        const {token}=check(member?.token);
        const path='household/'+token+'/answers';
        await update(ref(db,path),{access:body.access||null,travel:body.travel||null,at});
        return await latest();
      }catch{throw new Error('We couldn’t save your preferences. Please try again');}
    }
    if(route==='save') {
      const owner=member;
      if(owner)owner.saving=true;
      try{return await save(body.profile,body.revision);}
      catch(error){throw new Error(error.message==='Incomplete reply'?'We couldn’t save this reply as it is. Please go back and check each answer, or message Sophie or Joe':
        'We couldn’t confirm your reply. Check your connection and try again');}
      finally{if(owner)owner.saving=false;}
    }
    throw new Error('Unknown invitation step.');
  }
  // Keep the established food, travel and music validation. All transport uses the authenticated client.
  sj.store.load=async key=>{
    try{
      const raw=await load(key);
      refreshed?.(told(raw));
      return sj.store.clean(raw);
    }catch{return undefined;}
  };
  async function changeSong(token,intent){
    await connected();
    const owner=check(token);
    const path=ref(db,'household/'+token+'/songs');
    if(!sj.songsOpen(Date.now()))return {error:'closed'};
    // A subscription keeps the transaction's local snapshot warm, including on a second device.
    let stop;
    try{
      await new Promise((resolve,reject)=>{stop=onValue(path,resolve,reject);});
      const before=await load(token);
      if(!householdProfile(before).profile?.coming.some(Boolean))return {error:'changed'};
      let decision=window.sjPicks.revise(sj.songs.cleanSongs(before.songs)?.list||[],intent);
      if(decision.error)return decision;
      const pub=before.pub || await sj.store.claimPub(token);
      if(!pub || check(token)!==owner)throw new Error('Account changed');
      const result=await runTransaction(path,raw=>{
        if(member!==owner || auth.currentUser?.uid!==owner.uid || !sj.songsOpen(Date.now()))return;
        const list=sj.songs.cleanSongs(raw)?.list||[];
        decision=window.sjPicks.revise(list,intent);
        if(decision.error)return;
        return decision.list.length?{list:decision.list,at}:null;
      },{applyLocally:false});
      if(!result.committed)return {error:decision.error||'changed'};
      const latest=sj.songs.cleanSongs(result.snapshot.val());
      const synced=await sj.store.saveBoard(pub,sj.songs.idsOf(latest?.list||[]));
      if(check(token)!==owner)throw new Error('Account changed');
      return {ok:true,synced,household:sj.store.clean({...before,pub,songs:latest})};
    }finally{stop?.();}
  }
  let ticketRefused=false; // The last journey was turned down, so the connection was fine.
  const turnedDown=error=>{ticketRefused=true;return error;};
  window.sjStoreTransport.use(async (path,method,body)=>{
    ticketRefused=false;
    const owner=check(member?.token);
    if(method!=='GET')await connected();
    const base='travel/'+owner.token+'/';
    if(path.startsWith(base) && (method==='PUT'||method==='DELETE')){
      const n=Number(path.slice(base.length));
      if(!Number.isInteger(n)||n<0||n>7||owner.sendingTravel||owner.separateElsewhere)
        throw turnedDown(new Error('Check the journeys sent from your original phone'));
      const tickets=sj.store.travelCopy.read(owner.token).tickets.slice();
      if((n && !tickets[0]) || (!n && method==='DELETE'))throw turnedDown(new Error('Check your main ticket'));
      tickets[n]=method==='DELETE'?null:body;
      const group={version:(owner.travelVersion||0)+1,separate:tickets.slice(1).some(Boolean)};
      const home='household/'+owner.token+'/';
      const changes={[path]:tickets[n],[home+'travelGroup']:group};
      if(!n)changes[home+'travelReceived']=at;
      owner.sendingTravel=true;
      try{
        await update(ref(db),changes);
        if(check(owner.token)!==owner)throw new Error('Your sign-in has changed');
        if(owner.newerJourney)sj.store.travelCopy.clear();
        owner.travelReceived=true;
        owner.travelVersion=group.version;
        owner.newerJourney=owner.separateElsewhere=false;
        rememberReceipt('v'+group.version);
      }catch(error){throw turnedDown(error);}
      finally{owner.sendingTravel=false;}
      return;
    }
    const dest=path ? ref(db,path) : ref(db);
    if(method==='GET')return read(path);
    if(method==='PUT')return set(dest,body);
    if(method==='PATCH')return update(dest,body);
    if(method==='DELETE')return remove(dest);
    throw new Error('Unsupported method');
  });
  document.addEventListener('click',ev=>{
    if(ev.target.closest('.fc-notyou')){
      ev.stopImmediatePropagation();ev.preventDefault();exit().then(()=>location.reload());
    }
  },true);
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  window.sjAccess={
    cue,form,request,changeSong,essentials,bank,ask,ticketRefused:()=>ticketRefused,asker:()=>auth.currentUser?.email||'',preview:demo?.preview,caption:demo?'Private rehearsal  ·  Local email only':'',
    seenKey:personal.seenKey, film:(cue,must)=>'/invitation.html'+(must?'?must':''), invitation:()=>member,
    watchedKey:()=>member ? 'sj-film-watched-'+member.uid : '', justJoined:()=>!!member?.justJoined,
    filmNames:()=>member ? {display:member.display,people:member.people} : null,
    onRefresh:fn=>{refreshed=fn;},onLost:fn=>{lost=fn;}
  };
})();
