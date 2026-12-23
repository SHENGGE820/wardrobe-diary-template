// The size engine on its own: agrees with the Python prototype it was ported from, moves
// the right way with height, weight and size, and never draws a broken picture.
//   node test-fit-engine.mjs
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import * as Fit from './mirror/fit-engine.mjs';

const {data}=Fit,items=Object.keys(data.garments);
const reference=JSON.parse(await readFile('prototype/fit-grid/app-check.json','utf8'));
const layers=JSON.parse(await readFile('mirror/mannequins.json','utf8')).types;
const pixels=async(file,x,y,w,h)=>Fit.fromPixels(x,y,w,h,(await sharp(file).ensureAlpha().raw().toBuffer()));
const artOf=async(item,kind)=>{
  const [ox,oy]=data.figures[data.garments[item].line].kinds[kind].offset;
  return Object.fromEntries(await Promise.all(Object.entries(data.garments[item].kinds[kind].boxes).map(async([name,[x,y,w,h]])=>
    [name,await pixels('mirror/assets/fit/'+item+'-'+kind+'-'+name+'.webp',x+ox,y+oy,w,h)])));
};
const layerOf=(sex,kind,name)=>pixels('mirror/assets/layers/'+kind+'/'+sex+'/'+name+'.webp',...layers[kind][sex].layers[name]);

// 1. Same control points and the same ease as the Python rules.
let cases=0,worst=0;
for(const [item,sizes] of Object.entries(reference))for(const [name,{points,ease}] of Object.entries(sizes)){
  const [kg,...rest]=name.split('-'),size=rest.join('-'),sex=data.garments[item].line,kind=Fit.kindFor(sex,+kg);
  const A=Fit.figure(sex,kind,Fit.isBottom(item)?'bare':'worn'),body=Fit.bodyOf(sex,+kg),plan=Fit.bodyPlan(A,body);
  const face=kind==='full'&&sex==='m'?Math.min(Math.max((kg-72)/23,0),1.3):0;
  const mine=Fit.garmentPoints(item,A,body,plan,data.garments[item].sizes[size],{face});
  assert.equal(mine.order.length,points.length,item+' '+name+' has the same pieces.');
  mine.order.forEach((piece,n)=>{
    const [S,D]=mine.pieces[piece],left=points[n].map(p=>[...p]);
    assert.equal(S.length,left.length,item+' '+name+' '+piece+' has the same points.');
    S.forEach((s,k)=>{
      const off=p=>Math.max(Math.abs(p[0]-s[0]),Math.abs(p[1]-s[1]),Math.abs(p[2]-D[k][0]),Math.abs(p[3]-D[k][1]));
      const best=Math.min(...left.map(off));
      worst=Math.max(worst,best);
      assert.ok(best<.3,item+' '+name+' '+piece+' point '+s.map(Math.round)+' is '+best.toFixed(2)+' px away.');
    });
  });
  const mineEase=[mine.info.chestEase??mine.info.hipEase,mine.info.bellyEase??mine.info.waistGap];
  mineEase.forEach((v,n)=>assert.ok(Math.abs(v-ease[n])<.05,item+' '+name+' ease '+v.toFixed(2)+' vs '+ease[n]));
  cases++;
}

// 2. The spline goes where it is told.
{
  const D=[[0,0],[100,0],[0,100],[100,100],[50,40]],S=D.map(([x,y])=>[x*1.1+5,y*.9-3]),f=Fit.spline(D,S);
  D.forEach((p,n)=>assert.ok(Math.hypot(f(...p)[0]-S[n][0],f(...p)[1]-S[n][1])<1e-6,'A straight stretch is kept exactly.'));
}

