// Draws a garment in a given size on a body of a given height and weight.
// A port of prototype/fit-grid (grid.py, tops.py, pants.py, skirt.py), which holds the
// reasoning and the reference pictures; test-fit-engine.mjs compares the two.
//
// Everything is worked out on one height (178 cm men, 160 cm women): a body of another
// height is that body scaled, so its weight is converted with the cube of the height and
// the garment's centimetres are scaled the other way. Control points are in the pixels of
// the 1024 x 1536 drawings; pictures are in the app's 510 x 1020 frame, as premultiplied
// float layers {x,y,w,h,d}. Nothing here touches the page.
import data from './fit-data.json' with {type:'json'};
export {data};
export const FRAME=[510,1020];
const W=1024,H=1536,[SX,SY]=data.scale;
const clamp=(v,lo,hi)=>v<lo?lo:v>hi?hi:v;
const smoothstep=v=>{const k=clamp(v,0,1);return k*k*(3-2*k);};

// ---- numbers -------------------------------------------------------------
export function interp(x,xp,fp){
  const n=xp.length;
  if(x<=xp[0])return fp[0];
  if(x>=xp[n-1])return fp[n-1];
  let lo=0,hi=n-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(xp[mid]<=x)lo=mid;else hi=mid;}
  return fp[lo]+(fp[hi]-fp[lo])*(x-xp[lo])/(xp[hi]-xp[lo]);
}
const kernels=new Map();
function gauss(values,sigma,reflect=false){
  const radius=Math.floor(4*sigma+.5),n=values.length,out=new Float64Array(n);
  if(!kernels.has(sigma)){
    const k=Float64Array.from({length:2*radius+1},(_,i)=>Math.exp(-.5*((i-radius)/sigma)**2)),sum=k.reduce((a,b)=>a+b);
    kernels.set(sigma,k.map(v=>v/sum));
  }
  const k=kernels.get(sigma);
  const at=reflect?i=>{const p=2*n;let j=((i%p)+p)%p;if(j>=n)j=p-1-j;return values[j];}:i=>values[i<0?0:i>=n?n-1:i];
  for(let i=0;i<n;i++){
    let sum=0;
    if(i>=radius&&i<n-radius)for(let j=0;j<k.length;j++)sum+=k[j]*values[i-radius+j];
    else for(let j=0;j<k.length;j++)sum+=k[j]*at(i-radius+j);
    out[i]=sum;
  }
  return out;
}
const linspace=(a,b,n)=>Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1));
const minOf=list=>list.reduce((a,b)=>b<a?b:a),maxOf=list=>list.reduce((a,b)=>b>a?b:a);
function unpack([first,text]){
  const bytes=Uint8Array.from(atob(text),c=>c.charCodeAt(0)),steps=new Int16Array(bytes.buffer);
  const out=new Float64Array(H);
  for(let y=0;y<H;y++)out[y]=steps[clamp(y-first,0,steps.length-1)]/16;
  return out;
}
const unpackAll=group=>Object.fromEntries(Object.entries(group).map(([key,value])=>[key,unpack(value)]));

// ---- the drawn figures and the bodies ------------------------------------
const figures=new Map();
export function figure(sex,kind,dress){
  const key=sex+kind+dress;
  if(!figures.has(key)){
    const source=data.figures[sex].kinds[kind],src=unpackAll(source.worn);
    if(dress==='bare')Object.assign(src,unpackAll(source.bare));
    figures.set(key,{...source.spec,sex,kind,place:data.figures[sex].place,src,offset:source.offset,TOP:source.top,SOLE:source.sole,
      V:(source.sole-source.top)/data.figures[sex].height,HCM:data.figures[sex].height,
      hand:dress==='bare'?source.bareHand:source.wornHand,edgeL:unpack(source.edgeL),edgeR:unpack(source.edgeR)});
  }
  return figures.get(key);
}
export const kindFor=(sex,mass)=>mass>data.figures[sex].place.HEAVY?'full':'regular';
export const massRange=sex=>{const nodes=Object.keys(data.figures[sex].bodies).map(Number);return [Math.min(...nodes),Math.max(...nodes)];};
const cm=(first,step,values)=>x=>{
  const t=(x-first)/step,i=Math.floor(t);
  return t<=0?values[0]:i>=values.length-1?values[values.length-1]:values[i]+(values[i+1]-values[i])*(t-i);
};
// A body between two measured ones. `change` scales chest, waist and hips for people
// who are not built like the average of their weight.
export function bodyOf(sex,mass,change){
  const {bodies,height}=data.figures[sex],nodes=Object.keys(bodies).map(Number).sort((a,b)=>a-b);
  const kg=clamp(mass,nodes[0],nodes.at(-1)),i=clamp(nodes.findIndex(n=>n>=kg)-1,0,nodes.length-2);
  const a=bodies[nodes[i]],b=bodies[nodes[i+1]],t=(kg-nodes[i])/(nodes[i+1]-nodes[i]);
  const body={mass:kg};
  for(const key of Object.keys(a))body[key]=a[key].map((v,n)=>v+(b[key][n]-v)*t);
  if(change){
    const z=[.55,.595,.64,.71,.82].map(f=>f*height),m=[change.hips,change.waist,change.waist,change.chest,1];
    const at=h=>{if(h<=z[0])return m[0];if(h>=z[4])return m[4];const j=z.findLastIndex(v=>v<=h);return m[j]+(m[j+1]-m[j])*smoothstep((h-z[j])/(z[j+1]-z[j]));};
    for(const key of ['width','round','front'])body[key]=body[key].map((v,n)=>v*at(70+n));
  }
  body.widthAt=cm(70,1,body.width);body.roundAt=cm(70,1,body.round);body.frontAt=cm(70,1,body.front);
  body.legWidthAt=cm(4,1,body.legWidth);body.legRoundAt=cm(4,1,body.legRound);
  body.armWidthAt=cm(.15,.05,body.armWidth);body.armRoundAt=cm(.15,.05,body.armRound);
  const span=(lo,hi,step)=>{const list=[];for(let h=lo*height;h<hi*height;h+=step)list.push(body.roundAt(h));return list;};
  body.chest=body.roundAt(.72*height);body.waist=minOf(span(.58,.68,.25));body.hips=maxOf(span(.45,.56,.5));
  return body;
}
const zOf=(A,y)=>(A.SOLE-y)/A.V,yOf=(A,z)=>A.SOLE-z*A.V;
function ratio(body,ref,part){
  const arm=part==='arm',first=arm?.15:70,step=arm?.05:.5,count=arm?36:(body.width.length-1)*2;
  const a=arm?body.armWidthAt:body.widthAt,b=arm?ref.armWidthAt:ref.widthAt;
  const values=Array.from({length:count},(_,i)=>a(first+i*step)/b(first+i*step));
  return cm(first,step,gauss(values,arm?3:6));
}
const refs=new Map();
function refBody(A){
  const key=A.sex+A.kg;
  if(!refs.has(key))refs.set(key,bodyOf(A.sex,Number(A.kg)));
  return refs.get(key);
}
// Where the drawing's outline lies, row by row, once it has this body.
export function bodyPlan(A,body,keepHead=false){
  const {src,place}=A,CX=place.CX,ref=refBody(A),rt=ratio(body,ref,'trunk'),ra=ratio(body,ref,'arm');
  const rowsArm=[place.SHOULDER,place.ELBOW,place.WRIST],hip=rt(.5*A.HCM),dst={};
  const trunk=new Float64Array(H),legs=new Float64Array(H),k=new Float64Array(H),arm=new Float64Array(H);
  for(let y=0;y<H;y++){
    const z=zOf(A,y),face=keepHead?interp(y,[0,222,262],[0,0,1]):interp(y,place.FACE[0],place.FACE[1]);
    trunk[y]=1+(rt(z)-1)*face;
    legs[y]=1+(hip-1)*interp(z,[4,14,.5*A.HCM],[0,.55,1]);
    k[y]=smoothstep((y-(A.CROTCH-30))/70);
    const hand=interp(y,[place.WRIST,place.HAND],[0,1]);
    arm[y]=ra(interp(y,rowsArm,[.15,1,1.95]))*(1-hand)+hand*(1+(ra(1.95)-1)*.6);
  }
  for(const [t,n] of [['tL','nL'],['tR','nR']]){
    dst[t]=new Float64Array(H);dst[n]=Float64Array.from(src[n]);
    for(let y=0;y<H;y++)dst[t][y]=(CX+(src[t][y]-CX)*trunk[y])*(1-k[y])+(src[n][y]+(src[t][y]-src[n][y])*legs[y])*k[y];
  }
  // arms: thicker about their own axis, and swung out just enough to clear the trunk
  for(const [s,o,i,t] of [[-1,'oL','iL','tL'],[1,'oR','iR','tR']]){
    const shift=dst[t][A.ARMPIT]-src[t][A.ARMPIT];
    let need=0;
    for(let y=A.ARMPIT;y<=A.hand;y+=4){
      if(y<=A.ARMPIT+25)continue;
      const grow=Math.abs(src[o][y]-src[i][y])*(arm[y]-1)/2,gap=Math.min(Math.abs(src[i][y]-src[t][y]),10);
      need=Math.max(need,(s*(dst[t][y]-(src[i][y]+shift-s*grow))+gap)/(y-A.ARMPIT+90));
    }
    dst[i]=new Float64Array(H);dst[o]=new Float64Array(H);
    for(let y=0;y<H;y++){
      const wide=(src[o][y]-src[i][y])*arm[y],center=(src[o][y]+src[i][y])/2+shift+s*need*Math.max(y-(A.ARMPIT-90),0);
      dst[i][y]=y<A.ARMPIT?dst[t][y]:center-wide/2;dst[o][y]=y<A.ARMPIT?dst[t][y]+wide:center+wide/2;
    }
    for(const key of [i,o]){
      const last=dst[key][A.hand]-src[key][A.hand];
      for(let y=A.hand+1;y<H;y++)dst[key][y]=src[key][y]+last;
    }
  }
  for(const key of Object.keys(dst)){
    const move=gauss(dst[key].map((v,y)=>v-src[key][y]),7);
    dst[key]=move.map((v,y)=>v+src[key][y]);
  }
  return dst;
}
const KEYS=['oL','iL','tL','nL','nR','tR','iR','oR'];
function control(A,plan,y){
  const rawS=KEYS.map(k=>A.src[k][y]),rawD=KEYS.map(k=>plan[k][y]);
  const s=[rawS[0]-60,...rawS,rawS[7]+60],d=[rawD[0]-60,...rawD,rawD[7]+60];
  const S=[s[0]],D=[d[0]];
  for(let i=1;i<s.length;i++)if(s[i]-s[i-1]>.5){S.push(s[i]);D.push(Math.max(d[i],D.at(-1)));}
  for(let i=0;i<D.length;i++)D[i]+=i*1e-3;
  return [[S[0]-400,...S,S.at(-1)+400],[D[0]-400,...D,D.at(-1)+400]];
}
function warpPoint(A,plan,[x,y]){
  const [s,d]=control(A,plan,clamp(Math.round(y),0,H-1));
  return [interp(x,s,d),y];
}

