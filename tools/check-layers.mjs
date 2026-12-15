// Quality checks on one garment layer (a PNG from split2.mjs), the same ones used to
// clean the built-in wardrobe: see-through pockets near the hem, crumbs cut off from
// the garment, and a layer too small to be a whole garment.
//   import {checkLayer} from './check-layers.mjs'; await checkLayer(file, 'top'|'outer'|'bottom'|'shoes')
//   node tools/check-layers.mjs <layer.png> [cat]
import sharp from 'sharp';
import {fileURLToPath} from 'node:url';

export async function checkLayer(file,cat='top'){
  const {data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const W=info.width,H=info.height,op=(x,y)=>x>=0&&y>=0&&x<W&&y<H&&data[(y*W+x)*4+3]>=128;
  const problems=[];
  let count=0,top=H,bottom=-1;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(op(x,y)){count++;if(y<top)top=y;bottom=y;}
  if(count<(cat==='shoes'?3000:15000))return ['圖層太小，衣服可能沒畫出來或被當成人台'];
  // the rest is checked where the splitting goes wrong in practice: the lower legs of
  // bottoms (a top's armpit gaps and hair-side bits are normal)
  if(cat!=='bottom')return problems;
  const y0=Math.round(H*.7);
  // see-through pockets: empty pixels with the garment within 25 px above, below, left and right
  let holes=0;
  for(let y=Math.max(top,y0);y<=bottom;y++)for(let x=0;x<W;x++){if(op(x,y))continue;
    let n=0;for(const [dx,dy] of [[0,-1],[0,1],[-1,0],[1,0]])for(let k=1;k<=25;k++)if(op(x+dx*k,y+dy*k)){n++;break;}
    if(n===4)holes++;}
  if(holes>100)problems.push(`褲管上有破洞（約 ${holes} 個透明像素）`);
  // crumbs: pieces below the knees not connected to the garment
  const seen=new Uint8Array(W*H);let pieces=0;
  for(let s=y0*W;s<W*H;s++){if(seen[s]||data[s*4+3]<128)continue;const st=[s];seen[s]=1;let size=0,high=H;
    while(st.length){const i=st.pop();size++;const x=i%W,y=Math.floor(i/W);if(y<high)high=y;
      for(const j of [i-1,i+1,i-W,i+W,i-W-1,i-W+1,i+W-1,i+W+1]){if(j<0||j>=W*H||seen[j]||data[j*4+3]<128)continue;if(Math.abs(j%W-x)>1)continue;seen[j]=1;st.push(j);}}
    if(size<=200&&high>=y0)pieces++;}
  if(pieces)problems.push(`褲腳附近有 ${pieces} 塊脫離的碎片`);
  return problems;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const problems=await checkLayer(process.argv[2],process.argv[3]);
  console.log(problems.length?'✗ '+problems.join('；'):'✓ 通過');
  process.exit(problems.length?2:0);
}
