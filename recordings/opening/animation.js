/* Editable vector master. The scene clock is in seconds and the drawing board is 1600 × 900. */
'use strict';

const film = document.querySelector('#film');
const voice = document.querySelector('#voice');
const ctx = film.getContext('2d', { alpha: false });
const W = 1600, H = 900, LENGTH = 22;
const ink = { white:'#f5f7f4', sand:'#d6c6a9', ice:'#9ed8ec', muted:'#a6b4b7', dim:'#788d94' };
const limit = (v, a=0, b=1) => Math.max(a, Math.min(b, v));
const progress = (t, a, b) => limit((t-a)/(b-a));
const ease = x => x*x*(3-2*x);
const between = (t, a, b) => ease(progress(t,a,b));
const lerp = (a,b,k) => a+(b-a)*k;

function group(draw, alpha=1, dx=0, dy=0) {
  if (alpha<=0) return;
  ctx.save(); ctx.globalAlpha*=alpha; ctx.translate(dx,dy); draw(); ctx.restore();
}
function gradient(x1,y1,x2,y2,stops,context=ctx) {
  const g=context.createLinearGradient(x1,y1,x2,y2);
  stops.forEach(([offset,color])=>g.addColorStop(offset,color));
  return g;
}
function radial(x,y,r,stops,context=ctx) {
  const g=context.createRadialGradient(x,y,0,x,y,r);
  stops.forEach(([offset,color])=>g.addColorStop(offset,color));
  return g;
}
function path(points,{stroke,fill,width=1,dash=[],closed=false}={}) {
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  if (closed) ctx.closePath();
  if (fill) { ctx.fillStyle=fill;ctx.fill(); }
  if (stroke) { ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]); }
}
function line(x1,y1,x2,y2,color,width=1,dash=[]) {
  path([[x1,y1],[x2,y2]],{stroke:color,width,dash});
}
function ellipse(x,y,rx,ry,fill,stroke,width=1) {
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  if (fill) {ctx.fillStyle=fill;ctx.fill();}
  if (stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function rect(x,y,w,h,r,fill,stroke,width=1) {
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function txt(str,x,y,size,options={}) {
  const {color=ink.white,weight=500,align='left',family='"DM Sans",sans-serif',style='',tracking=0}=options;
  ctx.font=(style?style+' ':'')+weight+' '+size+'px '+family;
  ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillStyle=color;
  ctx.letterSpacing=tracking+'px';ctx.fillText(str,x,y);ctx.letterSpacing='0px';
}
function eyebrow(str,x,y,color=ink.sand) {
  line(x,y-6,x+28,y-6,color,1.7);
  txt(str.toUpperCase(),x+40,y,17,{weight:700,tracking:2.1,color});
}
function wordmark(x,y,scale=1) {
  group(()=>{
    ctx.scale(scale,scale);
    // Same uppercase, right-aligned stack and italic wordtail as ExchangeIdentity.
    const options={weight:600,color:'#ffffff',tracking:-0.7};
    txt('I',0,0,18,options);txt('’',5.2,0,18,{...options,color:ink.sand});txt('M',8.8,0,18,options);
    txt('IN',25.7,16,18,{...options,align:'right'});
    txt('If',34.5,17,56,{weight:400,style:'italic',family:'Spectral,Georgia,serif',color:ink.ice,tracking:-2});
  },1,x,y);
}
function cross(x,y,r=5,color='#40545b') {
  line(x-r,y,x+r,y,color);line(x,y-r,x,y+r,color);
}
function outlineRect(x,y,w,h,k=14) {
  return [[x,y+k],[x+k,y],[x+w,y],[x+w,y+h-k],[x+w-k,y+h],[x,y+h]];
}
function glass(x,y,w,h,accent=ink.ice) {
  const polygon=outlineRect(x,y,w,h);
  path(polygon,{closed:true,fill:gradient(x,y,x+w*.7,y+h,[[0,'#2a3a40'],[.38,'#1d2b31'],[1,'#142127']]),
    stroke:'#46606a',width:1.25});
  path([[x,y+h*.42],[x,y+14],[x+14,y],[x+w*.63,y]],{stroke:gradient(x,y,x+w*.64,y,
    [[0,accent],[.22,'#96adb075'],[1,'#91abb400']]),width:1.7});
  path([[x+w*.67,y+h],[x+w-14,y+h],[x+w,y+h-14],[x+w,y+h*.68]],{stroke:'#a7c0c047',width:1.3});
}
function corners(x,y,w,h) {
  [[x,y,1,1],[x+w,y,-1,1],[x,y+h,1,-1],[x+w,y+h,-1,-1]].forEach(([a,b,i,j])=>{
    path([[a+i*13,b],[a,b],[a,b+j*13]],{stroke:'#718b946d',width:1.1});
  });
}
function makeGround() {
  const bg=document.createElement('canvas');bg.width=1920;bg.height=1080;
  const b=bg.getContext('2d');b.scale(bg.width/W,bg.height/H);
  b.fillStyle=gradient(0,0,1550,900,[[0,'#121819'],[.43,'#131b1e'],[1,'#0d1417']],b);b.fillRect(0,0,W,H);
  b.fillStyle=radial(1082,413,785,[[0,'#263b437d'],[.52,'#20333b55'],[1,'#10171900']],b);b.fillRect(0,0,W,H);
  b.fillStyle=radial(190,115,560,[[0,'#65564224'],[1,'#4a422a00']],b);b.fillRect(0,0,W,H);
  const grid=b.createLinearGradient(325,0,1535,0);
  grid.addColorStop(0,'#91b0b401');grid.addColorStop(.35,'#91b0b412');grid.addColorStop(.82,'#91b0b418');grid.addColorStop(1,'#91b0b409');
  b.strokeStyle=grid;b.lineWidth=.8;b.beginPath();
  for(let x=38;x<W;x+=44){b.moveTo(x,108);b.lineTo(x,821);}
  for(let y=118;y<821;y+=44){b.moveTo(40,y);b.lineTo(1560,y);}
  b.stroke();
  // A deterministic, very fine matte texture sits below every moving element.
  const tile=document.createElement('canvas');tile.width=160;tile.height=160;
  const tc=tile.getContext('2d'),data=tc.createImageData(160,160);let seed=4769;
  for(let i=0;i<data.data.length;i+=4) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const c=seed&255;data.data[i]=c;data.data[i+1]=c;data.data[i+2]=c;data.data[i+3]=12;
  }
  tc.putImageData(data,0,0);b.fillStyle=b.createPattern(tile,'repeat');b.fillRect(0,0,W,H);
  return bg;
}
const ground=makeGround();

function header(){
  wordmark(77,53,.94);
  const rule=gradient(76,0,1523,0,[[0,'#a9b5b56b'],[.17,'#657d8250'],[.82,'#556b7155'],[1,'#7e969b7a']]);
  line(76,99,1524,99,rule,1);line(76,827,1524,827,'#70858a4f');
  path([[1272,54],[1278,48],[1284,54],[1278,60]],{stroke:ink.sand,width:1.6,closed:true});
  txt('CONCEPT ILLUSTRATION',1523,59,16.5,{align:'right',color:'#cbd1ce',weight:600,tracking:2.2});
}
function copy(lines,sub,t,start,end,tag,accent=ink.sand) {
  const op=between(t,start,start+.21)*(1-between(t,end-.14,end));
  group(()=>{
    eyebrow(tag,78,244,accent);
    lines.forEach((s,i)=>txt(s,75,337+i*78,lines.some(v=>v.length>12)?66:74,{weight:500,tracking:-3.6}));
    sub.forEach((s,i)=>txt(s,80,499+i*36,26,{weight:400,color:'#b9c4c3',tracking:-.4}));
  },op,0,(1-between(t,start,start+.32))*10);
}
function arrow(x,y,angle,color,size=8,width=2) {
  group(()=>{ctx.rotate(angle);path([[-size,-size*.6],[0,0],[-size,size*.6]],{stroke:color,width});},1,x,y);
}
function port(x,y,color=ink.ice,filled=false,size=4) {
  ellipse(x,y,size,size,filled?color:'#18262b',color,1.6);
}
function shadow(x,y,rx,ry) {
  group(()=>{
    ctx.scale(rx,ry);ctx.fillStyle=radial(0,0,1,[[0,'#02060690'],[.5,'#03070855'],[1,'#02060700']]);
    ctx.fillRect(-1,-1,2,2);
  },1,x,y);
}

function notebook(x,y,scale) {
  shadow(x-4,y+88,156*scale,40*scale);
  group(()=>{
    ctx.scale(scale,scale);
    function deck(d,draw) {
      ctx.save();ctx.translate(0,d);ctx.transform(.91,.22,-.35,.65,0,0);draw();ctx.restore();
    }
    deck(15,()=>rect(-94,-122,188,244,8,'#614e3d','#9b886e',2));
    for(let n=13;n>=2;n-=2) deck(n,()=>rect(-92,-120,184,240,7,n%4===1?'#ccbea5':'#978e7c'));
    deck(0,()=>{
      rect(-94,-122,188,244,8,gradient(-94,-120,94,122,[[0,'#f0dfbc'],[.38,'#d5bd96'],[1,'#ab906e']]),'#f3e1bf',2);
      rect(-82,-111,163,220,4,null,'#a4896277',1.2);
      rect(-72,-117,4,235,2,'#7d67536e');
      for(let i=0;i<5;i++) line(-49,32+i*9,48-(i===4?23:0),32+i*9,'#816d5468',1.3);
      rect(-46,-70,60,25,3,null,'#826e5275',1.4);
      line(-38,-58,4,-58,'#826e525c',1.2);
      path([[42,121],[55,121],[55,140],[48,135],[42,140]],{fill:'#70939a',stroke:'#b1c5bb',width:1,closed:true});
      for(let by=-99;by<107;by+=25) {
        ellipse(-82,by,4.6,5.7,'#594e41');
        ctx.beginPath();ctx.ellipse(-91,by-4,11.3,8.5,.10,.05,Math.PI*1.83);
        ctx.strokeStyle='#3b403f';ctx.lineWidth=4.7;ctx.stroke();
        ctx.beginPath();ctx.ellipse(-91,by-4,11.3,8.5,.10,Math.PI,Math.PI*1.82);
        ctx.strokeStyle='#d2d8cd';ctx.lineWidth=1.55;ctx.stroke();
      }
    });
  },1,x,y);
}
function fountainPen(x,y,scale) {
  shadow(x+3,y+92,125*scale,25*scale);
  group(()=>{
    ctx.scale(scale,scale);ctx.rotate(-.85);
    const steel=gradient(0,-11,0,12,[[0,'#e4eee6'],[.23,'#a6b9b2'],[.51,'#647b7b'],[.83,'#485a5b'],[1,'#b9cccb']]);
    const lacquer=gradient(0,-15,0,15,[[0,'#c0e2e4'],[.13,'#91babf'],[.36,'#577d88'],[.7,'#354f58'],[.9,'#2b434a'],[1,'#7b999b']]);
    rect(-142,-15,104,30,[13,4,4,13],lacquer,'#a3bfc0',1.3);
    rect(-131,-13,4,26,1,steel);rect(-47,-16,8,32,2,steel,'#c7d5cb',1);
    path([[-38,-12],[63,-10],[76,-7],[76,7],[63,10],[-38,12]],{fill:lacquer,stroke:'#92b0b2',width:1.1,closed:true});
    rect(55,-10,6,20,1,steel);rect(62,-9,4,18,1,'#26373a');
    path([[70,-8],[98,-6],[101,6],[70,8]],{fill:'#273d42',stroke:'#7b9493',width:1.1,closed:true});
    for(let i=0;i<5;i++) line(75+i*3,-7,75+i*3,7,'#71878670',1);
    path([[96,-6],[105,-9],[135,-1],[143,0],[132,3],[105,10],[96,6]],{fill:gradient(96,-10,114,12,[[0,'#e0d1ac'],[.52,'#bbac8c'],[1,'#776d59']]),stroke:'#eadcba',width:1,closed:true});
    line(106,.4,141,.1,'#574e40',1.15);ellipse(105,.4,1.6,1.6,'#5e5343');
    path([[-127,-11],[-124,-18],[-75,-19],[-61,-15],[-66,-13],[-77,-15],[-119,-14]],{fill:steel,stroke:'#c3d5d0',width:1.1,closed:true});
    line(-31,-8,47,-6,'#d2eeec83',1.4);
  },1,x,y);
}
function connectorCurve(t,isBack,emphasis) {
  const a=isBack?[1213,498,1160,632,923,664,824,553]:[827,366,912,244,1169,248,1217,351];
  const [x0,y0,x1,y1,x2,y2,x3,y3]=a;
  const sample=k=>{const n=1-k;return [n*n*n*x0+3*n*n*k*x1+3*n*k*k*x2+k*k*k*x3,n*n*n*y0+3*n*n*k*y1+3*n*k*k*y2+k*k*k*y3];};
  const dots=[];const until=limit(t);
  for(let j=0;j<=60;j++)dots.push(sample(until*j/60));
  path(dots,{stroke:emphasis,width:2.9});const last=sample(until),prior=sample(Math.max(0,until-.019));
  if(until>.045)arrow(last[0],last[1],Math.atan2(last[1]-prior[1],last[0]-prior[0]),emphasis,9,2.4);
}
function termTag(label,title,x,y,color,t) {
  group(()=>{
    const w=label==='IF'?48:58;
    rect(x,y-30,w,37,6,'#1d3036',color,1.15);
    txt(label,x+w/2,y-3,23,{weight:600,color,align:'center',tracking:-.7});
    txt(title,x+w+16,y-3,21,{color:'#cad4d3',weight:500});
  },t,0,(1-t)*6);
}
function direct(t) {
  copy(['My notebook','for your pen.'],['I’ll give mine if I get yours.'],t,-1,3.75,'Direct barter');
  copy(['Our terms','match.'],['Each person wants what','the other offers.'],t,3.68,6.83,'Direct barter');
  termTag('IF','Conditional offer',80,579,ink.sand,between(t,2.17,2.49)*(1-between(t,3.56,3.75)));
  termTag('Fit','Compatible offers',80,605,ink.ice,between(t,5.18,5.51));
  corners(614,189,892,522);
  group(()=>{
    const cx=1057,cy=452;
    for(let i=0;i<2;i++) ellipse(cx,cy,366+i*13,192+i*7,null,i?'#72929a21':'#72929a3d',1);
    line(670,cy,714,cy,'#758e8d65');line(1400,cy,1450,cy,'#758e8d65');
    cross(cx,cy,6,'#8aa1a55a');
    for(let i=0;i<39;i++) {
      const a=Math.PI*.98+i*Math.PI/40;
      const tx=cx+Math.cos(a)*379,ty=cy+Math.sin(a)*199;
      line(tx,ty,tx+Math.cos(a)*(i%5===0?8:3),ty+Math.sin(a)*(i%5===0?8:3),i%5===0?'#8aa1a551':'#8aa1a532',1);
    }
    connectorCurve(between(t,.38,1.95),false,'#d7c6a4');
    connectorCurve(between(t,3.72,4.61),true,'#96cddd');
    const bringIn=between(t,0,.88),settle=between(t,3.72,4.72);
    notebook(842+bringIn*13+settle*5,455+(1-bringIn)*16,1.08);
    fountainPen(1246-bringIn*10-settle*5,431+(1-bringIn)*13,1.15);
    txt('Notebook',854,639,21,{align:'center',weight:500,color:'#dfd3b9'});
    txt('Pen',1240,639,21,{align:'center',weight:500,color:'#b4d8df'});
  });
}

function laptop(x,y,kind) {
  group(()=>{
    const width=[47,50,51][kind],half=width/2;
    path([[-half,-15],[-half+3,-18],[half,-18],[half+2,9],[-half+2,9]],{
      closed:true,fill:'#20343b',stroke:'#c6d9d8',width:1.6});
    path([[-half+5,-13],[half-4,-13],[half-3,4],[-half+5,4]],{
      closed:true,fill:gradient(0,-15,15,12,[[0,'#63818a'],[1,'#2f4650']]),stroke:'#9fb8ba88',width:.8});
    path([[-half+2,10],[half+2,10],[half+10,16],[half+8,18],[-half-6,18],[-half-8,16]],{
      closed:true,fill:'#52696b',stroke:'#bbc7be',width:1.3});
    line(-8,13,10,13,'#afbdba',1);
    if(kind===0)ellipse(12,13,1.4,1.4,ink.sand);
    if(kind===1)line(-14,-8,5,-8,'#a1bbbc60');
    if(kind===2)ellipse(1,-16,1,1,'#d9e7dc');
  },1,x,y);
}
function coins(x,y,scale=1) {
  group(()=>{
    ctx.scale(scale,scale);
    for(let i=3;i>=0;i--) {
      const dx=i*.6,dy=i*4;
      ellipse(dx,dy,20,7.8,i===0?'#c8b68d':'#7f765e','#d1bf99',1.2);
      if(i>0)line(-13,dy+2,8,dy+5,'#d2bd8f50');
    }
    ellipse(0,.1,13,4.5,null,'#837b66',.8);
  },1,x,y);
}
function dock(x,y,scale=1) {
  group(()=>{
    ctx.scale(scale,scale);
    path([[-43,-8],[12,-18],[43,-6],[-12,7]],{fill:'#8c9b9a',stroke:'#d8dcd1',width:1.3,closed:true});
    path([[-43,-8],[-12,7],[43,-6],[43,3],[-12,18],[-43,2]],{fill:'#44595c',stroke:'#a6b3ac',width:1.3,closed:true});
    path([[-10,7],[42,-6],[42,3],[-10,17]],{fill:'#283e44'});
    for(let n=0;n<3;n++){
      const px=-6+n*12;
      path([[px,8-n*3],[px+6.2,6.4-n*3],[px+6.2,10-n*3],[px,11.5-n*3]],{closed:true,fill:'#111d22',stroke:'#adbdb9',width:.65});
    }
    ctx.beginPath();ctx.moveTo(20,-12);ctx.bezierCurveTo(31,-26,46,-25,51,-25);ctx.strokeStyle='#aab8b4';ctx.lineWidth=2.5;ctx.stroke();
    rect(50,-27,13,5,1.5,'#adbbb6');
  },1,x,y);
}
function shopGlyph(x,y) {
  group(()=>{
    path([[-22,-15],[15,-15],[23,-4],[-26,-4]],{closed:true,fill:'#6b7d7b',stroke:'#d6c8a9',width:1.5});
    path([[-21,0],[-21,18],[18,18],[18,0]],{stroke:'#cec4a9',width:1.8});
    for(let i=0;i<4;i++)line(-14+i*9,-14,-18+i*10,-4,'#cabd9e',1.5);
    rect(-14,2,13,9,1,null,'#c3c4ac',1.3);rect(4,2,8,16,1,null,'#c3c4ac',1.3);
  },1,x,y);
}
function tracedRoute(points,fraction,color,width=2.5) {
  if (fraction<=0) return;
  const lengths=points.slice(1).map(([x,y],i)=>Math.hypot(x-points[i][0],y-points[i][1]));
  let remaining=lengths.reduce((a,b)=>a+b,0)*limit(fraction);
  const draw=[points[0]];
  for(let i=0;i<lengths.length;i++) {
    const ratio=Math.min(1,remaining/lengths[i]);
    draw.push([lerp(points[i][0],points[i+1][0],ratio),lerp(points[i][1],points[i+1][1],ratio)]);
    remaining-=lengths[i];if(remaining<=0)break;
  }
  path(draw,{stroke:color,width});
}
function participant(cx,name,item,index) {
  glass(cx-86,274,172,144,index===3?ink.sand:ink.ice);
  if(index<3)laptop(cx-46,311,index);else coins(cx-47,304,.89);
  txt(name,cx-67,354,25,{weight:600,tracking:-.7});
  txt(item,cx-67,385,19,{color:'#b9c6c7',weight:400,tracking:-.4});
}
function flare(x,y,t) {
  const amount=Math.sin(Math.PI*progress(t,12.79,13.26))**2;
  if (amount<.001) return;
  group(()=>{
    ctx.scale(1,.36);
    ctx.fillStyle=radial(0,0,128,[[0,'#d6f3fb61'],[.13,'#bde8f460'],[.55,'#73b3ca23'],[1,'#5c9ab400']]);
    ctx.fillRect(-128,-128,256,256);
  },amount,x,y);
  group(()=>{
    const rim=gradient(x-120,y,x+117,y,[[0,'#94d5ed00'],[.39,'#a4ddee7d'],[.5,'#ffffff'],[.61,'#a4ddee92'],[1,'#94d5ed00']]);
    line(x-120,y,x+117,y,rim,2.3);ellipse(x,y,3.8,2.5,'#efffff');
  },amount);
}
function exchange(t) {
  copy(['One offer','short.'],['Four people have offers.','Jules’s cash minimum is still open.'],t,6.47,9.43,'Laptop exchange');
  copy(['The shop','wants the dock.'],['It offers CKB for Maya’s','spare USB-C dock.'],t,9.37,12.82,'Laptop exchange');
  copy(['All five','fit.'],['Everyone’s terms line up.','Ready for review.'],t,12.77,15.10,'Laptop exchange',ink.ice);
  corners(592,195,916,535);
  const xs=[698,915,1132,1349];
  const join=between(t,12.49,12.80),shop=between(t,9.38,10.16);
  // The arrows between cards point from the laptop supplier to its requester.
  for(let i=0;i<3;i++) {
    const right=xs[i+1]-90,left=xs[i]+91;
    line(right,338,left,338,'#98b6bd',2);
    arrow(left,338,Math.PI,'#b8d7dc',7,1.8);
  }
  const bus='#91b1b7',ready=join>.98;
  for(let i=0;i<3;i++) {
    path([[xs[i],418],[xs[i],483]],{stroke:bus,width:2});
    port(xs[i],419,bus,false,3.4);ellipse(xs[i],483,2.8,2.8,bus);
  }
  path([[xs[0],483],[1260,483]],{stroke:bus,width:2.3});
  path([[1321,483],[1349,483],[1349,418]],{stroke:ready?ink.ice:'#83999d',width:2.1});
  arrow(1349,423,-Math.PI/2,ready?ink.ice:'#a6b4b3',7,1.8);
  path([[1261,483],[1321,483]],{stroke:ready?'#718a90':'#ab9c7c71',width:1.5,dash:[3,8]});
  if(!ready){
    path([[1260,476],[1260,490]],{stroke:ink.sand,width:2});
    path([[1321,476],[1321,490]],{stroke:ink.sand,width:2});
  }
  group(()=>txt('Cash shortfall',1290,457,19,{color:ink.sand,align:'center'}),1-join);
  txt('CKB offers',707,516,18,{color:'#a8b9bb',weight:500});
  // The dock is Maya's property. Its separate path leads to the shop, never to the CKB bus.
  path([[940,418],[940,457],[956,473],[956,497],[902,551],[902,571]],{stroke:'#927f637d',width:1.65,dash:[5,5]});
  path([[940,418],[940,457],[956,473],[956,497],[902,551],[902,571]],{stroke:'#bea887',width:1.8});
  shadow(891,621,69,13);dock(891,607,1.05);
  txt('Maya’s spare dock',891,665,20,{align:'center',color:'#ddcfb4'});
  const branch=[[1218,606],[1248,606],[1290,564],[1290,503],[1310,483]];
  group(()=>{
    path([[954,606],[1030,606]],{stroke:'#637573',width:1.6,dash:[3,7]});
    path(branch,{stroke:'#637573',width:1.55,dash:[3,7]});
  },shop);
  const dockOffer=between(t,10.15,11.25);
  tracedRoute([[954,606],[1030,606]],dockOffer,'#cfb990',2.4);
  if(dockOffer>.95)arrow(1030,606,0,'#cfb990',7,1.9);
  tracedRoute(branch,between(t,11.10,12.53),'#d2c09d',2.2);
  tracedRoute([[1260,483],[1321,483]],join,ink.ice,3);
  if(ready) {
    port(1310,483,ink.ice,true,3.2);
    group(()=>txt('Terms align',1290,457,19,{color:ink.ice,align:'center'}),between(t,12.79,13.10));
  }
  group(()=>{
    glass(1042,550,175,112,ink.sand);shopGlyph(1077,579);
    txt('Repair shop',1060,618,23,{weight:600,tracking:-.65});
    txt('Offers CKB',1060,644,18,{color:'#d4c4a3'});
  },shop,0,(1-shop)*58);
  [['Sam','Wants ThinkPad'],['Maya','Wants Dell'],['Ari','Wants MacBook'],['Jules','Wants CKB']].forEach(([name,item],i)=>{
    const f=between(t,6.48+i*.055,6.85+i*.055);
    group(()=>participant(xs[i],name,item,i),f,0,(1-f)*10);
  });
  flare(1310,483,t);
}

function wallet(x,y,accent) {
  shadow(x,y+54,95,17);
  group(()=>{
    path([[-47,-30],[-5,-51],[58,-27],[26,-12]],{closed:true,fill:'#506568',stroke:'#a7bcb9',width:1.5});
    path([[-24,-31],[-24,-58],[23,-44],[23,-16]],{closed:true,fill:accent,stroke:'#d0dacf',width:1.2});
    path([[-19,-50],[16,-40]],{stroke:'#4f696a',width:2.5});
    path([[-57,-27],[9,-7],[58,-28],[58,28],[10,49],[-57,25]],{closed:true,fill:gradient(-45,-19,62,51,[[0,'#657a79'],[.28,'#41585c'],[1,'#283c43']]),stroke:'#c0cfc8',width:1.7});
    path([[9,-7],[10,49],[58,28],[58,-28]],{closed:true,fill:'#263b40',stroke:'#90a8a9',width:1.1});
    path([[-50,-17],[0,-2],[1,39],[-49,22]],{closed:true,stroke:'#a0b3ac60',dash:[3,4],width:1.1});
    path([[27,6],[62,-8],[62,6],[29,20]],{closed:true,fill:'#678183',stroke:'#b7c9c2',width:1.2});
    ellipse(51,3,2.4,2.8,'#dae1d6');
  },1,x,y);
}
function inventory(x,y) {
  group(()=>{
    for(let j=1;j>=0;j--) {
      const dy=j*19;
      path([[-61,-15+dy],[3,-39+dy],[62,-16+dy],[-2,10+dy]],{closed:true,fill:j?'#405355':'#89938c',stroke:'#b2c3ba',width:1.5});
      path([[-61,-15+dy],[-2,10+dy],[62,-16+dy],[62,-3+dy],[-2,23+dy],[-61,-1+dy]],{closed:true,fill:j?'#34494e':'#42585a',stroke:'#a0b5b2',width:1.1});
      for(let i=0;i<3;i++)line(23+i*10,7-i*4+dy,28+i*10,5-i*4+dy,'#c5d7cc',1.8);
    }
    group(()=>coins(0,0,.75),1,-11,-31);
  },1,x,y);
}
function approval(x,y,label,t) {
  // The participants' two decisions stay visible after the lockstep approval beat.
  rect(x,y-20,21,21,3,null,t>.98?ink.ice:'#788b8f',1.5);
  tracedRoute([[x+4,y-9],[x+9,y-4],[x+17,y-15]],t,ink.ice,2.1);
  txt(label,x+32,y,20,{weight:500,color:t>.98?'#dbe6e3':'#94a4a6'});
}
function transit(x1,x2,y,t,start,end,color) {
  const active=progress(t,start,end),p=ease(active);
  line(x1,y,x2,y,'#68838b',1.5);
  arrow(x2-6,y,0,'#90a8aa',8,1.6);
  if(active>0 && active<1){
    const x=lerp(x1,x2,p);
    const drag=Math.min(38,x-x1);
    line(x-drag,y,x,y,gradient(x-drag-.001,y,x,y,[[0,'#9ed8ec00'],[1,color]]),2.8);
    ellipse(x,y,5.5,5.5,'#172529',color,2.4);
    ellipse(x,y,2.2,2.2,color);
  }
  port(x1,y,color,active>=1,4);port(x2,y,color,active>=1,4);
}
function currency(t) {
  eyebrow('Separate currency example',79,178,ink.ice);
  const second=between(t,16.62,16.91);
  group(()=>txt('Approval comes first.',75,270,72,{weight:500,tracking:-3.2}),1-second,0,-second*6);
  group(()=>txt('Two Fiber payments.',75,270,72,{weight:500,tracking:-3.2}),second,0,(1-second)*8);
  approval(1036,223,'You approve',between(t,15.12,15.56));
  approval(1036,265,'Provider approves',between(t,15.64,16.14));
  group(()=>txt('Each payer authorizes their own payment.',80,316,26,{weight:400,color:'#c3d2d1',tracking:-.3}),
    between(t,16.14,16.38));
  corners(77,342,1445,371);
  const y=502;
  transit(324,641,y,t,16.96,18.05,ink.sand);
  transit(958,1275,y,t,19.03,20.30,ink.ice);
  txt('CKB',493,460,29,{align:'center',weight:600,color:ink.sand,tracking:-.6});
  txt('test cWBTC',1111,460,29,{align:'center',weight:600,color:ink.ice,tracking:-.6});
  const incoming=between(t,18.05,18.26),outgoing=between(t,20.30,20.53);
  group(()=>txt('Into inventory',493,548,20,{align:'center',color:'#ccc4af'}),incoming);
  group(()=>txt('From inventory',1111,548,20,{align:'center',color:'#b6d6dd'}),outgoing);
  wallet(225,491,'#d3c298');
  wallet(1373,491,'#94c6d6');
  txt('You send',224,623,29,{align:'center',tracking:-.8});
  txt('You receive',1371,623,29,{align:'center',tracking:-.8});
  txt('Your selected token',1371,660,20,{align:'center',color:'#bccbcc'});
  glass(655,385,288,256,ink.ice);
  inventory(800,461);
  txt('Currency provider',800,556,28,{align:'center',weight:600,tracking:-.85});
  txt('Available inventory',800,593,20,{align:'center',weight:400,color:'#b9c7c7'});
  txt('Testnet illustration  ·  Test cWBTC has no monetary value.',79,775,21,{color:'#bbc8c8',weight:400,tracking:-.15});
}
function wipe(t,a,b,previous,next) {
  previous(t);
  const p=between(t,a,b);
  if(p<=0)return;
  if(p>=1){next(t);return;}
  const x=lerp(-100,1700,p);
  ctx.save();ctx.beginPath();ctx.moveTo(0,104);ctx.lineTo(x+61,104);ctx.lineTo(x-61,824);ctx.lineTo(0,824);ctx.closePath();ctx.clip();
  ctx.drawImage(ground,0,0,W,H);next(t);ctx.restore();
}
function drawOpening(seconds) {
  const t=limit(seconds,0,LENGTH);
  ctx.setTransform(film.width/W,0,0,film.height/H,0,0);ctx.globalAlpha=1;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.drawImage(ground,0,0,W,H);
  if(t<6.55)direct(t);
  else if(t<6.87)wipe(t,6.55,6.87,direct,exchange);
  else if(t<14.71)exchange(t);
  else if(t<15.02)wipe(t,14.71,15.02,exchange,currency);
  else currency(t);
  header();
}
window.drawOpening=drawOpening;
window.movieReady=Promise.all([
  ...[400,500,600,700].map(w=>document.fonts.load(w+' 32px "DM Sans"')),
  document.fonts.load('italic 400 48px Spectral')
]).then(()=>{
  drawOpening(0);
  let frame;
  function play() {
    drawOpening(voice.currentTime);
    if(!voice.paused&&!voice.ended)frame=requestAnimationFrame(play);
  }
  voice.addEventListener('play',()=>{cancelAnimationFrame(frame);play();});
  voice.addEventListener('seeked',()=>drawOpening(voice.currentTime));
  voice.addEventListener('ended',()=>drawOpening(LENGTH));
});
