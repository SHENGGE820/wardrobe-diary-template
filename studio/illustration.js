import {dimensions,headShapes} from './avatar.js';

const rounded=(value,min,max)=>Math.max(min,Math.min(max,value));
function tone(hex,factor,bias=0) {
  const color=parseInt(hex.slice(1),16);
  return '#'+[16,8,0].map(shift=>Math.round(rounded(((color>>shift)&255)*factor+bias,0,255)).toString(16).padStart(2,'0')).join('');
}
function painter(ctx) {
  function shape(path,fill,stroke='#44352e',width=.85) {
    const geometry=new Path2D(path);
    if(fill){ctx.fillStyle=fill;ctx.fill(geometry);}
    if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke(geometry);}
  }
  function ellipse(x,y,rx,ry,fill) {
    ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
    ctx.fillStyle=fill;
    ctx.fill();
  }
  function gradient(x,y,x2,y2,colors) {
    const result=ctx.createLinearGradient(x,y,x2,y2);
    colors.forEach((color,i)=>result.addColorStop(i/(colors.length-1),color));
    return result;
  }
  return {shape,ellipse,gradient};
}
function drawHead(ctx,body,portrait,size,y) {
  const {shape,ellipse,gradient}=painter(ctx);
  ctx.save();
  ctx.translate(4,y);
  ctx.scale(size/64,size/64);
  const jaw=headShapes[body.face].jaw*23;
  const skin=body.skin,edge=tone(skin,.56),shade=tone(skin,.83),light=tone(skin,1.06,8);
  const hair=body.hair==='bob'?'#392b2c':'#312b2d',lock='#54424a';
  if(body.hair==='bob') {
    shape('M-24 18 Q-26 -5 -5 -8 Q22 -13 26 10 L28 46 Q32 53 28 60 Q17 65 7 60 L-3 54 Q-18 66 -31 57 Q-24 44 -26 32 Z',
      gradient(-28,14,30,49,['#514047',hair,'#2b262a']),'#38292c');
    shape('M-23 35 Q-22 46 -26 56 M21 27 Q21 44 28 54 M15 46 Q16 54 20 59',null,lock,.8);
  }
  shape('M-10 49 L-10 63 Q-15 67 -19 69 Q0 80 20 69 L11 63 L11 49 Z',gradient(-11,52,12,67,[shade,skin]),edge);
  const head='M-23 21 Q-23 1 -3 -1 Q18 -1 23 16 L22 36 Q20 46 '+jaw+' 47 Q7 58 1 59 Q-9 59 '+(-jaw)+' 46 Q-23 42 -23 21Z';
  shape('M-21 29 Q-29 26 -26 39 Q-23 44 -19 41 M22 29 Q29 27 25 38 Q23 42 20 41',skin,edge);
  shape(head,gradient(-23,10,28,43,[light,skin,shade]),edge);
  if(portrait) {
    ctx.save();
    ctx.clip(new Path2D(head));
    ctx.drawImage(portrait,-27,0,55,63);
    ctx.restore();
  } else {
    shape('M-19 27 Q-13 23 -6 26 M6 25 Q11 22 18 24',null,'#4e3632',1.55);
    shape('M-19 32 Q-13 28 -6 31 Q-12 37 -18 35 Z M6 31 Q12 27 18 30 Q15 36 7 35 Z','#fbede5','#5f3e39',.63);
    ellipse(-12,32.8,2.9,3.2,'#644b43');
    ellipse(12,32,2.9,3.2,'#644b43');
    ellipse(-11.2,31.6,.95,1.05,'#fff8ed');
    ellipse(12.8,30.7,.95,1.05,'#fff8ed');
    shape('M-19 32 Q-13 28 -6 31 M6 31 Q12 27 18 30',null,'#392b2b',1.18);
    shape('M1 37 L-1 42 Q1 43 4 42 M-5 48 Q0 49 7 46',null,tone(skin,.56),.92);
    shape('M-4 49 Q1 52 6 48',null,tone(skin,.78),.66);
  }
  if(body.hair==='bob') {
    shape('M-25 27 Q-31 3 -13 -5 Q1 -13 17 -5 Q34 4 24 37 L20 31 Q15 24 14 14 Q4 21 -5 20 L-1 14 Q-12 22 -20 25 L-23 42 Z',
      gradient(-22,0,27,29,[lock,hair,'#2a2226']),'#37272c');
    shape('M-23 14 Q-15 -1 0 -3 M-17 18 Q-4 11 2 3 M18 0 Q25 12 22 25',null,'#745859',.8);
  } else {
    shape('M-24 29 Q-29 18 -25 7 L-28 10 Q-24 -1 -14 -4 L-19 -5 Q-7 -11 2 -7 Q16 -10 23 0 Q29 5 25 24 L21 32 L18 21 Q9 17 8 8 Q2 18 -10 21 L-6 15 Q-14 24 -21 24 L-22 32Z',
      gradient(-24,1,26,27,['#4b4247',hair,'#242429']),'#312728');
    shape('M-24 15 Q-16 0 -4 -3 M-19 17 Q-5 10 0 1 M-13 17 Q2 9 7 0 M11 -2 Q20 3 23 13 M15 4 Q18 11 22 14',null,'#6c5a59',.78);
    shape('M-20 10 L-15 5 M-11 6 L-7 2 M16 2 L19 5',null,'#8a716763',1.35);
  }
  ctx.restore();
}
function drawFigure(ctx,profile,body,outfit,portrait,closeup,viewport) {
  const d=dimensions(profile,body);
  const {shape,ellipse,gradient}=painter(ctx);
  const {h,shoulder,chest,waist,hip,thigh,arm,crotchY,hip:hips,waistY,shoulderY}=d;
  const a=260;
  const rise=v=>(h-v)*a;
  const top=outfit.top, bottom=outfit.bottom, shoe=outfit.shoes;
  const skin=body.skin,skinShade=tone(skin,.78),skinLight=tone(skin,1.03,9),skinEdge=tone(skin,.59);
  const ground=h*a;
  const viewHeight=closeup?.46:Math.max(1.76,h+.17);
  const scale=closeup?Math.min(viewport.height/(viewHeight*a),viewport.width/(.49*a)):
    Math.min(viewport.height/(viewHeight*a),viewport.width/((shoulder*2+.23)*a));
  ctx.save();
  ctx.translate(viewport.width/2,closeup?viewport.height*.13:viewport.height*.955-ground*scale);
  ctx.scale(scale,scale);
  if(!closeup) {
    const shadow=ctx.createRadialGradient(0,0,4,0,0,75);
    shadow.addColorStop(0,'#59453d60');shadow.addColorStop(1,'#59453d00');
    ctx.save();
    ctx.translate(1,ground-2);
    ctx.scale(1,.11);
    ellipse(0,0,75,75,shadow);
    ctx.restore();
  }
  // Feet, legs and lower garment.
  const hipY=rise(d.hipsY), waistLine=rise(waistY+.025), crotch=rise(crotchY);
  const ankle=ground-19,knee=crotch+(ankle-crotch)*.48;
  const pocketX=hips*a*.59, cuffX=hips*a*.64;
  const thighW=thigh*a;
  const halfHip=hips*a;
  const {cut}=bottom;
  const short=['short','cargoShort','skirt','skort'].includes(cut);
  const skirt=['skirt','skort','midi','pleatSkirt'].includes(cut);
  const hem=short?knee-(knee-crotch)*.37:cut==='culotte'?knee+(ankle-knee)*.36:cut==='ankle'?ankle-11:ankle;
  const lowerInk=tone(bottom.color,.54), lowerShade=tone(bottom.color,.78), lowerLight=tone(bottom.color,1.02,10);
  const fabric=gradient(-halfHip,hipY,halfHip,hipY,[lowerShade,bottom.color,lowerLight,bottom.color,lowerShade]);
  for(const sign of [-1,1]) {
    const x=sign*cuffX;
    ctx.save();
    ctx.translate(x,0);
    ctx.scale(sign,1);
    const legPaint=gradient(-thighW,0,thighW,0,[skinShade,skin,skinLight,skin]);
    shape('M'+(-thighW*.85)+' '+(crotch-7)+' Q'+(-thighW*.81)+' '+(knee-26)+' '+(-thighW*.49)+' '+knee+
      ' Q'+(-thighW*.59)+' '+(knee+23)+' '+(-thighW*.29)+' '+ankle+' L'+(thighW*.27)+' '+(ankle+2)+
      ' Q'+(thighW*.4)+' '+(knee+32)+' '+(thighW*.55)+' '+knee+
      ' Q'+(thighW*.73)+' '+(knee-35)+' '+(thighW*.85)+' '+(crotch-8)+'Z',legPaint,skinEdge);
    if(short || skirt)shape('M'+(-thighW*.28)+' '+(ankle-7)+' L'+(thighW*.32)+' '+(ankle-7)+' L'+(thighW*.39)+' '+(ankle+4)+' L'+(-thighW*.34)+' '+(ankle+7)+' Z','#ebe6d9','#837267',.55);
    ctx.restore();
  }
  if(skirt) {
    const base=short?hem+2:knee+(ankle-knee)*.39;
    const spread=halfHip*(cut==='pleatSkirt'?1.62:1.34);
    const belt=waist*a*.97;
    shape('M'+(-belt)+' '+waistLine+' Q0 '+(waistLine+4)+' '+belt+' '+waistLine+' Q'+halfHip+' '+hipY+' '+spread+' '+base+
      ' Q0 '+(base+12)+' '+(-spread)+' '+base+' Q'+(-halfHip)+' '+hipY+' '+(-belt)+' '+waistLine+' Z',fabric,lowerInk);
    shape('M'+(-belt)+' '+(waistLine+7)+' Q0 '+(waistLine+12)+' '+belt+' '+(waistLine+7),null,lowerInk,.64);
    for(const frac of cut==='midi'?[-.81,.64]:[-.80,-.51,-.26,.23,.5,.78]) {
      const x=spread*frac;
      shape('M'+(belt*frac)+' '+(waistLine+8)+' Q'+(halfHip*frac)+' '+hipY+' '+x+' '+(base+4)+
        ' L'+(x+4)+' '+(base+4)+' Q'+(halfHip*frac+2)+' '+hipY+' '+(belt*frac)+' '+(waistLine+8)+'Z',lowerShade,null);
    }
  } else {
    const lowerWidths={straight:.81,denim:.92,pleat:1,ankle:.62,taper:.65,jog:.57,balloon:.68,flare:1.17,culotte:1.26,cargo:.91};
    const bottomW=thighW*(short?1.02:lowerWidths[cut]||.85);
    const outer=halfHip+(cut==='balloon'?thighW*.24:thighW*.09);
    const belt=waist*a+1;
    const spread=thighW*(cut==='balloon'?.43:cut==='cargo'?.25:.14);
    const footOuter=cuffX+bottomW;
    const footInside=Math.max(3,cuffX-bottomW);
    const bend=short?hem-10:knee;
    shape('M'+(-belt)+' '+waistLine+' Q0 '+(waistLine+4)+' '+belt+' '+(waistLine-2)+
      ' Q'+outer+' '+hipY+' '+(halfHip+spread)+' '+(crotch+10)+' Q'+(halfHip+spread)+' '+bend+' '+footOuter+' '+hem+
      ' Q'+cuffX+' '+(hem+4)+' '+footInside+' '+(hem+1)+' Q'+(footInside-2)+' '+(crotch+10)+' 1 '+(crotch+2)+
      ' Q'+(-footInside+2)+' '+(crotch+10)+' '+(-footInside)+' '+(hem+3)+' Q'+(-cuffX)+' '+(hem+4)+' '+(-footOuter)+' '+(hem+1)+
      ' Q'+(-halfHip-spread)+' '+bend+' '+(-halfHip-spread)+' '+(crotch+6)+' Q'+(-outer)+' '+hipY+' '+(-belt)+' '+waistLine+' Z',fabric,lowerInk,1);
    shape('M0 '+(waistLine+4)+' L1 '+(crotch-12)+' Q0 '+(crotch-5)+' -6 '+(crotch-5)+
      ' M'+(-belt)+' '+(waistLine+7)+' Q0 '+(waistLine+12)+' '+belt+' '+(waistLine+5),null,lowerInk,.65);
    for(const side of [-1,1]){
      ctx.save();
      ctx.scale(side,1);
      shape('M'+(belt*.49)+' '+(waistLine+8)+' Q'+(belt*.61)+' '+(hipY-5)+' '+(halfHip*.9)+' '+(hipY+3),
        null,lowerInk,.8);
      shape('M'+(footInside+2)+' '+(hem-5)+' Q'+cuffX+' '+(hem-1)+' '+(footOuter-1)+' '+(hem-5),null,lowerInk,.63);
      shape('M'+(halfHip-4)+' '+(crotch+8)+' Q'+(halfHip-3)+' '+(bend+7)+' '+(footOuter-6)+' '+(hem-1)+
        ' L'+(footOuter-10)+' '+(hem-2)+' Q'+(halfHip-12)+' '+(bend+5)+' '+(halfHip-4)+' '+(crotch+8)+'Z',lowerShade,null);
      shape('M'+(footOuter-3)+' '+(hem-13)+' q-9 4 -17 4 M'+(footInside+4)+' '+(hem-10)+' q8 2 11 1',null,lowerShade,.83);
      if(!short)shape('M'+(halfHip*.44)+' '+(bend-3)+' q10 2 15 -3 M'+(halfHip*.45)+' '+(bend+3)+' q7 2 12 0',null,lowerShade,.75);
      if(cut.startsWith('cargo')) {
        const height=(short?20:31), left=halfHip*.48, topY=crotch+11;
        shape('M'+left+' '+topY+' L'+(halfHip+4)+' '+(topY-3)+' L'+(halfHip+3)+' '+(topY+height)+
         ' L'+(left+5)+' '+(topY+height+3)+' Z',bottom.color,lowerInk,.7);
        shape('M'+left+' '+(topY+6)+' L'+(halfHip+3)+' '+(topY+3),null,lowerInk,.7);
      } else if(cut==='pleat') {
        shape('M'+(belt*.43)+' '+(waistLine+6)+' Q'+cuffX+' '+(knee-10)+' '+cuffX+' '+(hem-3),null,lowerLight,1);
      }
      ctx.restore();
    }
  }
  for(const side of [-1,1]) {
    ctx.save();
    ctx.translate(side*cuffX,ground);
    ctx.scale(side,1);
    const point=rounded(d.shoe*77,12,25);
    const sole=shoe.cut==='samba'?'#a47c4c':'#d9cbbb',shoeInk=tone(shoe.color,.56);
    shape('M-8 -8 Q-8 -16 -5 -17 L6 -16 Q8 -9 '+(point-1)+' -8 Q'+(point+4)+' -6 '+(point+3)+' -2 Q6 4 -8 0Z',
      gradient(-8,-17,point,-5,[tone(shoe.color,.77),tone(shoe.color,1.04,8),shoe.color]),shoeInk);
    shape('M-8 -3 Q5 0 '+(point+3)+' -5 L'+(point+4)+' -1 Q7 4 -9 1Z',sole,'#7d6755',.7);
    shape('M0 -12 Q5 -10 7 -10 M2 -10 L9 -9 M5 -8 L11 -8',null,'#faf0dc',.85);
    if(shoe.cut==='samba') shape('M-4 -9 L1 -6 M-1 -10 L4 -7 M2 -11 L7 -8',null,'#414144',1.1);
    if(shoe.cut==='runner') shape('M-5 -10 L2 -8 L7 -10 L12 -7',null,tone(shoe.color,.63),1.12);
    ctx.restore();
  }
  // Arm contours, then sleeves and torso.
  const shoulderPx=shoulder*a;
  const start=rise(shoulderY)+2;
  const hand=start+arm*a;
  const long=['shirt','work','long','cardigan','zip','hood','stripe'].includes(top.cut);
  const roomy=['work','hood','box','camp','stripe'].includes(top.cut);
  const shoulderRoom=roomy?5:1;
  const sleeve=long?.92:top.cut==='box'?.47:.31;
  const armW=thighW*.49+1;
  const topInk=tone(top.color,.53),topShade=tone(top.color,.8),topLight=tone(top.color,1.04,11);
  const topPaint=gradient(-shoulderPx,0,shoulderPx,0,[topShade,top.color,topLight,top.color,topShade]);
  for(const side of [-1,1]) {
    ctx.save();
    ctx.scale(side,1);
    const socket=shoulderPx-4;
    const wrist=shoulderPx+armW+side*3;
    const elbow=start+(hand-start)*.49;
    const handY=hand+(side<0?3:-2);
    const cuff= start+(hand-start)*sleeve;
    const cuffX=socket+(wrist-socket)*sleeve;
    shape('M'+(socket-armW)+' '+(start+6)+' Q'+(socket-armW+4)+' '+elbow+' '+(wrist-armW*.55)+' '+handY+
      ' Q'+(wrist-armW*.65)+' '+(handY+8)+' '+(wrist-armW*.28)+' '+(handY+13)+
      ' Q'+(wrist+1)+' '+(handY+17)+' '+(wrist+armW*.35)+' '+(handY+10)+
      ' Q'+(wrist+armW*.6)+' '+(handY+3)+' '+(wrist+armW*.48)+' '+(handY-3)+
      ' Q'+(socket+armW+5)+' '+elbow+' '+(socket+armW)+' '+(start+6)+' Z',
      gradient(socket-armW,start,wrist+armW,elbow,[skinShade,skin,skinLight,skin]),skinEdge,.85);
    shape('M'+(wrist-armW*.31)+' '+(handY+3)+' Q'+(wrist-2)+' '+(handY+7)+' '+(wrist-2)+' '+(handY+10),null,skinShade,.7);
    const sleevePaint=gradient(socket-armW,0,socket+armW+8,0,[topShade,topLight,top.color,topShade]);
    const cuffW=long?armW*.63:armW+shoulderRoom*.23;
    shape('M'+(socket-10)+' '+(start-4)+' Q'+(socket+armW)+' '+(start-7)+' '+(socket+armW+shoulderRoom)+' '+(start+8)+
      ' Q'+(cuffX+cuffW+2)+' '+(cuff-13)+' '+(cuffX+cuffW)+' '+cuff+' Q'+cuffX+' '+(cuff+6)+' '+(cuffX-cuffW)+' '+(cuff+1)+
      ' Q'+(socket-armW-7)+' '+(start+26)+' '+(socket-10)+' '+(start-4)+'Z',sleevePaint,topInk,.82);
    shape('M'+(cuffX-cuffW+2)+' '+(cuff-4)+' Q'+cuffX+' '+(cuff+1)+' '+(cuffX+cuffW-1)+' '+(cuff-5),null,topShade,.84);
    if(top.cut==='stripe')for(let i=0;i<6;i++){
      const pct=(i+1)/7, at=start+(cuff-start)*pct, px=socket+(cuffX-socket)*pct;
      shape('M'+(px-armW*.69)+' '+at+' Q'+px+' '+(at+4)+' '+(px+cuffW-1)+' '+(at-1),null,'#384957',1.9);
    }
    ctx.restore();
  }
  const shoulderY2=start-5;
  const narrow=waist*a+(roomy?5:1);
  const lower=top.cut==='crop'?rise(waistY)+1:hipY+(roomy?8:3);
  const topHem=Math.max(narrow,top.cut==='crop'?narrow:halfHip*.94+2);
  const chestWidth=chest*a+(roomy?8:4);
  const torso='M-17 '+(shoulderY2-7)+' Q'+(-shoulderPx*.59)+' '+(shoulderY2-3)+' '+(-shoulderPx)+' '+(shoulderY2+3)+
    ' Q'+(-chestWidth)+' '+(shoulderY2+32)+' '+(-narrow)+' '+(lower-14)+' L'+(-topHem)+' '+lower+
    ' Q0 '+(lower+6)+' '+topHem+' '+(lower-1)+' L'+narrow+' '+(lower-13)+' Q'+chestWidth+' '+(shoulderY2+33)+' '+shoulderPx+' '+(shoulderY2+5)+
    ' Q'+(shoulderPx*.62)+' '+(shoulderY2-4)+' 17 '+(shoulderY2-7)+' Q0 '+(shoulderY2+3)+' -17 '+(shoulderY2-7)+' Z';
  shape(torso,topPaint,topInk,1);
  ctx.save();
  ctx.clip(new Path2D(torso));
  shape('M'+(-shoulderPx+7)+' '+(shoulderY2+11)+' Q'+(-chestWidth+10)+' '+(shoulderY2+29)+' '+(-narrow+9)+' '+(lower-8)+
    ' L'+(-topHem+3)+' '+lower+' L'+(-topHem-4)+' '+lower+' Q'+(-chestWidth-9)+' '+(shoulderY2+21)+' '+(-shoulderPx+7)+' '+(shoulderY2+11)+'Z',topShade,null);
  shape('M'+(shoulderPx-9)+' '+(shoulderY2+12)+' Q'+(chestWidth-11)+' '+(shoulderY2+36)+' '+(narrow-4)+' '+(lower-2)+
    ' L'+(topHem+4)+' '+lower+' Q'+(chestWidth+5)+' '+(shoulderY2+22)+' '+(shoulderPx-9)+' '+(shoulderY2+12)+'Z',topShade,null);
  shape('M'+(-topHem)+' '+(lower-5)+' Q0 '+(lower+2)+' '+topHem+' '+(lower-5),null,topShade,.95);
  shape('M'+(-topHem+5)+' '+(lower-20)+' q8 8 18 10 M'+(-topHem+4)+' '+(lower-13)+' q6 4 13 6 M'+(topHem-4)+' '+(lower-24)+' q-6 7 -15 9',
    null,topShade,1.1);
  shape('M'+(-topHem+11)+' '+(lower-15)+' q7 3 12 4 M'+(topHem-9)+' '+(lower-15)+' q-6 3 -10 3',null,topLight,.95);
  if(top.cut==='stripe') {
    for(let y=shoulderY2+25;y<lower-3;y+=12)shape('M'+(-shoulderPx-8)+' '+y+' Q0 '+(y+5)+' '+(shoulderPx+8)+' '+y,null,'#344759',3.2);
  }
  const collars=['shirt','camp','work','polo'];
  const placket=['shirt','camp','work','polo','cardigan','zip','hood'];
  if(placket.includes(top.cut)){
    const end=['zip','polo'].includes(top.cut)?shoulderY2+53:lower+3;
    shape('M0 '+(shoulderY2+2)+' L0 '+end,null,topShade,2.4);
    shape('M2 '+(shoulderY2+14)+' L2 '+end,null,topLight,.8);
    if(top.cut!=='zip'&&top.cut!=='hood')for(let y=shoulderY2+19;y<end-2;y+=13)ellipse(-.43,y,1.42,1.42,topInk);
  }
  if(['pocket','work'].includes(top.cut)){
    for(const side of top.cut==='work'?[-1,1]:[1]){
      const x=side*shoulderPx*.49,z=shoulderY2+29;
      shape('M'+(x-9)+' '+z+' L'+(x+9)+' '+(z-1)+' L'+(x+8)+' '+(z+17)+' L'+x+' '+(z+20)+' L'+(x-8)+' '+(z+17)+'Z',top.color,topShade,.72);
      shape('M'+(x-9)+' '+(z+3)+' L'+(x+9)+' '+(z+2),null,topShade,.8);
    }
  }
  ctx.restore();
  drawHead(ctx,body,portrait,d.head*a,ground-h*a);
  if(collars.includes(top.cut)) {
    shape('M-16 '+(shoulderY2-7)+' L0 '+(shoulderY2+8)+' L-12 '+(shoulderY2+17)+' L-21 '+(shoulderY2-2)+' Z'+
      ' M17 '+(shoulderY2-7)+' L0 '+(shoulderY2+8)+' L13 '+(shoulderY2+16)+' L22 '+(shoulderY2-2)+' Z',
      topPaint,topInk,.84);
  } else {
    shape('M-16 '+(shoulderY2-6)+' Q0 '+(shoulderY2+12)+' 17 '+(shoulderY2-6)+' L20 '+(shoulderY2-3)+
      ' Q0 '+(shoulderY2+17)+' -19 '+(shoulderY2-3)+' Z',topShade,topInk,.66);
  }
  if(top.cut==='hood')shape('M-21 '+(shoulderY2-5)+' Q-7 '+(shoulderY2+8)+' 0 '+(shoulderY2+16)+
    ' Q12 '+(shoulderY2+5)+' 22 '+(shoulderY2-6)+' M-10 '+(shoulderY2+9)+' l-4 30 M9 '+(shoulderY2+8)+' l4 33',null,topInk,.96);
  ctx.restore();
}

