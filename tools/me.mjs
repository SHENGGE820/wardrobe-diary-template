// The owner's own figure and clothes, step by step (see AGENTS.md).
//   node tools/me.mjs status                     what is done and what comes next
//   node tools/me.mjs profile line=m height=175 weight=68 shape=regular [shoulders= chest= waist= hips= torso= inseam= arm=]
//   node tools/me.mjs photo <front photo>        copies it to me/photo.jpg (turned upright, no metadata)
//   node tools/me.mjs prompt base                writes me/prompts/base.txt (what to give the image model)
//   node tools/me.mjs check base                 checks me/raw/base-<line>.png against the template pose
//   node tools/me.mjs add <photo> cat=top|outer|bottom|shoes name=... [brand= model= size=]
//   node tools/me.mjs prompt item <n>            writes me/prompts/item-<n>.txt for closet entry n (1, 2, …)
//   node tools/me.mjs split                      splits every dressed picture into layers and checks them
//   node tools/me.mjs build                      exports the layers and rebuilds the app
// Everything personal stays in me/ (ignored by git). Nothing here sends anything anywhere:
// the pictures are drawn by the owner's own AI (ChatGPT / Codex image generation).
import sharp from 'sharp';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,writeFile,readdir,copyFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,relative} from 'node:path';
import {basics,measurements,defaults,shapes,mannequinFor} from '../mirror/body-fit.mjs';
import {checkLayer} from './check-layers.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const me=(...p)=>resolve(root,'me',...p);
const rel=p=>relative(root,p).replaceAll('\\','/');
const layered=(...p)=>resolve(root,'prototype/layered',...p);
const BUILT_IN=88;
const readJson=(file,fallback)=>existsSync(file)?JSON.parse(readFileSync(file,'utf8')):fallback;
const profile=()=>readJson(me('profile.json'),null);
const closet=()=>readJson(me('closet.json'),[]);
const args=Object.fromEntries(process.argv.slice(3).filter(a=>a.includes('=')).map(a=>{const i=a.indexOf('=');return [a.slice(0,i),a.slice(i+1)];}));
const plain=process.argv.slice(3).filter(a=>!a.includes('='));
const fail=message=>{console.error('✗ '+message);process.exit(1);};
const extras={arm:{label:'臂長（肩到手腕）',min:45,max:85}};

// the template mannequin closest to the owner's build: their figure is drawn from it, so
// the pose, framing and garment fit start from the nearest body
function templateType(p){
  const pick=mannequinFor(p.line,{height:p.height,weight:p.weight,shape:p.shape==='lean'||p.shape==='soft'?p.shape:'regular'},
    type=>type!=='me');
  return pick?.type??'regular';
}
const templateBase=p=>layered('raw',`base-${p.line}-${templateType(p)}.png`);
const ownBase=p=>me('raw',`base-${p.line}.png`);
const indexOf=n=>BUILT_IN+n-1;
const dressedName=(p,entry,n,list)=>{
  const id=indexOf(n);
  if(entry.cat==='top'||entry.cat==='outer')return `${p.line}-top-${id}.png`;
  if(entry.cat==='bottom'){const shoe=list.findIndex(e=>e.cat==='shoes');return shoe<0?null:`${p.line}-bottom-${id}-${indexOf(shoe+1)}.png`;}
  const bottom=list.findIndex(e=>e.cat==='bottom');return bottom<0?null:`${p.line}-bottom-${indexOf(bottom+1)}-${id}.png`;
};