// ---- paths ----------------------------------------------------------------
function lengths(path){
  const seg=new Float64Array(path.length);
  for(let i=1;i<path.length;i++)seg[i]=seg[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);
  return seg;
}
function along(path,seg,dist){return [interp(dist,seg,path.map(p=>p[0])),interp(dist,seg,path.map(p=>p[1]))];}
function pathPos(path,seg,p){
  let best=0,near=Infinity;
  for(let i=0;i<path.length;i++){const d=Math.hypot(path[i][0]-p[0],path[i][1]-p[1]);if(d<near){near=d;best=i;}}
  return seg[best];
}
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]],mix=(a,b,f)=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
// cm the cloth stands off the body on each side; past 15 cm most of the extra falls into folds
const standout=ease=>Math.max(Math.min(ease,15)+Math.max(ease-15,0)*.55,2.2)/(2*Math.PI);
function hemRow(A,body,length,under,stop){
  const from=zOf(A,A.NECK_Y),count=Math.ceil(from-stop);
  let used=0,front=-Infinity,last=0,z=from;
  for(let i=0;i<count;i++){
    z=from-i;
    const now=Math.max(front,body.frontAt(z)+under);
    if(i){
      const step=Math.hypot(1,now-front);
      if(used+step>=length)return yOf(A,z+1-(length-used)/step);
      used+=step;
    }
    front=now;last=z;
  }
  return yOf(A,last);
}
function shoulder(A,plan,side,last,lift){
  const edge=side<0?A.edgeL:A.edgeR,xs=gauss(edge.slice(A.NECK_Y,last),2,true);
  const path=Array.from(xs,(x,i)=>[x,A.NECK_Y+i]),moved=path.map(p=>warpPoint(A,plan,p)),nx=gauss(moved.map(p=>p[0]),3,true);
  const fresh=moved.map((p,i)=>add([nx[i],p[1]],lift));
  return {path,seg:lengths(path),fresh,freshSeg:lengths(fresh)};
}

// A side edge at x, moved out towards the straight line it would hang in, the more the looser.
const hang=(x,line,loose,side)=>side*Math.max(side*x,side*(x+(line-x)*.8*clamp(loose/18,0,1)));

// ---- short-sleeved tees ---------------------------------------------------
// His is drawn loose and set out from the size chart. Hers is drawn close to the body: it starts
// from the drawing (DRAWN: the size it stands for) and only adds what size and body change.
function teePoints(item,figure,body,plan,s,under){
  const G=data.garments[item],A=Object.assign(Object.create(figure),G.kinds[figure.kind].spec),drawn=A.DRAWN;
  const CX=A.place.CX,ref=refBody(A),rt=ratio(body,ref,'trunk'),M=G.sizes[drawn||'M'],V=A.V;
  const round=2*s.chest,grow=s.chest/M.chest,hem=hemRow(A,body,s.length,0,70),low=.5*A.HCM;
  const armhole=A.NECK_Y+(A.ARMHOLE_Y-A.NECK_Y)*(1+(grow-1)*1.6),info={hem},pieces={},S=[],D=[],corner={};
  const edgeAt=(y,side)=>{
    const zc=Math.max(zOf(A,y),low),ease=round-body.roundAt(zc),r=Math.trunc(clamp(y,A.ARMPIT+6,yOf(A,low)));
    const px=(A.src.bR[r]-A.src.bL[r])/ref.widthAt(zOf(A,r)),line=A.src[side<0?'bL':'bR'];
    let off=standout(ease);
    if(drawn){
      const own=A.SIDE[side],q=clamp(y,own[0][1],A.HEM_Y),x=interp(q,own.map(p=>p[1]),own.map(p=>p[0]));
      off=Math.max(side*(x-line[Math.trunc(q)])/px+off-standout(2*M.chest-ref.roundAt(zc)),.35);
    }
    return [CX+(line[r]-CX)*rt(zc)+side*off*px,ease];
  };
  for(const side of [-1,1]){
    const t=side<0?'tL':'tR',{path,seg,fresh,freshSeg}=shoulder(A,plan,side,640,drawn?[side*1.5,-1.5]:[side*5,-3]);
    const mid=Math.abs(A.NECK[side][0]-CX),k0=pathPos(path,seg,A.NECK[side]),k1=pathPos(path,seg,A.SEAM[side]);
    const n0=pathPos(fresh,freshSeg,warpPoint(A,plan,A.NECK[side])),seamAt=drawn?pathPos(fresh,freshSeg,warpPoint(A,plan,A.SEAM[side]))-n0+(s.shoulder-M.shoulder)/2*V:s.shoulder/2*V-mid;
    for(const f of [0,.12,.3,.5,.7,.85,1]){S.push(along(path,seg,k0+(k1-k0)*f));D.push(along(fresh,freshSeg,n0+(seamAt-n0)*f));}
    const seam=D.at(-1),eases=[],first=D.length;
    A.SIDE[side].forEach(([x,y],n)=>{
      const ty=armhole+(hem-armhole)*(y-A.ARMHOLE_Y)/(A.HEM_Y-A.ARMHOLE_Y);
      let [tx,ease]=edgeAt(ty,side);
      eases.push(ease);
      const narrow=rt(zOf(A,A.ARMPIT+6)),row=Math.trunc(Math.min(ty,H-1));
      let leg=side*under[t][row]+4;
      if(drawn)for(let r=row;r<row+36&&r<H;r++)leg=Math.max(leg,side*under[t][r]+4); // a waistband may start just below
      if(n<3&&!drawn)tx=side*Math.min(side*tx,side*(CX+(x-CX)*narrow)+Math.max(ease-19,0)*.45);
      if(drawn&&ty<A.ARMPIT+5)tx=side*Math.max(side*tx,side*interp(ty,[A.ARMPIT-30,A.ARMPIT+5],[CX+(A.BUST[side]-CX)*narrow,tx]));
      if(drawn&&ty>A.OVER){ // a tight hem follows the legs in, a loose one falls straight
        const part=clamp((.59*A.HCM-zOf(A,ty))/(.045*A.HCM),0,1)*(1-clamp((ease+16)/28,.3,1));
        tx=side*(leg+(side*tx-leg)*(1-part));
      }
      if(ty>A.OVER)tx=side*Math.max(side*tx,leg+(drawn?0:standout(ease)*V*.8));
      S.push([x,y]);D.push([tx,ty]);
      if(y===A.HEM_Y)corner[side]=tx;
    });
    // loose cloth hangs from the chest past the waist instead of following it in
    const [x0,y0]=D[first+2],[x1,y1]=D.at(-1);
    for(let n=3;n<eases.length-1;n++){const [x,y]=D[first+n];D[first+n]=[hang(x,x0+(x1-x0)*(y-y0)/(y1-y0),eases[n]-12,side),y];}
    const pit=D[first];
    info.chestEase=round-body.roundAt(.72*A.HCM);info.bellyEase=minOf(eases);
    const a0=A.SEAM[side],a1=A.SIDE[side][0];
    for(const f of [.33,.66]){S.push(mix(a0,a1,f));D.push(mix(seam,pit,f));}
    const o=A.HEM_OUT[side],i=A.HEM_IN[side],across=Math.hypot(i[0]-o[0],i[1]-o[1]),tilt=[(i[0]-o[0])/across,(i[1]-o[1])/across];
    const [keyO,keyI]=side<0?['oL','iL']:['oR','iR'],reach=drawn?Math.hypot(o[0]-a0[0],o[1]-a0[1])+(s.sleeve-M.sleeve)*V:s.sleeve*V;
    let best=null;
    for(let y=A.SEEK[0];y<A.SEEK[1];y++){
      const u=interp(y,[A.place.SHOULDER,A.place.ELBOW,A.place.WRIST],[.15,1,1.95]);
      const arm=Math.abs(plan[keyO][y]-plan[keyI][y]),px=Math.abs(A.src[keyO][y]-A.src[keyI][y])/ref.armWidthAt(u);
      const opening=arm+Math.max((A.CUFF*grow-body.armRoundAt(u))/Math.PI,.5)*px;
      const c=[(plan[keyO][y]+plan[keyI][y])/2+side*.09*opening,y];
      const p=[c[0]-tilt[0]*opening/2,c[1]-tilt[1]*opening/2],q=[c[0]+tilt[0]*opening/2,c[1]+tilt[1]*opening/2];
      const miss=Math.abs(Math.hypot(p[0]-seam[0],p[1]-seam[1])-reach);
      if(!best||miss<best.miss)best={miss,p,q};
    }
    const {p,q}=best,Ss=[a0,mix(a0,a1,.33),mix(a0,a1,.66),a1],Ds=[seam,mix(seam,pit,.33),mix(seam,pit,.66),pit];
    if(!drawn)for(const f of [.33,.66,1]){Ss.push(mix(a0,o,f));Ds.push(mix(seam,p,f));}
    else{ // a close sleeve: along the drawn edge, never inside the arm
      for(const u of A.OUT[side]){
        const f=(u[1]-a0[1])/(o[1]-a0[1]),y=u[1]+(seam[1]-a0[1])*(1-f)+(p[1]-o[1])*f,x=u[0]+(seam[0]-a0[0])*(1-f)+(p[0]-o[0])*f;
        Ss.push(u);Ds.push([side*Math.max(side*x,side*interp(y,fresh.map(q=>q[1]),fresh.map(q=>q[0]))+1),y]);
      }
      Ss.push(o);Ds.push(p);
    }
    for(const f of [.33,.66,1]){Ss.push(mix(a1,i,f));Ds.push(mix(pit,q,f));}
    for(const f of [.33,.66]){Ss.push(mix(o,i,f));Ds.push(mix(p,q,f));}
    pieces['sleeve'+side]=[Ss,Ds];
  }
  for(const p of A.COLLAR){S.push(p);D.push(warpPoint(A,plan,p));}
  const top=A.COLLAR[0][1],drop=hem+(A.HEM_MID-A.HEM_Y)*A.HEM_BOW-top;
  for(const y of A.MIDDLE){S.push([CX,y]);D.push([CX,top+drop*(y-top)/(A.HEM_MID-top)]);}
  for(const [x,y] of A.HEM){
    S.push([x,y]);
    D.push([interp(x,[A.SIDE[-1].at(-1)[0],A.SIDE[1].at(-1)[0]],[corner[-1],corner[1]]),hem+(y-A.HEM_Y)*A.HEM_BOW]);
  }
  pieces.body=[S,D];
  return {pieces,info,order:['body','sleeve-1','sleeve1']};
}

