import mannequins from './mannequins.json' with {type:'json'};
export {mannequins};
export const shapes={
  regular:{label:'標準',width:[0,0,0,0,0]},
  lean:{label:'偏纖細',width:[-.05,-.07,-.08,-.06,-.055]},
  broad:{label:'肩背較寬',width:[.11,.08,-.015,.01,0]},
  soft:{label:'腰腹較寬',width:[.018,.045,.15,.085,.063]},
};
export const defaults={
  m:{height:178,weight:72,shape:'regular'},
  f:{height:164,weight:56,shape:'regular'},
};
export const canvasHeight=734;
const originalHeight=680/canvasHeight;
export const basics={
  height:{label:'身高',min:140,max:205,unit:'cm'},
  weight:{label:'體重',min:35,max:150,unit:'kg'},
};
export const measurements={
  shoulders:{label:'肩寬',min:28,max:65,base:{m:45,f:39}},
  chest:{label:'胸圍',min:65,max:145,base:{m:98,f:86}},
  waist:{label:'腰圍',min:50,max:145,base:{m:80,f:70}},
  hips:{label:'臀圍',min:70,max:150,base:{m:97,f:94}},
  torso:{label:'肩到腰',min:26,max:62,base:{m:45,f:39}},
  inseam:{label:'腿內長',min:55,max:105,base:{m:81,f:74}},
};
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const mix=(a,b,t)=>a+(b-a)*t;
const allFields={...basics,...measurements};
function goodNumber(value,range) {
  return Number.isFinite(value)&&value>=range.min&&value<=range.max;
}
// Body measurement in cm: the saved value, or an estimate from height,
// weight and shape (same response the row warp uses).
export function estimate(line,body,key){
  const profile=profileOf(body,line);
  if(profile[key]!==undefined)return profile[key];
  const base=defaults[line],hr=profile.height/base.height;
  const mass=Math.log(profile.weight/base.weight)-.65*Math.log(hr);
  const width=['shoulders','chest','waist','hips'].indexOf(key);
  if(width<0)return +(measurements[key].base[line]*hr).toFixed(1);
  const response=[.21,.39,.47,.4][width];
  return +(measurements[key].base[line]*hr**.48*Math.exp(mass*response)*(1+shapes[profile.shape].width[width])).toFixed(1);
}
export function profileIsValid(value) {
  if(!value||typeof value!=='object'||Array.isArray(value)||!Object.hasOwn(shapes,value.shape))return false;
  if(!Object.keys(basics).every(key=>goodNumber(value[key],basics[key])))return false;
  return Object.entries(measurements).every(([key,range])=>value[key]===undefined||goodNumber(value[key],range));
}
export function profileOf(value,line) {
  if(!profileIsValid(value))return {...defaults[line]};
  const profile={shape:value.shape};
  for(const key of Object.keys(allFields))if(value[key]!==undefined)profile[key]=value[key];
  return profile;
}
export function customized(value,line) {
  const base=defaults[line];
  return value.height!==base.height||value.weight!==base.weight||value.shape!==base.shape||
    Object.keys(measurements).some(key=>value[key]!==undefined);
}
// Shoulder, lower chest, waist, hips, knee and ankle heights, measured on
// each illustrated outfit. Different poses keep their own center lines.
const poses=[
  {y:[.137,.267,.407,.514,.714,.942],x:[.519,.511,.516,.505,.495,.484]},
  {y:[.142,.274,.417,.523,.724,.946],x:[.505,.511,.516,.514,.499,.486]},
  {y:[.145,.272,.414,.502,.721,.942],x:[.499,.496,.502,.500,.485,.482]},
  {y:[.143,.281,.420,.512,.723,.945],x:[.503,.505,.489,.485,.498,.515]},
  {y:[.158,.257,.344,.466,.713,.943],x:[.517,.512,.504,.502,.491,.480]},
  {y:[.153,.251,.352,.464,.715,.942],x:[.503,.497,.499,.501,.503,.507]},
  {y:[.150,.261,.365,.479,.718,.936],x:[.488,.499,.508,.514,.491,.478]},
  {y:[.158,.267,.390,.490,.721,.939],x:[.508,.505,.490,.487,.496,.500]},
];
// Layered mannequins follow the eight outfits: index 8 + line*3 + type.
export const mannequinTypes=['lean','regular','full'];
export function mannequinIndex(line,type){return 8+(line==='m'?0:3)+mannequinTypes.indexOf(type);}
for(const line of ['m','f'])for(const type of mannequinTypes)poses[mannequinIndex(line,type)]=mannequins.types[type]?.[line]?.pose??null;
// Build of each mannequin relative to the line's default body (log weight at
// equal height), and how much each width responds to it.
const typeMass={m:{lean:-.23,regular:0,full:.245},f:{lean:-.17,regular:0,full:.33}};
const shapeBias={lean:-.1,regular:0,broad:0,soft:.1};
const widthResponse={shoulders:.21,chest:.39,waist:.47,hips:.4};
// Picks the closest mannequin that has art and returns the remaining
// difference as a profile for the row warp.
// The owner's own figure (type me, drawn from their photo and measurements) is
// merged in by the build when there is one; it always wins, unwarped.
export function ownIndex(line){return 14+(line==='m'?0:1);}
export function useOwnFigure(types){
  if(!types?.me)return;mannequins.types.me=types.me;
  for(const line of ['m','f'])if(types.me[line])poses[ownIndex(line)]=types.me[line].pose;
}
export function mannequinFor(line,body,available=type=>Boolean(mannequins.types[type]?.[line])) {
  if(mannequins.types.me?.[line]&&available('me'))return {type:'me',index:ownIndex(line),profile:{...defaults[line]}};
  const profile=profileOf(body,line),base=defaults[line];
  const mass=Math.log(profile.weight/base.weight)-.65*Math.log(profile.height/base.height)+shapeBias[profile.shape];
  const types=mannequinTypes.filter(available);
  if(!types.length)return null;
  const type=types.reduce((a,b)=>Math.abs(typeMass[line][b]-mass)<Math.abs(typeMass[line][a]-mass)?b:a);
  const nominal=typeMass[line][type];
  const rest={...profile,weight:clamp(+(profile.weight/Math.exp(nominal)).toFixed(1),basics.weight.min,basics.weight.max)};
  if((type==='lean'&&profile.shape==='lean')||(type==='full'&&profile.shape==='soft'))rest.shape='regular';
  for(const [key,factor] of Object.entries(widthResponse))if(rest[key]!==undefined)
    rest[key]=clamp(+(rest[key]/Math.exp(nominal*factor)).toFixed(1),measurements[key].min,measurements[key].max);
  return {type,index:mannequinIndex(line,type),profile:rest};
}
function fittedWidths(line,profile) {
  const base=defaults[line], heightRatio=profile.height/base.height;
  const mass=Math.log(profile.weight/base.weight)-.65*Math.log(heightRatio);
  const shape=shapes[profile.shape].width;
  const keys=['shoulders','chest','waist','hips'];
  const response=[.21,.39,.47,.40,.34];
  return response.map((factor,index)=>{
    const measure=keys[index];
    if(measure&&profile[measure]!==undefined){
      const expected=measurements[measure].base[line]*heightRatio**.48;
      return clamp(1+.83*Math.log(profile[measure]/expected),.78,1.37);
    }
    return clamp(1+mass*factor+shape[index],.78,1.37);
  });
}
// Monotone interpolation avoids a sudden stretch line at the shoulders,
// hips or knee when two neighboring sections scale by different amounts.
export function monotoneSampler(x,y) {
  const slopes=x.slice(1).map((v,i)=>(y[i+1]-y[i])/(v-x[i]));
  const tangents=[slopes[0]];
  for(let i=1;i<x.length-1;i++){
    const a=slopes[i-1],b=slopes[i];
    tangents.push(a*b>0?2*a*b/(a+b):0);
  }
  tangents.push(slopes.at(-1));
  return value=>{
    if(value<=x[0])return y[0];
    if(value>=x.at(-1))return y.at(-1);
    const i=x.findIndex(point=>point>value)-1,span=x[i+1]-x[i],t=(value-x[i])/span;
    const t2=t*t,t3=t2*t;
    return (2*t3-3*t2+1)*y[i]+(t3-2*t2+t)*span*tangents[i]+
      (-2*t3+3*t2)*y[i+1]+(t3-t2)*span*tangents[i+1];
  };
}
function smoothSampler(points,values) {
  return value=>{
    if(value<=points[0])return values[0];
    if(value>=points.at(-1))return values.at(-1);
    const i=points.findIndex(point=>point>value)-1;
    const t=(value-points[i])/(points[i+1]-points[i]);
    return mix(values[i],values[i+1],t*t*(3-2*t));
  };
}
export const heightScale=(line,profile)=>clamp(1+(profile.height/defaults[line].height-1)*.58,.805,1.055);
export function warpPlan(line,index,body) {
  const profile=profileOf(body,line);
  const pose=poses[index];
  if(!pose)throw new RangeError('Unknown illustrated outfit.');
  if(!customized(profile,line))return null;
  const base=defaults[line],h=profile.height/base.height;
  const [shoulder,chest,waist,hip,knee,ankle]=pose.y;
  const neck=shoulder-.026;
  const [shoulders,chestWidth,waistWidth,hipWidth,legWidth]=fittedWidths(line,profile);
  const overall=heightScale(line,profile);
  const floor=1;
  const headTop=floor-overall*originalHeight;
  const destNeck=headTop+neck*originalHeight;
  const freeLength=floor-destNeck;
  const baseTrunk=(hip-neck)/(1-neck)*freeLength;
  const trunkAdjust=profile.torso===undefined?0:Math.log(profile.torso/(measurements.torso.base[line]*h));
  const legAdjust=profile.inseam===undefined?0:Math.log(profile.inseam/(measurements.inseam.base[line]*h));
  const newTrunk=clamp(baseTrunk+freeLength*(trunkAdjust*.34-legAdjust*.42),freeLength*.285,freeLength*.53);
  const destHip=destNeck+newTrunk;
  const mapUpper=y=>mix(destNeck,destHip,(y-neck)/(hip-neck));
  const mapLower=y=>mix(destHip,floor,(y-hip)/(1-hip));
  const source=[0,neck,waist,hip,knee,ankle,1];
  const target=[headTop,destNeck,mapUpper(waist),destHip,mapLower(knee),mapLower(ankle),floor];

  return {
    source,target,
    backY:monotoneSampler(target,source),
    width:smoothSampler(
      [neck-.012,shoulder+.025,chest,waist,hip,knee,ankle,1],
      [1,shoulders,chestWidth,waistWidth,hipWidth,legWidth,mix(1,legWidth,.15),mix(1,legWidth,.15)],
    ),
    center:smoothSampler([shoulder,chest,waist,hip,knee,ankle],pose.x),
    radius:smoothSampler([neck,chest,waist,hip,knee,ankle],[.19,.24,.185,.23,.225,.27]),
  };
}
// The whole figure at its height, standing on the same floor.
export function drawWhole(canvas,image,line,profile) {
  const {width,height}=canvas,ctx=canvas.getContext('2d'),scale=heightScale(line,profile),artHeight=height*originalHeight*scale;
  ctx.clearRect(0,0,width,height);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,width*(1-scale)/2,height-artHeight,width*scale,artHeight);
}
export function draw(canvas,image,line,index,profile) {
  const width=canvas.width,height=canvas.height,ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,width,height);
  ctx.imageSmoothingEnabled=true;
  const plan=warpPlan(line,index,profile);
  if(!plan) {
    const artHeight=height*originalHeight;
    ctx.drawImage(image,0,height-artHeight,width,artHeight);
    return;
  }
  const sourceWidth=image.naturalWidth||image.width,sourceHeight=image.naturalHeight||image.height;
  const firstRow=Math.floor(plan.target[0]*height),lastRow=Math.min(height,Math.ceil(plan.target.at(-1)*height));
  for(let row=firstRow;row<lastRow;row++){
    const dest=(row+.5)/height;
    const y=plan.backY(dest);
    const sy=clamp(y*sourceHeight-.5,0,sourceHeight-1);
    const center=plan.center(y),area=plan.radius(y),factor=plan.width(y);
    if(Math.abs(factor-1)<.004) {
      ctx.drawImage(image,0,sy,sourceWidth,1,0,row,width,1);
      continue;
    }
    const left=(center-area)*sourceWidth,right=(center+area)*sourceWidth;
    const leftWidth=left/sourceWidth*width,rightWidth=(sourceWidth-right)/sourceWidth*width;
    const dLeft=(center-area*factor)*width,dRight=(center+area*factor)*width;
    // Rescale the central strip and move the outside strips with it so
    // hand and sleeve details keep their original width.
    ctx.drawImage(image,0,sy,left,1,dLeft-leftWidth,row,leftWidth+.5,1);
    ctx.drawImage(image,left,sy,right-left,1,dLeft,row,dRight-dLeft+.5,1);
    ctx.drawImage(image,right,sy,sourceWidth-right,1,dRight,row,rightWidth,1);
  }
}
