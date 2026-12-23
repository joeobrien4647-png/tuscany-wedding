import * as forms from './forms.js';
import {guide} from './guide.js';
import * as merge from './reply-merge.js';

// A guest must answer for each named person. A saved no is different from an unanswered place.
const sj = window.sjFirst;
const oldFollowUp = 'Please contact me about food requirements.';
const stays = {villa:'Yes, at La Conca', own:'No, we’ll arrange our own stay'};
const cleanNote = text => text.replace(/\u200b/g,'').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g,' ').trim();
const validStay = choice => Object.prototype.hasOwnProperty.call(stays,choice);
const picked = answer => Array.isArray(answer?.picks) && answer.picks.every(k=>sj.food.PICKS.includes(k));
function answered(answer){
  if (!picked(answer) || typeof answer.note!=='string' || answer.note.length>sj.food.NOTE_MAX) return false;
  if (answer.picks.includes('none')) return answer.picks.length===1 && !cleanNote(answer.note);
  return answer.picks.length>0 || (!!cleanNote(answer.note) && cleanNote(answer.note)!==oldFollowUp);
}
function complete(profile,people){
  return people.includes(profile.name) && profile.coming.length===people.length &&
    people.every((_,i)=>typeof profile.coming[i]==='boolean') && (!profile.coming.some(Boolean) ||
      (validStay(profile.stay) && profile.coming.every((yes,i)=>!yes || answered(profile.food[i]))));
}

// Once replies close nobody can finish a reply here, so a yes or no the couple saved for a household opens its invitation as it is.
const settled=(profile,answer)=>['yes','no'].includes(answer) && profile.coming.some(yes=>typeof yes==='boolean') &&
  (answer==='yes')===profile.coming.some(Boolean);

export function readProfile(raw,people,closed=false){
  const r=raw.reply, a=raw.answers;
  if (!r) return {};
  const coming=people.map((_,i)=>typeof r.coming?.[i]==='boolean'?r.coming[i]:null);
  const clean=sj.food.cleanFood(raw.food);
  const food=people.map((name,i)=>{
    if (coming[i]===false) return 'declined';
    const entry=clean?.people.find(e=>e.i===i && sj.food.sameName(e.name,name));
    if (!entry) return '';
    const note=cleanNote(entry.note)===oldFollowUp?'':cleanNote(entry.note);
    const picks=note?entry.picks.filter(k=>k!=='none'):entry.picks;
    return {picks,note};
  });
  const profile={name:people.includes(a?.name)?a.name:'',coming,food,
    stay:validStay(raw.stay?.choice)?raw.stay.choice:'',travel:a?.travel||'',access:a?.access||''};
  if (complete(profile,people) && r.answer===(coming.some(Boolean)?'yes':'no')) return {profile};
  return closed && settled(profile,r.answer)?{profile}:{partial:profile};
}

export function replyUpdate(profile,people,previous,at){
  if (!complete(profile,people)) throw new Error('Incomplete reply');
  const {name,coming,food,stay}=profile;
  const attending=coming.some(Boolean);
  const entries=sj.food.foodScreens(people,coming).map(person=>({...person,picks:food[person.i].picks,note:food[person.i].note}));
  const answers={name,at};
  if (attending) for (const field of ['access','travel']){
    if (previous.answers?.[field]) answers[field]=previous.answers[field];
  }
  return {
    reply:{coming,answer:attending?'yes':'no',at},
    stay:attending?{choice:stay,at}:null,
    food:attending?{...sj.food.foodToSave(entries),at}:null,
    answers
  };
}

function foodField(main,person,i,draft,el){
  const group=el('fieldset','gp-diet');
  group.append(el('legend','',person));
  const saved=draft.food[i];
  const needs=picked(saved)?(saved.picks.includes('none')?'none':'needs'):'';
  const select=forms.choice(el,'food'+i,[['none','None'],['needs','Add details']],needs);
  group.append(select.wrap);
  const extra=el('div','gp-more');
  const picks=el('div','gp-picks');
  const labels=sj.words.food.picks;
  extra.append(el('p','gp-small','Tick all that apply or write a note for us'),picks);
  const boxes=[];
  for (const key of sj.food.PICKS.filter(k=>k!=='none')){
    const option=el('label','gp-pick');
    const box=el('input');
    box.type='checkbox';box.value=key;box.checked=saved?.picks?.includes(key)||false;
    box.name='need'+i;
    option.append(box,el('span','',labels[key]));picks.append(option);boxes.push(box);
  }
  const label=el('label','gp-field','Anything else for the kitchen?');
  // Keep an overlong pasted allergy note intact so the guest can shorten it themselves.
  const note=el('textarea');
  const meter=el('span','gp-count-note');
  const limit=sj.food.NOTE_MAX;
  meter.id='gp-note-limit-'+i;
  note.setAttribute('aria-describedby',meter.id);
  note.rows=2;note.name='note'+i;note.autocomplete='off';
  note.placeholder='Other allergies or specific needs';
  note.value=saved?.note||'';
  label.append(note);extra.append(label,meter);
  function sync(){
    const open=select.value==='needs';
    extra.hidden=!open;
    note.disabled=!open;
    for(const box of boxes)box.disabled=!open;
    const chosen=boxes.filter(box=>box.checked).map(box=>box.value);
    const answer=open?{picks:chosen,note:cleanNote(note.value)}:select.value==='none'?{picks:['none'],note:''}:'';
    const length=open?answer.note.length:0;
    meter.textContent=length>limit ? (length-limit)+' over the limit' : length+' / '+limit+' characters';
    meter.toggleAttribute('data-over',length>limit);
    note.setCustomValidity(length>limit?'Please shorten this note to '+limit+' characters. You can message Sophie or Joe with more details':
      open && !answered(answer)?'Tick what applies or tell us what you need':'');
    draft.food[i]=answer;
  }
  group.append(extra);
  group.addEventListener('input',sync);
  group.addEventListener('change',sync);
  main.append(group);sync();
}

