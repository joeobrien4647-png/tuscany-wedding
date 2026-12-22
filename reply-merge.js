// Two phones can hold the same reply open. A phone changes only what its guest touched, measured against the
// version it loaded, and a saved allergy is never dropped because another phone had not seen it.
const clean = text => (text||'').replace(/\s+/g,' ').trim();
const answer = value => Array.isArray(value?.picks)?value:null;
const blank = {picks:[],note:''};
// One note holds another only as whole words: “fish” is not in “shellfish”.
const words = text => ' '+clean((text||'').replace(/[.,;:!?()]+/g,' '))+' ';
const holds = (text,part) => !clean(part) || words(text).includes(words(part));

function mergeNote(was,mine,saved){
  if(mine===was || !saved) return mine===was?saved:mine;
  if(!mine) return saved===was?'':saved;
  if(saved===was || holds(mine,saved)) return mine;
  return holds(saved,mine)?saved:saved+'; '+mine;
}
function mergeFood(base,mine,saved){
  if(!answer(mine)) return answer(saved)||'';
  if(!answer(saved)) return mine;
  const was=answer(base)||blank;
  const note=mergeNote(clean(was.note),clean(mine.note),clean(saved.note));
  let picks=[...new Set([...saved.picks,...mine.picks])].filter(k=>
    (mine.picks.includes(k)!==was.picks.includes(k)?mine:saved).picks.includes(k));
  if(picks.length>1 || note) picks=picks.filter(k=>k!=='none');
  // Nothing left means the two phones took away different needs. Ask again.
  return picks.length||note?{picks,note}:'';
}

export function mergeReply(base,mine,saved,people){
  if(!saved) return mine;
  const untouched=(now,was)=>!!base && now===was;
  const field=key=>untouched(mine[key],base?.[key])?saved[key]:mine[key]||saved[key];
  const coming=people.map((_,i)=>typeof saved.coming[i]==='boolean' && untouched(mine.coming[i],base?.coming[i])?
    saved.coming[i]:mine.coming[i]);
  return {...saved,name:mine.name||saved.name,coming,stay:field('stay'),
    food:people.map((_,i)=>coming[i]?mergeFood(base?.food[i],mine.food[i],saved.food[i]):'declined')};
}

// Needs in the saved reply that this save would take away from someone who is still coming.
export function lostNeeds(saved,next,people){
  if(!saved) return [];
  return people.flatMap((name,i)=>{
    const had=answer(saved.food[i]);
    if(!had || !next.coming[i]) return [];
    const has=answer(next.food[i])||blank;
    const picks=had.picks.filter(k=>k!=='none' && !has.picks.includes(k));
    const note=holds(has.note,had.note)?'':clean(had.note);
    return picks.length||note?[{name,picks,note}]:[];
  });
}

// Needs typed on this phone that a reply saved meanwhile has not got. Keeping that reply would leave them out.
export function leftOut(base,mine,saved,people){
  const typed=people.map((_,i)=>{
    const now=answer(mine.food[i]), was=answer(base?.food[i])||blank;
    return now && {picks:now.picks.filter(k=>!was.picks.includes(k)),note:clean(now.note)===clean(was.note)?'':now.note};
  });
  return lostNeeds({food:typed},saved,people);
}

export function differences(a,b,people){
  const line=(reply,i)=>{
    const food=reply.coming[i] && answer(reply.food[i]);
    return JSON.stringify([!!reply.coming[i],food?[...food.picks].sort():[],food?clean(food.note):'']);
  };
  const found=new Set(people.map((_,i)=>i).filter(i=>line(a,i)!==line(b,i)));
  const stay=reply=>reply.coming.some(Boolean)?reply.stay:'';
  if(stay(a)!==stay(b)) found.add('stay');
  return found;
}