// ---- long-sleeved tops ----------------------------------------------------
const edgeCache=new Map();
function edgesOf(item,kind){
  const key=item+kind;
  if(!edgeCache.has(key))edgeCache.set(key,unpackAll(data.garments[item].kinds[kind].edges));
  return edgeCache.get(key);
}
function topPoints(item,A,body,plan,s,face,below){
  const G=data.garments[item],K=G.kinds[A.kind],sp=K.spec,e=edgesOf(item,A.kind),joined=K.joined,M=G.sizes.M;
  const CX=A.place.CX,V=A.V,ref=refBody(A),rt=ratio(body,ref,'trunk'),under=G.under,grow=s.chest/M.chest;
  const chestZ=.72*A.HCM,waistZ=.61*A.HCM,low=.5*A.HCM;
  const around=z=>interp(z,[low,waistZ,chestZ],[2*s.chest,2*(s.waist??s.chest),2*s.chest]);
  const hem=hemRow(A,body,s.length,under,60),pitY=sp.edge[-1][3][1],pitNew=A.NECK_Y+(pitY-A.NECK_Y)*(1+(grow-1)*1.6),top=A.COLLAR[0][1];
  const rowS=[0,top,pitY,sp.hem,sp.hem+100],rowD=[0,top,pitNew,hem,hem+100],down=y=>interp(y,rowS,rowD),up=y=>interp(y,rowD,rowS);
  const info={hem},easeAt=zc=>around(zc)-body.roundAt(zc)-2*Math.PI*under;
  const sideEdge=(y,side)=>{
    const zc=Math.max(zOf(A,y),low),ease=easeAt(zc),r=Math.trunc(clamp(y,A.ARMPIT+6,yOf(A,low))),key=side<0?'bL':'bR';
    const px=(A.src.bR[r]-A.src.bL[r])/ref.widthAt(zOf(A,r));
    let off=standout(ease);
    if(sp.drawn){
      const q=Math.trunc(clamp(y,pitY+12,sp.side_end-4)),drawnOff=side*(e[side<0?'sL':'sR'][q]-A.src[key][q])/px;
      off=Math.max(drawnOff+off-standout(2*G.sizes[sp.drawn].chest-ref.roundAt(zc)),.35);
    }
    let x=CX+(A.src[key][r]-CX)*rt(zc)+side*(off+under)*px;
    if(y>A.place.WAIST)x=side*Math.max(side*x,side*below[side<0?'tL':'tR'][Math.trunc(Math.min(y,H-1))]+3+(sp.drawn?2:standout(ease)*V*.7)+under*V*.7);
    return x;
  };
  const parts={},sleeves={},worn={};
  for(const side of [-1,1]){
    const S=[],D=[],[o,i,sk]=side<0?['oL','iL','sL']:['oR','iR','sR'],line=sp.edge[side];
    const lift=[side*(5+under*V),-3-under*V*.8],{path,seg,fresh}=shoulder(A,plan,side,A.place.REACH,lift);
    let freshSeg=lengths(fresh);
    const k0=pathPos(path,seg,A.NECK[side]),k1=pathPos(path,seg,line[0]);
    const n0=pathPos(fresh,freshSeg,add(warpPoint(A,plan,A.NECK[side]),lift)),seamAt=n0+s.shoulder/2*V-Math.abs(A.NECK[side][0]-CX);
    const past=pathPos(fresh,freshSeg,add(warpPoint(A,plan,line[0]),lift));
    fresh.forEach((p,n)=>{p[0]+=side*clamp((freshSeg[n]-past)*G.cap,0,9);});
    freshSeg=lengths(fresh);
    for(const f of [.15,.4,.7,1]){S.push(f<1?along(path,seg,k0+(k1-k0)*f):line[0]);D.push(along(fresh,freshSeg,n0+(seamAt-n0)*f));}
    const seam=D.at(-1),pit=[sideEdge(pitNew,side),pitNew],drawnPit=CX+(line[3][0]-CX)*rt(zOf(A,A.ARMPIT+6));
    pit[0]=side*Math.min(side*pit[0],side*drawnPit+10+Math.max(easeAt(chestZ)-19,0)*.45);
    const hole=p=>[seam[0]+(pit[0]-seam[0])*(p[0]-line[0][0])/(line[3][0]-line[0][0]),seam[1]+(pit[1]-seam[1])*(p[1]-line[0][1])/(line[3][1]-line[0][1])];
    for(const p of line.slice(1,4)){S.push(p);D.push(hole(p));}
    const follow=y=>{const b=clamp((y-pitY)/110,0,1);return pit[0]*(1-b)+sideEdge(down(y),side)*b;},end=[sideEdge(down(sp.side_end),side),down(sp.side_end)];
    const sideNew=y=>{
      const yn=down(y);
      if(!(yn>pit[1]&&yn<end[1]))return follow(y);
      return hang(follow(y),pit[0]+(end[0]-pit[0])*(yn-pit[1])/(end[1]-pit[1]),easeAt(Math.max(zOf(A,yn),low))-20,side);
    };
    for(const y of linspace(pitY+30,sp.side_end,9)){S.push([e[sk][Math.trunc(y)],y]);D.push([sideNew(y),down(y)]);}

    // sleeve: how far down the arm the chart's length reaches; the hand holds up the rest
    const wrist=pathPos(fresh,freshSeg,add(warpPoint(A,plan,[path[A.place.WRIST-A.NECK_Y][0],A.place.WRIST]),lift));
    let reach=s.sleeve*V;
    const stop=wrist-seamAt,extra=(reach-stop)/V;
    info.sleeveExtra=extra;
    if(extra>0)reach=stop+Math.min(.6+.12*extra,2.2)*V;
    const cuffNew=along(fresh,freshSeg,seamAt+reach)[1],yS=line[0][1],step=y=>seam[1]+(y-yS)*(cuffNew-seam[1])/(sp.cuff-yS);
    const [w0,w1]=A.place.WRISTS;
    let w=w0;
    for(let y=w0;y<w1;y++)if(Math.abs(plan[o][y]-plan[i][y])<Math.abs(plan[o][w]-plan[i][w]))w=y;
    const armEdge=(key,rn)=>rn<=w?plan[key][rn]:plan[key][w]+((plan[o][w]+plan[i][w])-(plan[o][w-50]+plan[i][w-50]))/100*(rn-w);
    const Ss=[...line.slice(0,4)],Ds=[seam,...line.slice(1,4).map(hole)],outer=[0];
    let prev=0;
    for(const y of linspace(yS+28,sp.cuff-4,13)){
      const r=Math.trunc(y),yn=step(y),rn=Math.trunc(clamp(yn,0,H-1)),u=interp(y,[A.place.SHOULDER,A.place.ELBOW,A.place.WRIST],[.15,1,1.95]);
      const armD=Math.abs(A.src[o][r]-A.src[i][r]),free=r>A.ARMPIT+8,px=free?armD/ref.armWidthAt(u):V;
      const outD=side*(e[o][r]-A.src[o][r]),clear=free?(Math.abs(e[o][r]-e[i][r])-armD)/px:2*Math.max(outD,0)/px;
      const roundD=ref.armRoundAt(u)+Math.PI*Math.max(clear,0),change=(roundD*grow-roundD-body.armRoundAt(u)+ref.armRoundAt(u))/Math.PI*.8*px/2;
      let outN=Math.max(outD+change,.35*V,Math.abs(lift[0])*(1-(y-yS)/150));
      if(y>sp.cuff-45)outN=Math.min(outN,prev+.15*V);
      prev=outN;
      outer.push(Ss.length);
      Ss.push([e[o][r],y]);Ds.push([armEdge(o,rn)+side*outN,yn]);
      if(y<=pitY||yn<pit[1]+14)continue;
      const inD=free?-side*(e[i][r]-A.src[i][r]):0;
      let xIn=armEdge(i,rn)-side*Math.max(inD+change,y>joined[side]?.2*V:-99);
      if(y<=joined[side])xIn=sideNew(up(yn))+side*(G.open?-7:1);
      if(yn>w)xIn=-side*Math.max(-side*xIn,-side*plan[i][Math.min(rn+8,H-1)]+.2*V);
      Ss.push([e[i][r],y]);Ds.push([xIn,yn]);
    }
    const lineX=gauss(outer.map(n=>Ds[n][0]),1.2);
    outer.forEach((n,at)=>{
      if(at&&at<outer.length-1)Ds[n]=[side*Math.max(side*lineX[at],side*(armEdge(o,Math.trunc(Math.min(Ds[n][1],H-1)))+side*.25*V)),Ds[n][1]];
    });
    sleeves['sleeve'+side]=[Ss,Ds];parts[side]=[S,D];
    worn[side]={cuff:cuffNew,pit:[sideNew(joined[side]),down(joined[side])],edge:y=>sideNew(up(y))};
  }
  const L=e.sL[sp.side_end],R=e.sR[sp.side_end],Ln=parts[-1][1].at(-1)[0],Rn=parts[1][1].at(-1)[0];
  const half=clamp(4.5+.5*((body.roundAt(chestZ)-95.1)-2*(s.chest-M.chest))/4,1.5,9)*V;
  for(const [x,y] of K.hemLine){const side=x<CX?-1:1;parts[side][0].push([x,y]);parts[side][1].push([interp(x,[L,R],[Ln,Rn]),down(y)]);}
  sp.collar.forEach((p,k)=>{
    const side=p[0]<CX?-1:1,q=warpPoint(A,plan,p);
    if(k<2)q[0]+=side*5*face;
    parts[side][0].push(p);parts[side][1].push(q);
  });
  const pieces={...sleeves};
  if(G.open)for(const [side,name,key] of [[-1,'left','pL'],[1,'right','pR']]){
    const [S,D]=parts[side];
    let mean=0;for(let y=450;y<700;y++)mean+=Math.abs(e[key][y]-CX)/250;
    for(const y of [296,340,400,460,520,580,640,700,sp.hem-3]){
      const x=e[key][y];
      S.push([x,y]);D.push([x+side*(half-mean)*clamp((y-290)/150,0,1),down(y)]);
    }
    pieces[name]=[S,D];
  }else{
    const S=[...parts[-1][0],...parts[1][0]],D=[...parts[-1][1],...parts[1][1]];
    for(const y of [320,370,430,490,550,610,670]){S.push([CX,y]);D.push([CX,down(y)]);}
    pieces.body=[S,D];
    info.buttons=sp.buttons.map(down);
  }
  const span=[chestZ,.66*A.HCM,waistZ,.56*A.HCM,low].filter(z=>yOf(A,z)<hem-20);
  info.chestEase=easeAt(chestZ);info.bellyEase=minOf(span.map(easeAt));info.worn=worn;
  return {pieces,info,order:G.open?['sleeve-1','sleeve1','left','right']:['body','sleeve-1','sleeve1']};
}