function describeBody(p){
  const d=defaults[p.line],bmi=p.weight/((p.height/100)**2);
  const build=bmi<18.5?'slim, narrow frame':bmi<23?'average, fit':bmi<27?'solid, a little heavier than average':'heavy, wide waist and hips';
  const parts=[`height ${p.height} cm, weight ${p.weight} kg (BMI ${bmi.toFixed(1)}): ${build}`,`overall shape: ${shapes[p.shape]?.label??'標準'} (${p.shape})`];
  const ratio=(v,base)=>v/base>1.04?'longer than average':v/base<.96?'shorter than average':'average';
  if(p.inseam)parts.push(`legs ${ratio(p.inseam/p.height,measurements.inseam.base[p.line]/d.height)} for this height (inseam ${p.inseam} cm)`);
  if(p.arm)parts.push(`arms ${ratio(p.arm/p.height,(p.line==='m'?60:55)/d.height)} for this height (shoulder to wrist ${p.arm} cm)`);
  for(const key of ['shoulders','chest','waist','hips'])if(p[key])parts.push(`${key} ${p[key]} cm`);
  return parts.join('; ');
}

const KEEP=`Keep EVERYTHING else identical to the input image: same 1024x1536 canvas, same framing, scale and position, same exact pose, same arm, hand, leg and foot positions, same lighting, same art style (semi-realistic painted fashion illustration, the same line quality, skin rendering, soft shading and colour density) and the same transparent or plain pure-white background with no floor shadow. Correct anatomy: five fingers on each hand, both feet complete, natural joints.`;

function basePrompt(p){
  const out=ownBase(p).replaceAll('\\','/');
  return {images:[templateBase(p),me('photo.jpg')],out,text:
`Use your image generation tool in EDIT mode on the FIRST attached image (the template mannequin). The SECOND attached image is a photo of the person to draw; use it only for their looks. Save the final PNG to ${out} and reply with only the saved path.

Edit: turn the mannequin into this person, drawn in the mannequin's own illustration style (not photo-real, not a photo collage):
- face: their face shape, eyes, eyebrows, nose, mouth, glasses if they wear them; a calm friendly expression looking at the viewer;
- hair: their hairstyle, length and colour (long hair falls behind the shoulders, never over the chest or arms);
- skin tone: theirs;
- body: ${describeBody(p)}. Change the body width and limb proportions only as much as this needs, keeping the same height on the canvas (head top at the same place, feet at the same place).
Keep the plain light-grey sleeveless tank top, the plain light-grey shorts and the bare feet exactly as they are (they are the base layer every garment is drawn over). No jewellery, no watch, no accessories, nothing in the hands.
${KEEP}`};
}

function itemPrompt(p,entry,n,list){
  const name=dressedName(p,entry,n,list);
  if(!name)fail(entry.cat==='bottom'?'先登記一雙鞋（cat=shoes），下身要和鞋一起畫。':'先登記一件下身（cat=bottom），鞋要和下身一起畫。');
  const out=me('raw/dressed',name).replaceAll('\\','/'),base=ownBase(p).replaceAll('\\','/');
  const desc=e=>`「${e.name}」${e.brand?' ('+e.brand+(e.model?' '+e.model:'')+')':''}`;
  const images=[ownBase(p),me('closet',entry.file)];
  let text;
  if(entry.cat==='top'||entry.cat==='outer'){
    text=`Edit: dress the figure in this ${entry.cat==='outer'?'jacket / outer layer':'top'}: ${desc(entry)}, matching the reference photo's colour, fabric, pattern, collar, buttons, pockets and details. Wear it ${entry.cat==='outer'?'closed (buttoned or zipped up)':'untucked, its hem hanging naturally over the grey shorts at its true length'}; sleeves at their true length. Only the top changes: keep the grey shorts and bare feet exactly as they are. The garment must fit this body shape naturally.`;
  }else{
    const bottomN=entry.cat==='bottom'?n:list.findIndex(e=>e.cat==='bottom')+1;
    const shoeN=entry.cat==='shoes'?n:list.findIndex(e=>e.cat==='shoes')+1;
    const bottom=list[bottomN-1],shoe=list[shoeN-1];
    images.length=1;images.push(me('closet',bottom.file),me('closet',shoe.file));
    text=`Edit: dress the figure in this bottoms garment: ${desc(bottom)} (second attached image), at its true length and fit, and these shoes: ${desc(shoe)} (third attached image). Tuck the grey tank top in so the whole waistband shows. Only the bottoms and the feet change: the tank top, arms and everything above the waist stay exactly as they are. The garment must fit this body shape naturally.`;
  }
  return {images,out,text:`Use your image generation tool in EDIT mode on the FIRST attached image ${base} (this person's own mannequin). The other attached images are only garment references (product or wardrobe photos). Save the final edited PNG to ${out} and reply with only the saved path.

${text} No bag, no accessories, nothing in the hands.
${KEEP}`};
}