export function stayNote(stay,time=Date.now(),ours=false){
  const guide=sj.words.weekend.guide;
  return stay==='own'?guide.alternative:window.sjCalendar.villaCost(time,true,ours);
}
function villaMark(el){
  const mark=el('span','gp-villa-mark');
  mark.setAttribute('aria-hidden','true');
  mark.innerHTML='<svg viewBox="0 0 72 54" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" focusable="false">'+
    '<circle cx="47" cy="15" r="10" fill="currentColor" fill-opacity=".13" stroke-width="1"/>'+
    '<path d="M5 43q25-5 62 0M15 41V24l14-9 14 9v17M12 25l17-11 17 11M43 27h13l5 5H43m15 0v9M25 40v-7a4 4 0 0 1 8 0v7m-5-17h2v3h-2zM19 29h2v4h-2zm18 0h2v4h-2zm11 7h4v3h-4z"/>'+
    '<path d="M8 42V30m0 8c-6 0-1-22 0-23 1 2 5 23 0 23zm56 4v-9m0 4c-5 0-1-18 0-20 1 2 5 20 0 20zM14 47q22-3 45 0M24 51h23"/>'+
    '<path d="M21 4v7m-3.5-3.5h7m35-4v5m-2.5-2.5h5"/></svg>';
  return mark;
}

function details({show,el,people,free,draft,next,back,editing,fromStay}){
  const attending=draft.coming.filter(Boolean).length;
  const solo=attending===1;
  // Staying at the villas is the answer unless a guest says otherwise: the other
  // answer is the last, quiet thing on the page.
  if(!validStay(draft.stay))draft.stay='villa';
  const titles={villa:'You’re staying with us',own:'Staying nearby'};
  const leads={villa:'We’d love you to stay with us at La Conca, from the first pizza to the last breakfast',
    own:'You’re welcome at everything, all weekend. Please book your own place to stay'};
  const main=show(3,titles[draft.stay],leads[draft.stay],
    fromStay?'Review my changes':editing?'Apply changes':'Continue to food',next,back,editing?'Cancel':'Back');
  const form=main.closest('form'), heading=form.parentElement.querySelector('.gp-heading'), lead=form.parentElement.querySelector('.gp-lead');
  const group=el('fieldset','gp-stay');
  group.setAttribute('aria-labelledby','gp-title');
  const bill=sj.stayCost(draft.coming,people,free), ours=!!sj.nothingToPay?.(people,free), children=sj.freeLine(bill.free);
  const price=sj.shareLine('{share} per person',1);
  const amount=!children?(solo?price:price+', '+bill.total+' for '+(attending===2?'both of you':attending+' of you')):
    bill.shares>1?sj.shareLine('{share} per adult',1)+', '+bill.total+' in total':bill.shares?bill.total+' in total':'Nothing to pay us';
  const stay=forms.choice(el,'stay',[
    ['villa','Your stay at La Conca',amount],
    ['own',solo?'I’ll stay nearby':'We’ll stay nearby']
  ],draft.stay);
  const [villaOption,ownOption]=stay.wrap.children;
  const villa=villaOption.querySelector('.gp-option-copy');
  villa.prepend(villaMark(el));
  villa.append(el('span','gp-includes',(children&&!ours?children+'. ':'')+'All three nights, food and drinks included'),
    el('span','gp-return','Tap to stay with us instead'));
  group.append(stay.wrap);
  const elsewhere=el('div','gp-elsewhere');
  elsewhere.append(ownOption);
  const cost=el('p','gp-small gp-cost');
  cost.setAttribute('aria-live','polite');
  function update(){
    draft.stay=form.querySelector('[name=stay]:checked').value;
    heading.textContent=titles[draft.stay];
    lead.textContent=leads[draft.stay];
    cost.textContent=draft.stay==='own'?'Nothing to pay us. '+stayNote('own'):
      ours?'':sj.shareLine('Please pay by {due}. Our bank details show with your saved stay once you’ve replied',1);
    cost.hidden=!cost.textContent;
  }
  form.addEventListener('change',update);
  main.append(group,cost);
  if(!solo)main.append(el('p','gp-small gp-split','Staying in different places? Please message Sophie or Joe'));
  form.append(elsewhere);
  update();
}

function food({show,el,people,draft,review,back,editing,fromFood}){
  const main=show(4,'Food & allergies',draft.coming.filter(Boolean).length===1?
    'Any food needs or allergies we should know about?':
    'Tell us about food needs or allergies for everyone coming',
    fromFood?'Review my changes':editing?'Apply changes':'Check my reply',review,back,editing?'Cancel':'Back');
  people.forEach((person,i)=>{if(draft.coming[i])foodField(main,person,i,draft,el);});
  forms.dietaryProgress(main,el);
}

function foodLine(answer){
  if (answer.picks.includes('none')) return 'No food needs';
  return [...answer.picks.map(k=>sj.words.food.picks[k]),answer.note].filter(Boolean).join(', ');
}
// The first step a combined reply still needs, if any.
function unanswered(profile){
  const attending=profile.coming.some(Boolean);
  if(profile.coming.some(yes=>typeof yes!=='boolean') || !profile.name)return 'reply';
  if(attending && !validStay(profile.stay))return 'stay';
  return attending && profile.coming.some((yes,i)=>yes && !answered(profile.food[i]))?'food':'';
}
export const essentials={details,food,foodLine,stays,stayNote,forms,merge,unanswered,
  guide:options=>guide({...options,foodLine,stayNote})
};