// ---- trousers ---------------------------------------------------------------
// His hang from the hips; her jeans sit at the narrowest place and are moved one leg at a time,
// because their legs are drawn apart and worn close together.
const jeansWaist=['pants-f'];
function pantsPoints(item,A,body,plan,s){
  const G=data.garments[item],K=G.kinds[A.kind],sp=K.spec,e=edgesOf(item,A.kind),M=G.sizes.M,both=!jeansWaist.includes(item);
  const CX=A.place.CX,V=A.V,ref=refBody(A),rt=ratio(body,ref,'trunk'),zWaist=zOf(A,sp.top);
  let hips=0,zHip=0;
  for(let z=.45*A.HCM;z<.56*A.HCM;z+=.5)if(body.roundAt(z)>hips){hips=body.roundAt(z);zHip=z;}
  const info={waistGap:2*s.waist-(both?body.roundAt(zWaist):body.waist),hipEase:2*s.hip-hips},apart={};
  const crotch=sp.crotch+(both?s.rise-M.rise:0)*V,hem=Math.min(sp.top+(s.length-1)*V,A.SOLE-1.2*V),zCrotch=zOf(A,crotch);
  info.hem=hem;info.floor=zOf(A,sp.top)-(s.length-1);
  const S=[],D=[];
  const hipEdge=(y,side)=>{
    const z=zOf(A,y),ease=both?interp(z,[zCrotch,zHip,zWaist],[2*s.hip,2*s.hip,2*s.waist])-body.roundAt(z):interp(z,[zHip,zWaist],[info.hipEase,info.waistGap]),r=Math.trunc(y);
    const px=(A.src.bR[r]-A.src.bL[r])/ref.widthAt(z);
    return CX+(A.src[side<0?'bL':'bR'][r]-CX)*rt(z)+side*(Math.max(ease,0)/(2*Math.PI)*.9+.35)*px;
  };
  const legWide=(z,cloth)=>(body.legWidthAt(z)+Math.max(Math.max(cloth-body.legRoundAt(z),0)/Math.PI*.85,.5))*V;
  for(const [side,o,i] of [[-1,'L','l'],[1,'R','r']]){
    const end=sp.hem[side<0?0:1],down=y=>interp(y,[sp.top,sp.crotch,end],[sp.top,crotch,hem]);
    for(const y of linspace(sp.top,sp.crotch-14,7)){S.push([e[o][Math.trunc(y)],y]);D.push([hipEdge(down(y),side),down(y)]);}
    const xHip=D.at(-1)[0],[t,n]=side<0?['tL','nL']:['tR','nR'],Sl=both?S:[],Dl=both?D:[];
    let first=0;
    apart[side]=[Sl,Dl];
    linspace(sp.crotch+22,end-2,20).forEach((y,k)=>{
      const yn=down(y),r=Math.trunc(y),rn=Math.trunc(Math.min(yn,H-1)),z=clamp(zOf(A,yn),14,both?Infinity:.4625*A.HCM),f=clamp((crotch-yn)/(crotch-hem),0,1);
      let wide=legWide(z,2*(s.hem+(s.thigh-s.hem)*(1-f)**1.25));
      if(!both){ // denim falls from the thigh instead of following the leg in at the knee
        if(k<3)first=Math.max(first,wide);
        wide=Math.max(wide,wide+.75*(first*(1-f)+legWide(Math.max(zOf(A,hem),14),2*s.hem)*f-wide));
      }
      const shift=((plan[t][rn]+plan[n][rn])-(A.src[t][r]+A.src[n][r]))/2,mid=(e[o][r]+e[i][r])/2+shift*(1-f),blend=clamp(k/5,0,1);
      const xo=xHip*(1-blend)+(mid+side*wide/2)*blend,gap=1.5+16*f**.8*clamp(1.2-wide/(15*V),.15,1);
      const xi=side*Math.max(side*(mid-side*wide/2),side*(CX+side*gap));
      const q=both?r:Math.min(r,end-14); // the rolled hem has round corners: go by the leg above it
      Sl.push([e[o][q],y],[e[i][q],y],[(e[o][q]+e[i][q])/2,y]);Dl.push([xo,yn],[xi,yn],[(xo+xi)/2,yn]);
    });
  }
  S.push([CX,K.topMid],[CX,(sp.top+sp.crotch)/2],[CX,sp.crotch]);D.push([CX,K.topMid],[CX,(sp.top+crotch)/2],[CX,crotch]);
  // the hems, one arched line per leg
  info.legs=[-1,1].map(side=>{
    const xs=(both?D:apart[side][1]).filter(p=>p[1]>hem-3&&(p[0]-CX)*side>0).map(p=>p[0]);
    return [minOf(xs),maxOf(xs)];
  });
  info.top=sp.top;
  if(both)return {pieces:{cloth:[S,D]},info,order:['cloth']};
  const leg=side=>[[...S,...apart[side][0]],[...D,...apart[side][1]]];
  return {pieces:{left:leg(-1),right:leg(1)},info,order:['left','right']};
}

// ---- long skirt ---------------------------------------------------------------
const HIP_BELOW=19;
function skirtPoints(A,body,plan,s){
  const G=data.garments.skirt,K=G.kinds[A.kind],sp=K.spec,e=edgesOf('skirt',A.kind),ref=refBody(A),drawn=G.sizes[sp.drawn];
  const CX=A.place.CX,V=A.V,rt=ratio(body,ref,'trunk'),info={waistGap:2*s.waist-body.waist,hipEase:2*s.hip-body.hips};
  // a waistband wider than the waist drops until the body is as wide as it is
  const zDrawn=zOf(A,sp.top);
  let stop=zDrawn;
  for(let z=zDrawn;z>.52*A.HCM;z-=.25){stop=z;if(body.roundAt(z)>=2*s.waist-2)break;}
  const drop=Math.min(zDrawn-stop,8)*V,hem=sp.top+drop+s.length*V,yHip=sp.top+HIP_BELOW*V;
  Object.assign(info,{drop:drop/V,hem,floor:zOf(A,hem),top:sp.top+drop});
  const down=y=>interp(y,[500,sp.pocket,sp.hem-60,sp.hem],[500+drop,sp.pocket+drop,hem-60,hem]);
  const edge=(y,side)=>{
    const yn=down(y),z=zOf(A,yn),below=Math.max(y-sp.top,0)/V,rn=Math.trunc(yn);
    const px=(A.src.bR[rn]-A.src.bL[rn])/ref.widthAt(z),off=standout(interp(below,[0,HIP_BELOW],[2*s.waist,2*s.hip])-body.roundAt(z))*.9;
    return CX+(A.src[side<0?'bL':'bR'][rn]-CX)*rt(z)+side*Math.max(off,.35)*px;
  };
  const S=[],D=[],ends={},tops={};
  for(const [side,k] of [[-1,'L'],[1,'R']]){
    const upper=linspace(sp.start,yHip,9),fresh=gauss(upper.map(y=>edge(y,side)),.8);
    upper.forEach((y,n)=>{S.push([e[k][Math.trunc(y)],y]);D.push([fresh[n],down(y)]);});
    const xHip=fresh.at(-1),dHip=e[k][Math.trunc(yHip)],dHem=e[k][Math.trunc(sp.hem)];
    const xHem=side*Math.max(side*(CX+(dHem-CX)*s.hip/drawn.hip),side*xHip+4*V);
    for(const y of linspace(yHip+40,sp.hem-2,12)){
      const x=e[k][Math.trunc(y)];
      S.push([x,y]);D.push([xHip+(xHem-xHip)*(x-dHip)/(dHem-dHip),down(y)]);
    }
    ends[side]=xHem;tops[side]=fresh[0];
  }
  for(const y of linspace(sp.top+4,sp.hem-2,12)){S.push([CX,y]);D.push([CX,down(y)]);}
  for(const [f,a,b] of K.lines){
    S.push(a,b);
    D.push([tops[-1]+(tops[1]-tops[-1])*f,a[1]+drop],[ends[-1]+(ends[1]-ends[-1])*f,b[1]+hem-sp.hem]);
  }
  return {pieces:{cloth:[S,D]},info,order:['cloth']};
}
// Control points for one garment: how the drawing moves onto this body in this size.
const TEES=new Set(['tee','tee-f']),PANTS=new Set(['pants','pants-f']);
export const isBottom=item=>PANTS.has(item)||item==='skirt';
export function garmentPoints(item,A,body,plan,size,{face=0,below=plan}={}){
  if(TEES.has(item))return teePoints(item,A,body,plan,size,below);
  if(PANTS.has(item))return pantsPoints(item,A,body,plan,size);
  if(item==='skirt')return skirtPoints(A,body,plan,size);
  return topPoints(item,A,body,plan,size,face,below);
}

// ---- thin plate spline ---------------------------------------------------------
// f(D) = S, smoothing 1, the same system scipy's RBFInterpolator solves.
export function spline(D,S,smoothing=1){
  const n=D.length,m=n+3,a=Array.from({length:m},()=>new Float64Array(m+2));
  const mid=[0,1].map(k=>(maxOf(D.map(p=>p[k]))+minOf(D.map(p=>p[k])))/2),half=[0,1].map(k=>(maxOf(D.map(p=>p[k]))-minOf(D.map(p=>p[k])))/2||1);
  for(let i=0;i<n;i++){
    for(let j=0;j<i;j++){
      const r=(D[i][0]-D[j][0])**2+(D[i][1]-D[j][1])**2;
      a[i][j]=a[j][i]=r>0?r*Math.log(r)/2:0;
    }
    a[i][i]=smoothing;
    const p=[1,(D[i][0]-mid[0])/half[0],(D[i][1]-mid[1])/half[1]];
    for(let k=0;k<3;k++)a[i][n+k]=a[n+k][i]=p[k];
    a[i][m]=S[i][0];a[i][m+1]=S[i][1];
  }
  for(let c=0;c<m;c++){
    let pivot=c;
    for(let r=c+1;r<m;r++)if(Math.abs(a[r][c])>Math.abs(a[pivot][c]))pivot=r;
    [a[c],a[pivot]]=[a[pivot],a[c]];
    const row=a[c];
    for(let r=c+1;r<m;r++){
      const q=a[r][c]/row[c];
      if(q)for(let k=c;k<m+2;k++)a[r][k]-=q*row[k];
    }
  }
  const w=[new Float64Array(m),new Float64Array(m)];
  for(let r=m-1;r>=0;r--)for(let k=0;k<2;k++){
    let v=a[r][m+k];
    for(let c=r+1;c<m;c++)v-=a[r][c]*w[k][c];
    w[k][r]=v/a[r][r];
  }
  return (x,y)=>{
    let u=0,v=0;
    for(let i=0;i<n;i++){
      const r=(x-D[i][0])**2+(y-D[i][1])**2;
      if(r>0){const q=r*Math.log(r)/2;u+=w[0][i]*q;v+=w[1][i]*q;}
    }
    const px=(x-mid[0])/half[0],py=(y-mid[1])/half[1];
    return [u+w[0][n]+w[0][n+1]*px+w[0][n+2]*py,v+w[1][n]+w[1][n+1]*px+w[1][n+2]*py];
  };
}