async function writePrompt(name,prompt){
  await mkdir(me('prompts'),{recursive:true});
  const file=me('prompts',name);
  const body=prompt.text+'\n\nAttach, in this order:\n'+prompt.images.map((f,i)=>`${i+1}. ${rel(f)}`).join('\n')+'\nSave as: '+rel(prompt.out)+'\n';
  await writeFile(file,body);
  console.log(body);
  console.log('→ written to '+rel(file));
}

// the owner's figure must keep the template pose: same canvas, same head and feet height,
// arms held away from the body
async function checkBase(p){
  const file=ownBase(p);
  if(!existsSync(file))fail('還沒有 '+rel(file)+'：先照 me/prompts/base.txt 畫出來。');
  const read=async f=>{const {data,info}=await sharp(f).ensureAlpha().raw().toBuffer({resolveWithObject:true});return {data,W:info.width,H:info.height};};
  const own=await read(file),ref=await read(templateBase(p));
  const problems=[];
  if(own.W!==1024||own.H!==1536)problems.push(`尺寸是 ${own.W}×${own.H}，要 1024×1536`);
  const fg=(img,i)=>{const q=i*4;return img.data[q+3]>40&&Math.min(img.data[q],img.data[q+1],img.data[q+2])<244;};
  const box=img=>{let x0=1e9,y0=1e9,x1=-1,y1=-1;for(let y=0;y<img.H;y++)for(let x=0;x<img.W;x++)if(fg(img,y*img.W+x)){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}return {x0,y0,x1,y1};};
  const corners=[0,own.W-1,(own.H-1)*own.W,own.H*own.W-1].filter(i=>fg(own,i)).length;
  if(corners)problems.push('背景不是透明或純白');
  if(!problems.length){
    const a=box(own),b=box(ref),h=b.y1-b.y0;
    if(Math.abs(a.y0-b.y0)>h*.03)problems.push(`頭頂高度差 ${a.y0-b.y0}px（人台 ${b.y0}）`);
    if(Math.abs(a.y1-b.y1)>h*.02)problems.push(`腳底高度差 ${a.y1-b.y1}px（人台 ${b.y1}）`);
    if(Math.abs((a.x0+a.x1)/2-(b.x0+b.x1)/2)>own.W*.03)problems.push('人物沒有置中');
    // arms away from the torso at the waist: background between arm and body on both sides
    const y=Math.round(b.y0+h*.42);let gaps=0;
    for(const side of [-1,1]){let inside=false,gap=false;const cx=Math.round((a.x0+a.x1)/2);
      for(let x=cx;x>a.x0&&x<a.x1;x+=side){const f=fg(own,y*own.W+x);if(f&&!inside)inside=true;else if(!f&&inside){gap=true;break;}}
      if(gap)gaps++;}
    if(gaps<2)problems.push('手臂貼著身體（腰部高度看不到手臂和身體之間的空隙）');
  }
  if(problems.length){console.log('✗ 人台不合格：\n- '+problems.join('\n- ')+'\n重畫一次（同一份提示詞），再跑 check base。');process.exit(2);}
  console.log('✓ 人台合格：'+rel(file)+'。請使用者看過並確認像他本人，再開始加衣服。');
}

