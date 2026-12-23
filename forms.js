// Small invitation controls. All selections are ordinary keyboard-accessible form inputs.
const pictureByStep={
  0:'valley',1:'night',2:'hero-drone',3:'friday-pool',4:'sunday-pool',5:'valley'
};

export function frame({pane,hero,page,form,progress,stage,el}){
  pane.dataset.stage=String(stage);
  const image=el('img','gp-scene');
  const photo=pictureByStep[stage]||'night';
  image.alt='';
  image.setAttribute('fetchpriority','high');
  window.sjFirst.postcard(image,photo,'(min-width: 820px) max(54vw, 140vh), 100vw');
  hero.prepend(image);
  const place=hero.querySelector('.gp-place');
  place.replaceChildren(el('span','','La Conca, Tuscany'),' ',el('span','gp-dates','28–31 May 2027'));
  if(stage>1){
    progress.setAttribute('role','list');
    const steps=progress.children.length;
    progress.style.setProperty('--steps',steps);
    progress.setAttribute('aria-label','Step '+Math.min(stage,steps)+' of '+steps);
    for(const step of progress.children)step.setAttribute('role','listitem');
  }
  page.setAttribute('aria-labelledby','gp-title');
  page.querySelector('h1').id='gp-title';
  form.noValidate=true;
  let clear;
  function validate(){
    clear?.();
    const bad=form.querySelector('input:invalid,select:invalid,textarea:invalid');
    if(!bad)return true;
    const group=bad.closest('fieldset');
    let text=bad.validationMessage;
    if(bad.type==='radio'){
      if(bad.name.startsWith('attend'))text='Please tell us if '+group.querySelector('legend').textContent+' is coming';
      else if(bad.name==='stay')text='Please choose where you’ll stay';
      else text='Please tell us about food needs for '+group.querySelector('legend').textContent;
    }else if(bad.type==='email')text='Enter '+(bad.name==='email'?'your':'their')+' email address, including the @ and the part after it';
    else if(bad.name==='name')text='Please choose who’s replying';
    const holder=bad.type==='radio'?group:bad.closest('label');
    const hint=el('span','gp-inline-error',text);
    hint.id='gp-explain';
    hint.setAttribute('role','alert');
    holder.append(hint);
    const old=bad.getAttribute('aria-describedby');
    bad.setAttribute('aria-describedby',[old,hint.id].filter(Boolean).join(' '));
    bad.setAttribute('aria-invalid','true');
    clear=()=>{
      hint.remove();
      bad.removeAttribute('aria-invalid');
      if(old)bad.setAttribute('aria-describedby',old);
      else bad.removeAttribute('aria-describedby');
      form.removeEventListener('input',resolve);
      clear=null;
    };
    function resolve(){if(bad.validity.valid||bad.disabled)clear?.();}
    form.addEventListener('input',resolve);
    bad.focus({preventScroll:true});
    holder.scrollIntoView({block:'nearest',inline:'nearest'});
    return false;
  }
  return validate;
}

export function attendance(main,{people,el,action}){
  if(people.length<3)return;
  const strip=el('div','gp-total');
  const tally=el('span','gp-tally');
  tally.setAttribute('role','status');
  const rows=Array.from(main.querySelectorAll('.gp-who'));
  const outstanding=()=>rows.filter(group=>!group.querySelector(':checked'));
  function refresh(){
    const count=outstanding().length;
    const coming=main.querySelectorAll('input[value=yes]:checked').length;
    tally.textContent=count?people.length-count+' of '+people.length+' answered':coming+' of '+people.length+' coming';
    together.textContent=count===people.length?'Everyone’s coming':'The rest are coming';
    together.hidden=count===0;
  }
  const together=action('Everyone’s coming','gp-together',()=>{
    const remaining=outstanding();
    for(const group of remaining)group.querySelector('input[value=yes]').checked=true;
    main.dispatchEvent(new Event('input',{bubbles:true}));
    refresh();
    remaining[0]?.querySelector('input[value=yes]')?.focus({preventScroll:true});
  });
  strip.append(tally,together);
  rows[0].before(strip);
  main.addEventListener('change',refresh);
  refresh();
}

export function dietaryProgress(main,el){
  const groups=Array.from(main.querySelectorAll('.gp-diet'));
  if(groups.length<3)return;
  const row=el('div','gp-total gp-food-progress');
  const tally=el('span','gp-tally'),next=el('button','gp-together','Next unanswered');
  tally.setAttribute('role','status');
  next.type='button';
  next.addEventListener('click',()=>{
    const field=main.querySelector('.gp-diet :is(input,textarea):invalid');
    field?.focus({preventScroll:true});
    field?.closest('label')?.scrollIntoView({block:'center',inline:'nearest'});
  });
  function refresh(){
    const done=groups.filter(group=>!group.querySelector(':invalid')).length;
    const message=done+' of '+groups.length+' answered';
    if(tally.textContent!==message)tally.textContent=message;
    next.hidden=done===groups.length;
    row.style.setProperty('--completed',100*done/groups.length+'%');
  }
  row.append(tally,next);
  main.prepend(row);
  main.addEventListener('input',refresh);
  main.addEventListener('change',refresh);
  refresh();
}

export function choice(el,name,labels,value){
  const wrap=el('div','gp-options');
  for(const [key,title,note] of labels){
    const label=el('label','gp-option'), radio=el('input');
    radio.type='radio';radio.name=name;radio.value=key;radio.required=true;radio.checked=value===key;
    const copy=el('span','gp-option-copy');
    copy.append(el('span','gp-option-label',title));
    if(note)copy.append(el('small','',note));
    label.append(radio,copy);wrap.append(label);
  }
  return {wrap,get value(){return wrap.querySelector(':checked')?.value||'';}};
}

export function receipt(main,{draft,people,free,foodLine,el,action,reply,details,food,changed}){
  const attending=draft.coming.some(Boolean);
  const list=el('dl','gp-review');
  function row(title,answer,info,key){
    const value=el('dd','',answer);
    if(changed?.has(key))value.prepend(el('span','gp-differs','Different'));
    if(info)value.append(el('span','gp-review-note',info));
    list.append(el('dt','',title),value);
  }
  if(draft.name)row('Reply from',draft.name);
  people.forEach((name,i)=>row(name,draft.coming[i]?'Coming':draft.coming[i]===false?'Can’t make it':'Not answered',
    !draft.coming[i]?'':draft.food[i]?foodLine(draft.food[i]):'Please message Sophie or Joe about any food needs',i));
  const {stayCost,freeLine,nothingToPay}=window.sjFirst, bill=stayCost(draft.coming,people,free), children=freeLine(bill.free);
  if(attending && !draft.stay)row('Stay','Please message Sophie or Joe about where you’ll stay','','stay');
  else if(attending)row('Stay',draft.stay==='villa'?'At La Conca':'Nearby',draft.stay==='villa'?nothingToPay?.(people,free)?'Nothing to pay us':bill.total+' in total'+(children?'. '+children:''):'Your own accommodation','stay');
  main.append(list);
  if(!reply)return;
  const edit=el('div','gp-change');
  edit.append(action('Edit attendance','gp-revise',()=>reply(true)));
  if(attending)edit.append(action('Edit stay','gp-revise',()=>details(true)),action('Edit food','gp-revise',()=>food(true)));
  main.append(edit);
}