// ---- layers -------------------------------------------------------------------
export const layer=(x,y,w,h)=>({x,y,w,h,d:new Float32Array(w*h*4)});
export function fromPixels(x,y,w,h,rgba){
  const out=layer(x,y,w,h);
  for(let i=0;i<w*h*4;i+=4){
    const a=rgba[i+3]/255;
    out.d[i]=rgba[i]/255*a;out.d[i+1]=rgba[i+1]/255*a;out.d[i+2]=rgba[i+2]/255*a;out.d[i+3]=a;
  }
  return out;
}
export function toPixels(l,rgba=new Uint8ClampedArray(l.w*l.h*4)){
  for(let i=0;i<l.d.length;i+=4){
    const a=l.d[i+3];
    if(a<.002){rgba[i+3]=0;continue;}
    rgba[i]=l.d[i]/a*255;rgba[i+1]=l.d[i+1]/a*255;rgba[i+2]=l.d[i+2]/a*255;rgba[i+3]=a*255;
  }
  return rgba;
}
function put(dst,src){
  const x0=Math.max(src.x,dst.x),x1=Math.min(src.x+src.w,dst.x+dst.w),y0=Math.max(src.y,dst.y),y1=Math.min(src.y+src.h,dst.y+dst.h);
  for(let y=y0;y<y1;y++)for(let x=x0,i=((y-src.y)*src.w+x0-src.x)*4,o=((y-dst.y)*dst.w+x0-dst.x)*4;x<x1;x++,i+=4,o+=4){
    const a=src.d[i+3];
    if(a<=0)continue;
    for(let k=0;k<4;k++)dst.d[o+k]=src.d[i+k]+dst.d[o+k]*(1-a);
  }
}
function erase(dst,src){
  for(let y=Math.max(src.y,dst.y);y<Math.min(src.y+src.h,dst.y+dst.h);y++)for(let x=Math.max(src.x,dst.x);x<Math.min(src.x+src.w,dst.x+dst.w);x++){
    const a=src.d[((y-src.y)*src.w+x-src.x)*4+3];
    if(a>0)for(let k=0,o=((y-dst.y)*dst.w+x-dst.x)*4;k<4;k++)dst.d[o+k]*=1-a;
  }
}
// Three running means, close to a Gaussian of this sigma. Outside counts as zero.
function blurPlane(v,w,h,sigma){
  const r=Math.max(1,Math.round(Math.sqrt(4*sigma*sigma+1)/2-.5)),size=2*r+1;
  let a=v,b=new Float32Array(w*h);
  for(let pass=0;pass<3;pass++){
    for(let y=0;y<h;y++){
      let sum=0;const o=y*w;
      for(let x=0;x<=r&&x<w;x++)sum+=a[o+x];
      for(let x=0;x<w;x++){b[o+x]=sum/size;if(x+r+1<w)sum+=a[o+x+r+1];if(x-r>=0)sum-=a[o+x-r];}
    }
    const c=pass||a!==v?a:new Float32Array(w*h);
    for(let x=0;x<w;x++){
      let sum=0;
      for(let y=0;y<=r&&y<h;y++)sum+=b[y*w+x];
      for(let y=0;y<h;y++){c[y*w+x]=sum/size;if(y+r+1<h)sum+=b[(y+r+1)*w+x];if(y-r>=0)sum-=b[(y-r)*w+x];}
    }
    a=c;
  }
  return a;
}
const plane=(l,k)=>{const out=new Float32Array(l.w*l.h);for(let i=0;i<out.length;i++)out[i]=l.d[i*4+k];return out;};
const artX=(A,fx)=>(fx-A.offset[0]+.5)/SX-.5,artY=(A,fy)=>(fy-A.offset[1]+.5)/SY-.5;
const frameX=(A,x)=>(x+.5)*SX-.5+A.offset[0],frameY=(A,y)=>(y+.5)*SY-.5+A.offset[1];
const rowOf=(A,fy)=>clamp(Math.round(artY(A,fy)),0,H-1);
const cubic=(t,out)=>{const u=t*t,v=u*t;out[0]=(-v+2*u-t)/2;out[1]=(3*v-5*u+2)/2;out[2]=(-3*v+4*u+t)/2;out[3]=(v-u)/2;};
function settle(d,o){
  const a=clamp(d[o+3],0,1);
  d[o+3]=a<.004?0:a;
  for(let k=0;k<3;k++)d[o+k]=a<.004?0:clamp(d[o+k],0,a);
}
// The figure, or anything drawn on it, following the body row by row.
export function warpRows(l,A,plan){
  const pad=70,x0=Math.max(0,l.x-pad),out=layer(x0,l.y,Math.min(FRAME[0],l.x+l.w+pad)-x0,l.h),c=new Float64Array(4);
  for(let y=0;y<l.h;y++){
    const [s,d]=control(A,plan,rowOf(A,l.y+y));
    let seg=0;
    for(let x=0;x<out.w;x++){
      const X=artX(A,out.x+x);
      while(seg<d.length-2&&d[seg+1]<=X)seg++;
      const at=frameX(A,s[seg]+(s[seg+1]-s[seg])*(X-d[seg])/(d[seg+1]-d[seg]))-l.x,i=Math.floor(at);
      if(i<-1||i>=l.w)continue;
      const near=(y*l.w+i)*4+3;
      if(!(i>=0&&l.d[near]>0||i+1<l.w&&l.d[near+4]>0))continue;
      cubic(at-i,c);
      const o=(y*out.w+x)*4;
      for(let n=0;n<4;n++){
        const xx=i-1+n;
        if(xx<0||xx>=l.w)continue;
        const p=(y*l.w+xx)*4;
        for(let k=0;k<4;k++)out.d[o+k]+=l.d[p+k]*c[n];
      }
      settle(out.d,o);
    }
  }
  return out;
}
function hullOf(points){
  const p=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),turn=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const half=list=>{const h=[];for(const q of list){while(h.length>1&&turn(h.at(-2),h.at(-1),q)<=0)h.pop();h.push(q);}h.pop();return h;};
  return [...half(p),...half(p.reverse())];
}
// One cut piece of the drawing, bent so that its points S land on D.
export function warpPiece(src,A,S,D){
  const hull=hullOf(D),ys=hull.map(p=>p[1]),lo=Math.floor(minOf(ys)),hi=Math.ceil(maxOf(ys)),spans=new Map();
  for(let y=lo;y<=hi;y++){
    let a=Infinity,b=-Infinity;
    hull.forEach((p,n)=>{
      const q=hull[(n+1)%hull.length];
      if((p[1]<=y&&q[1]>=y)||(q[1]<=y&&p[1]>=y)){
        const xs=p[1]===q[1]?[p[0],q[0]]:[p[0]+(q[0]-p[0])*(y-p[1])/(q[1]-p[1])];
        for(const x of xs){a=Math.min(a,x);b=Math.max(b,x);}
      }
    });
    if(a<=b)spans.set(y,[a,b]);
  }
  const EDGE=12,x0=Math.max(0,Math.floor(frameX(A,minOf(hull.map(p=>p[0]))-EDGE))),x1=Math.min(FRAME[0],Math.ceil(frameX(A,maxOf(hull.map(p=>p[0]))+EDGE))+1);
  const y0=Math.max(0,Math.floor(frameY(A,lo-EDGE))),y1=Math.min(FRAME[1],Math.ceil(frameY(A,hi+EDGE))+1),out=layer(x0,y0,x1-x0,y1-y0);
  const f=spline(D,S),STEP=6,cols=Math.ceil(out.w/STEP)+1,grid=[];
  for(let r=0;r<=Math.ceil(out.h/STEP);r++)for(let c=0;c<cols;c++){
    const [x,y]=f(artX(A,x0+c*STEP),artY(A,y0+r*STEP));
    grid.push(frameX(A,x)-src.x,frameY(A,y)-src.y);
  }
  const cx=new Float64Array(4),cy=new Float64Array(4);
  for(let y=0;y<out.h;y++){
    const row=Math.round(artY(A,y0+y));
    let a=Infinity,b=-Infinity;
    for(let k=row-EDGE;k<=row+EDGE;k++){const span=spans.get(k);if(span){a=Math.min(a,span[0]);b=Math.max(b,span[1]);}}
    const from=Math.max(0,Math.ceil(frameX(A,a-EDGE))-x0),to=Math.min(out.w-1,Math.floor(frameX(A,b+EDGE))-x0),r=Math.floor(y/STEP),v=y/STEP-r;
    for(let x=from;x<=to;x++){
      const c=Math.floor(x/STEP),u=x/STEP-c,g=(r*cols+c)*2,g1=g+cols*2;
      const sx=(grid[g]*(1-u)+grid[g+2]*u)*(1-v)+(grid[g1]*(1-u)+grid[g1+2]*u)*v,sy=(grid[g+1]*(1-u)+grid[g+3]*u)*(1-v)+(grid[g1+1]*(1-u)+grid[g1+3]*u)*v;
      const i=Math.floor(sx),j=Math.floor(sy);
      if(i<-1||j<-1||i>=src.w||j>=src.h)continue;
      const near=(j*src.w+i)*4+3,below=near+src.w*4;
      if(!(j>=0&&(i>=0&&src.d[near]>0||i+1<src.w&&src.d[near+4]>0)||j+1<src.h&&(i>=0&&src.d[below]>0||i+1<src.w&&src.d[below+4]>0)))continue;
      cubic(sx-i,cx);cubic(sy-j,cy);
      const o=(y*out.w+x)*4;
      for(let m=0;m<4;m++){
        const yy=j-1+m;
        if(yy<0||yy>=src.h)continue;
        for(let n=0;n<4;n++){
          const xx=i-1+n;
          if(xx<0||xx>=src.w)continue;
          const p=(yy*src.w+xx)*4,q=cx[n]*cy[m];
          out.d[o]+=src.d[p]*q;out.d[o+1]+=src.d[p+1]*q;out.d[o+2]+=src.d[p+2]*q;out.d[o+3]+=src.d[p+3]*q;
        }
      }
      settle(out.d,o);
    }
  }
  return out;
}
// The drawing without its folds, once per garment: folds fade or deepen around it.
const flats=new WeakMap();
function flatOf(pieces){
  if(!flats.has(pieces)){
    const list=Object.values(pieces),pad=44,x0=minOf(list.map(p=>p.x))-pad,y0=minOf(list.map(p=>p.y))-pad;
    const all=layer(x0,y0,maxOf(list.map(p=>p.x+p.w))+pad-x0,maxOf(list.map(p=>p.y+p.h))+pad-y0);
    for(const p of list)put(all,p);
    const soft=[0,1,2,3].map(k=>blurPlane(plane(all,k),all.w,all.h,22*SX));
    for(let i=0;i<all.w*all.h;i++)for(let k=0;k<3;k++)all.d[i*4+k]=soft[k][i]/(soft[3][i]+1e-3);
    flats.set(pieces,all);
  }
  return flats.get(pieces);
}
function toned(piece,flat,gain){
  const out=layer(piece.x,piece.y,piece.w,piece.h);
  for(let y=0;y<piece.h;y++)for(let x=0;x<piece.w;x++){
    const i=(y*piece.w+x)*4,a=piece.d[i+3];
    if(!a)continue;
    const f=((y+piece.y-flat.y)*flat.w+x+piece.x-flat.x)*4;
    for(let k=0;k<3;k++)out.d[i+k]=clamp(flat.d[f+k]+(piece.d[i+k]/Math.max(a,1e-3)-flat.d[f+k])*gain,0,1)*a;
    out.d[i+3]=a;
  }
  return out;
}
const boxed=list=>{
  const x=Math.max(0,minOf(list.map(l=>l.x))),y=Math.max(0,minOf(list.map(l=>l.y)));
  return layer(x,y,Math.min(FRAME[0],maxOf(list.map(l=>l.x+l.w)))-x,Math.min(FRAME[1],maxOf(list.map(l=>l.y+l.h)))-y);
};
function assemble(item,A,points,art){
  const {info}=points,flat=flatOf(art);
  const gain=name=>item==='tee'?interp(info.chestEase,[0,12,28,50],[.45,.75,1,1.35]):item==='tee-f'?interp(info.chestEase,[-6,5,16,30],[.8,1,1.05,1.15]):
    PANTS.has(item)?interp(info.hipEase,[0,8,24],[.75,1,1.15]):item==='skirt'?interp(info.hipEase,[0,8,20],[.85,1,1.1]):
    name.startsWith('sleeve')?1+.02*clamp(info.sleeveExtra,0,8):interp(info.chestEase,[0,10,28],[.8,1,1.12]);
  const list=points.order.map(name=>warpPiece(toned(art[name],flat,gain(name)),A,...points.pieces[name]));
  const total=boxed(list);
  for(const l of list)put(total,l);
  return total;
}
// Light on the cloth over a big belly, and the creases a tight top makes.
function bellyAndPull(cloth,A,plan,body,info){
  const HC=A.HCM,from=zOf(A,A.NECK_Y),count=Math.ceil((from-60)/.5),z=Array.from({length:count},(_,i)=>from-i*.5),f=gauss(z.map(body.frontAt),5,true);
  let apexZ=z[0],most=-Infinity,out=-Infinity,chest=-Infinity;
  z.forEach((h,i)=>{
    const v=h>.52*HC&&h<.67*HC?f[i]:0;
    if(v>most){most=v;apexZ=h;}
    out=Math.max(out,f[i]);
    if(h>.7*HC&&h<.76*HC)chest=Math.max(chest,f[i]);
  });
  const big=clamp((out-chest)/.8,0,1);
  if(A.kind!=='full'||big<=0)return;
  const ease=info.bellyEase,tuck=interp(ease,[0,12],[.5,0])*.5,c=Float64Array.from(f);
  for(let i=1;i<c.length;i++)c[i]=Math.max(f[i],c[i-1]-tuck);
  const n=c.length,slope=gauss(c.map((_,i)=>i===0?(c[1]-c[0])/.5:i===n-1?(c[n-1]-c[n-2])/.5:(c[i+1]-c[i-1])),4,true),k=slope.map(v=>v/Math.sqrt(1+v*v));
  const zRows=z.map(h=>yOf(A,h)),apex=yOf(A,apexZ),CX=A.place.CX,pull=clamp((7-ease)/7,0,1),{w,h}=cloth;
  const field=new Float32Array(w*h);
  if(pull>0){
    const bumps=new Float32Array(w*h),creases=[[-1,-70,84,40,.75],[-1,-34,128,24,1],[-1,4,92,6,.8],[-1,38,136,-10,1],[-1,82,104,-34,.9],[-1,122,70,-30,.6],
      [1,-82,76,44,.7],[1,-46,108,30,.95],[1,-8,138,10,1],[1,30,86,-4,.8],[1,66,126,-26,1],[1,108,82,-36,.7]];
    for(const b of info.buttons||[]){
      const near=Math.exp(-(((b-apex)/75)**2));
      creases.push([-1,b-3-apex,58,7,near,true],[1,b+2-apex,66,-6,near,true],[1,b-5-apex,40,14,.7*near,true],[-1,b+5-apex,44,-12,.7*near,true]);
    }
    for(const [side,dy,length,rise,strength,button] of creases){
      const y0=apex+dy,fy=Math.round(frameY(A,y0))-cloth.y;
      if(y0>info.hem-26||fy<0||fy>=h)continue;
      let edge=Math.round(frameX(A,CX))-cloth.x;
      if(cloth.d[(fy*w+edge)*4+3]<.5)continue;
      while(edge+side>=0&&edge+side<w&&cloth.d[(fy*w+edge+side)*4+3]>=.5)edge+=side;
      const x0=artX(A,edge+cloth.x)-side*3;
      for(let j=0;j<70;j++){
        const t=j/69,amp=strength*clamp(t/.08,0,1)*(1-t)**.8,wide=(3+3*t)*SX;
        const px=frameX(A,button?CX+side*(13+length*t):x0-side*length*t)-cloth.x,py=frameY(A,y0+rise*t**1.4+5*Math.sin(Math.PI*t))-cloth.y;
        for(let yy=Math.max(0,Math.floor(py)-9);yy<=Math.min(h-1,py+9);yy++)for(let xx=Math.max(0,Math.floor(px)-9);xx<=Math.min(w-1,px+9);xx++){
          const v=amp*Math.exp(-((xx-px)**2+(yy-py)**2)/(2*wide*wide)),o=yy*w+xx;
          if(v>bumps[o])bumps[o]=v;
        }
      }
    }
    const soft=blurPlane(bumps,w,h,1);
    for(let y=1;y<h-1;y++)for(let x=0;x<w;x++)field[y*w+x]=(soft[(y+1)*w+x]-soft[(y-1)*w+x])/2*SY*.95*pull;
  }
  const trunk=new Float32Array(w*h),yTop=yOf(A,.75*HC);
  for(let y=0;y<h;y++){
    const Y=artY(A,cloth.y+y),r=rowOf(A,cloth.y+y);
    if(Y<A.NECK_Y||Y>info.hem+20)continue;
    const left=plan.tL[r],right=plan.tR[r],light=clamp(interp(Y,zRows,k),-1,.05)*.7*A.place.SHADE*smoothstep((Y-yTop)/110)+.03*Math.exp(-(((Y-apex+18)/60)**2));
    for(let x=0;x<w;x++){
      const X=artX(A,cloth.x+x);
      if(X>=left-14&&X<=right+14)trunk[y*w+x]=1;
      const u=clamp((X-CX)/((right-left)/2),-1,1);
      field[y*w+x]+=light*Math.sqrt(1-u*u);
    }
  }
  const only=blurPlane(trunk,w,h,2.6);
  for(let i=0;i<w*h;i++){
    const v=clamp(field[i]*only[i]*big,-.35,.14),a=cloth.d[i*4+3];
    if(!a||!v)continue;
    for(let c2=0;c2<3;c2++)cloth.d[i*4+c2]=Math.min(cloth.d[i*4+c2]*(1+v*(v<0&&c2===2?.92:1)),a);
  }
}
const disc=n=>{const r=(n-1)/2,list=[];for(let y=-Math.ceil(r);y<=r;y++)for(let x=-Math.ceil(r);x<=r;x++)if(x*x+y*y<=(r+.2)**2)list.push([x,y]);return list;};
function grow(mask,w,h,kernel,value){
  const out=Uint8Array.from(mask);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;
    if(mask[i]!==value||(x===0||mask[i-1]===value)&&(x===w-1||mask[i+1]===value)&&(y===0||mask[i-w]===value)&&(y===h-1||mask[i+w]===value))continue;
    for(const [dx,dy] of kernel)if(x+dx>=0&&x+dx<w&&y+dy>=0&&y+dy<h)out[i+dy*w+dx]=value;
  }
  return out;
}
// Colour for the pixels in `hole`, taken from around it.
function fillIn(rgb,hole,w,h){
  const open=new Set();
  for(let i=0;i<w*h;i++)if(hole[i])open.add(i);
  const known=hole.map(v=>v?0:1);
  while(open.size){
    const ready=[];
    for(const i of open){
      const x=i%w,y=(i-x)/w;let n=0;const c=[0,0,0];
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
        const xx=x+dx,yy=y+dy;
        if(xx<0||yy<0||xx>=w||yy>=h||!known[yy*w+xx])continue;
        const q=1/(1+dx*dx+dy*dy);n+=q;for(let k=0;k<3;k++)c[k]+=rgb[(yy*w+xx)*3+k]*q;
      }
      if(n)ready.push([i,c.map(v=>v/n)]);
    }
    if(!ready.length)break;
    for(const [i,c] of ready){for(let k=0;k<3;k++)rgb[i*3+k]=c[k];known[i]=1;open.delete(i);}
  }
}
// Where sleeve and body part: close hairline gaps and drop loose slivers.
function tidy(cloth,A,info,pale){
  const D=[disc(9),disc(7),disc(3)];
  for(const side of [-1,1]){
    const [px,py]=info.worn[side].pit,cx=Math.round(frameX(A,px))-cloth.x,cy=Math.round(frameY(A,py))-cloth.y;
    const x0=Math.max(0,cx-42),y0=Math.max(0,cy-60),w=Math.min(cloth.w,cx+43)-x0,h=Math.min(cloth.h,cy+61)-y0;
    if(w<9||h<9)continue;
    const at=(x,y)=>((y0+y)*cloth.w+x0+x)*4,solid=new Uint8Array(w*h),rgb=new Float32Array(w*h*3),alpha=new Float32Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const o=at(x,y),i=y*w+x,a=alpha[i]=cloth.d[o+3];
      solid[i]=a>.5?1:0;
      for(let k=0;k<3;k++)rgb[i*3+k]=cloth.d[o+k]/Math.max(a,1e-3);
    }
    const close=m=>grow(grow(m,w,h,D[0],1),w,h,D[0],0),open=m=>grow(grow(m,w,h,D[1],0),w,h,D[1],1);
    const want=close(open(close(solid))),wider=grow(want,w,h,D[2],1);
    let hole=new Uint8Array(w*h);
    const near=new Float32Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,X=artX(A,cloth.x+x0+x)-px,Y=(artY(A,cloth.y+y0+y)-py)*.55;
      near[i]=Math.exp(-((Math.max(Math.hypot(X,Y)-24,0)/7)**2));
      const c=[rgb[i*3],rgb[i*3+1],rgb[i*3+2]],speck=near[i]>.4&&Math.max(...c)-Math.min(...c)<.13&&Math.min(...c)>(pale||.45);
      hole[i]=near[i]>.05&&wider[i]&&(alpha[i]<.95||speck)?1:0;
    }
    hole=grow(hole,w,h,D[2],1);
    const unknown=hole.map((v,i)=>v||(near[i]>.001&&alpha[i]<.95)?1:0),fresh=Float32Array.from(rgb);
    fillIn(fresh,unknown,w,h);
    const blend=blurPlane(Float32Array.from(hole),w,h,.7),edge=blurPlane(Float32Array.from(want),w,h,.8);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,o=at(x,y),m=near[i]>.05?Math.max(blend[i],hole[i]?.8:0):0;
      const soft=clamp((edge[i]-.5)*1.6+.5,0,1),a=near[i]>.05?clamp((alpha[i]*(1-near[i])+soft*near[i]-.5)*1.5+.5,0,1):alpha[i];
      for(let k=0;k<3;k++)cloth.d[o+k]=clamp(rgb[i*3+k]*(1-m)+fresh[i*3+k]*m,0,1)*a;
      cloth.d[o+3]=a;
    }
  }
  closeHoles(cloth);
}
// Pinholes left where a sleeve rests against the body read as dots; make them a dark fold.
function closeHoles(cloth){
  const {w,h,d}=cloth,seen=new Uint8Array(w*h);
  for(let i=0;i<w*h;i++){
    if(seen[i]||d[i*4+3]>.5)continue;
    const list=[i];let rim=false;seen[i]=1;
    for(let n=0;n<list.length;n++){
      const x=list[n]%w,y=(list[n]-x)/w;
      if(!x||!y||x===w-1||y===h-1)rim=true;
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const xx=x+dx,yy=y+dy,j=yy*w+xx;
        if(xx>=0&&yy>=0&&xx<w&&yy<h&&!seen[j]&&d[j*4+3]<=.5){seen[j]=1;list.push(j);}
      }
    }
    if(rim||list.length>130)continue;
    const xs=list.map(j=>j%w),ys=list.map(j=>Math.floor(j/w)),x0=Math.max(0,minOf(xs)-5),y0=Math.max(0,minOf(ys)-5),ww=Math.min(w,maxOf(xs)+6)-x0,hh=Math.min(h,maxOf(ys)+6)-y0;
    const rgb=new Float32Array(ww*hh*3),hole=new Uint8Array(ww*hh);
    for(let y=0;y<hh;y++)for(let x=0;x<ww;x++){
      const o=((y0+y)*w+x0+x)*4,a=d[o+3];
      hole[y*ww+x]=a<.97?1:0;
      for(let k=0;k<3;k++)rgb[(y*ww+x)*3+k]=d[o+k]/Math.max(a,1e-3);
    }
    fillIn(rgb,hole,ww,hh);
    for(let y=0;y<hh;y++)for(let x=0;x<ww;x++){
      const q=y*ww+x,o=((y0+y)*w+x0+x)*4;
      if(!hole[q]||!list.some(j=>Math.abs(j%w-x0-x)<=2&&Math.abs(Math.floor(j/w)-y0-y)<=2))continue;
      for(let k=0;k<3;k++)d[o+k]=rgb[q*3+k]*.9;
      d[o+3]=1;
    }
  }
}
function shadow(dst,cloth,shift,sigma,strength){
  const pad=16,w=cloth.w+pad*2,h=cloth.h+pad*2+shift,v=new Float32Array(w*h);
  for(let y=0;y<cloth.h;y++)for(let x=0;x<cloth.w;x++)v[(y+pad+shift)*w+x+pad]=cloth.d[(y*cloth.w+x)*4+3];
  const soft=blurPlane(v,w,h,sigma);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const X=x+cloth.x-pad,Y=y+cloth.y-pad,s=soft[y*w+x];
    if(s<=.002||X<0||Y<0||X>=dst.w||Y>=dst.h)continue;
    const o=(Y*dst.w+X)*4,q=1-s*strength*dst.d[o+3];
    dst.d[o]*=q;dst.d[o+1]*=q;dst.d[o+2]*=q;
  }
}
// Fuller cheeks, jaw and neck and a fold under the chin on heavy men. My estimate: the
// measured bodies do not change their heads.
const FACE_HOLD=[[470,131],[497,132],[520,132],[545,131],[483,124],[532,122],[496,158],[520,158],[508,150],[443,145],[451,165],[576,145],[566,166],[508,172],[440,238],[582,238],[508,250],[460,150],[557,150]];
const FACE_MOVE=[[489,176,488.5,176],[528,175,528.5,175],[464,158,462,158],[554,158,556,158],[466,167,461.5,168],[552,167,556.5,168],[468,178,463,180],[550,179,555,181],[474,190,469,192],[543,190,548,192],[484,200,480,203],[531,202,535,205],
  [498,209,496,212],[520,209,521.5,212],[508,210,508,213],[458,182,455,182],[558,182,561,182],[467,197,463,199],[553,197,557,199],[466,214,461,214],[556,214,561,214],[461,224,456,224],[560,224,565,224]];