export function createAvatar(canvas) {
  const ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('無法顯示人物。');
  let frame=0,state,active=true,closeup=false;
  let img=null,imgUrl='';
  function draw(){
    if(frame||!active)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      const {clientWidth:width,clientHeight:height}=canvas;
      if(!state||!width||!height)return;
      const dpi=Math.min(devicePixelRatio,3);
      if(canvas.width!==Math.round(width*dpi)||canvas.height!==Math.round(height*dpi)){
        canvas.width=Math.round(width*dpi);canvas.height=Math.round(height*dpi);
      }
      ctx.setTransform(dpi,0,0,dpi,0,0);
      ctx.clearRect(0,0,width,height);
      ctx.lineJoin='round';ctx.lineCap='round';
      drawFigure(ctx,...state,img,closeup,{width,height});
    });
  }
  const resize=new ResizeObserver(draw);
  resize.observe(canvas);
  return {
    update(profile,body,outfit,portrait) {
      state=[profile,body,outfit];
      if(portrait!==imgUrl){
        imgUrl=portrait;
        img=null;
        if(portrait) {
          const image=new Image();
          image.onload=()=>{if(imgUrl===portrait){img=image;draw();}};
          image.src=portrait;
        }
      }
      draw();
    },
    zoom(value){closeup=value;draw();},
    dispose(){active=false;resize.disconnect();if(frame)cancelAnimationFrame(frame);},
  };
}
