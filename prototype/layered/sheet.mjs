// Three garments per generated image: three copies of a mannequin side by
// side on a 1536×1024 sheet, each dressed in a different item.
//   node sheet.mjs make <type>     → raw/sheets/base-<g>-<type>.png, jobs-sheet-<type>.json
//   node sheet.mjs unpack <type>   → raw/<type>/<g>-<kind>-<id>.png per panel
// A panel is the 1024×1536 canvas cropped to x 128–896 and scaled by 2/3,
// so unpacking scales by 1.5 and puts it back at x 128; split2.mjs then
// works on the result exactly as on a single-garment edit.
import sharp from 'sharp';
import {readFile,writeFile,mkdir,stat,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {items} from '../../mirror/wardrobe-data.mjs';

const here=dirname(fileURLToPath(import.meta.url));
const [mode,type]=process.argv.slice(2);
const exists=async p=>{try{await stat(p);return true;}catch{return false;}};
const PW=512,PH=1024,CROP=128;
const sides=['LEFT','MIDDLE','RIGHT'];

async function sheetBase(g){
  const file=resolve(here,'raw/sheets',`base-${g}-${type}.png`);
  if(await exists(file))return file;
  await mkdir(dirname(file),{recursive:true});
  const panel=await sharp(resolve(here,'raw',`base-${g}-${type}.png`)).ensureAlpha()
    .extract({left:CROP,top:0,width:768,height:1536}).resize(PW,PH,{kernel:'lanczos3'}).flatten({background:'#ffffff'}).png().toBuffer();
  await sharp({create:{width:PW*3,height:PH,channels:3,background:'#ffffff'}})
    .composite([0,1,2].map(k=>({input:panel,left:k*PW,top:0}))).png().toFile(file);
  return file;
}
const desc=i=>`「${items[i].n}」${items[i].brand?' ('+items[i].brand+')':''}, cut type "${items[i].cut}"`;
const keep=`Keep EVERYTHING else identical to the input image: same 1536x1024 canvas, same three figures at the same positions and scale, same exact pose of each figure, same arm, hand, leg and foot positions, same body shape, same face, hair, expression, lighting, art style and plain white background. The three figures must stay separate; garments never cross into a neighbouring figure. Correct anatomy (five fingers per hand).`;
const head=(src,refs)=>`Use your image generation tool in EDIT mode on the image {DIR}/${src} (load it with view_image first so it is in context, then edit it). It shows three identical copies of one mannequin side by side. The other attached images are only flat-lay product references, in this order: ${refs}. Save the final edited PNG (1536x1024) to {OUT}. Do not modify any other file. Reply with only the saved file path.\n\n`;

if(mode==='make'){
  const jobs=[];
  for(const g of ['m','f']){
    const base=await sheetBase(g),src='raw/sheets/'+base.split(/[\\/]/).pop();
    const mine=items.map((it,i)=>[it,i]).filter(([it])=>it.p===g);
    const done=async name=>exists(resolve(here,'raw',type,name));
    const tops=[],bottoms=[],opens=[];
    for(const [it,i] of mine.filter(([it])=>it.k===0||it.k===1))if(!(await done(`${g}-top-${i}.png`)))tops.push(i);
    const shoes=mine.filter(([it])=>it.k===3).map(([,i])=>i);
    let n=0;
    for(const [it,i] of mine.filter(([it])=>it.k===2)){
      const have=(await readdir(resolve(here,'raw',type)).catch(()=>[])).some(f=>f.startsWith(`${g}-bottom-${i}-`));
      if(!have)bottoms.push([i,shoes[n%shoes.length]]);n++;
    }
    for(const i of [5,6,7,8,49,50,51,53].filter(i=>items[i].p===g))if(!(await done(`${g}-open-${i}.png`)))opens.push(i);
    const chunk=(list,size=3)=>Array.from({length:Math.ceil(list.length/size)},(_,k)=>list.slice(k*size,k*size+size));
    for(const group of chunk(tops)){
      const refs=group.map((i,k)=>`reference ${k+1} for the ${sides[k]} figure`).join(', ');
      const lines=group.map((i,k)=>`- ${sides[k]} figure: ${desc(i)}, matching reference ${k+1}'s colour, fabric, pattern, collar, buttons, pockets and details.`).join('\n');
      jobs.push({out:`raw/sheets/${type}/${g}-top-${group.join('_')}.png`,size:[1536,1024],images:[src,...group.map(i=>`ref/items/${i}.png`)],panels:group.map(i=>`${g}-top-${i}.png`),
        prompt:head(src,refs)+`Edit: dress each figure in one top:\n${lines}\nEach top is worn closed (buttoned or zipped up) and untucked, its hem hanging naturally over the grey shorts at its true length; sleeves at their true length. Only the tops change: keep each figure's grey shorts and bare feet exactly as they are. Each top fits the body naturally. No bags, no accessories. ${keep}`});
    }
    for(const group of chunk(bottoms)){
      const refs=group.map(([i,s],k)=>`references ${2*k+1} (bottoms) and ${2*k+2} (shoes) for the ${sides[k]} figure`).join(', ');
      const lines=group.map(([i,s],k)=>`- ${sides[k]} figure: bottoms ${desc(i)} (reference ${2*k+1}) and shoes ${desc(s)} (reference ${2*k+2}, no visible logo text).`).join('\n');
      jobs.push({out:`raw/sheets/${type}/${g}-bottom-${group.map(x=>x.join('-')).join('_')}.png`,size:[1536,1024],images:[src,...group.flatMap(([i,s])=>[`ref/items/${i}.png`,`ref/items/${s}.png`])],panels:group.map(([i,s])=>`${g}-bottom-${i}-${s}.png`),
        prompt:head(src,refs)+`Edit: dress each figure in its own bottoms and shoes:\n${lines}\nMatch each reference's colour, fabric, length, width and details (pockets, pleats, seams, wash); bottoms worn at their natural rise and full true length. On every figure tuck the grey tank top fully into the waistband so the whole waistband and front of the bottoms are visible. Only bottoms and shoes change; the tank tops stay plain grey (just tucked in). ${keep}`});
    }
    for(const group of chunk(opens)){
      const refs=group.map((i,k)=>`reference ${k+1} for the ${sides[k]} figure`).join(', ');
      const lines=group.map((i,k)=>`- ${sides[k]} figure: ${desc(i)}, matching reference ${k+1}.`).join('\n');
      jobs.push({out:`raw/sheets/${type}/${g}-open-${group.join('_')}.png`,size:[1536,1024],images:[src,...group.map(i=>`ref/items/${i}.png`)],panels:group.map(i=>`${g}-open-${i}.png`),
        prompt:head(src,refs)+`Edit: dress each figure in one outer layer worn OPEN (fully unbuttoned / unzipped, front panels hanging open at the sides so the grey tank top stays visible down the middle of the chest and stomach):\n${lines}\nSleeves and hem at their true length. Only add the open outer layers: keep each figure's grey tank top, grey shorts and bare feet exactly as they are. ${keep}`});
    }
  }
  // empty panels (groups of fewer than three) stay as the plain mannequin
  await writeFile(resolve(here,`jobs-sheet-${type}.json`),JSON.stringify(jobs,null,1));
  console.log(type,'sheets',jobs.length,'garments',jobs.reduce((n,j)=>n+j.panels.length,0));
}
if(mode==='unpack'){
  const jobs=JSON.parse(await readFile(resolve(here,`jobs-sheet-${type}.json`),'utf8'));
  await mkdir(resolve(here,'raw',type),{recursive:true});
  let count=0;
  for(const job of jobs){
    const sheet=resolve(here,job.out);if(!(await exists(sheet)))continue;
    const meta=await sharp(sheet).metadata();
    const norm=await sharp(sheet).resize(PW*3,PH).ensureAlpha().png().toBuffer();
    for(const [k,name] of job.panels.entries()){
      const target=resolve(here,'raw',type,name);if(await exists(target))continue;
      const panel=await sharp(norm).extract({left:k*PW,top:0,width:PW,height:PH}).resize(768,1536,{kernel:'lanczos3'}).png().toBuffer();
      await sharp({create:{width:1024,height:1536,channels:4,background:{r:255,g:255,b:255,alpha:1}}})
        .composite([{input:panel,left:CROP,top:0}]).png().toFile(target);
      count++;
    }
    if(meta.width!==1536||meta.height!==1024)console.log('resized',job.out,meta.width,meta.height);
  }
  console.log('unpacked',count);
}