function roundFace(pic,A,amount){
  if(amount<=0)return;
  const rim=[];
  for(let x=400;x<625;x+=25)rim.push([x,90],[x,270]);
  for(const x of [400,624])for(let y=90;y<271;y+=20)rim.push([x,y]);
  const S=[...FACE_HOLD,...FACE_MOVE.map(m=>[m[0],m[1]]),...rim],D=[...FACE_HOLD,...FACE_MOVE.map(m=>[m[0]+(m[2]-m[0])*amount,m[1]+(m[3]-m[1])*amount]),...rim];
  const f=spline(D,S,.5),x0=Math.ceil(frameX(A,400)),x1=Math.floor(frameX(A,624)),y0=Math.ceil(frameY(A,90)),y1=Math.floor(frameY(A,270));
  const w=x1-x0+1,h=y1-y0+1,part=layer(x0,y0,w,h),cx=new Float64Array(4),cy=new Float64Array(4),skin=new Float32Array(w*h),neck=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const [sx,sy]=f(artX(A,x0+x),artY(A,y0+y)),fx=frameX(A,sx)-pic.x,fy=frameY(A,sy)-pic.y,i=Math.floor(fx),j=Math.floor(fy),o=(y*w+x)*4;
    cubic(fx-i,cx);cubic(fy-j,cy);
    for(let m=0;m<4;m++)for(let n=0;n<4;n++){
      const xx=i-1+n,yy=j-1+m;
      if(xx<0||yy<0||xx>=pic.w||yy>=pic.h)continue;
      for(let k=0;k<4;k++)part.d[o+k]+=pic.d[(yy*pic.w+xx)*4+k]*cx[n]*cy[m];
    }
    settle(part.d,o);
    const X=artX(A,x0+x),Y=artY(A,y0+y);
    skin[y*w+x]=part.d[o+3]>.98&&part.d[o]>.5?1:0;
    neck[y*w+x]=Y>218&&Y<262&&X>462&&X<560?skin[y*w+x]:0;
  }
  const soft=[0,1,2,3].map(k=>blurPlane(plane(part,k),w,h,6*SX)),zone=blurPlane(neck,w,h,5*SX),curve=linspace(0,1,120).map(t=>[(1-t)**2*478+2*t*(1-t)*508+t*t*539,(1-t)**2*209+2*t*(1-t)*239+t*t*209,t]);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,o=i*4,q=.6*zone[i]*amount;
    for(let k=0;k<4;k++)part.d[o+k]=part.d[o+k]*(1-q)+soft[k][i]*q;
    if(skin[i]){
      const X=artX(A,x0+x),Y=artY(A,y0+y);
      let near=Infinity,hit=curve[0];
      for(const c of curve){const d=(X-c[0])**2+(Y-c[1])**2;if(d<near){near=d;hit=c;}}
      near=Math.sqrt(near);
      const ends=Math.sin(Math.PI*clamp(hit[2],.02,.98))**.7,below=1/(1+Math.exp(-(Y-hit[1])/1.6));
      const line=(Math.exp(-((near/2.2)**2))*.17+Math.exp(-((near/7)**2))*below*.12)*ends*amount;
      const cheek=(Math.exp(-(((X-482)/13)**2)-((Y-172)/13)**2)+Math.exp(-(((X-535)/13)**2)-((Y-172)/13)**2))*.045,turn=(Math.exp(-(((X-469)/6)**2)-((Y-184)/14)**2)+Math.exp(-(((X-549)/6)**2)-((Y-184)/14)**2))*.05;
      const swell=(Math.exp(-(((near-7)/5)**2))*(1-below)*.05*ends+cheek-turn)*amount;
      [.62,.95,1.05].forEach((tone,k)=>{part.d[o+k]=clamp(part.d[o+k]*(1-line*tone)*(1+swell),0,part.d[o+3]);});
    }
    const to=((y0+y-pic.y)*pic.w+x0+x-pic.x)*4;
    for(let k=0;k<4;k++)pic.d[to+k]=part.d[o+k];
  }
}
// How far the clothes already on reach, so that a top hangs outside them.
function reachOf(A,plan,cloth){
  const below={tL:Float64Array.from(plan.tL),tR:Float64Array.from(plan.tR)};
  if(cloth)for(let y=0;y<H;y++){
    const row=Math.round(frameY(A,y))-cloth.y;
    if(row<0||row>=cloth.h)continue;
    // outward from the body's own edge, so that loose specks in a drawing do not count
    for(const [key,side] of [['tL',-1],['tR',1]]){
      let x=Math.round(frameX(A,plan[key][y]))-cloth.x-side*4;
      while(x>=0&&x<cloth.w&&cloth.d[(row*cloth.w+x)*4+3]>.5)x+=side;
      const reach=artX(A,cloth.x+x-side);
      below[key][y]=side<0?Math.min(below[key][y],reach):Math.max(below[key][y],reach);
    }
  }
  return below;
}
// The outer edges of the cloth on either side of the middle, row by row, as far down as its hem.
function panels(cloth,A,plan){
  const rows=new Map(),mid=Math.round(frameX(A,A.place.CX))-cloth.x,solid=(x,y)=>cloth.d[(y*cloth.w+x)*4+3]>.3;
  for(let y=0;y<cloth.h;y++){
    const ends=[-1,1].map(side=>{
      let x=mid,gap=0;
      while(x>=0&&x<cloth.w&&!solid(x,y)&&gap<60){x+=side;gap++;}
      if(gap>=60||x<0||x>=cloth.w)return null;
      while(x+side>=0&&x+side<cloth.w&&solid(x+side,y))x+=side;
      return x+cloth.x;
    });
    if(ends[0]!==null&&ends[1]!==null)rows.set(y+cloth.y,ends);
  }
  // the last rows of a curved hem are only its lowest points, or drawstrings
  const last=Math.max(...rows.keys());
  for(let y=last;y>last-60;y--)if(rows.has(y)){
    const r=rowOf(A,y),[a,b]=rows.get(y);
    if(b-a>=(plan.tR[r]-plan.tL[r])*SX*.86)break;
    rows.delete(y);
  }
  return rows;
}
function hideBeside(cloth,rows){
  for(let y=0;y<cloth.h;y++){
    const ends=rows.get(y+cloth.y);
    if(ends)for(let x=0;x<cloth.w;x++)if(x+cloth.x<ends[0]||x+cloth.x>ends[1])cloth.d.fill(0,(y*cloth.w+x)*4,(y*cloth.w+x)*4+4);
  }
}
// What comes out below a narrower garment starts at that garment's width and falls open.
function gather(cloth,A,below,hem,left,right,open=.22){
  const mid=frameX(A,A.place.CX)-cloth.x,ends=[left-cloth.x,right-cloth.x],{w}=cloth;
  for(let y=Math.max(0,hem-cloth.y);y<cloth.h;y++){
    const row=cloth.d.slice(y*w*4,(y+1)*w*4);
    let a=-1,b=-1;
    for(let x=0;x<w;x++)if(row[x*4+3]>.5){if(a<0)a=x;b=x;}
    if(a<0)continue;
    const r=rowOf(A,y+cloth.y),loose=open*(y+cloth.y-hem);
    ends[0]=Math.min(ends[0],frameX(A,below.tL[r])-cloth.x-2);ends[1]=Math.max(ends[1],frameX(A,below.tR[r])-cloth.x+2);
    const kl=Math.min(1,(mid-ends[0]+loose)/Math.max(mid-a,1)),kr=Math.min(1,(ends[1]+loose-mid)/Math.max(b-mid,1));
    if(kl>=1&&kr>=1)continue;
    for(let x=0;x<w;x++){
      const at=mid+(x-mid)/(x<mid?kl:kr),i=Math.floor(at),t=at-i;
      for(let k=0;k<4;k++)cloth.d[(y*w+x)*4+k]=(i>=0&&i<w?row[i*4+k]*(1-t):0)+(i+1>=0&&i+1<w?row[(i+1)*4+k]*t:0);
    }
  }
}
// A ready-made top is drawn for its own trousers; over wider ones its hem opens to cover them.
function flare(cloth,A,plan,below){
  const rows=panels(cloth,A,plan),hem=Math.max(...rows.keys()),mid=frameX(A,A.place.CX),RISE=80;
  if(!rows.has(hem))return;
  const r=rowOf(A,hem+2),ends=rows.get(hem),add=[mid-frameX(A,below.tL[r])+1-(mid-ends[0]),frameX(A,below.tR[r])+1-ends[1]].map(v=>clamp(v,0,18));
  if(add[0]<1&&add[1]<1)return;
  for(let y=Math.max(cloth.y,hem-RISE);y<cloth.y+cloth.h;y++){
    const now=rows.get(y)||ends,t=smoothstep((y-hem+RISE)/RISE),at=(y-cloth.y)*cloth.w*4,row=cloth.d.slice(at,at+cloth.w*4);
    [-1,1].forEach((side,n)=>{
      // where a sleeve lies against the body only the body part opens
      const half=Math.min(Math.abs(now[n]-mid),Math.abs(ends[n]-mid)*1.06)+1.5,wide=half+add[n]*t;
      for(let u=0;u<=wide;u++){
        const x=Math.round(mid+side*u)-cloth.x;
        if(x<0||x>=cloth.w)continue;
        const from=mid+(x+cloth.x-mid)*half/wide-cloth.x,i=Math.floor(from),f=from-i;
        for(let k=0;k<4;k++)cloth.d[at+x*4+k]=(i>=0&&i<cloth.w?row[i*4+k]*(1-f):0)+(i+1>=0&&i+1<cloth.w?row[(i+1)*4+k]*f:0);
      }
    });
  }
}
const eachPixel=(l,A,visit)=>{
  for(let y=0;y<l.h;y++){const r=rowOf(A,l.y+y);for(let x=0;x<l.w;x++)visit((y*l.w+x)*4,artX(A,l.x+x),r,x,y);}
};
const LONG=new Set(['shirt','shirt-f','jacket']);
export function garmentLayer(item,A,body,plan,size,art,{face=0,below=plan}={}){
  const points=garmentPoints(item,A,body,plan,size,{face,below}),{info}=points,cloth=assemble(item,A,points,art);
  if(item==='tee'||item==='shirt'||item==='shirt-f')bellyAndPull(cloth,A,plan,body,info);
  if(LONG.has(item))tidy(cloth,A,info,data.garments[item].pale);
  if(PANTS.has(item))eachPixel(cloth,A,(o,X,r)=>{ // one clean hem per leg, arched over the instep
    if(r<=info.hem-30)return;
    const [lo,hi]=info.legs[X<A.place.CX?0:1],u=clamp((X-(lo+hi)/2)/((hi-lo)/2),-1.3,1.3);
    const keep=clamp((info.hem-5+5*u*u-32*Math.max(Math.abs(u)-.9,0)-artY(A,cloth.y+((o/4/cloth.w)|0)))*SY+.5,0,1);
    for(let k=0;k<4;k++)cloth.d[o+k]*=keep;
  });
  return {cloth,info};
}

