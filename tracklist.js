// A private print of the selected titles and artists, drawn entirely in this browser.
(() => {
  const cream='#fff5dc', gold='#efc37b', green='#b8dfd0';
  const paper='#0d202d', edge='#a08859';
  const ui='500 34px Jost, sans-serif', display='500 53px "Bodoni Moda", Georgia, serif';
  const heading='italic 500 85px "Bodoni Moda", Georgia, serif', signature='100px Italianno, Georgia, serif';

  async function print(tracks){
    if(!tracks.length || tracks.length>3)return null;
    const canvas=document.createElement('canvas');
    const c=canvas.getContext('2d');
    if(!c)return null;
    if(document.fonts)await Promise.race([
      Promise.allSettled([ui,display,heading,signature].map(font=>document.fonts.load(font))),
      new Promise(resolve=>setTimeout(resolve,1500))
    ]);
    const commands=[];
    let y=411;
    // Break only as needed, including a long unspaced artist name.
    function wrap(text,font,colour,leading){
      const slices=typeof Intl.Segmenter==='function'?
        Array.from(new Intl.Segmenter('en',{granularity:'grapheme'}).segment(text),part=>part.segment):[...text];
      c.font=font;
      let line='';
      function finish(){
        commands.push({text:line.trim(),font,colour,y});
        y+=leading;
      }
      for(const ch of slices){
        if(line && c.measureText(line+ch).width>892){
          const i=line.lastIndexOf(' ');
          if(i>line.length/3){
            const rest=line.slice(i+1);
            line=line.slice(0,i);finish();line=rest;
          }else{finish();line='';}
        }
        line+=ch;
      }
      if(line.trim())finish();
    }
    tracks.forEach(({day,title,artist},i)=>{
      commands.push({rule:true,y:y-61});
      commands.push({text:'0'+(i+1)+'     '+day.toUpperCase(),font:ui,colour:gold,y});
      y+=76;
      wrap(title,display,cream,70);
      y-=12;
      wrap(artist,ui,green,46);
      y+=69;
    });
    canvas.width=1080;
    canvas.height=Math.max(675+225*tracks.length,y+150);
    const h=canvas.height;
    const fill=c.createLinearGradient(0,0,750,h);
    fill.addColorStop(0,'#214f4b');fill.addColorStop(.46,paper);fill.addColorStop(1,'#091923');
    c.fillStyle=fill;c.fillRect(0,0,1080,h);
    function circle(x,top,r,colour,filled=false){
      c.beginPath();c.arc(x,top,r,0,Math.PI*2);
      if(filled){c.fillStyle=colour;c.fill();}else{c.strokeStyle=colour;c.stroke();}
    }
    function rule(top){
      c.beginPath();c.moveTo(90,top);c.lineTo(990,top);c.strokeStyle=edge;c.lineWidth=1.5;c.stroke();
    }
    function text(value,x,top,font,colour,width){
      c.fillStyle=colour;c.font=font;
      c.fillText(value,x,top,width);
    }
    c.strokeStyle=edge;c.lineWidth=2;c.strokeRect(33,33,1014,h-66);
    c.save();
    c.beginPath();c.rect(35,35,1010,307);c.clip();
    circle(927,123,192,'#081a22',true);
    c.lineWidth=1.1;
    for(let r=84;r<191;r+=6)circle(927,123,r,r%4?'#45554e':'#243940');
    circle(927,123,79,'#a34836',true);
    circle(927,123,68,gold);
    circle(927,123,13,cream,true);
    circle(927,123,6,paper,true);
    c.restore();
    text('LA CONCA     /     28 – 31 MAY 2027',90,121,ui,gold,615);
    text('The wedding',84,211,heading,cream,610);
    text('playlist',84,300,heading,cream,610);
    for(const cmd of commands){
      if(cmd.rule)rule(cmd.y);
      else text(cmd.text,90,cmd.y,cmd.font,cmd.colour,900);
    }
    rule(h-170);
    text('Sophie & Joe',84,h-76,signature,gold,548);
    c.textAlign='right';
    text(['','OUR PICK','OUR TWO PICKS','OUR THREE PICKS'][tracks.length],990,h-92,ui,green,328);
    return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  }
  window.sjPicks.print=print;
})();
