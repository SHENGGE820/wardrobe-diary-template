// Review sheet of layered outfits on the underwear mannequin.
//   node mix-sheet.mjs <type> <out.png> "m:11,22,shoe42" "f:45,77,shoe85,50o" ...
// Layer order: underwear base, shoes, bottoms, tops, open outer layers.
import sharp from 'sharp';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
const here=dirname(fileURLToPath(import.meta.url));
const [type,out,...outfits]=process.argv.slice(2);
const rank=name=>name.startsWith('shoe')?1:name.endsWith('o')?4:3;
export async function compose(type,g,names,{bottoms}={}){
  const dir=resolve(here,'layers',type,g);
  const under=resolve(here,'raw',`under-${g}-${type}.png`);
  const base=existsSync(under)?under:resolve(dir,'tank.png');
  const order=[...names].sort((a,b)=>(bottoms?.includes(a)?2:rank(a))-(bottoms?.includes(b)?2:rank(b)));
  return sharp(base).ensureAlpha().composite(order.map(n=>({input:resolve(dir,n+'.png')}))).png().toBuffer();
}
if(out){
  const tiles=[];
  for(const spec of outfits){
    const [g,list]=spec.split(':');const names=list.split(',');
    const {items}=await import('../../mirror/wardrobe-data.mjs');
    const bottoms=names.filter(n=>/^\d+$/.test(n)&&items[+n].k===2);
    tiles.push(await sharp(await compose(type,g,names,{bottoms})).resize(360,540).flatten({background:'#efe9dd'}).toBuffer());
  }
  await sharp({create:{width:360*tiles.length,height:540,channels:3,background:'#fff'}})
    .composite(tiles.map((input,i)=>({input,left:i*360,top:0}))).png().toFile(out);
}
