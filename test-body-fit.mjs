import assert from 'node:assert/strict';
import {canvasHeight,customized,defaults,profileIsValid,warpPlan} from './mirror/body-fit.mjs';

for(const [line,offset] of [['m',0],['f',4]]){
  const base=defaults[line];
  assert.equal(warpPlan(line,offset,base),null);
  assert.equal(customized(base,line),false);
  assert.equal(profileIsValid({...base,weight:0}),false);
  assert.equal(profileIsValid({...base,shape:'unknown'}),false);
  assert.equal(profileIsValid({...base,waist:'82'}),false);
  const tall=warpPlan(line,offset,{...base,height:203});
  const short=warpPlan(line,offset,{...base,height:146});
  assert(tall.target[0]<short.target[0]);
  assert(1-tall.target[0]>680/canvasHeight);
  assert(Math.abs((tall.target[1]-tall.target[0])-(short.target[1]-short.target[0]))<1e-12);
  for(const index of [offset,offset+1,offset+2,offset+3]){
    const thin=warpPlan(line,index,{...base,weight:46,shape:'lean'});
    const broad=warpPlan(line,index,{...base,weight:91,shape:'broad'});
    assert(broad.width(.22)>thin.width(.22));
    assert.equal(broad.width(.06),1);
    const longLegs=warpPlan(line,index,{...base,inseam:94});
    const shortLegs=warpPlan(line,index,{...base,inseam:63});
    assert(longLegs.target[3]<shortLegs.target[3]);
    for(const height of [140,169,205]){
      for(const [torso,inseam] of [[26,105],[62,55]]){
        const fit=warpPlan(line,index,{height,weight:150,shape:'soft',torso,inseam});
        let previous=-1;
        for(let i=0;i<=680;i++){
          const y=i/680,source=fit.backY(y);
          assert(source>=previous);
          assert(source>=0&&source<=1);
          assert(fit.width(y)>=.78&&fit.width(y)<=1.37);
          previous=source;
        }
      }
    }
  }
}
console.log('PASS: base art, region widths, leg proportions, head height and monotonic mapping for eight looks.');
