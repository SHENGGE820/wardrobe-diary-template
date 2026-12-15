// Splits a dressed image into garment layers against its base mannequin.
//   node split.mjs <m|f>
// Reads raw/base-<g>.png and raw/dressed-<g>.png, writes layers/<g>/
// base.png, top.png, bottom.png, shoes.png (same canvas) plus report.json.
import sharp from 'sharp';
import {mkdir,writeFile} from 'node:fs/promises';

const g=process.argv[2];
const dir=new URL('./',import.meta.url);
const read=async name=>{
  const {data,info}=await sharp(new URL(name,dir).pathname.slice(1)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {data,w:info.width,h:info.height};
};
const lin=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const fLab=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;
const lab=(r,g,b)=>{const R=lin(r),G=lin(g),B=lin(b),x=fLab((R*.4124+G*.3576+B*.1805)/.95047),y=fLab(R*.2126+G*.7152+B*.0722),z=fLab((R*.0193+G*.1192+B*.9505)/1.08883);return [116*y-16,500*(x-y),200*(y-z)];};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

// White or transparent backdrop → alpha, flooding in from the borders.
function cutBackground(img){
  const {data,w,h}=img,seen=new Uint8Array(w*h),stack=[];
  const bg=i=>data[i*4+3]<20||(data[i*4]>238&&data[i*4+1]>238&&data[i*4+2]>238);
  for(let x=0;x<w;x++)stack.push(x,(h-1)*w+x);
  for(let y=0;y<h;y++)stack.push(y*w,y*w+w-1);
  while(stack.length){
    const i=stack.pop();
    if(seen[i]||!bg(i))continue;
    seen[i]=1;
    const x=i%w,y=(i-x)/w;
    if(x>0)stack.push(i-1);if(x<w-1)stack.push(i+1);if(y>0)stack.push(i-w);if(y<h-1)stack.push(i+w);
  }
  for(let i=0;i<w*h;i++)if(seen[i]){
    // soften: near-white edge pixels fade by brightness
    data[i*4+3]=0;
  }
  // feather one pixel ring next to removed area by whiteness
  for(let i=0;i<w*h;i++){
    if(seen[i])continue;
    const x=i%w,y=(i-x)/w;
    const edge=(x>0&&seen[i-1])||(x<w-1&&seen[i+1])||(y>0&&seen[i-w])||(y<h-1&&seen[i+w]);
    if(edge){const m=Math.min(data[i*4],data[i*4+1],data[i*4+2]);if(m>200)data[i*4+3]=Math.round(data[i*4+3]*(255-m)/55);}
  }
  return img;
}
// Integer shift of `img` that best matches `ref` inside a region (head).
function bestShift(ref,img,box,range=12){
  let best=[0,0,Infinity];
  for(let dy=-range;dy<=range;dy++)for(let dx=-range;dx<=range;dx++){
    let s=0,n=0;
    for(let y=box.y;y<box.y+box.h;y+=2)for(let x=box.x;x<box.x+box.w;x+=2){
      const i=(y*ref.w+x)*4,j=((y+dy)*img.w+(x+dx))*4;
      if(ref.data[i+3]<200||img.data[j+3]<200)continue;
      s+=Math.abs(ref.data[i]-img.data[j])+Math.abs(ref.data[i+1]-img.data[j+1])+Math.abs(ref.data[i+2]-img.data[j+2]);n++;
    }
    if(n>50&&s/n<best[2])best=[dx,dy,s/n];
  }
  return best;
}
function shifted(img,dx,dy){
  const out=Buffer.alloc(img.data.length);
  for(let y=0;y<img.h;y++)for(let x=0;x<img.w;x++){
    const sx=x+dx,sy=y+dy;if(sx<0||sy<0||sx>=img.w||sy>=img.h)continue;
    img.data.copy(out,(y*img.w+x)*4,(sy*img.w+sx)*4,(sy*img.w+sx)*4+4);
  }
  return {...img,data:out};
}
function bbox(img){
  let x0=img.w,y0=img.h,x1=0,y1=0;
  for(let y=0;y<img.h;y++)for(let x=0;x<img.w;x++)if(img.data[(y*img.w+x)*4+3]>128){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
  return {x0,y0,x1,y1,w:x1-x0,h:y1-y0};
}
function morph(mask,w,h,r,op){
  const out=new Uint8Array(mask.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let v=op==='dilate'?0:1;
    for(let k=-r;k<=r&&(op==='dilate'?!v:v);k++)for(let l=-r;l<=r;l++){
      const X=x+l,Y=y+k;const m=X<0||Y<0||X>=w||Y>=h?0:mask[Y*w+X];
      if(op==='dilate'&&m){v=1;break;}if(op==='erode'&&!m){v=0;break;}
    }
    out[y*w+x]=v;
  }
  return out;
}

const base=cutBackground(await read('raw/base-'+g+'.png'));
let dressed=cutBackground(await read('raw/dressed-'+g+'.png'));
if(base.w!==dressed.w||base.h!==dressed.h)throw new Error('Canvas sizes differ: '+base.w+'x'+base.h+' vs '+dressed.w+'x'+dressed.h);
const W=base.w,H=base.h,box=bbox(base);
// Align on the head (unchanged by clothing).
const head={x:Math.round(box.x0+box.w*.3),y:box.y0+4,w:Math.round(box.w*.4),h:Math.round(box.h*.09)};
const [dx,dy,err]=bestShift(base,dressed,head);
dressed=shifted(dressed,dx,dy);
const dbox=bbox(dressed);

// Changed pixels against the base.
const ys={neck:box.y0+box.h*.13,waist:box.y0+box.h*.46,hem:box.y0+box.h*.58,ankle:box.y0+box.h*.9};
const changedMask=new Uint8Array(W*H),labs=new Array(W*H);
let changed=0;
for(let y=Math.round(ys.neck);y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x,p=i*4;
  if(dressed.data[p+3]<40)continue;
  const d=lab(dressed.data[p],dressed.data[p+1],dressed.data[p+2]);labs[i]=d;
  const bb=base.data[p+3]<40?null:lab(base.data[p],base.data[p+1],base.data[p+2]);
  if(bb&&dist(d,bb)<9)continue;
  changedMask[i]=1;changed++;
}
// A few colour clusters per garment from zones where it alone is changed.
function clusters(y0,y1,fx0,fx1,k=4){
  const pts=[];
  for(let y=Math.round(box.y0+box.h*y0);y<box.y0+box.h*y1;y+=2)for(let x=Math.round(box.x0+box.w*fx0);x<box.x0+box.w*fx1;x+=2){const i=y*W+x;if(changedMask[i])pts.push(labs[i]);}
  pts.sort((p,q)=>p[0]-q[0]);
  let c=Array.from({length:k},(_,j)=>pts[Math.floor((j+.5)*pts.length/k)]);
  for(let it=0;it<8;it++){
    const sum=c.map(()=>[0,0,0,0]);
    for(const p of pts){let bj=0,bd=1e9;c.forEach((q,j)=>{const d=dist(p,q);if(d<bd){bd=d;bj=j;}});sum[bj][0]+=p[0];sum[bj][1]+=p[1];sum[bj][2]+=p[2];sum[bj][3]++;}
    c=c.map((q,j)=>sum[j][3]?[sum[j][0]/sum[j][3],sum[j][1]/sum[j][3],sum[j][2]/sum[j][3]]:q);
  }
  return c;
}
const tones={top:clusters(.2,.36,.3,.7),bottom:clusters(.62,.86,.25,.75),shoes:clusters(.955,1,.2,.8,3)};
const skin=(()=>{const pts=[];for(let y=Math.round(box.y0+box.h*.7);y<box.y0+box.h*.85;y+=3)for(let x=box.x0;x<box.x1;x+=3){const p=(y*W+x)*4;if(base.data[p+3]>200)pts.push(lab(base.data[p],base.data[p+1],base.data[p+2]));}pts.sort((p,q)=>p[0]-q[0]);return [.15,.5,.85].map(f=>pts[Math.floor(f*pts.length)]);})();
const near=(d,list)=>Math.min(...list.map(q=>dist(d,q)));
const label=new Uint8Array(W*H);// 0 none, 1 top, 2 bottom, 3 shoes
for(let y=Math.round(ys.neck);y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x;if(!changedMask[i])continue;
  const d=labs[i],opts=[];
  if(y<ys.hem)opts.push([1,near(d,tones.top)]);
  if(y>box.y0+box.h*.33)opts.push([2,near(d,tones.bottom)]);
  if(y>ys.ankle)opts.push([3,near(d,tones.shoes)]);
  opts.sort((p,q)=>p[1]-q[1]);
  if(!opts.length)continue;
  if(near(d,skin)<opts[0][1]&&near(d,skin)<10)continue;
  // below the ankle anything changed that is not trousers is shoe
  if(y>ys.ankle&&opts[0][0]!==2){label[i]=3;continue;}
  if(opts[0][1]<34)label[i]=opts[0][0];
}
// Keep big connected parts only, then fill enclosed holes.
function components(m){
  const id=new Int32Array(W*H).fill(-1),sizes=[];
  for(let s0=0;s0<W*H;s0++){if(!m[s0]||id[s0]>=0)continue;const n=sizes.length,st=[s0];id[s0]=n;let c=0;
    while(st.length){const i=st.pop();c++;const x=i%W;for(const j of [x>0?i-1:-1,x<W-1?i+1:-1,i-W,i+W])if(j>=0&&j<W*H&&m[j]&&id[j]<0){id[j]=n;st.push(j);}}
    sizes.push(c);}
  return {id,sizes};
}
function clean(m,n){
  const {id,sizes}=components(m),total=sizes.reduce((p,q)=>p+q,0);
  for(let i=0;i<W*H;i++)if(m[i]&&sizes[id[i]]<total*.01)m[i]=0;
  // holes: non-mask pixels not reachable from the border through non-mask
  const out=new Uint8Array(W*H),st=[];
  for(let x=0;x<W;x++)st.push(x,(H-1)*W+x);for(let y=0;y<H;y++)st.push(y*W,y*W+W-1);
  while(st.length){const i=st.pop();if(out[i]||m[i])continue;out[i]=1;const x=i%W;if(x>0)st.push(i-1);if(x<W-1)st.push(i+1);if(i>=W)st.push(i-W);if(i<W*H-W)st.push(i+W);}
  for(let i=0;i<W*H;i++)if(!m[i]&&!out[i]&&dressed.data[i*4+3]>40&&(label[i]===0||label[i]===n))m[i]=1;
  return m;
}
const layers={},report={shift:[dx,dy],headError:+err.toFixed(1),bbox:{base:box,dressed:dbox},changed};
const masks={};
for(let pass=0;pass<2;pass++){
  for(const [n,name] of [[1,'top'],[2,'bottom'],[3,'shoes']]){
    let m=new Uint8Array(W*H);for(let i=0;i<m.length;i++)m[i]=label[i]===n?1:0;
    m=morph(morph(m,W,H,2,'dilate'),W,H,2,'erode');
    for(let i=0;i<m.length;i++)if(label[i]&&label[i]!==n)m[i]=0;
    masks[name]=clean(m,n);
  }
  // specks dropped from their own layer become free for hole filling
  if(pass===0)for(let i=0;i<W*H;i++){const name=['','top','bottom','shoes'][label[i]];if(name&&!masks[name][i])label[i]=0;}
}
// overlaps: top wins over bottom (untucked hem), shoes win over trousers only where not trouser-coloured
for(let i=0;i<W*H;i++){if(masks.top[i]&&masks.bottom[i])masks.bottom[i]=0;}
for(const name of ['top','bottom','shoes']){
  const m=masks[name],out=Buffer.alloc(W*H*4);let count=0;
  for(let i=0;i<W*H;i++)if(m[i]&&dressed.data[i*4+3]>0){dressed.data.copy(out,i*4,i*4,i*4+4);count++;}
  layers[name]=out;report[name]=count;
}
const outDir=new URL('layers/'+g+'/',dir);
await mkdir(outDir,{recursive:true});
const png=(buf,name)=>sharp(buf,{raw:{width:W,height:H,channels:4}}).png().toFile(new URL(name,outDir).pathname.slice(1));
await png(base.data,'base.png');await png(dressed.data,'dressed-aligned.png');
for(const name of Object.keys(layers))await png(layers[name],name+'.png');
await writeFile(new URL('report.json',outDir),JSON.stringify(report,null,1));
console.log(JSON.stringify(report));
