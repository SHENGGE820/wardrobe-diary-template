// Splits single-garment edits into layers and scores them.
//   node split2.mjs <type>            (regular | lean | full | me)
// Reads raw/base-<g>-<type>.png and raw/<type>/<g>-(top|open|bottom)-*.png.
// The type me is the owner's own figure, kept out of the template: it reads
// <repo>/me/raw/base-<g>.png and <repo>/me/raw/dressed/, and writes <repo>/me/layers/.
// Writes layers/<type>/<g>/<id>.png (tops, bottoms), <id>o.png (open outer
// layers), <shoe>.png (best shoe candidate) and layers/<type>/report.json.
import sharp from 'sharp';
import {readdir,mkdir,writeFile,unlink} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';

const here=dirname(fileURLToPath(import.meta.url));
const type=process.argv[2];
const only=process.argv[3];
const read=async path=>{
  const {data,info}=await sharp(resolve(here,path)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,w:info.width,h:info.height};
};
const lin=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const fLab=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;
const lab=(r,g,b)=>{const R=lin(r),G=lin(g),B=lin(b),x=fLab((R*.4124+G*.3576+B*.1805)/.95047),y=fLab(R*.2126+G*.7152+B*.0722),z=fLab((R*.0193+G*.1192+B*.9505)/1.08883);return [116*y-16,500*(x-y),200*(y-z)];};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