// ---- the whole figure --------------------------------------------------------------
// parts, in any order: {role:'base'|'shoes'|'legs'|'inner'|'outer', image, cut, item, size, art, clip}.
// `item` marks a garment drawn to size (size: its centimetres, art: its cut pieces); the others
// are the app's ready-made layers and simply follow the body.
export function drawFigure({sex,mass,body,parts,keepHead=false}){
  const kind=kindFor(sex,mass),find=role=>parts.find(p=>p.role===role),legs=find('legs'),inner=find('inner'),outer=find('outer');
  const A=figure(sex,kind,legs&&!legs.item?'worn':'bare'),plan=bodyPlan(A,body,keepHead);
  const face=kind==='full'&&sex==='m'&&!keepHead?clamp((mass-72)/23,0,1.3):0;
  const base=warpRows(find('base').image,A,plan),info={};
  roundFace(base,A,face);
  const dress=(part,extra)=>{
    if(!part)return null;
    if(!part.item)return {cloth:warpRows(part.image,A,plan)};
    const made=garmentLayer(part.item,A,body,plan,part.size,part.art,{face,...extra});
    info[part.role]=made.info;
    return made;
  };
  const bottom=dress(legs),below=reachOf(A,plan,bottom?.cloth),over=dress(outer,{below}),first=dress(inner,{below});
  const CX=A.place.CX,left=r=>(plan.iL[r]+plan.tL[r])/2,right=r=>(plan.iR[r]+plan.tR[r])/2;
  // long sleeves cover the arms: take the bare ones away so they cannot peek out
  for(const [part,made] of [[outer,over],[inner,first]])if(part&&LONG.has(part.item))for(const side of [-1,1]){
    const end=Math.trunc(made.info.worn[side].cuff)-14;
    eachPixel(base,A,(o,X,r)=>{
      if(r<=A.NECK_Y+22||r>=end)return;
      const cut=r<A.ARMPIT+4?plan[side<0?'tL':'tR'][r]:side<0?left(r):right(r);
      if(side<0?X<cut:X>cut)base.d.fill(0,o,o+4);
    });
  }
  let arms=null;
  // a ready-made top lies over the waistband: nothing of a bottom drawn to size may stick out beside it
  if(legs?.item)for(const [part,made] of [[inner,first],[outer,over]])if(part&&!part.item){
    flare(made.cloth,A,plan,below);
    const rows=panels(made.cloth,A,plan),hem=Math.max(...rows.keys());
    hideBeside(bottom.cloth,rows);
    if(rows.has(hem))gather(bottom.cloth,A,plan,hem,...rows.get(hem),.4);
  }
  if(legs?.item){
    // shorts and thighs may not show beside the cloth; the body stays down to the waistband
    const {cloth,info:made}=bottom,skirt=legs.item==='skirt',high=jeansWaist.includes(legs.item),seen=new Float32Array(base.w),any=new Uint8Array(base.w);
    const at=(x,y)=>{const X=x+base.x-cloth.x,Y=y+base.y-cloth.y;return X<0||Y<0||X>=cloth.w||Y>=cloth.h?0:cloth.d[(Y*cloth.w+X)*4+3];};
    for(let x=0;x<base.w;x++)for(let y=0;y<base.h;y++)if(at(x,y)>.9){any[x]=1;break;}
    const span=high&&Array.from({length:base.h},(_,y)=>{ // where the jeans are on each row: nothing of the vest or the shorts shows beside them
      let lo=0,hi=base.w-1;
      while(lo<base.w&&at(lo,y)<=.9)lo++;
      while(hi>lo&&at(hi,y)<=.9)hi--;
      return lo<base.w?[lo,hi]:null;
    });
    if(skirt)arms=layer(base.x,base.y,base.w,base.h);
    eachPixel(base,A,(o,X,r,x,y)=>{
      const a=at(x,y),beside=X<left(r)||X>right(r),hand=r<=A.hand+4;
      if(a>seen[x])seen[x]=a;
      if(arms&&beside&&hand){for(let k=0;k<4;k++)arms.d[o+k]=base.d[o+k];return;}
      const aside=high&&span[y]&&(x<span[y][0]||x>span[y][1]);
      if(!(seen[x]>.9||!any[x]||aside)||(beside&&hand))return;
      if(skirt?r<made.hem-60&&r>made.top-8:r>made.top+6&&r<made.hem-4)for(let k=0;k<4;k++)base.d[o+k]*=a;
    });
  }
  const pic=layer(0,0,...FRAME);
  put(pic,base);
  const wear=(part,made)=>{
    if(!part)return;
    if(part.cut&&!part.item)erase(pic,warpRows(part.cut,A,plan));
    if(part.item&&!PANTS.has(part.item))shadow(pic,made.cloth,part.item==='skirt'?8:TEES.has(part.item)?5:4,(part.item==='skirt'?7:6)*SX,part.item==='skirt'?.34:TEES.has(part.item)?.28:.3);
    put(pic,made.cloth);
  };
  const shoes=find('shoes');
  wear(shoes,dress(shoes));
  wear(legs,bottom);
  if(arms)put(pic,arms);
  if(inner&&outer){ // an open jacket: the top inside only shows between its edges and below its hem
    const {cloth}=first,made=over.info;
    if(outer.item){
      const L=over.info.worn[-1].edge,R=over.info.worn[1].edge,rows=new Map();
      eachPixel(cloth,A,(o,X,r)=>{
        if(r>made.hem-6)return;
        if(!rows.has(r))rows.set(r,[L(r)+4,R(r)-4]);
        const [a,b]=rows.get(r);
        if(X<=a||X>=b)cloth.d.fill(0,o,o+4);
      });
      const hem=Math.trunc(made.hem)-6;
      gather(cloth,A,below,Math.round(frameY(A,hem)),frameX(A,L(hem)),frameX(A,R(hem)));
    }else{
      const rows=panels(over.cloth,A,plan),hem=Math.max(...rows.keys());
      hideBeside(cloth,rows);
      if(rows.has(hem))gather(cloth,A,below,hem,...rows.get(hem));
    }
  }
  wear(inner,first);wear(outer,over);
  return {pic,info,kind};
}

