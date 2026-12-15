import sharp from 'sharp';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {items,featured} from './wardrobe-data.mjs';

const output=fileURLToPath(new URL('./assets/',import.meta.url));
const extra=line=>items.map((item,index)=>[item,index]).filter(([item,index])=>item.p===line&&!featured.includes(index)).map(([,index])=>index);
const specifications={
  male:[2,2,'looks',[0,1,2,3],true],
  female:[2,2,'looks',[4,5,6,7],true],
  featured:[6,4,'items',featured,false],
  'men-extra':[8,4,'items',extra('m'),false],
  'women-extra':[8,4,'items',extra('f'),false],
  open:[4,2,'items',[5,6,7,8,49,50,51,53].map(id=>id+'o'),false],
};
const [mode,source]=process.argv.slice(2);
if(!source||!specifications[mode])throw new Error('Usage: node mirror/slice-art.mjs <sheet kind> <image>');
const [columns,rows,folder,order,isFigure]=specifications[mode];
const {width,height,hasAlpha}=await sharp(source).metadata();
if(!hasAlpha)throw new Error('The atlas must carry an alpha channel.');
if(order.length!==columns*rows)throw new Error('Unexpected sprite count.');
await mkdir(join(output,folder),{recursive:true});
for(const [index,id] of order.entries()){
  const left=Math.floor(index%columns*width/columns),top=Math.floor(Math.floor(index/columns)*height/rows);
  const right=Math.floor((index%columns+1)*width/columns),bottom=Math.floor((Math.floor(index/columns)+1)*height/rows);
  const cell=await sharp(source).extract({left,top,width:right-left,height:bottom-top}).png().toBuffer();
  const {data,info}=await sharp(cell).raw().toBuffer({resolveWithObject:true});
  if(!isFigure)keepMainCutout(data,info);
  let l=info.width,r=-1,t=info.height,b=-1;
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){
    if(data[(y*info.width+x)*info.channels+info.channels-1]<55)continue;
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
  }
  if(r<0||b<0)throw new Error('Empty sprite '+id);
  const gutter=isFigure?10:6;
  l=Math.max(0,l-gutter);r=Math.min(info.width-1,r+gutter);
  t=Math.max(0,t-gutter);b=Math.min(info.height-1,b+gutter);
  const dimensions=isFigure?{width:340,height:680}:{width:246,height:246};
  await sharp(data,{raw:info}).extract({left:l,top:t,width:r-l+1,height:b-t+1})
    .resize({...dimensions,fit:isFigure?'contain':'inside',background:'#00000000'})
    .webp({quality:isFigure?91:87,alphaQuality:100}).toFile(join(output,folder,id+'.webp'));
}

function keepMainCutout(data,{width,height,channels}){
  const size=width*height,alpha=channels-1;
  const marked=new Uint8Array(size),queue=new Int32Array(size);
  let biggest;
  for(let pixel=0;pixel<size;pixel++){
    if(marked[pixel]||data[pixel*channels+alpha]<36)continue;
    marked[pixel]=1;
    let head=0,tail=1;
    queue[0]=pixel;
    while(head<tail){
      const current=queue[head++],x=current%width,y=Math.floor(current/width);
      if(x>0)visit(current-1);
      if(x<width-1)visit(current+1);
      if(y>0)visit(current-width);
      if(y<height-1)visit(current+width);
    }
    if(!biggest||tail>biggest.length)biggest=queue.slice(0,tail);
    function visit(index){
      if(marked[index]||data[index*channels+alpha]<36)return;
      marked[index]=1;
      queue[tail++]=index;
    }
  }
  if(!biggest)return;
  marked.fill(0);
  for(const index of biggest){
    const x=index%width,y=Math.floor(index/width);
    for(let iy=Math.max(0,y-2);iy<=Math.min(height-1,y+2);iy++){
      for(let ix=Math.max(0,x-2);ix<=Math.min(width-1,x+2);ix++)marked[iy*width+ix]=1;
    }
  }
  for(let pixel=0;pixel<size;pixel++)if(!marked[pixel])data[pixel*channels+alpha]=0;
}