// guard: the base figure; the white background never reaches inside the body (white shirts)
function cutBackground(img,guard){
  const {data,w,h}=img,seen=new Uint8Array(w*h),stack=[];const t=guard===undefined?238:248;
  const bg=i=>data[i*4+3]<20||(!(guard&&guard[i*4+3]>=200)&&data[i*4]>t&&data[i*4+1]>t&&data[i*4+2]>t);
  for(let x=0;x<w;x++)stack.push(x,(h-1)*w+x);
  for(let y=0;y<h;y++)stack.push(y*w,y*w+w-1);
  while(stack.length){const i=stack.pop();if(seen[i]||!bg(i))continue;seen[i]=1;const x=i%w;if(x>0)stack.push(i-1);if(x<w-1)stack.push(i+1);if(i>=w)stack.push(i-w);if(i<w*h-w)stack.push(i+w);}
  for(let i=0;i<w*h;i++)if(seen[i])data[i*4+3]=0;
  return img;
}
function bbox(img,thr=128){
  let x0=img.w,y0=img.h,x1=0,y1=0;
  for(let y=0;y<img.h;y++)for(let x=0;x<img.w;x++)if(img.data[(y*img.w+x)*4+3]>thr){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  return {x0,y0,x1,y1,w:x1-x0,h:y1-y0};
}
function bestShift(ref,img,box,range=10){
  let best=[0,0,Infinity];
  for(let dy=-range;dy<=range;dy++)for(let dx=-range;dx<=range;dx++){
    let s=0,n=0;
    for(let y=box.y;y<box.y+box.h;y+=3)for(let x=box.x;x<box.x+box.w;x+=3){
      const i=(y*ref.w+x)*4,j=((y+dy)*img.w+(x+dx))*4;
      if(j<0||j>=img.data.length||ref.data[i+3]<200||img.data[j+3]<200)continue;
      s+=Math.abs(ref.data[i]-img.data[j])+Math.abs(ref.data[i+1]-img.data[j+1])+Math.abs(ref.data[i+2]-img.data[j+2]);n++;
    }
    if(n>50&&s/n<best[2])best=[dx,dy,s/n];
  }
  return best;
}
function shifted(img,dx,dy){
  if(!dx&&!dy)return img;
  const out=Buffer.alloc(img.data.length);
  for(let y=0;y<img.h;y++)for(let x=0;x<img.w;x++){const sx=x+dx,sy=y+dy;if(sx<0||sy<0||sx>=img.w||sy>=img.h)continue;img.data.copy(out,(y*img.w+x)*4,(sy*img.w+sx)*4,(sy*img.w+sx)*4+4);}
  return {...img,data:out};
}
function morph(mask,w,h,r,op){
  // separable square structuring element
  const tmp=new Uint8Array(mask.length),out=new Uint8Array(mask.length),dil=op==='dilate';
  for(let y=0;y<h;y++){let run=0;const row=y*w;
    for(let x=0;x<w;x++){let v=dil?0:1;for(let k=-r;k<=r;k++){const X=x+k;const m=X<0||X>=w?0:mask[row+X];if(dil&&m){v=1;break;}if(!dil&&!m){v=0;break;}}tmp[row+x]=v;}}
  for(let x=0;x<w;x++)for(let y=0;y<h;y++){let v=dil?0:1;for(let k=-r;k<=r;k++){const Y=y+k;const m=Y<0||Y>=h?0:tmp[Y*w+x];if(dil&&m){v=1;break;}if(!dil&&!m){v=0;break;}}out[y*w+x]=v;}
  return out;
}
function components(m,w,h){
  const id=new Int32Array(w*h).fill(-1),sizes=[];
  for(let s0=0;s0<w*h;s0++){if(!m[s0]||id[s0]>=0)continue;const n=sizes.length,st=[s0];id[s0]=n;let c=0;
    while(st.length){const i=st.pop();c++;const x=i%w;for(const j of [x>0?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<w*h&&m[j]&&id[j]<0){id[j]=n;st.push(j);}}
    sizes.push(c);}
  return {id,sizes};
}
function clean(m,w,h,alpha,allowed){
  const {id,sizes}=components(m,w,h),total=sizes.reduce((p,q)=>p+q,0);
  for(let i=0;i<w*h;i++)if(m[i]&&sizes[id[i]]<total*.015)m[i]=0;
  const out=new Uint8Array(w*h),st=[];
  for(let x=0;x<w;x++)st.push(x,(h-1)*w+x);for(let y=0;y<h;y++)st.push(y*w,y*w+w-1);
  while(st.length){const i=st.pop();if(out[i]||m[i])continue;out[i]=1;const x=i%w;if(x>0)st.push(i-1);if(x<w-1)st.push(i+1);if(i>=w)st.push(i-w);if(i<w*h-w)st.push(i+w);}
  for(let i=0;i<w*h;i++)if(!m[i]&&!out[i]&&alpha[i*4+3]>40&&(!allowed||allowed[i]))m[i]=1;
  return m;
}
function clusters(pts,k){
  if(!pts.length)return [];
  pts=[...pts].sort((p,q)=>p[0]-q[0]);
  let c=Array.from({length:k},(_,j)=>pts[Math.floor((j+.5)*pts.length/k)]);
  for(let it=0;it<8;it++){
    const sum=c.map(()=>[0,0,0,0]);
    for(const p of pts){let bj=0,bd=1e9;c.forEach((q,j)=>{const d=dist(p,q);if(d<bd){bd=d;bj=j;}});sum[bj][0]+=p[0];sum[bj][1]+=p[1];sum[bj][2]+=p[2];sum[bj][3]++;}
    c=c.map((q,j)=>sum[j][3]?[sum[j][0]/sum[j][3],sum[j][1]/sum[j][3],sum[j][2]/sum[j][3]]:q);
  }
  return c;
}
const near=(d,list)=>list.length?Math.min(...list.map(q=>dist(d,q))):Infinity;

const meRoot=resolve(here,'../../me');
const outRoot=type==='me'?resolve(meRoot,'layers'):resolve(here,'layers',type);
const rawDir=type==='me'?resolve(meRoot,'raw/dressed'):resolve(here,'raw',type);
const baseFile=g=>type==='me'?resolve(meRoot,'raw','base-'+g+'.png'):resolve(here,'raw','base-'+g+'-'+type+'.png');
const report={};
const files=(await readdir(rawDir)).filter(f=>/^[mf]-(top|open|bottom)-[\d-]+\.png$/.test(f)&&(!only||f.includes(only)));
const baseCache={};
async function baseOf(g){
  if(baseCache[g])return baseCache[g];
  const base=cutBackground(await read(baseFile(g))),W=base.w,H=base.h,box=bbox(base);
  const sample=(y0,y1,x0,x1)=>{const pts=[];for(let y=Math.round(box.y0+box.h*y0);y<box.y0+box.h*y1;y+=3)for(let x=Math.round(box.x0+box.w*x0);x<box.x0+box.w*x1;x+=3){const p=(y*W+x)*4;if(base.data[p+3]>200)pts.push(lab(base.data[p],base.data[p+1],base.data[p+2]));}return pts;};
  // skin from the shins, base clothing (grey tank + shorts) from torso and hips
  const skin=clusters(sample(.72,.86,0,1),3);
  const tankPts=sample(.2,.32,.38,.62),shortsPts=sample(.42,.5,.35,.65);
  const cloth=clusters([...tankPts,...shortsPts],3);
  // where the base's own tank and shorts are: a top always covers the tank,
  // bottoms always cover the shorts, whatever colour the garment is
  const part=new Uint8Array(W*H);
  for(let y=Math.round(box.y0+box.h*.12);y<box.y0+box.h*.62;y++)for(let x=box.x0;x<=box.x1;x++){
    const i=y*W+x,p=i*4;if(base.data[p+3]<200)continue;
    const d=lab(base.data[p],base.data[p+1],base.data[p+2]);
    if(near(d,cloth)>=12||near(d,skin)<near(d,cloth))continue;
    // tank and shorts are the same grey: only the sure parts of each are forced
    part[i]=y<box.y0+box.h*.36?1:y>box.y0+box.h*.47?2:3;
  }
  // the tank and shorts proper: part pixels connected to the torso's centre line
  // (grey shadows on the arms are left out)
  const torso=new Uint8Array(W*H),st=[];const cxb=Math.round((box.x0+box.x1)/2);
  for(let y=Math.round(box.y0+box.h*.2);y<box.y0+box.h*.55;y++)if(part[y*W+cxb])st.push(y*W+cxb);
  while(st.length){const i=st.pop();if(torso[i]||!part[i])continue;torso[i]=1;const x=i%W;if(x>0)st.push(i-1);if(x<W-1)st.push(i+1);st.push(i-W,i+W);}
  baseCache[g]={base,W,H,box,skin,cloth,part,torso};
  return baseCache[g];
}
// base pixels within 40 px of the base outline (its own transparent background or gaps)
const bandCache=new Map();
function edgeBand(base){
  if(bandCache.has(base))return bandCache.get(base);
  const {w:W,h:H,data}=base,dist=new Uint8Array(W*H).fill(255),q=[];
  for(let i=0;i<W*H;i++)if(data[i*4+3]<128){dist[i]=0;q.push(i);}
  for(let h=0;h<q.length;h++){const i=q[h],d=dist[i];if(d>=40)continue;const x=i%W;
    for(const j of [x>0?i-1:-1,x<W-1?i+1:-1,i-W,i+W])if(j>=0&&j<W*H&&dist[j]>d+1){dist[j]=d+1;q.push(j);}}
  const band=new Uint8Array(W*H);for(let i=0;i<W*H;i++)band[i]=dist[i]>0&&dist[i]<=40?1:0;
  bandCache.set(base,band);return band;
}
function widen(img,base,box,kind,part,skin){
  const {w:W,h:H}=img,y0=Math.round(box.y0+box.h*(kind==='bottom'?.45:.1)),y1=Math.round(box.y0+box.h*(kind==='bottom'?.86:.62));
  const ext=(d,y)=>{let l=-1,r=-1;for(let x=0;x<W;x++)if(d[(y*W+x)*4+3]>=128){l=x;break;}for(let x=W-1;x>=0;x--)if(d[(y*W+x)*4+3]>=128){r=x;break;}return [l,r];};
  const inL=new Float32Array(H),inR=new Float32Array(H),dl=new Int32Array(H).fill(-1),dr=new Int32Array(H).fill(-1);
  for(let y=y0;y<y1;y++){const [l,r]=ext(img.data,y),[bl,br]=ext(base.data,y);if(l<0||bl<0)continue;dl[y]=l;dr[y]=r;
    inL[y]=Math.max(0,Math.min(30,l-bl));inR[y]=Math.max(0,Math.min(30,br-r));
  }
  // smooth over 25 rows so the stretch never makes steps, and fade in and out at the band ends
  const sm=a=>{const o=new Float32Array(H);for(let y=y0;y<y1;y++){let s=0,n=0;for(let k=-12;k<=12;k++){const v=y+k;if(v>=y0&&v<y1){s+=a[v];n++;}}o[y]=s/n*Math.min(1,(y-y0)/12,(y1-1-y)/12);}return o;};
  const sL=sm(inL),sR=sm(inR),src=Buffer.from(img.data),cx=(box.x0+box.x1)/2;let moved=0;
  for(let y=y0;y<y1;y++){if(dl[y]<0||(sL[y]<.5&&sR[y]<.5))continue;
    const kL=(cx-dl[y])/(cx-dl[y]+sL[y]),kR=(dr[y]-cx)/(dr[y]-cx+sR[y]);
    for(let x=0;x<W;x++){const xs=x<cx?cx-(cx-x)*kL:cx+(x-cx)*kR;const x0=Math.floor(xs),f=xs-x0;if(x0<0||x0>=W-1)continue;
      const p=(y*W+x)*4,q=(y*W+x0)*4;for(let c=0;c<4;c++)img.data[p+c]=Math.round(src[q+c]*(1-f)+src[q+4+c]*f);}
    moved++;}
  return moved;
}
// bottoms on bare legs, before the cut mask is made from them (a sliver left there steers the
// cut into the leg)
function legCleanup(d){
  // shadow on the bare legs below a skirt or shorts hem: the edit's own shading, cut ragged
  // where it fades into the skin the split drops; skin-hued and far from the garment, it goes
  // (the base's own leg shows there, clean, under a crisp hem)
  if(d.tones&&d.tones.length){const o=d.out;let legShade=0;
    // or the edit's own leg (shaded, or a little lighter) where the base leg is: the same hue as
    // the base leg right there, not the garment's colour, reached from the open leg below
    const bd=baseCache[d.g].base.data,cand=new Uint8Array(d.W*d.H);
    for(let i=d.legs*d.W;i<d.W*d.H;i++){const p=i*4;if(!o[p+3])continue;const c=lab(o[p],o[p+1],o[p+2]);
      if(bd[p+3]<60){if(near(c,d.skin)<18&&near(c,d.tones)>near(c,d.skin)+6)cand[i]=1;continue;}
      const sk=near(c,d.skin),tn=near(c,d.tones);if(sk<18&&tn>sk+6){cand[i]=1;continue;}
      if(tn<=6)continue;const bl=lab(bd[p],bd[p+1],bd[p+2]);if(near(bl,d.skin)>=12)continue;
      // (shade on skin deepens the colour: up to 11 off in hue, as saturated or more)
      const cc=Math.hypot(c[1],c[2]),bc=Math.hypot(bl[1],bl[2]);
      if(Math.hypot(c[1]-bl[1],c[2]-bl[2])>=11||cc<bc-3||cc>bc+14||c[0]>bl[0]+12||bl[0]-c[0]>=32)continue;
      cand[i]=1;}
    // seeds: right above the open leg (empty here, base skin there), above the ankles
    const st=[];for(let i=d.legs*d.W;i<(d.ankle-30)*d.W;i++){const j=i+d.W;if(cand[i]&&!o[j*4+3]&&bd[j*4+3]>=200&&near(lab(bd[j*4],bd[j*4+1],bd[j*4+2]),d.skin)<12)st.push(i);}
    while(st.length){const i=st.pop();if(!cand[i])continue;cand[i]=0;o[i*4+3]=0;legShade++;for(const j of [i-1,i+1,i-d.W,i+d.W])if(j>=0&&j<d.W*d.H&&cand[j])st.push(j);}
    d.score.legShade=legShade;}
  // ticks: off-colour slivers at most 3 px across or 2 px tall hanging off the garment on the
  // legs (shade along the leg outline, the light rim of the gap), above the ankles only (cuff
  // drawstrings are thin too)
  if(d.tones&&d.tones.length){const {W}=d,o=d.out;let ticks=0;
    for(let pass=0;pass<2;pass++){const drop=[];
      for(let y=d.legs;y<d.ankle-30;y++)for(let x=1;x<W-1;x++){const i=y*W+x,p=i*4;if(!o[p+3])continue;
        let l=x,r=x;while(l>0&&o[(i-(x-l)-1)*4+3])l--;while(r<W-1&&o[(i+(r-x)+1)*4+3])r++;
        let u=y,v=y;while(o[((u-1)*W+x)*4+3])u--;while(v<d.H-1&&o[((v+1)*W+x)*4+3])v++;
        if(r-l+1>3&&v-u+1>2)continue;
        if(near(lab(o[p],o[p+1],o[p+2]),d.tones)<=6)continue;drop.push(p);}
      for(const p of drop)o[p+3]=0;ticks+=drop.length;}
    d.score.ticks=ticks;}
  // slits: a leg stretched out to the base outline carries the edit's light rim inside it, a
  // line at most 3 px wide (empty or near white) with the garment on both sides: bridged from
  // the two sides (not between the legs, where the edit itself has a gap)
  if(d.tones&&d.tones.length){const {W}=d,o=d.out;let slits=0;
    const isG=q=>o[q+3]>=200&&near(lab(o[q],o[q+1],o[q+2]),d.tones)<18;
    const gap=q=>!o[q+3]||(Math.min(o[q],o[q+1],o[q+2])>200&&near(lab(o[q],o[q+1],o[q+2]),d.tones)>20);
    for(let y=d.legs;y<d.H;y++)for(let x=2;x<W-6;x++){const i=y*W+x;if(Math.abs(x-d.cx)<d.bw*.05)continue;
      if(!isG((i-1)*4)||!gap(i*4))continue;let e=x;while(e<x+5&&gap((y*W+e)*4))e++;if(e-x>4||!isG((y*W+e)*4))continue;
      const L=(i-1)*4,R=(y*W+e)*4;for(let k=x;k<e;k++){const t=(k-x+1)/(e-x+1),q=(y*W+k)*4;for(let c=0;c<3;c++)o[q+c]=Math.round(o[L+c]*(1-t)+o[R+c]*t);o[q+3]=255;slits++;}x=e;}
    d.score.slits=slits;}
}
function crumbs(d){
  // crumbs: pieces on the legs cut off from the garment (the light rim of the gap between the
  // legs, base skin dots along the outline, bits the shoe cut leaves) go; between the legs up
  // to 200 px, elsewhere up to 60 px
  {const {W,H}=d,o=d.out,seen=new Uint8Array(W*H);let crumbs=0;
    for(let s0=d.legs*W;s0<W*H;s0++){if(seen[s0]||!o[s0*4+3])continue;const c=[],st=[s0];seen[s0]=1;let top=H;
      while(st.length){const i=st.pop();c.push(i);const y=Math.floor(i/W);if(y<top)top=y;const x=i%W;
        for(const j of [i-1,i+1,i-W,i+W,i-W-1,i-W+1,i+W-1,i+W+1]){if(j<0||j>=W*H||seen[j]||!o[j*4+3])continue;const jx=j%W;if(Math.abs(jx-x)>1)continue;seen[j]=1;st.push(j);}}
      if(top<d.legs)continue;let sx=0;for(const i of c)sx+=i%W;const mid=Math.abs(sx/c.length-d.cx)<d.bw*.1;
      // of any size when mostly skin-coloured: the edit's own leg (a highlight on the thigh)
      let skinny=0;if(c.length>(mid?200:60)&&d.tones&&d.tones.length)for(const i of c){const p=i*4,q=lab(o[p],o[p+1],o[p+2]);if(near(q,d.tones)>10&&near(q,d.skin)<25)skinny++;}
      if(c.length<=(mid?200:60)||skinny>=c.length*.6){for(const i of c)o[i*4+3]=0;crumbs+=c.length;}}
    d.score.crumbs=(d.score.crumbs||0)+crumbs;}
}
const shoeCandidates={},deferred=[],bestShoe={};
// bottoms whose hem cannot be told from their shoe, and a similar bottoms to take the hem shape from
const hemFrom={m28:'20'};
// shoes with no dark or mid-tone upper (AF1, cream Chuck): a hem can lie over them
const paleShoe=new Set(['40','85','87']);
for(const file of files){
  const [,g,kind,rest]=file.match(/^([mf])-(top|open|bottom)-([\d-]+)\.png$/);
  const {base,W,H,box,skin,cloth,part,torso}=await baseOf(g);
  const cover=kind==='top'?1:kind==='bottom'?2:0;
  let dressed=cutBackground(await read(resolve(rawDir,file)),null);
  if(dressed.w!==W||dressed.h!==H){report[file]={error:'size'};continue;}
  const head={x:Math.round(box.x0+box.w*.32),y:box.y0+6,w:Math.round(box.w*.36),h:Math.round(box.h*.085)};
  const [dx,dy,headErr]=bestShift(base,dressed,head);
  dressed=shifted(dressed,dx,dy);
  // white background walled in between flared legs: the border fill never reaches it
  if(kind==='bottom'){const cxm=(box.x0+box.x1)/2,st=[];const D=dressed.data;
    const white=(i,t)=>D[i*4+3]>=20&&D[i*4]>t&&D[i*4+1]>t&&D[i*4+2]>t;
    for(let y=Math.round(box.y0+box.h*.5);y<box.y0+box.h*.8;y++)for(let x=Math.round(cxm-box.w*.06);x<cxm+box.w*.06;x++)if(white(y*W+x,250))st.push(y*W+x);
    const lim=box.y0+box.h*.84;
    while(st.length){const i=st.pop();if(i<0||i>=W*H||!white(i,244))continue;const x=i%W;if(Math.floor(i/W)>lim&&Math.abs(x-cxm)>box.w*.05)continue;D[i*4+3]=0;st.push(i-1,i+1,i-W,i+W);}}
  // some edits draw the person thinner than the base body: stretch each row outward until
  // the dressed outline reaches the base outline, so no base skin or underwear shows past it
  const widened=widen(dressed,base,box,kind,part,skin);
  let gTones=[],bTones=null;const labs=new Array(W*H),changed=new Uint8Array(W*H),ambiguous=new Uint8Array(W*H),score0={};
  const yNeck=box.y0+box.h*.12;
  // skin-coloured garments (sand, beige): judge skin by the base difference, not by colour
  let skinThr=9;
  const cx0=(box.x0+box.x1)/2;
  if(cover||kind==='open'){const pts=[];for(let i=0;i<W*H;i+=7)if(part[i]===(cover||1)&&(cover||Math.abs(i%W-cx0)>box.w*.12)&&dressed.data[i*4+3]>200)pts.push(lab(dressed.data[i*4],dressed.data[i*4+1],dressed.data[i*4+2]));
    if(pts.length){const med=[0,1,2].map(k=>pts.map(p=>p[k]).sort((a,b)=>a-b)[pts.length>>1]);if(near(med,skin)<14)skinThr=4;score0.skinlike=skinThr===4;}}
  for(let y=Math.round(yNeck);y<H;y++)for(let x=0;x<W;x++){
    const i=y*W+x,p=i*4;if(dressed.data[p+3]<40)continue;
    const d=lab(dressed.data[p],dressed.data[p+1],dressed.data[p+2]);labs[i]=d;
    const ds=near(d,skin),dc=near(d,cloth);
    if(cover&&part[i]===cover){changed[i]=1;continue;}
    if(cover&&part[i]&&ds>=skinThr){ambiguous[i]=1;continue;}
    if(base.data[p+3]>=40&&dist(d,lab(base.data[p],base.data[p+1],base.data[p+2]))<9)continue;
    // skin, and the base's grey clothing where the base has it, are never part of a garment
    // feet never move and shoes cover them: there only the base difference counts
    if(ds<(kind==='bottom'&&y>box.y0+box.h*.86?3:skinThr))continue;
    if(part[i]){
      if(kind==='bottom'&&dc<7)continue;
      if(kind==='open'&&dc<8)continue;
      if(kind==='top'&&dc<5)continue;
    }
    changed[i]=1;
  }
  // Where the base has clothing the garment may or may not cover (the waist band between
  // tank and shorts, the shorts under a top, the tank above bottoms): grow from the sure
  // zone through the garment's own colours; sharp differences from the base count as well.
  if(cover){
    const pts=[];for(let i=0;i<W*H;i+=5)if(part[i]===cover&&labs[i])pts.push(labs[i]);
    let tones=clusters(pts,4);
    {const count=tones.map(()=>0);for(const p of pts){let bj=0,bd=1e9;tones.forEach((q,j)=>{const d=dist(p,q);if(d<bd){bd=d;bj=j;}});count[bj]++;}tones=tones.filter((q,j)=>count[j]>pts.length*.08);}
    gTones=tones;
    // column by column away from the sure zone; a column stops at its first row that is not
    // garment colour (the hem shadow of a top, the waistband edge of bottoms), gaps of 2 allowed
    const grown=new Uint8Array(W*H),dir=cover===1?1:-1;
    for(let x=box.x0;x<=box.x1;x++){
      // walk away from the sure zone; any garment pixel on the way (sure zone, side seams) starts a run
      let inG=false,miss=0;
      const y0=Math.round(box.y0+box.h*(dir>0?.3:.6)),y1=box.y0+box.h*(dir>0?.62:.12);
      for(let Y=y0;dir>0?Y<y1:Y>y1;Y+=dir){const i=Y*W+x;
        if(!ambiguous[i]){if(changed[i]){inG=true;miss=0;}else if(dressed.data[i*4+3]<40||!labs[i]||near(labs[i],skin)<skinThr)inG=false;continue;}
        if(!inG)continue;
        // nearer the garment's colours than the base pixel at the same spot: garment
        const q=i*4,bp=base.data[q+3]>=200?lab(base.data[q],base.data[q+1],base.data[q+2]):null;
        const g=labs[i]?near(labs[i],tones):Infinity,b0=bp?dist(labs[i],bp):Infinity;
        if(g<Math.min(b0,18)){grown[i]=1;changed[i]=1;miss=0;}else if(++miss>3)inG=false;}
    }
    // then row by row outward from the garment (a hem that flares over the hips is not
    // reached by any column walking down from the sure zone)
    for(let y=Math.round(box.y0+box.h*.12);y<box.y0+box.h*.62;y++){const row=y*W;
      for(const step of [-1,1]){let inG=false,miss=0;
        for(let x=Math.round((box.x0+box.x1)/2);x>=box.x0&&x<=box.x1;x+=step){const i=row+x;
          if(!ambiguous[i]||grown[i]||(cover===1&&part[i]===2)){if(changed[i]){inG=true;miss=0;}else if(dressed.data[i*4+3]<40||!labs[i]||near(labs[i],skin)<skinThr)inG=false;continue;}
          if(!inG)continue;
          const q=i*4,bp=base.data[q+3]>=200?lab(base.data[q],base.data[q+1],base.data[q+2]):null;
          const g=labs[i]?near(labs[i],tones):Infinity,b0=bp?dist(labs[i],bp):Infinity;
          if(g<Math.min(b0,18)){grown[i]=1;changed[i]=1;miss=0;}else if(++miss>3)inG=false;}
      }
    }
    for(let i=0;i<W*H;i++){if(!ambiguous[i]||grown[i])continue;const p=i*4;
      if(base.data[p+3]>=200&&dist(labs[i],lab(base.data[p],base.data[p+1],base.data[p+2]))>28&&near(labs[i],cloth)>14)changed[i]=1;}
  }
  // Drift checks: regions that should not change.
  const drift=(y0,y1,x0,x1)=>{let s=0,n=0;for(let y=Math.round(box.y0+box.h*y0);y<box.y0+box.h*y1;y+=2)for(let x=Math.round(box.x0+box.w*x0);x<box.x0+box.w*x1;x+=2){const i=y*W+x,p=i*4;if(base.data[p+3]<200)continue;n++;if(dressed.data[p+3]<40||dist(labs[i]||lab(dressed.data[p],dressed.data[p+1],dressed.data[p+2]),lab(base.data[p],base.data[p+1],base.data[p+2]))>18)s++;}return n?s/n:0;};
  const score={shift:[dx,dy],widen:widened,head:+headErr.toFixed(1),...score0};
  if(kind==='bottom'){score.hands=+((drift(.36,.5,0,.2)+drift(.36,.5,.8,1))/2).toFixed(3);score.arms=+((drift(.12,.34,0,.22)+drift(.12,.34,.78,1))/2).toFixed(3);}
  else{score.legs=+drift(.62,.9,.2,.8).toFixed(3);score.hands=+((drift(.42,.52,0,.18)+drift(.42,.52,.82,1))/2).toFixed(3);}
  let masks={};
  if(kind==='bottom'){
    const [item,shoe]=rest.split('-').map(Number);
    // bottoms colours from the thighs; anything below the ankles that is not bottoms is shoe
    const pts=[];for(let y=Math.round(box.y0+box.h*.55);y<box.y0+box.h*.8;y+=3)for(let x=box.x0;x<box.x1;x+=3){const i=y*W+x;if(changed[i])pts.push(labs[i]);}
    // drop thin clusters (off-white background between the legs, stray hands)
    let tones=clusters(pts,4);
    {const count=tones.map(()=>0);for(const p of pts){let bj=0,bd=1e9;tones.forEach((q,j)=>{const d=dist(p,q);if(d<bd){bd=d;bj=j;}});count[bj]++;}
     tones=tones.filter((q,j)=>count[j]>pts.length*.12&&!(q[0]>74&&Math.hypot(q[1],q[2])<6&&count[j]<pts.length*.3));}
    // a skirt or shorts ends above the thighs: what was sampled there is the edit's legs. The
    // garment's own colours come from where the base's shorts are (always covered); thigh
    // colours stay only when close to those (faded denim at the knees)
    {const p2=[];for(let i=0;i<W*H;i+=5)if(part[i]===2&&changed[i]&&labs[i])p2.push(labs[i]);
      if(p2.length>50){let own=clusters(p2,4);const cnt=own.map(()=>0);for(const p of p2){let bj=0,bd=1e9;own.forEach((q,j)=>{const d=dist(p,q);if(d<bd){bd=d;bj=j;}});cnt[bj]++;}
        own=own.filter((q,j)=>cnt[j]>p2.length*.12);
        tones=[...own,...tones.filter(t=>near(t,own)<20)];}}
    bTones=tones;
    // high-top collars reach above the ankle: from mid-shin down, only bottoms-coloured pixels hanging from the legs stay bottoms
    const band=Math.round(box.y0+box.h*.84);
    // shoes: lowest changed rows; find shoe top as the first row (from the bottom) where the changed area is mostly non-bottom colour
    const b=new Uint8Array(W*H),s=new Uint8Array(W*H);
    // below the ankles, bottoms colour counts only where it hangs down from the legs
    const hang=new Uint8Array(W*H),st=[];
    for(let i=0;i<W*H;i++){if(!changed[i])continue;const y=Math.floor(i/W);
      if(y<band){b[i]=1;continue;}
      if(near(labs[i],tones)<14)hang[i]=1;}
    // seeds: wide runs of bottoms colour on the row above the band (a hem, not the shin outline)
    {const y=band-1;let run=0;const isB=x=>{const i=y*W+x;return b[i]&&labs[i]&&near(labs[i],tones)<14;};
     for(let x=0;x<=W;x++){if(x<W&&isB(x)){run++;continue;}if(run>=8)for(let X=x-run;X<x;X++)st.push(band*W+X);run=0;}}
    while(st.length){const i=st.pop();if(!hang[i]||b[i])continue;b[i]=1;const x=i%W;for(const j of [x>0?i-1:-1,x<W-1?i+1:-1,i-W,i+W])if(j>=0&&j<W*H&&hang[j]&&!b[j])st.push(j);}
    // fold shadows of a gathered cuff (joggers, balloon legs): the same hue as the bottoms,
    // only darker or lighter; grown from the hem, within 120 rows below the band
    {const tl=tones.map(t=>t[0]),lo=Math.min(...tl)-32,hi=Math.min(85,Math.max(...tl)+20);
      const shade=d=>d[0]>=lo&&d[0]<=hi&&tones.some(t=>Math.hypot(d[1]-t[1],d[2]-t[2])<6);
      const st=[];for(let y=band;y<Math.min(H,band+120);y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(b[i])st.push(i);}
      while(st.length){const i=st.pop();const x=i%W,y=Math.floor(i/W);
        for(const j of [x>0?i-1:-1,x<W-1?i+1:-1,i+W]){if(j<0||j>=W*H||b[j]||!changed[j]||!labs[j])continue;
          if(Math.floor(j/W)>=band+120||!shade(labs[j]))continue;b[j]=1;st.push(j);}}}
    // folds and fades that miss the bottoms' tones but are walled in by the hem are hem too
    // (a shoe always touches the background below or beside it)
    {const seen=new Uint8Array(W*H);
      for(let s0=band*W;s0<W*H;s0++){if(!changed[s0]||b[s0]||seen[s0])continue;
        const comp=[],st=[s0];seen[s0]=1;let open=false;
        while(st.length){const i=st.pop();comp.push(i);const x=i%W;
          for(const j of [x>0?i-1:-1,x<W-1?i+1:-1,i-W,i+W]){if(j<0||j>=W*H){open=true;continue;}
            if(b[j])continue;if(!changed[j]||Math.floor(j/W)<band){open=true;continue;}
            if(!seen[j]){seen[j]=1;st.push(j);}}}
        if(!open&&comp.length<4000)for(const i of comp)b[i]=1;}}
    // shoes drawn in the bottoms' own colour (black canvas under charcoal trousers) pass every
    // colour test. Their white parts (laces, toe cap, sole) do not: per foot, the first row with
    // white shoe pixels is where the hem ends; below it, across the shoe's width, nothing is hem
    // (what is cut off here is neither hem nor a clean shoe: it goes to no layer)
    const cutOff=new Uint8Array(W*H);
    {const cxm=Math.round((box.x0+box.x1)/2);let trim=0;
      for(const side of [-1,1]){const rows=new Map();let lo=Infinity,hi=-Infinity,n=0;
        // the shoe is the last ~6.5 % of the figure above its sole
        let sole=-1;for(let y=H-1;y>=band&&sole<0;y--)for(let x=side<0?box.x0:cxm;side<0?x<cxm:x<=box.x1;x++)if(changed[y*W+x]){sole=y;break;}
        if(sole<0)continue;const top=Math.max(band,Math.round(sole-box.h*.09));
        for(let y=top;y<H;y++)for(let x=side<0?box.x0:cxm;side<0?x<cxm:x<=box.x1;x++){const i=y*W+x;if(!changed[i]||!labs[i])continue;const d=labs[i];
          const nt=near(d,tones),ch=Math.hypot(d[1],d[2]);if((d[0]>58&&ch<15&&nt>25)||(d[0]>75&&ch<6&&nt>10)){rows.set(y,(rows.get(y)||0)+1);if(x<lo)lo=x;if(x>hi)hi=x;n++;}}
        if(n<30)continue;let yCut=-1;for(let y=top;y<H;y++)if((rows.get(y)||0)>=4){yCut=y;break;}if(yCut<0)continue;
        if(paleShoe.has(rest.split('-')[1])){
          // a white or cream shoe: the hem may drape over it, lower at the sides; cut column by
          // column below the first visible white of the shoe
          for(let x=lo;x<=hi;x++){let yc=-1;for(let y=top;y<H;y++){const i=y*W+x;const d=labs[i];if(changed[i]&&d&&d[0]>58&&Math.hypot(d[1],d[2])<15&&near(d,tones)>10){yc=y;break;}}
            if(yc<0)continue;for(let y=yc+2;y<H;y++){const i=y*W+x;if(b[i]){b[i]=0;cutOff[i]=1;trim++;}}}
        }else for(let y=yCut+2;y<H;y++)for(let x=lo-4;x<=hi+4;x++){const i=y*W+x;if(b[i]){b[i]=0;cutOff[i]=1;trim++;}}}
      score.shoeTrim=trim;}
    for(let i=0;i<W*H;i++)if(changed[i]&&!b[i]&&!cutOff[i])s[i]=1;
    // how much of the feet area the hem covers: the cleanest shoe comes from the least covered edit
    let hem=0;for(let i=band*W;i<W*H;i++)if(b[i])hem++;score.hem=hem;
    masks={[item]:b,['shoe'+shoe]:s};
  }else if(kind==='open'){
    // garment colours from the sleeves (outside the torso); keep only those
    const pts=[];
    for(let y=Math.round(box.y0+box.h*.13);y<box.y0+box.h*.32;y+=2)for(let x=box.x0;x<box.x1;x+=2){const fx=(x-box.x0)/box.w;if(fx>.24&&fx<.76)continue;const i=y*W+x;if(changed[i])pts.push(labs[i]);}
    const tones=clusters(pts,4);score.sleeve=pts.length;gTones=tones;
    const chroma=p=>Math.hypot(p[1],p[2]);
    const colourful=tones.length&&tones.map(chroma).sort((a,b)=>a-b)[tones.length>>1]>9;
    const greyL=cloth.map(c=>c[0]);
    const m=new Uint8Array(W*H);
    for(let i=0;i<W*H;i++){
      if(!changed[i])continue;const d=labs[i];
      if(near(d,tones)>=22)continue;
      // shaded base tank: neutral grey, lighter or darker than the clean tank
      if(colourful&&chroma(d)<7&&Math.min(...greyL.map(L=>Math.abs(L-d[0])))<26)continue;
      if(!colourful&&chroma(d)<7&&Math.min(...greyL.map(L=>Math.abs(L-d[0])))<18&&near(d,tones)>12)continue;
      m[i]=1;
    }
    masks={[rest+'o']:m};
  }else{
    const m=new Uint8Array(W*H);for(let i=0;i<W*H;i++)m[i]=changed[i];
    masks={[kind==='open'?rest+'o':rest]:m};
  }
  const names=Object.keys(masks);
  for(const name of names){
    let m=masks[name];
    m=morph(morph(m,W,H,2,'dilate'),W,H,2,'erode');
    for(const other of names)if(other!==name)for(let i=0;i<W*H;i++)if(masks[other][i]&&!masks[name][i])m[i]=0;
    // thin slivers along the arms: opening
    m=morph(morph(m,W,H,1,'erode'),W,H,1,'dilate');
    const allowed=new Uint8Array(W*H);for(let i=0;i<W*H;i++)allowed[i]=names.every(o=>o===name||!masks[o][i])?1:0;
    m=clean(m,W,H,dressed.data,allowed);
    // edge band: drop leftover base-clothing grey and skin the closing pulled in
    const inner=morph(m,W,H,3,'erode');
    for(let i=0;i<W*H;i++){
      if(!m[i]||inner[i]||changed[i])continue;
      const p=i*4,d=labs[i]||lab(dressed.data[p],dressed.data[p+1],dressed.data[p+2]);
      if((part[i]&&part[i]!==cover&&near(d,cloth)<10)||near(d,skin)<10)m[i]=0;
    }
    // tops, right below the hem (the bottom 30 px of each column, never inside the garment,
    // where stripes have grey edges): the base shorts showing under a curved hem (the crotch
    // below a shirt tail) are not garment, unless the garment itself is that grey; nor the
    // shadow the hem casts on them (dark, neutral or warm grey, far from every garment tone;
    // a black or charcoal garment has such tones itself and keeps them)
    if(cover===1&&gTones.length){
      // first: thin slivers (gap edges between the base's legs) below the waist, at most 3 px across
      for(let pass=0;pass<3;pass++)for(let y=Math.round(box.y0+box.h*.4);y<box.y0+box.h*.62;y++){const row=y*W;
        for(let x=box.x0;x<=box.x1;x++){if(!m[row+x])continue;let e=x;while(e<=box.x1&&m[row+e])e++;
          if(e-x<=3){let solidAbove=0;for(let k=x;k<e;k++)if(m[row-W+k]&&m[row-2*W+k]&&m[row-W+k-4]&&m[row-W+k+4])solidAbove++;
            if(!solidAbove)for(let k=x;k<e;k++)m[row+k]=0;}x=e;}}
      const low=new Int32Array(W).fill(-1);for(let x=box.x0;x<=box.x1;x++)for(let y=Math.round(box.y0+box.h*.62);y>box.y0+box.h*.4;y--)if(m[y*W+x]){low[x]=y;break;}
      for(let y=Math.round(box.y0+box.h*.4);y<box.y0+box.h*.62;y++)for(let x=box.x0;x<=box.x1;x++){const i=y*W+x;
        if(!m[i]||y<low[x]-30)continue;const p=i*4,d=labs[i]||lab(dressed.data[p],dressed.data[p+1],dressed.data[p+2]);
        const dc=near(d,cloth),dg=near(d,gTones);
        if((part[i]>=2&&dc<8&&dc<dg-4)||(d[0]<55&&Math.hypot(d[1],d[2])<12&&d[2]>-3&&dg>15))m[i]=0;
      }
    }
    // skin slivers along sleeve edges (arms that moved a little)
    if(skinThr>4&&!name.startsWith('shoe'))for(let i=0;i<W*H;i++){
      if(!m[i]||part[i])continue;
      const p=i*4,d=labs[i]||lab(dressed.data[p],dressed.data[p+1],dressed.data[p+2]);
      const sk=near(d,skin);if(sk<14&&sk<near(d,gTones)-3)m[i]=0;
    }
    masks[name]=m;
  }
  for(const name of names){
    const m=masks[name],out=Buffer.alloc(W*H*4);let count=0;
    for(let i=0;i<W*H;i++)if(m[i]){dressed.data.copy(out,i*4,i*4,i*4+4);count++;}
    // white rim: background anti-aliasing (above 240) on the outline, two pixels deep
    for(let pass=0;pass<2;pass++){const drop=[];
      for(let i=W;i<W*H-W;i++){const p=i*4;if(!out[p+3]||Math.min(out[p],out[p+1],out[p+2])<=240)continue;
        if(!out[p-4+3]||!out[p+4+3]||!out[p-W*4+3]||!out[p+W*4+3])drop.push(p);}
      for(const p of drop)out[p+3]=0;count-=drop.length;}
    // light fringe: the white background's anti-aliasing, smeared wider where the edit was
    // stretched; an outline pixel much lighter than the fabric 3 px inside it goes
    // (only from the outside: holes inside the garment, such as the gap of faded denim, stay)
    if(!name.startsWith('shoe')){const lum=p=>out[p]*.3+out[p+1]*.59+out[p+2]*.11;
      const ext=new Uint8Array(W*H),st=[];for(let x=0;x<W;x++)st.push(x,(H-1)*W+x);for(let y=0;y<H;y++)st.push(y*W,y*W+W-1);
      while(st.length){const i=st.pop();if(ext[i]||out[i*4+3])continue;ext[i]=1;const x=i%W;if(x>0)st.push(i-1);if(x<W-1)st.push(i+1);if(i>=W)st.push(i-W);if(i<W*H-W)st.push(i+W);}
      // two pixels deep at most: a light garment's own highlight along its edge must survive
      for(let pass=0;pass<6;pass++){const drop=[];
        for(let i=W*4;i<W*H-W*4;i++){const p=i*4;if(!out[p+3])continue;const mn=Math.min(out[p],out[p+1],out[p+2]);
          // open outer layers also lose the base's grey tank caught along their front edges
          const grey=Math.max(out[p],out[p+1],out[p+2])-mn<22;
          if(mn<170&&!(kind==='open'&&mn>=90&&grey))continue;if(mn>=170&&pass>=2)continue;
          for(const o of [-1,1,-W,W])if(ext[i+o]){const k=mn<170?6:3,q=(i-k*o)*4;if(out[q+3]&&lum(p)>lum(q)+(mn<170?28:18))drop.push(i);break;}}
        if(!drop.length)break;for(const i of drop){out[i*4+3]=0;ext[i]=1;}count-=drop.length;}}
    // pinholes: small transparent pockets walled in by the garment (stray pixels the colour
    // tests missed) are filled from their neighbours, onion-peel style
    if(!name.startsWith('shoe')){const ext=new Uint8Array(W*H),st=[];
      for(let x=0;x<W;x++)st.push(x,(H-1)*W+x);for(let y=0;y<H;y++)st.push(y*W,y*W+W-1);
      while(st.length){const i=st.pop();if(ext[i]||out[i*4+3]>=128)continue;ext[i]=1;const x=i%W;if(x>0)st.push(i-1);if(x<W-1)st.push(i+1);if(i>=W)st.push(i-W);if(i<W*H-W)st.push(i+W);}
      const seen=new Uint8Array(W*H);let filled=0;
      for(let s0=0;s0<W*H;s0++){if(ext[s0]||seen[s0]||out[s0*4+3]>=128)continue;
        const comp=[],q=[s0];seen[s0]=1;
        while(q.length){const i=q.pop();comp.push(i);const x=i%W;for(const j of [x>0?i-1:-1,x<W-1?i+1:-1,i-W,i+W])if(j>=0&&j<W*H&&!seen[j]&&out[j*4+3]<128){seen[j]=1;q.push(j);}}
        // bottoms in a skin-like colour (khaki, cream): a patch the skin test took out of the
        // middle of a leg is put back from the edit, where the edit shows the garment's colour
        // there (a ripped knee shows skin in the edit and stays open)
        if(comp.length>80&&kind==='bottom'&&bTones&&bTones.length&&comp.length<=1500){let k=0;
          for(const i of comp){const p=i*4;if(dressed.data[p+3]<200)continue;const c=lab(dressed.data[p],dressed.data[p+1],dressed.data[p+2]);if(near(c,bTones)<14||(near(c,skin)>10&&c[0]<94))k++;}
          if(k>=comp.length*.7){for(const i of comp){dressed.data.copy(out,i*4,i*4,i*4+3);out[i*4+3]=255;}filled+=comp.length;continue;}}
        if(comp.length>80)continue;
        let left=comp;for(let pass=0;pass<12&&left.length;pass++){const next=[],done=[];
          for(const i of left){let r=0,g=0,b=0,n=0;for(const j of [i-1,i+1,i-W,i+W,i-W-1,i-W+1,i+W-1,i+W+1])if(out[j*4+3]>=128){r+=out[j*4];g+=out[j*4+1];b+=out[j*4+2];n++;}
            if(n>=2)done.push([i,r/n,g/n,b/n]);else next.push(i);}
          for(const [i,r,g,b] of done){out[i*4]=r;out[i*4+1]=g;out[i*4+2]=b;out[i*4+3]=255;filled++;}left=next;}}
      count+=filled;score.pinholes=filled;}
    score[name]=count;
    const armCut=[];
    if(kind==='top'||kind==='open'){
      const solid=q=>{if(!out[q+3])return false;if(!gTones.length)return true;return near(lab(out[q],out[q+1],out[q+2]),gTones)<16;};
      // shoulders: where this edit drew the shoulder line lower than the base body, carry the
      // fabric up from the nearest garment pixel below, so the base never peeks over the seam
      let lifted=0;const cx=(box.x0+box.x1)/2;
      for(let x=box.x0;x<=box.x1;x++){if(Math.abs(x-cx)<box.w*.14)continue;
        for(let y=Math.round(box.y0+box.h*.2);y>box.y0+box.h*.11;y--){const i=y*W+x,p=i*4;
          if(out[p+3]||base.data[p+3]<200)continue;
          const d=dressed.data[p+3]<40?null:lab(dressed.data[p],dressed.data[p+1],dressed.data[p+2]);
          if(d&&near(d,skin)>=12&&!(part[i]&&near(d,cloth)<10))continue;
          // source a few rows inside the fabric, not the light anti-aliased edge
          // mirror the fabric below the edge, skipping the light anti-aliased rim
          let src=-1;for(let k=1;k<=12;k++){const q=(i+k*W)*4;if(out[q+3]){for(let j=k+2;j<=k+16;j++){const r=(i+j*W)*4;if(solid(r)){src=r;for(let e=k;e<j;e++){const t=(i+e*W)*4;if(!solid(t))out.copy(out,t,r,r+4);}break;}}break;}}
          if(src<0)continue;
          // only the outer top edge: the base pixel above must not belong to the neck or head
          out.copy(out,p,src,src+4);lifted++;}
      }
      // sleeves: where the outer sleeve edge stops short of the base arm's outline (by up
      // to 12 px), carry the edge fabric out over it
      for(let y=Math.round(box.y0+box.h*.11);y<box.y0+box.h*.34;y++){const row=y*W;
        for(const side of [-1,1]){
          let L=-1,BL=-1;
          if(side<0){for(let x=box.x0;x<=box.x1;x++)if(out[(row+x)*4+3]){L=x;break;}for(let x=box.x0;x<=box.x1;x++)if(base.data[(row+x)*4+3]>=200){BL=x;break;}}
          else{for(let x=box.x1;x>=box.x0;x--)if(out[(row+x)*4+3]){L=x;break;}for(let x=box.x1;x>=box.x0;x--)if(base.data[(row+x)*4+3]>=200){BL=x;break;}}
          if(L<0||BL<0)continue;const gap=(L-BL)*-side;
          if(gap<=0||gap>12)continue;
          // mirror the sleeve fabric inside the edge outward (keeps its texture, no streaks)
          let in0=-1;for(let k=2;k<=10;k++)if(solid((row+L-k*side)*4)){in0=L-k*side;break;}
          if(in0<0)continue;
          for(let x=L+side,k=0;side<0?x>=BL:x<=BL;x+=side,k++){const p=(row+x)*4;
            const d=dressed.data[p+3]<40?null:lab(dressed.data[p],dressed.data[p+1],dressed.data[p+2]);
            if(d&&near(d,skin)>=12)break;
            let q=(row+in0-k*side)*4;if(!solid(q))q=(row+in0)*4;out.copy(out,p,q,q+4);lifted++;}
          // the edge pixels themselves were the light rim: replace them too
          for(let x=L;x!==in0;x-=side){const p=(row+x)*4;if(!solid(p)){out.copy(out,p,(row+in0)*4,(row+in0)*4+4);}}
        }
      }
      score.lift=lifted;
      // arm skin carried below a sleeve (the edit's arm a little off the base's), over the
      // base's own arm: the base arm shows there anyway (before the sleeve outline, which
      // would take that skin for the sleeve's edge)
      if(kind==='top'&&gTones.length){const cxs=(box.x0+box.x1)/2;let armSkin=0;
        for(let y=Math.round(box.y0+box.h*.12);y<box.y0+box.h*.62;y++)for(let x=box.x0;x<=box.x1;x++){const i=y*W+x,p=i*4;
          if(Math.abs(x-cxs)<box.w*.2||out[p+3]<128||base.data[p+3]<200)continue;const d=lab(out[p],out[p+1],out[p+2]);
          const sk=near(d,skin);if(sk<10&&near(d,gTones)>sk+8){out[p+3]=0;armSkin++;}}
        score.armSkin=armSkin;}
      // sleeve outline: stretched edits leave a ragged outer edge; set each row's edge to the
      // median of its neighbours (trim spikes, fill notches from the fabric inside), and erase
      // the base arm that reaches past the sleeve
      let smoothed=0;
      for(const side of [-1,1]){
        const y0=Math.round(box.y0+box.h*.12),y1=Math.round(box.y0+box.h*.36);
        const E=new Int32Array(H).fill(-1),B=new Int32Array(H).fill(-1);
        const outer=(buf,row)=>{if(side<0){for(let x=box.x0;x<=box.x1;x++)if(buf[(row+x)*4+3]>=128)return x;}else for(let x=box.x1;x>=box.x0;x--)if(buf[(row+x)*4+3]>=128)return x;return -1;};
        for(let y=y0;y<y1;y++){const row=y*W,L=outer(out,row),BL=outer(base.data,row);
          if(L<0||BL<0)continue;const gap=(L-BL)*-side;if(gap<-20||gap>16)continue;E[y]=L;B[y]=BL;}
        for(let y=y0;y<y1;y++){if(E[y]<0)continue;const row=y*W;
          const v=[];for(let k=-4;k<=4;k++)if(E[y+k]>=0)v.push(E[y+k]);if(v.length<5)continue;
          v.sort((a,b)=>a-b);const m=v[v.length>>1],L=E[y];let e=L;
          if((L-m)*side>0){for(let x=m+side;x!==L+side;x+=side){const p=(row+x)*4;if(out[p+3]){out[p+3]=0;smoothed++;}}e=m;}
          else if((m-L)*side>0){let in0=-1;for(let k=2;k<=12;k++)if(solid((row+L-k*side)*4)){in0=L-k*side;break;}
            if(in0>=0){for(let x=L+side,k=0;x!==m+side;x+=side,k++){const p=(row+x)*4;let q=(row+in0-k*side)*4;if(!solid(q))q=(row+in0)*4;out.copy(out,p,q,q+4);out[p+3]=255;smoothed++;}e=m;}}
          for(let x=e+side,k=0;k<16&&(x-B[y])*side<=0;x+=side,k++)if(base.data[(row+x)*4+3]&&!out[(row+x)*4+3])armCut.push(row+x);
        }
      }
      score.smooth=smoothed;
      // open fronts: their inner edges (the opening) should run smoothly; notches where the
      // fabric looked like skin are filled from the fabric beside them
      if(kind==='open'){const cxo=Math.round((box.x0+box.x1)/2);let notch=0;
        const y0=Math.round(box.y0+box.h*.12),y1=Math.round(box.y0+box.h*.6);
        for(const side of [-1,1]){const E=new Int32Array(H).fill(-1);
          for(let y=y0;y<y1;y++){const row=y*W;if(out[(row+cxo)*4+3])continue;for(let x=cxo,k=0;k<box.w*.25;x+=side,k++)if(out[(row+x)*4+3]>=128){E[y]=x;break;}}
          for(let y=y0;y<y1;y++){if(E[y]<0)continue;const v=[];for(let k=-24;k<=24;k++)if(E[y+k]>=0)v.push(E[y+k]);if(v.length<25)continue;
            v.sort((p,q)=>p-q);const m=v[v.length>>1],L=E[y];if((L-m)*side<=2)continue;
            const row=y*W;let in0=-1;for(let k=2;k<=12;k++)if(solid((row+L+k*side)*4)){in0=L+k*side;break;}if(in0<0)continue;
            for(let x=L-side,k=0;(x-m)*side>=0;x-=side,k++){const p=(row+x)*4;let q=(row+in0+k*side)*4;if(!solid(q))q=(row+in0)*4;out.copy(out,p,q,q+4);out[p+3]=255;notch++;}}
          // holes just inside the opening edge, with fabric on both sides along the row
          for(let y=y0;y<y1;y++){if(E[y]<0)continue;const v=[];for(let k=-24;k<=24;k++)if(E[y+k]>=0)v.push(E[y+k]);if(v.length<25)continue;
            v.sort((p,q)=>p-q);const m=v[v.length>>1],row=y*W;
            for(let x=m+side*2,k=0;k<40;x+=side,k++){if(out[(row+x)*4+3]>=128)continue;
              let g=0;while(g<30&&out[(row+x+g*side)*4+3]<128)g++;if(g>=30)break;
              const far=x+g*side;let src=far;for(let t=2;t<=8;t++)if(solid((row+far+t*side)*4)){src=far+t*side;break;}
              for(let t=0;t<g;t++){const p=(row+x+t*side)*4,q=(row+src+t*side)*4;const qq=out[q+3]?q:(row+src)*4;out.copy(out,p,qq,qq+4);out[p+3]=255;notch++;}
              x=far;}}}
        score.notch=notch;}
      // open outers: islands (stray tank or skin bits cut loose along the opening) go
      if(kind==='open'){const seen=new Uint8Array(W*H);let isl=0;
        for(let i0=0;i0<W*H;i0++){if(seen[i0]||out[i0*4+3]<128)continue;const comp=[i0];seen[i0]=1;
          for(let k=0;k<comp.length;k++){const i=comp[k];for(const o of [-1,1,-W,W]){const j=i+o;if(j>=0&&j<W*H&&!seen[j]&&out[j*4+3]>=128){seen[j]=1;comp.push(j);}}}
          if(comp.length<=120)for(const i of comp){out[i*4+3]=0;isl++;}}
        score.islands=isl;}
      // neckline: where this edit shows bare skin over the base's tank (a neckline wider or
      // deeper than the tank straps), that skin belongs to this layer, or the strap shows
      if(kind==='top'){let neck=0;
        const cx=(box.x0+box.x1)/2;
        for(let y=Math.round(box.y0+box.h*.1);y<box.y0+box.h*.3;y++)for(let x=box.x0;x<=box.x1;x++){const i=y*W+x,p=i*4;
          if(Math.abs(x-cx)>box.w*.2||out[p+3]||dressed.data[p+3]<200||base.data[p+3]<200)continue;
          const bd=lab(base.data[p],base.data[p+1],base.data[p+2]);if(near(bd,skin)<14)continue;
          const dd=lab(dressed.data[p],dressed.data[p+1],dressed.data[p+2]);if(near(dd,skin)>=10||dist(dd,bd)<12)continue;
          dressed.data.copy(out,p,p,p+4);neck++;}
        score.neck=neck;}
      // shoulders and sleeves: the base's own soft outline can stick out a pixel or two past
      // the garment edge (light specks along the seam); erase base outline pixels (within 3 px
      // of its background) that lie within 3 px of the garment, away from the neck
      {const cx=(box.x0+box.x1)/2;let specks=0;
        for(let y=Math.round(box.y0+box.h*.08);y<box.y0+box.h*.36;y++)for(let x=box.x0;x<=box.x1;x++){const i=y*W+x;
          if(Math.abs(x-cx)<box.w*.11||out[i*4+3]>=128||!base.data[i*4+3])continue;
          let edge=false,nearG=false;
          for(let dy=-3;dy<=3&&!(edge&&nearG);dy++)for(let dx=-3;dx<=3;dx++){const j=i+dy*W+dx;if(base.data[j*4+3]<20)edge=true;if(out[j*4+3]>=128)nearG=true;}
          if(edge&&nearG){armCut.push(i);specks++;}}
        score.specks=specks;}
      // below the waist, on the final layer: thin slivers (the gap edges between the base's
      // legs, up to 3 px across) go, then the grey shorts or hem shadow right under the hem
      // (the same test as before, now that the slivers no longer hide where the hem ends)
      if(kind==='top'&&cover===1&&gTones.length){let sl=0;const A=i=>out[i*4+3]>=128;
        const ya=Math.round(box.y0+box.h*.4),yb=Math.round(box.y0+box.h*.62);
        for(let pass=0;pass<4;pass++)for(let y=ya;y<yb;y++){const row=y*W;
          for(let x=box.x0;x<=box.x1;x++){if(!A(row+x))continue;let e=x;while(e<=box.x1&&A(row+e))e++;
            if(e-x<=3){let held=false;for(let k=x;k<e&&!held;k++)if(A(row-W+k)&&A(row-W+k-4)&&A(row-W+k+4))held=true;
              if(!held)for(let k=x;k<e;k++){out[(row+k)*4+3]=0;sl++;}}x=e;}}
        const low=new Int32Array(W).fill(-1);for(let x=box.x0;x<=box.x1;x++)for(let y=yb;y>ya;y--)if(A(y*W+x)){low[x]=y;break;}
        for(let y=ya;y<yb;y++)for(let x=box.x0;x<=box.x1;x++){const i=y*W+x;
          if(!A(i)||y<low[x]-30)continue;const p=i*4,d=lab(out[p],out[p+1],out[p+2]);
          const dc=near(d,cloth),dg=near(d,gTones);
          if((part[i]>=2&&dc<8&&dc<dg-4)||(d[0]<55&&Math.hypot(d[1],d[2])<12&&d[2]>-3&&dg>15)){out[p+3]=0;sl++;}}
        {const seen=new Uint8Array(W*H);for(let y=Math.round(box.y0+box.h*.12);y<yb;y++)for(let x=box.x0;x<=box.x1;x++){const i0=y*W+x;if(seen[i0]||!A(i0))continue;
          const comp=[i0];seen[i0]=1;for(let k=0;k<comp.length;k++){const i=comp[k];for(const o of [-1,1,-W,W,-W-1,-W+1,W-1,W+1]){const j=i+o;if(!seen[j]&&A(j)){seen[j]=1;comp.push(j);}}}
          if(comp.length<=60)for(const i of comp){out[i*4+3]=0;sl++;}}}
        score.slivers=sl;}
    }
    if(kind==='bottom'&&!name.startsWith('shoe')){const d={g,out,W,H,legs:Math.round(box.y0+box.h*.5),ankle:Math.round(box.y0+box.h*.86),cx:Math.round((box.x0+box.x1)/2),bw:box.w,skin,tones:bTones,score};legCleanup(d);crumbs(d);}
    if(!name.startsWith('shoe')){
      // cut mask: on a fuller base, the grey tank or shorts can reach past this garment's
      // side edge. The app erases everything drawn so far there, just before it draws this
      // garment, so the figure's outline follows the garment instead of showing underwear.
      const near40=edgeBand(base);const want=v=>v===cover||v===3;
      const cut=Buffer.alloc(W*H*4);let cuts=0;
      const set=i=>{if(!cut[i*4+3]){cut[i*4+3]=255;cuts++;}};
      for(const i of armCut)set(i);
      const cxr=Math.round((box.x0+box.x1)/2);
      // the top's run on each row: the stretch of garment through the centre line (gaps of 4 allowed)
      const RL=new Int32Array(H).fill(-1),RR=new Int32Array(H).fill(-1);
      if(kind==='top')for(let y=box.y0;y<box.y0+box.h*.62;y++){const row=y*W;let c=-1;
        for(let k=0;k<=6;k++){if(out[(row+cxr+k)*4+3]>=128){c=cxr+k;break;}if(out[(row+cxr-k)*4+3]>=128){c=cxr-k;break;}}
        if(c<0)continue;let l=c,r=c,gap=0;
        for(let x=c-1;x>=box.x0;x--){if(out[(row+x)*4+3]>=128){l=x;gap=0;}else if(++gap>4)break;}
        gap=0;for(let x=c+1;x<=box.x1;x++){if(out[(row+x)*4+3]>=128){r=x;gap=0;}else if(++gap>4)break;}
        RL[y]=l;RR[y]=r;}
      if(kind!=='open')for(let y=box.y0;y<box.y0+box.h*.62;y++){const row=y*W;
        let any=false;for(let x=box.x0;x<=box.x1;x++)if(out[(row+x)*4+3]>=128){any=true;break;}
        if(!any)continue;
        // a top hangs over whatever is below it: in each row where it covers the centre line,
        // the underwear and (in the app) the bottoms' waistband past its sides go
        if(RL[y]>=0){
          const l=RL[y],r=RR[y],waist=y>=box.y0+box.h*.36;
          // at a curved or split hem the run narrows: beside it the bottoms do show
          let ref=0;for(let k=8;k<=24;k++)if(RL[y-k]>=0)ref=Math.max(ref,RR[y-k]-RL[y-k]);
          const full=!waist||r-l>=ref*.92;
          for(let x=Math.max(0,l-40);x<=Math.min(W-1,r+40);x++){if(x>=l&&x<=r)continue;const i=row+x;
            if(out[i*4+3]>=128)continue;
            if(full&&((torso[i]&&part[i])||(waist&&base.data[i*4+3]<128)))set(i);}
          continue;
        }
        // (the bottoms' own rows are handled below)
        // rows the top does not cover in the middle: only above the waist, near the outline
        if(kind==='top'&&y>=box.y0+box.h*.36)continue;
        for(let x=box.x0;x<=box.x1;x++){const i=row+x;
          if(!want(part[i])||!torso[i]||!near40[i]||out[i*4+3]>=128)continue;
          set(i);}
      }
      // bottoms: between the two legs the base's inner thighs can show (a fuller base, legs
      // drawn apart); the gap between the leg tubes is see-through
      if(kind==='bottom'){const cxm=Math.round((box.x0+box.x1)/2);
        for(let y=Math.round(box.y0+box.h*.5);y<box.y0+box.h*.84;y++){const row=y*W;
          if(out[(row+cxm)*4+3]>=128)continue;
          let l=cxm,r=cxm;while(l>box.x0&&out[(row+l)*4+3]<128)l--;while(r<box.x1&&out[(row+r)*4+3]<128)r++;
          if(l<=box.x0||r>=box.x1||r-l>box.w*.12)continue;
          for(let x=l+1;x<r;x++)if(base.data[(row+x)*4+3])set(row+x);}
        // and outside: where the legs are drawn slimmer than the base's thighs, the thigh skin
        // past the outer edge goes (a run that does not end within 30 px is a hand: skipped)
        for(let y=Math.round(box.y0+box.h*.45);y<box.y0+box.h*.84;y++){const row=y*W;
          for(const side of [-1,1]){let e=-1;
            if(side<0){for(let x=box.x0;x<=box.x1;x++)if(out[(row+x)*4+3]>=128){e=x;break;}}else for(let x=box.x1;x>=box.x0;x--)if(out[(row+x)*4+3]>=128){e=x;break;}
            if(e<0)continue;const run=[];let closed=false;
            for(let x=e+side,k=0;k<30;x+=side,k++){if(base.data[(row+x)*4+3]<128){closed=true;break;}run.push(row+x);}
            if(closed)for(const i of run)set(i);}}}
      // grow 2 px so the base's soft anti-aliased outline goes with it (never into the arms)
      for(let pass=0;pass<2;pass++){const add=[];
        for(let i=W;i<W*H-W;i++){if(cut[i*4+3]||out[i*4+3]>=128||!base.data[i*4+3])continue;
          if(!torso[i]&&!part[i]&&base.data[i*4+3]>=200&&near(lab(base.data[i*4],base.data[i*4+1],base.data[i*4+2]),skin)<14)continue;
          if(cut[(i-1)*4+3]||cut[(i+1)*4+3]||cut[(i-W)*4+3]||cut[(i+W)*4+3])add.push(i);}
        for(const i of add)set(i);}
      score.cut=cuts;
      const cutFile=resolve(outRoot,g,name+'c.png');
      if(cuts>40){await mkdir(resolve(outRoot,g),{recursive:true});}
      if(cuts>40)await sharp(cut,{raw:{width:W,height:H,channels:4}}).png().toFile(cutFile);
      else if(existsSync(cutFile))await unlink(cutFile);
    }
    if(name.startsWith('shoe')){
      const id=name.slice(4);
      // prefer the candidate with the least drift and a plausible size
      // the least covered shoe wins, then the most complete
      const quality=Math.round(score.hem/2000)-count/1e5+score.hands+score.arms;
      (shoeCandidates[g+id]??=[]).push({quality,out,g,id,file});
      continue;
    }
    if(kind==='bottom'){
      // bottoms always cover the base shorts: where this edit drew the hips narrower (skin or
      // nothing inside the shorts area), widen the fabric from the nearest garment pixel in the row
      let filled=0;const cx=Math.round((box.x0+box.x1)/2);
      if(skinThr>4)
      for(let y=0;y<H;y++){const row=y*W;
        for(let x=box.x0;x<=box.x1;x++){const i=row+x;if(part[i]!==2)continue;
          const p=i*4,skinny=out[p+3]===0||near(lab(out[p],out[p+1],out[p+2]),skin)<10;if(!skinny)continue;
          const step=x<cx?1:-1;
          // only holes inside the garment; where the edit is simply narrower than the hips, the
          // cut mask lets the outline follow the garment (filling makes a step at the waist)
          {let enclosed=false;for(let X=x-step,k=0;k<40&&X>box.x0&&X<box.x1;X-=step,k++){const q=(row+X)*4;if(out[q+3]&&near(lab(out[q],out[q+1],out[q+2]),skin)>=10){enclosed=true;break;}}if(!enclosed)continue;}
          // mirror the fabric from a few pixels inside the edge (the edge itself is a light rim;
          // copying one pixel across makes streaks)
          const ok=q=>out[q+3]===255&&near(lab(out[q],out[q+1],out[q+2]),skin)>=10;
          for(let X=x+step,k=0;X!==cx&&k<40;X+=step,k++){const q=(row+X)*4;if(out[q+3]&&part[row+X]===2&&near(lab(out[q],out[q+1],out[q+2]),skin)>=10){
            const d=Math.abs(X-x);let src=(row+X+step*(3+d))*4;if(!ok(src))src=(row+X+step*3)*4;if(!ok(src))src=q;
            out.copy(out,p,src,src+4);out[p+3]=255;filled++;break;}}
        }}
      score.hipFill=filled;
      deferred.push({g,name,out,shoe:rest.split('-')[1],ankle:Math.round(box.y0+box.h*.86),band:Math.round(box.y0+box.h*.84),cx:Math.round((box.x0+box.x1)/2),bw:box.w,legs:Math.round(box.y0+box.h*.5),skin,tones:bTones,W,H,score});continue;}
    const dir=resolve(outRoot,g);await mkdir(dir,{recursive:true});
    await sharp(out,{raw:{width:W,height:H,channels:4}}).png().toFile(resolve(dir,name+'.png'));
  }
  score.ok=Math.abs(dx)<6&&Math.abs(dy)<6&&(kind==='bottom'?score.arms<.08&&score.hands<.15:score.legs<.06)&&names.every(n=>score[n]>1500);
  report[file]=score;
  console.log(file,JSON.stringify(score));
}
for(const list of Object.values(shoeCandidates)){
  list.sort((a,b)=>a.quality-b.quality);
  const best=list[0],dir=resolve(outRoot,best.g);await mkdir(dir,{recursive:true});
  const {W,H}=await baseOf(best.g);
  await sharp(best.out,{raw:{width:W,height:H,channels:4}}).png().toFile(resolve(dir,'shoe'+best.id+'.png'));
  report['shoe'+best.g+best.id]={from:best.file,candidates:list.length};
  bestShoe[best.g+best.id]=best.out;
}
// bottoms: where the layer below the ankles matches the chosen shoe at the same
// spot, it is the shoe of that edit, not the hem
for(const d of deferred){
  let shoe=bestShoe[d.g+d.shoe];
  if(!shoe){const p=resolve(outRoot,d.g,'shoe'+d.shoe+'.png');if(existsSync(p))shoe=(await read(p)).data;}
  let removed=0;
  // only from the hem's lower edge upward, column by column: a dark trouser leg over a dark
  // shoe matches it too, and a match with fabric still below it is the leg, not the shoe
  // (holes there show the shoe worn with it: white under charcoal)
  if(shoe)for(let x=0;x<d.W;x++){let y=d.H-1;
    while(y>=d.ankle&&!d.out[(y*d.W+x)*4+3])y--;
    for(let gap=0;y>=d.ankle;y--){const p=(y*d.W+x)*4;
      if(!d.out[p+3]){if(++gap>3)break;continue;}gap=0;
      if(shoe[p+3]<128)break;
      const a=lab(d.out[p],d.out[p+1],d.out[p+2]),c=lab(shoe[p],shoe[p+1],shoe[p+2]);
      if(dist(a,c)>=12)break;d.out[p+3]=0;removed++;}}
  d.score.shoeCut=removed;
  // white jeans over white AF1: no colour test can part hem and shoe. Below the band the hem
  // keeps only what lies inside a similar bottoms' hem (same shoe, same length) and is cream,
  // not the shoe's white or blue-grey shading
  const donor=hemFrom[d.g+d.name];
  const orig=Buffer.from(d.out);
  if(donor){let dn=deferred.find(e=>e.g===d.g&&e.name===donor)?.out;
    if(!dn){const p=resolve(outRoot,d.g,donor+'.png');if(existsSync(p))dn=(await read(p)).data;}
    let trimmed=0;
    if(dn)for(let y=d.band;y<d.H;y++)for(let x=0;x<d.W;x++){const p=(y*d.W+x)*4;if(!d.out[p+3])continue;
      if(dn[p+3]<128||lab(d.out[p],d.out[p+1],d.out[p+2])[2]<=3){d.out[p+3]=0;trimmed++;}}
    // a trimmed pixel with this hem still below it (in its column, within 30 px) was inside the
    // leg, not past its end: it comes back (no see-through spots on the leg)
    if(dn){const keep=Buffer.from(d.out);let back=0;
      for(let y=d.band;y<d.H;y++)for(let x=0;x<d.W;x++){const p=(y*d.W+x)*4;if(d.out[p+3]||!orig[p+3])continue;
        let below=false;for(let k=1;k<=30&&!below;k++){const q=p+k*d.W*4;if(q<d.out.length&&keep[q+3])below=true;}
        if(below){orig.copy(d.out,p,p,p+4);back++;}}
      d.score.hemBack=back;}
    d.score.hemFrom=donor;d.score.hemTrim=trimmed;}
  crumbs(d);
  const dir=resolve(outRoot,d.g);await mkdir(dir,{recursive:true});
  await sharp(d.out,{raw:{width:d.W,height:d.H,channels:4}}).png().toFile(resolve(dir,d.name+'.png'));
}
for(const g of ['m','f'])if(baseCache[g])await sharp(baseCache[g].base.data,{raw:{width:baseCache[g].W,height:baseCache[g].H,channels:4}}).png().toFile(resolve(outRoot,g,'tank.png'));
await mkdir(outRoot,{recursive:true});
const old=await import('node:fs').then(fs=>{try{return JSON.parse(fs.readFileSync(resolve(outRoot,'report.json'),'utf8'));}catch{return {};}});
await writeFile(resolve(outRoot,'report.json'),JSON.stringify({...old,...report},null,1));