async function normalisePhoto(from,to,max=1600){
  if(!from||!existsSync(from))fail('找不到照片：'+from);
  await mkdir(dirname(to),{recursive:true});
  await sharp(from).rotate().resize({width:max,height:max,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality:90}).toFile(to);
}

async function status(){
  const p=profile(),list=closet(),lines=[];let next=null;
  const step=(done,text,todo)=>{lines.push((done?'✓ ':'· ')+text);if(!done&&!next)next=todo;};
  step(!!p,'身材資料 me/profile.json'+(p?`（${p.line==='m'?'男':'女'}，${p.height} cm，${p.weight} kg，${p.shape}）`:''),'問使用者性別線（男裝 m／女裝 f）、身高、體重、身形，選填肩寬、胸圍、腰圍、臀圍、腿內長、臂長，然後跑 profile。');
  step(existsSync(me('photo.jpg')),'正面照 me/photo.jpg','請使用者給一張正面、全臉、光線均勻的照片，跑 photo <檔案>。');
  step(p&&existsSync(ownBase(p)),'專屬人台 me/raw/base-'+(p?.line??'?')+'.png','跑 prompt base，照 me/prompts/base.txt 用生圖工具畫出來，再跑 check base，請使用者確認像本人。');
  step(existsSync(me('base-approved')),'使用者確認人台像本人','給使用者看人台；他說可以就建立空檔 me/base-approved。不像就調整提示詞重畫。');
  step(list.length>0,`衣服 ${list.length} 件`,'請使用者拍衣服（平放或掛著，整件入鏡），一件一件跑 add。先登記至少一雙鞋。');
  if(p)for(const [i,e] of list.entries()){const name=dressedName(p,e,i+1,list);
    step(name&&existsSync(me('raw/dressed',name)),`#${i+1} ${e.name}（${e.cat}）已畫`,`跑 prompt item ${i+1}，照提示詞畫出來。`);}
  const report=readJson(me('layers/report.json'),{});
  if(p&&list.length){const drawn=list.map((e,i)=>dressedName(p,e,i+1,list)).filter(n=>n&&existsSync(me('raw/dressed',n)));
    step(drawn.length&&drawn.every(n=>report[n]?.checked),'拆層與品檢','跑 split。');}
  step(existsSync(me('built')),'打包進 App','跑 build，再請使用者開 dist-mirror/index.html 看。');
  console.log(lines.join('\n'));
  console.log(next?'\n下一步：'+next:'\n全部完成。加新衣服時從 add 開始。');
}

