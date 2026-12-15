// Exports mannequins and garment layers for the app.
//   node export.mjs
// Every layer is placed on a 510×1020 frame (same 1:2 frame as the
// illustrated outfits), cropped to its visible box and saved as WebP in
// mirror/assets/layers/<type>/<g>/<name>.webp. mirror/mannequins.json lists
// boxes, body landmarks per mannequin and which layers exist.
import sharp from 'sharp';
import {readdir,mkdir,writeFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';

const here=dirname(fileURLToPath(import.meta.url));
const app=resolve(here,'../../mirror');
const FW=510,FH=1020,scale=FH*.95/1500,feet=FH*.978;
// me: the owner's own figure (<repo>/me), exported to me/assets and me/mannequins.json so
// nothing personal lands in the template's files: node export.mjs me
const only=process.argv[2]==='me'?'me':null;
const meRoot=resolve(here,'../../me');
const types=only?['me']:['lean','regular','full'];
const lin=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const fLab=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;
const lab=(r,g,b)=>{const R=lin(r),G=lin(g),B=lin(b),x=fLab((R*.4124+G*.3576+B*.1805)/.95047),y=fLab(R*.2126+G*.7152+B*.0722),z=fLab((R*.0193+G*.1192+B*.9505)/1.08883);return [116*y-16,500*(x-y),200*(y-z)];};
// The display mannequin: the tank-top mannequin the garments were drawn on,
// with only its grey tank and shorts replaced by the underwear version, so
// arms and shoulders line up exactly with every garment layer.
async function mannequinBase(tankFile,underFile){
  const read=f=>sharp(f).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const [{data:tank,info},{data:under}]=await Promise.all([read(tankFile),read(underFile)]);
  const W=info.width,H=info.height;cutWhite(tank,W,H);cutWhite(under,W,H);
  const box=boxOf(tank,W,H),[bx,by,bw,bh]=box;
  const grey=[];
  for(let y=Math.round(by+bh*.2);y<by+bh*.32;y+=3)for(let x=Math.round(bx+bw*.4);x<bx+bw*.6;x+=3){const p=(y*W+x)*4;grey.push(lab(tank[p],tank[p+1],tank[p+2])[0]);}
  grey.sort((a,b)=>a-b);const L=grey[grey.length>>1];
  let mask=new Uint8Array(W*H);
  for(let y=Math.round(by+bh*.08);y<by+bh*.66;y++)for(let x=bx;x<bx+bw;x++){
    const i=y*W+x,p=i*4;if(tank[p+3]<40)continue;
    const c=lab(tank[p],tank[p+1],tank[p+2]);
    if(Math.hypot(c[1],c[2])<9&&Math.abs(c[0]-L)<22)mask[i]=1;
  }
  // grow over the hem/strap edges
  for(let pass=0;pass<5;pass++){const next=mask.slice();for(let i=W;i<W*H-W;i++)if(!mask[i]&&(mask[i-1]||mask[i+1]||mask[i-W]||mask[i+W])){const p=i*4;const c=lab(tank[p],tank[p+1],tank[p+2]);if(Math.hypot(c[1],c[2])<22)next[i]=1;}mask=next;}
  const out=Buffer.from(tank);
  // the shorts hem's shadow line sits just below the grey: take a few rows under it too
  for(let y=H-1;y>=4;y--)for(let x=0;x<W;x++){const i=y*W+x;if(mask[i])continue;for(let k=1;k<=4;k++)if(mask[i-k*W]===1){mask[i]=2;break;}}
  for(let i=0;i<W*H;i++)if(mask[i]===2&&under[i*4+3]<128)mask[i]=0;
  // the underwear figure's outline is the body: where it is narrower than the tank figure's
  // clothes, the base is empty (garments drawn on top cover or not, as they would)
  for(let i=0;i<W*H;i++){
    if(!mask[i])continue;
    if(under[i*4+3]>=128)under.copy(out,i*4,i*4,i*4+4);else out[i*4+3]=0;
  }
  return sharp(out,{raw:{width:W,height:H,channels:4}}).png().toBuffer();
}
const exists=async p=>{try{await stat(p);return true;}catch{return false;}};

async function frameOf(file,offset){
  const {data,info}=await sharp(file).ensureAlpha().resize(Math.round(1024*scale),Math.round(1536*scale),{kernel:'lanczos3'}).raw().toBuffer({resolveWithObject:true});
  const out=Buffer.alloc(FW*FH*4);
  for(let y=0;y<info.height;y++){const ty=y+offset[1];if(ty<0||ty>=FH)continue;
    for(let x=0;x<info.width;x++){const tx=x+offset[0];if(tx<0||tx>=FW)continue;data.copy(out,(ty*FW+tx)*4,(y*info.width+x)*4,(y*info.width+x)*4+4);}}
  return out;
}
function cutWhite(buf,w,h){
  // generated bases may come on white; remove border-connected white
  const seen=new Uint8Array(w*h),st=[];
  const bg=i=>buf[i*4+3]<20||(buf[i*4]>238&&buf[i*4+1]>238&&buf[i*4+2]>238);
  for(let x=0;x<w;x++)st.push(x,(h-1)*w+x);for(let y=0;y<h;y++)st.push(y*w,y*w+w-1);
  while(st.length){const i=st.pop();if(seen[i]||!bg(i))continue;seen[i]=1;const x=i%w;if(x>0)st.push(i-1);if(x<w-1)st.push(i+1);if(i>=w)st.push(i-w);if(i<w*h-w)st.push(i+w);}
  for(let i=0;i<w*h;i++)if(seen[i])buf[i*4+3]=0;
  // light rim left by the white background's anti-aliasing: an outline pixel much lighter
  // than the pixel inside it goes, two pixels deep
  const lum=p=>buf[p]*.3+buf[p+1]*.59+buf[p+2]*.11;
  for(let pass=0;pass<2;pass++){const drop=[];
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,p=i*4;if(!buf[p+3]||Math.min(buf[p],buf[p+1],buf[p+2])<200)continue;
      for(const [o,q] of [[-1,1],[1,-1],[-w,w],[w,-w]])if(!buf[(i+o)*4+3]&&buf[(i+q)*4+3]&&lum(p)>lum((i+q)*4)+14){drop.push(p);break;}}
    for(const p of drop)buf[p+3]=0;}
}
function boxOf(buf,w,h){
  let x0=w,y0=h,x1=-1,y1=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(buf[(y*w+x)*4+3]>8){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  return x1<0?null:[x0,y0,x1-x0+1,y1-y0+1];
}
// Body landmarks from the silhouette: the torso/leg run through the centre
// line on each row (arms hang free, so they are separate runs).
function landmarks(buf,box){
  const [bx,by,bw,bh]=box,cx=Math.round(bx+bw/2);
  const run=y=>{let l=cx,r=cx;if(buf[(y*FW+cx)*4+3]<128){
      // between the legs: take the left leg
      let x=cx;while(x>bx&&buf[(y*FW+x)*4+3]<128)x--;if(x<=bx)return null;r=x;l=x;
      while(l>bx&&buf[(y*FW+l-1)*4+3]>=128)l--;return {l,r,w:r-l,split:true};}
    while(l>bx&&buf[(y*FW+l-1)*4+3]>=128)l--;while(r<bx+bw&&buf[(y*FW+r+1)*4+3]>=128)r++;return {l,r,w:r-l,split:false};};
  const rows=[];for(let y=by;y<by+bh;y++)rows.push({y,...(run(y)||{w:0,split:true})});
  const frac=y=>+(y/FH).toFixed(3);
  const at=f=>rows[Math.round(f*(rows.length-1))];
  // shoulder: widest torso row in the upper 25 % (arms excluded by run)
  const neckBand=rows.slice(Math.round(bh*.09),Math.round(bh*.2)).filter(r=>!r.split&&r.w>0);
  const neck=neckBand.reduce((a,b)=>b.w<a.w?b:a);
  const shoulder=rows.find(r=>r.y>neck.y&&r.w>neck.w*2.4)||at(.2);
  const crotch=rows.find(r=>r.y>by+bh*.4&&r.split)||at(.5);
  const waistBand=rows.filter(r=>r.y>shoulder.y+bh*.08&&r.y<crotch.y-bh*.04&&!r.split);
  const waist=waistBand.reduce((a,b)=>b.w<a.w?b:a);
  const hipBand=rows.filter(r=>r.y>waist.y&&r.y<crotch.y&&!r.split);
  const hip=hipBand.length?hipBand.reduce((a,b)=>b.w>a.w?b:a):crotch;
  const chestY=Math.round(shoulder.y+(waist.y-shoulder.y)*.42);
  const legs=rows.filter(r=>r.y>crotch.y+bh*.12&&r.y<by+bh*.85);
  // knee: narrowest leg row in the middle of the leg
  const kneeBand=legs.filter(r=>r.y>crotch.y+(by+bh-crotch.y)*.35&&r.y<crotch.y+(by+bh-crotch.y)*.6);
  const knee=kneeBand.length?kneeBand.reduce((a,b)=>b.w<a.w?b:a):at(.72);
  const ankle=at(.945);
  const centre=r=>+(((r.l+r.r)/2)/FW).toFixed(3);
  return {
    y:[frac(shoulder.y),frac(chestY),frac(waist.y),frac(hip.y),frac(knee.y),frac(ankle.y)],
    x:[centre(shoulder),centre(shoulder),centre(waist),centre(hip),.5,.5],
    widths:{shoulder:shoulder.w,waist:waist.w,hip:hip.w},neck:frac(neck.y),top:frac(by),crotch:frac(crotch.y),
  };
}

const manifest={frame:[FW,FH],types:{}};
for(const type of types){
  manifest.types[type]={};
  for(const g of ['m','f']){
    const baseFile=only?resolve(meRoot,'raw',`base-${g}.png`):resolve(here,'raw',`base-${g}-${type}.png`);
    // the own figure is shown in its grey tank and shorts (no underwear version)
    const underFile=only?baseFile:resolve(here,'raw',`under-${g}-${type}.png`);
    const layerDir=only?resolve(meRoot,'layers',g):resolve(here,'layers',type,g);
    if(!(await exists(underFile))||!(await exists(layerDir)))continue;
    // offset from the tank base so all layers share it
    const small={w:Math.round(1024*scale),h:Math.round(1536*scale)};
    // box on the unshifted scaled image
    const raw=await sharp(baseFile).ensureAlpha().resize(small.w,small.h).raw().toBuffer();cutWhite(raw,small.w,small.h);
    const [rx,ry,rw,rh]=boxOf(raw,small.w,small.h);
    const offset=[Math.round(FW/2-(rx+rw/2)),Math.round(feet-(ry+rh))];
    const out=only?resolve(meRoot,'assets/layers/me',g):resolve(app,'assets/layers',type,g);await mkdir(out,{recursive:true});
    const entry={layers:{}};
    const files=[['base',await mannequinBase(baseFile,underFile)],...(await readdir(layerDir)).filter(f=>/^(\d+o?c?|shoe\d+)\.png$/.test(f)).map(f=>[f.slice(0,-4),resolve(layerDir,f)])];
    for(const [name,file] of files){
      const buf=await frameOf(file,offset);
      if(name==='base')cutWhite(buf,FW,FH);
      const box=boxOf(buf,FW,FH);if(!box)continue;
      if(name==='base')entry.pose=landmarks(buf,box);
      await sharp(buf,{raw:{width:FW,height:FH,channels:4}}).extract({left:box[0],top:box[1],width:box[2],height:box[3]})
        .webp(name.endsWith('c')?{lossless:true,effort:5}:{quality:84,alphaQuality:90,effort:5}).toFile(resolve(out,name.replace(/^shoe/,'')+'.webp'));
      entry.layers[name.replace(/^shoe/,'')]=box;
    }
    manifest.types[type][g]=entry;
    console.log(type,g,Object.keys(entry.layers).length,'layers',JSON.stringify(entry.pose));
  }
}
if(only){await mkdir(meRoot,{recursive:true});await writeFile(resolve(meRoot,'mannequins.json'),JSON.stringify(manifest)+'\n');}
else await writeFile(resolve(app,'mannequins.json'),JSON.stringify(manifest)+'\n');
