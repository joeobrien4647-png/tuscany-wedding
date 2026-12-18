// The day a reveal opens. The wax breaks as it does on the invitation, the flap lifts and the page comes out of the envelope.
(function(root){
  'use strict';
  const sj=root.sjFirst;
  const COVER_SEAL=184;              // The width of the invitation's own seal.
  const LIFT=680, PAGE=1520;         // Milliseconds after the tap.
  const RISE=940, UNFOLD=860;        // Out of the envelope, then up to its full size.
  const HUSH=650;                    // With reduced motion the wax fades and the page fades in.
  const SVG='viewBox="0 0 360 128" preserveAspectRatio="none" focusable="false"';
  const box=el=>el.getBoundingClientRect();
  const span=(cls,markup)=>{
    const el=document.createElement('span');
    el.className='srj-'+cls;
    el.innerHTML=markup;
    return el;
  };

  // The flap is one shape with two sides, its paper then its lining. The lining also shows inside the envelope.
  function lined(flap){
    const shape=flap.querySelector('.srj-fold').getAttribute('d');
    const side=(fill,defs='')=>'<svg '+SVG+'>'+defs+'<path d="'+shape+'" fill="url(#srj-'+fill+')" stroke="#f3da9c" stroke-opacity=".62" vector-effect="non-scaling-stroke"/></svg>';
    const inside=span('inside',side('deep','<defs>'+
      '<linearGradient id="srj-deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9ae67"/><stop offset="1" stop-color="#6d4a22"/></linearGradient>'+
      '<linearGradient id="srj-lining" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a87a3a"/><stop offset=".5" stop-color="#dcb26c"/><stop offset="1" stop-color="#f6dfaa"/></linearGradient></defs>'));
    const lift=span('lift',side('paper')+side('lining'));
    flap.prepend(inside);
    flap.append(lift);
    return [inside,lift];
  }

  // The flap turns over in one sweep. Its sides change places at HALF, when it stands edge on, because Safari would draw both.
  function turn(lift,anim){
    const HALF=0.437,timing={duration:880,delay:LIFT,easing:'linear'};
    const at=deg=>'perspective(560px) rotateX('+deg+'deg)';
    const side=(before,after)=>[{opacity:before},{opacity:before,offset:HALF},{opacity:after,offset:HALF},{opacity:after}];
    anim(lift,[
      {transform:at(0),easing:'cubic-bezier(0.614,0.049,0.793,0.525)'},
      {transform:at(90),offset:HALF,easing:'cubic-bezier(0.169,0.5,0.363,1)'},
      {transform:at(180)}
    ],timing);
    anim(lift.firstChild,side(1,0),timing);
    anim(lift.lastChild,side(0,1),timing);
  }

  // The page starts inside the pocket. Cut along the edge the flap has left, it slides out, then opens to its full size.
  // EDGE follows the flap's own path, as parts of the envelope: across from its left side, then down from its top.
  const PAPER=.9, EDGE=[[.95,.044],[.55,.523],[.5,.551],[.45,.523],[.05,.044]];
  function rise(page,letter,anim){
    const from=box(letter),to=box(page);
    const scale=Math.min(1,from.width*PAPER/to.width);
    const x=from.left+from.width/2-to.left-to.width/2;
    const start=from.top+from.height*.551,out=from.top-Math.min(from.top-12,to.height*scale*.36);
    const place=(top,size,across)=>'translate('+across+'px, '+(top-to.top)+'px) scale('+size+')';
    const cut=points=>'polygon('+[[0,0],[to.width,0],...points].map(([a,b])=>a+'px '+b+'px').join(', ')+')';
    const pocket=top=>cut(EDGE.map(([a,b])=>[(a-.05)/PAPER*to.width,(from.top+b*from.height-top)/scale]));
    const whole=cut(EDGE.map(([a])=>[(a-.05)/PAPER*to.width,to.height]));
    page.style.transformOrigin='50% 0';
    anim(page,[
      {transform:place(start,scale,x),clipPath:pocket(start),easing:'cubic-bezier(.3,.05,.35,1)'},
      {transform:place(out,scale,x),clipPath:pocket(out),offset:RISE/(RISE+UNFOLD),easing:'cubic-bezier(.5,0,.2,1)'},
      {transform:place(to.top,1,0),clipPath:whole}
    ],{duration:RISE+UNFOLD,easing:'linear'});
  }

  // A page that closes is taken out of the document. This runs before the next frame is drawn.
  function whenGone(page,then){
    const watch=new MutationObserver(()=>{
      if(page.isConnected)return;
      watch.disconnect();
      then();
    });
    watch.observe(page.parentNode,{childList:true});
    return watch;
  }

  // page() opens the reveal and returns false if it could not. moveOn() then puts the next reveal in the envelope.
  function openLetter(letter,{page,moveOn}){
    const first=document.getElementById('first'),home=letter.closest('.fh-inner');
    const seal=letter.querySelector('.srj-seal'),flap=letter.querySelector('.srj-flap');
    const still=root.matchMedia('(prefers-reduced-motion: reduce)').matches || !!home?.hasAttribute('data-still');
    const timers=[],motions=[],extras=[];
    const at=(ms,fn)=>timers.push(setTimeout(fn,ms));
    const anim=(el,frames,timing)=>{
      if(el?.animate)motions.push(el.animate(frames,{duration:600,easing:'ease',fill:'both',...timing}));
    };
    let sheet,watch,finished=false;
    // A guest may tap again before the page is out. That must not open something else, or close the page as it rises.
    // The site's own clicks go through, because some reveals open by pressing another button on the home screen.
    const hold=event=>{
      if(!event.isTrusted || (sheet?event.target!==sheet:!home?.contains(event.target)))return;
      event.stopPropagation();
      event.preventDefault();
    };
    first.addEventListener('click',hold,true);
    function clear(){
      first.removeEventListener('click',hold,true);
      timers.forEach(clearTimeout);
      motions.forEach(motion=>motion.cancel());
      extras.forEach(el=>el.remove());
      letter.removeAttribute('data-opening');
      const cover=first.querySelector('.fm-fx');
      if(!still && cover)sj.fx?.attach(cover);
    }
    function finish(){
      if(finished)return;
      finished=true;
      clear();
      moveOn();
    }

    letter.setAttribute('data-opening',still?'':'lift');
    const broken=span('broken',sj.sealHalves('<use href="#srj-art"/>','viewBox="0 0 200 200" focusable="false"'));
    seal.append(broken);
    extras.push(broken);
    sj.sound?.crack();
    try{navigator.vibrate?.(18);}catch{}
    const wax=box(seal);
    sj.crackSeal(broken,anim,still,wax.width/COVER_SEAL);

    if(!still){
      const [inside,lift]=lined(flap);
      extras.push(inside,lift);
      const dust=document.createElement('canvas');
      dust.className='srj-dust';
      dust.setAttribute('aria-hidden','true');
      first.append(dust);
      extras.push(dust);
      sj.fx?.attach(dust);
      at(140,()=>sj.fx?.dust(wax.left+wax.width/2,wax.top+wax.height/2));
      anim(letter.querySelector('.srj-more'),[{opacity:1},{opacity:0}],{duration:360,delay:120});
      // The rest of the screen goes quiet while the envelope opens.
      const quiet=home?[...home.children].filter(el=>!el.contains(letter)).concat(letter.previousElementSibling||[]):[];
      quiet.forEach(el=>anim(el,[{opacity:1},{opacity:.22}],{duration:900,delay:260}));
      anim(flap.querySelector('.srj-shade'),[{opacity:1},{opacity:0}],{duration:420,delay:LIFT});
      turn(lift,anim);
    }

    at(still?HUSH:PAGE,()=>{
      if(page()===false){finish();return;}
      sheet=first.querySelector(':scope > dialog[open]');
      if(sheet){
        sheet.setAttribute('data-from-letter','');
        if(still)anim(sheet,[{opacity:0},{opacity:1}],{duration:420});
        else rise(sheet,letter,anim);
        watch=whenGone(sheet,()=>{
          finish();
          arrive(letter,still);
        });
      }
      at(sheet&&!still?RISE+UNFOLD+40:460,()=>{
        sheet?.removeAttribute('data-from-letter');
        sheet?.style.removeProperty('transform-origin');
        finish();
      });
    });
    return ()=>{
      if(finished)return;
      finished=true;
      watch?.disconnect();
      clear();
    };
  }

  // Back on the home screen: the opened letter comes up behind the next one.
  function arrive(letter,still){
    const opened=letter.previousElementSibling;
    if(still || !letter.isConnected || !opened?.animate || opened.hidden)return;
    opened.animate([{transform:'translateY(100%)'},{transform:'none'}],{duration:760,delay:180,fill:'backwards',easing:'cubic-bezier(.22,1,.36,1)'});
    for(const part of letter.querySelectorAll('.srj-more,.srj-info,.srj-left')){
      part.animate([{opacity:0},{opacity:1}],{duration:700,fill:'backwards',easing:'ease'});
    }
  }
  sj.openLetter=openLetter;
})(window);
