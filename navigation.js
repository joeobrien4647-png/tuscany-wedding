// Give an open panel a single Back entry. All entries use the already-clean address.
// The card's own close action handles nested days, travel steps and unsaved changes.
(() => {
  const root=document.getElementById('first');
  if(!root || !window.history.pushState)return;
  const marker='sjGuestPanel';
  let unwinding=false;
  const button=()=>root.querySelector('dialog[open] :is(.faq-close,.sv-close,.srj-close,.visit-close,.gp-record-close)')
    || root.querySelector('.fc-travel .tc-tray .tc-back:enabled')
    || root.querySelector('.fc-card .fc-close')
    || root.querySelector('.gp-controls .gp-back')
    || root.querySelector('.gp-account[open] > .gp-manage');
  function back(){
    const action=button();
    action?.click();
    if(action?.matches('.gp-manage'))action.focus({preventScroll:true});
  }
  const marked=()=>history.state?.[marker]===true;
  function follow(){
    if(unwinding || document.getElementById('sj-cinema') || location.search || location.hash)return;
    if(button()){
      if(!marked()){
        try{history.pushState({...history.state,[marker]:true},'',location.pathname);}
        catch{/* The on-screen Back control is still available. */}
      }
    }else if(marked()){
      unwinding=true;
      history.back();
    }
  }
  addEventListener('popstate',()=>{
    if(unwinding)unwinding=false;
    else if(!marked())back();
    follow();
  });
  // The account disclosure is nested in the home screen and toggles without a new child.
  root.addEventListener('toggle',event=>{
    if(event.target.matches('.gp-account'))follow();
  },true);
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.defaultPrevented||document.getElementById('sj-cinema'))return;
    if(button()?.matches('.gp-manage')){
      event.preventDefault();
      back();
    }
  },true);
  // Screens, dialogs and cards are direct children of the guest host.
  const observer=new MutationObserver(follow);
  observer.observe(root,{childList:true});
  follow();
})();