// 3. Heavier means less room, a bigger size more; the same build at another height gives the
//    same verdict for clothes scaled the same way; outside the measured bodies there is no answer.
for(const item of items){
  const sex=data.garments[item].line,names=Object.keys(data.garments[item].sizes);
  for(const height of sex==='m'?[160,170,178,190]:[148,155,160,172]){
    const [low,high]=Fit.weightRange(sex,height);
    assert.ok(high-low>20,'A usable range at '+height+' cm: '+low+'-'+high);
    assert.equal(Fit.person(sex,{height,weight:low-3}),null);
    assert.equal(Fit.person(sex,{height,weight:high+3}),null);
    let before=Infinity;
    for(let weight=low;weight<=high;weight+=2){
      const who=Fit.person(sex,{height,weight}),room=names.map(name=>{const v=Fit.verdict(item,who,data.garments[item].sizes[name]);assert.ok(v.tag&&v.text&&!/NaN|undefined/.test(v.text+v.tag+(v.length??"")),JSON.stringify(v));return v.chest??v.hip;});
      assert.ok(room[0]<=before+.05,item+' has less room at '+weight+' kg.');
      for(let n=1;n<room.length;n++)assert.ok(room[n]>room[n-1],item+' '+names[n]+' has more room than '+names[n-1]);
      before=room[0];
    }
  }
}
{
  const a=Fit.person('m',{height:178,weight:72}),b=Fit.person('m',{height:165,weight:72*(165/178)**3});
  assert.ok(Math.abs(a.chest/178-b.chest/165)<1e-6&&Math.abs(a.waist/178-b.waist/165)<1e-6,'Same build, same proportions.');
  const wide=Fit.person('m',{height:178,weight:72,waist:92});
  assert.ok(Math.abs(wide.waist-92)<.6&&Math.abs(wide.chest-a.chest)<.6,'A measured waist is used: '+wide.waist);
  for(const [sex,profile] of [['m',{height:172,weight:70,chest:100,waist:76,hips:92}],['m',{height:182,weight:88,chest:100,waist:98,hips:106}],['f',{height:158,weight:50,chest:88,waist:62,hips:94}],['f',{height:165,weight:64,chest:90,waist:82,hips:100}]]){
    const who=Fit.person(sex,profile);
    for(const key of ['chest','waist','hips'])assert.ok(Math.abs(who[key]-profile[key])<.8,'Measured '+key+' '+profile[key]+' became '+who[key].toFixed(1));
  }
  assert.ok(Fit.person('m',{height:178,weight:72},[.045,.15,.085]).waist>a.waist*1.1,'The wider build is wider.');
  // what 17 men wore on a shop's own try-on page, as fitted lines: chest, waist and hips at 178 cm
  // and 19 to 31 women the same way at 160 cm
  for(const [sex,height,kg,chest,waist,hips] of [['m',178,58,84.1,68.7,89.4],['m',178,72,93.3,79.1,95.8],['m',178,88,103.7,90.9,103.1],['f',160,48,79.2,63.1,89],['f',160,57,86.3,72.3,94.5],['f',160,66,93.4,81.6,100]]){
    const who=Fit.person(sex,{height,weight:kg});
    for(const [mine,theirs,name] of [[who.chest,chest,'chest'],[who.waist,waist,'waist'],[who.hips,hips,'hips']])assert.ok(Math.abs(mine-theirs)<2,sex+' '+kg+' kg '+name+' '+mine.toFixed(1)+' vs '+theirs);
  }
  // the size each of 17 women wore, from their own numbers: height, weight, chest, waist, hips, tee, jeans
  const wore=[[148,48,80,66,90,'S','S'],[151,60,93,85,100,'L','XL'],[155,48,79,62,91,'S','S'],[156,62,90,79,100,'L','L'],[158,53,87,68,94,'M','M'],[159,55,85,71,90,'M','M'],[160,52,83,64,90,'S','S'],[161,50,80,65,88,'S','S'],[162,64,91,76,96,'L','L'],[163,56,87,77,92,'M','M'],[163,61,90,71,95,'L','L'],[163,73,98,82,101,'XL','XL'],[164,52,83,67,89,'S','S'],[165,66,88,73,100,'L','L'],[170,55,82,67,94,'M','M'],[170,76,96,83,103,'XL','XL'],[172,82,100,89,104,'XL','XL']];
  const agree=(item,n)=>wore.filter(row=>{
    const [height,weight,chest,waist,hips]=row,who=Fit.person('f',{height,weight,chest,waist,hips});
    return Fit.verdict(item,who,data.garments[item].sizes[row[n]]).tag==='合身';
  }).length;
  assert.ok(agree('tee-f',5)>=17&&agree('pants-f',6)>=15,'Sizes real women chose are called a fit: '+agree('tee-f',5)+' '+agree('pants-f',6));
}

// 4. Whole pictures, every garment in its smallest and largest size on light, middling and
//    heavy bodies: no gaps in the numbers, nothing outside the frame, a bigger size covers more.
const dress={m:{top:'2',legs:'30',shoes:'40'},f:{top:'44',legs:'69',shoes:'85'}};
let pictures=0;
await Promise.all(['m','f'].map(async sex=>{
  const H=data.figures[sex].height,[low,high]=Fit.massRange(sex);
  for(const mass of [low,(low+high)/2,high-1]){
    const who=Fit.person(sex,{height:H,weight:mass}),kind=Fit.kindFor(sex,who.mass);
    const base=await layerOf(sex,kind,'base'),plain=async(role,name)=>({role,image:await layerOf(sex,kind,name),cut:layers[kind][sex].layers[name+'c']?await layerOf(sex,kind,name+'c'):null});
    for(const item of items.filter(i=>data.garments[i].line===sex)){
      const names=Object.keys(data.garments[item].sizes),art=await artOf(item,kind),area=[];
      for(const name of [names[0],names.at(-1)]){
        const role=Fit.isBottom(item)?'legs':item.startsWith('tee')?'inner':'outer',parts=[{role:'base',image:base},await plain('shoes',dress[sex].shoes)];
        if(role!=='legs')parts.push(await plain('legs',dress[sex].legs));
        if(role==='legs'||item==='jacket')parts.push(await plain('inner',dress[sex].top));
        parts.push({role,item,size:data.garments[item].sizes[name],art});
        const {pic}=Fit.drawFigure({sex,mass:who.mass,body:who.body,parts});
        let filled=0,edge=0;
        for(let i=3,n=0;i<pic.d.length;i+=4,n++){
          const a=pic.d[i];
          assert.ok(a>=0&&a<=1.0001,'Alpha stays in range.');
          if(a>.5){filled++;if(n%pic.w<3||n%pic.w>pic.w-4)edge++;}
        }
        assert.equal(edge,0,item+' '+name+' at '+mass+' kg stays inside the frame.');
        area.push(filled);pictures++;
      }
      assert.ok(area[1]>area[0]*1.003,item+' '+names.at(-1)+' covers more than '+names[0]+' at '+mass+' kg: '+area);
    }
  }
}));
console.log('PASS: '+cases+' garments match the Python rules (worst '+worst.toFixed(2)+' px), room moves with weight and size at 8 heights, measured girths, '+pictures+' whole pictures.');
