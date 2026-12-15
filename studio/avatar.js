export const bodyDefaults = {
  m:{height:178,weight:72,shape:'regular',face:'angular',skin:'#c78d6d',hair:'crop'},
  f:{height:164,weight:56,shape:'regular',face:'oval',skin:'#d09a7b',hair:'bob'},
};
export const headShapes = {
  oval:{label:'橢圓',jaw:.76,ch:1},
  round:{label:'圓形',jaw:.89,ch:.93},
  angular:{label:'方形',jaw:.96,ch:.99},
  heart:{label:'心形',jaw:.65,ch:.98},
};
export const measures = {
  shoulder:['肩寬',25,70], chest:['胸圍',58,175], waist:['腰圍',46,170],
  hip:['臀圍',60,180], torso:['肩到腰',27,73], arm:['手臂長',35,85],
  inseam:['腿內長',48,117], thigh:['大腿圍',32,105], shoe:['腳長',18,36],
};
const clamp = (number, minimum, maximum) => Math.min(maximum, Math.max(minimum,number));
export function dimensions(profile, body) {
  const h=body.height/100;
  const female=profile==='f';
  const weight=clamp(Math.sqrt(body.weight/bodyDefaults[profile].weight)*(bodyDefaults[profile].height/body.height),.62,1.70);
  const shape={lean:[.94,.88,.91],regular:[1,1,1],athletic:[1.1,.9,.98],soft:[1,1.14,1.1]}[body.shape];
  const measure=(key,fallback,min,max)=>clamp((body[key] || fallback*100)/100,min*h,max*h);
  const head=h*.123;
  const shoulderY=h-head*1.32;
  const waistY=shoulderY-measure('torso',h*.254,.16,.30);
  const hipsY=waistY-h*.057;
  const crotchY=clamp(measure('inseam',h*.451,.33,.55),waistY-h*.205,waistY-h*.115);
  return {
    h,head,shoulderY,waistY,hipsY,crotchY,
    shoulder:measure('shoulder',h*(female?.218:.244)*shape[0]*(.66+weight*.34),.16,.36)/2,
    chest:measure('chest',h*(female?.527:.56)*weight*shape[0],.34,.91)/5.45,
    waist:measure('waist',h*(female?.445:.48)*weight*shape[1],.28,.87)/5.55,
    hip:measure('hip',h*(female?.575:.556)*weight*shape[2],.36,.92)/5.65,
    arm:measure('arm',h*.348,.25,.42),
    thigh:measure('thigh',h*.301*weight*shape[2],.20,.47)/6.2,
    shoe:measure('shoe',h*.149,.11,.2),
  };
}