const [cmd,sub]=[process.argv[2],process.argv[3]];
if(cmd==='status')await status();
else if(cmd==='profile'){
  const p={...(profile()??{}),...args};
  if(!['m','f'].includes(p.line))fail('line 要是 m（男裝）或 f（女裝）。');
  p.shape=p.shape||'regular';if(!shapes[p.shape])fail('shape 要是 '+Object.keys(shapes).join('、'));
  for(const [key,range] of Object.entries({...basics,...measurements,...extras})){
    if(p[key]===undefined||p[key]==='')continue;p[key]=Number(p[key]);
    if(!(p[key]>=range.min&&p[key]<=range.max))fail(`${range.label} 要在 ${range.min}–${range.max} 之間。`);}
  if(!p.height||!p.weight)fail('身高、體重必填。');
  await mkdir(me(),{recursive:true});await writeFile(me('profile.json'),JSON.stringify(p,null,1)+'\n');
  console.log('✓ 已存 me/profile.json；會從範本人台「'+templateType(p)+'」改畫。');
}
else if(cmd==='photo'){await normalisePhoto(plain[0]??sub,me('photo.jpg'));console.log('✓ 已存 me/photo.jpg（已轉正、去掉拍攝資訊）。');}
else if(cmd==='prompt'&&sub==='base'){const p=profile();if(!p)fail('先跑 profile。');if(!existsSync(me('photo.jpg')))fail('先跑 photo。');await writePrompt('base.txt',basePrompt(p));}
else if(cmd==='check'&&sub==='base'){const p=profile();if(!p)fail('先跑 profile。');await checkBase(p);}
else if(cmd==='add'){
  const p=profile();if(!p)fail('先跑 profile。');
  const photo=plain[0];if(!['top','outer','bottom','shoes'].includes(args.cat))fail('cat 要是 top、outer、bottom 或 shoes。');
  if(!args.name)fail('name 必填（例如 name=深藍針織Polo）。');
  const list=closet(),n=list.length+1,file=`${n}.jpg`;
  await normalisePhoto(photo,me('closet',file),1200);
  // the closet icon: the photo, square, as WebP (build looks in me/assets/items)
  await mkdir(me('assets/items'),{recursive:true});
  await sharp(me('closet',file)).resize(320,320,{fit:'contain',background:'#ffffff'}).webp({quality:82}).toFile(me('assets/items',indexOf(n)+'.webp'));
  list.push({line:args.line||p.line,cat:args.cat,name:args.name,...(args.brand?{brand:args.brand}:{}),...(args.model?{model:args.model}:{}),...(args.size?{size:args.size}:{}),file});
  await writeFile(me('closet.json'),JSON.stringify(list,null,1)+'\n');
  console.log(`✓ #${n} ${args.name} 已登記。下一步：node tools/me.mjs prompt item ${n}`);
}
else if(cmd==='prompt'&&sub==='item'){
  const p=profile(),list=closet(),n=Number(process.argv[4]);
  if(!p||!existsSync(me('base-approved')))fail('先完成人台並請使用者確認（status 會說明）。');
  if(!list[n-1])fail('沒有第 '+n+' 件，先跑 add。');
  await mkdir(me('raw/dressed'),{recursive:true});await writePrompt(`item-${n}.txt`,itemPrompt(p,list[n-1],n,list));
}
else if(cmd==='split'){
  const p=profile();if(!p)fail('先跑 profile。');
  const r=spawnSync(process.execPath,[layered('split2.mjs'),'me'],{cwd:layered(),stdio:'inherit'});
  if(r.status)fail('拆層失敗。');
  const report=readJson(me('layers/report.json'),{}),list=closet();let bad=0;
  for(const [i,e] of list.entries()){const name=dressedName(p,e,i+1,list);if(!name||!report[name])continue;
    const id=indexOf(i+1),layer=me('layers',p.line,(e.cat==='shoes'?'shoe':'')+id+'.png');
    const problems=[];if(!report[name].ok)problems.push('和人台對不齊（姿勢或位置被改動）');
    if(existsSync(layer))problems.push(...await checkLayer(layer,e.cat));else problems.push('沒有拆出圖層');
    report[name].checked=!problems.length;
    if(problems.length){bad++;console.log(`✗ #${i+1} ${e.name}：${problems.join('；')}。重畫（prompt item ${i+1}），再 split。`);}
    else console.log(`✓ #${i+1} ${e.name}`);}
  await writeFile(me('layers/report.json'),JSON.stringify(report,null,1));
  if(bad)process.exit(2);
}
else if(cmd==='build'){
  for(const [script,a] of [[layered('export.mjs'),['me']],[resolve(root,'build-mirror.mjs'),[]]]){
    const r=spawnSync(process.execPath,[script,...a],{cwd:dirname(script),stdio:'inherit'});if(r.status)fail('打包失敗：'+rel(script));}
  await writeFile(me('built'),new Date().toISOString()+'\n');
  console.log('✓ 已打包：dist-mirror/index.html（直接開檔即可）。');
}
else{console.log(readFileSync(fileURLToPath(import.meta.url),'utf8').split('\n').filter(l=>l.startsWith('//')).slice(0,11).join('\n'));process.exit(cmd?1:0);}