// ---- people and sizes ---------------------------------------------------------------
// A person's body in the terms used above, or null when it is outside the measured range.
// profile: {height, weight, chest?, waist?, hips?}; spread: how much wider than average the
// chosen build is at chest, waist and hips.
export function person(sex,profile,spread=[0,0,0]){
  const scale=data.figures[sex].height/profile.height,mass=profile.weight*scale**3,[lo,hi]=massRange(sex);
  if(!(mass>=lo-.5&&mass<=hi+.5))return null;
  const plainBody=bodyOf(sex,mass),change={chest:1,waist:1,hips:1},wanted={};
  Object.keys(change).forEach((key,n)=>{wanted[key]=clamp(profile[key]===undefined?plainBody[key]*(1+spread[n]):profile[key]*scale,plainBody[key]*.82,plainBody[key]*1.22);});
  let body=plainBody;
  // the narrowest and widest places move when the build changes, so close in on the numbers
  if(Object.keys(change).some(key=>Math.abs(wanted[key]-plainBody[key])>.05))for(let i=0;i<6;i++){
    for(const key of Object.keys(change))change[key]=clamp(change[key]*wanted[key]/body[key],.78,1.3);
    body=bodyOf(sex,mass,change);
  }
  return {sex,mass,scale,body,chest:body.chest/scale,waist:body.waist/scale,hips:body.hips/scale};
}
export function weightRange(sex,height){
  const scale=(height/data.figures[sex].height)**3;
  return massRange(sex).map((kg,n)=>n?Math.floor(kg*scale):Math.ceil(kg*scale));
}
export const scaled=(size,scale)=>Object.fromEntries(Object.entries(size).map(([key,value])=>[key,value*scale]));
// What a size means for this person, in their own centimetres, without drawing anything.
// The limits for shirts and bottoms come from real people's own choices (see README).
const more=(name,v)=>Math.abs(v)<.5?name+'剛好':name+(v>0?'多 ':'少 ')+Math.abs(v).toFixed(0)+' cm';
export function verdict(item,who,size){
  const {body,scale,sex}=who,HC=data.figures[sex].height,s=scaled(size,scale);
  const kind=kindFor(sex,who.mass);
  if(isBottom(item)){
    const A=figure(sex,kind,'bare'),sp=data.garments[item].kinds[kind].spec,waistZ=zOf(A,sp.top);
    const hip=(2*s.hip-body.hips)/scale,waist=(2*s.waist-(item==='pants'?body.roundAt(waistZ):body.waist))/scale;
    const limit={skirt:{off:-20,tight:-13,hip:0},pants:{off:-99,tight:-10,hip:2},'pants-f':{off:-14,tight:-4.5,hip:2}}[item];
    const tag=hip<=-3||waist<=limit.off?'穿不下':hip<limit.hip||waist<limit.tight?'緊':hip<=12?'合身':hip<18?'寬鬆':'很寬';
    let from=zOf(A,sp.top); // a wide waistband slides down to where the body fills it
    if(item==='skirt')for(let z=from,low=Math.max(from-8,.52*HC);z>low;z-=.25){from=z;if(body.roundAt(z)>=2*s.waist-2)break;}
    const floor=(from-s.length+(PANTS.has(item)?1:0))/scale;
    const length=item==='skirt'?'裙襬離地約 '+floor.toFixed(0)+' cm':floor>=14?'褲長偏短，露腳踝':floor>=6?'褲長到鞋口':floor>=1?'褲長蓋到鞋面':'褲長偏長，褲腳會堆在鞋上';
    return {tag,fits:tag!=='穿不下',tight:tag==='緊'||tag==='穿不下',text:more('臀圍',hip)+'、'+more('腰圍',waist)+(waist<-2&&tag!=='穿不下'?item==='pants-f'?'（靠牛仔布撐開）':'（腰頭要有鬆緊）':''),length,hip,waist,floor};
  }
  const G=data.garments[item],under=2*Math.PI*(G.under||0),around=h=>interp(h,[.5*HC,.61*HC,.72*HC],[2*s.chest,2*(s.waist??s.chest),2*s.chest]);
  const ease=h=>(around(h)-under-body.roundAt(h))/scale,chest=ease(.72*HC),A=figure(sex,kind,'worn'),hem=hemRow(A,body,s.length,G.under||0,60);
  const belly=minOf([.66,.61,.56,.5].filter(f=>yOf(A,f*HC)<hem-20).map(f=>ease(f*HC)).concat(chest));
  const shirt=item==='shirt'||item==='shirt-f',button=shirt;
  const steps=item==='shirt-f'?[[5,'緊'],[13,'貼身'],[22,'合身'],[32,'寬鬆']]:shirt?[[5,'緊'],[13,'貼身'],[28.5,'合身'],[38,'寬鬆']]:
    item==='tee-f'?[[2.5,'緊'],[10,'合身'],[18,'寬鬆']]:[[5,'緊'],[13,'合身'],[24,'寬鬆']];
  let tag=(steps.find(([lim])=>chest<lim)||[0,'很寬'])[1];
  if(button&&chest<0)tag='扣不起來';
  else if(item==='tee-f'){if(tag!=='緊'&&belly<-7)tag='下襬緊';} // knitted cotton: women choose sizes a few cm smaller than their hips
  else if(tag!=='緊'&&belly<2)tag=button?belly<-2?'下面扣不起來':'下面緊':'肚子緊';
  const low=belly<chest-3&&belly<12?'、'+more(sex==='f'?'臀圍':'腰腹',belly):'';
  return {tag,fits:true,tight:/緊|扣不/.test(tag),text:more('胸圍',chest)+low,chest,belly};
}
