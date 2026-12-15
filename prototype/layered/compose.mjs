// Stacks garment layers on the mannequin and writes a review sheet:
// base | +top | +bottom | +shoes | all layers | dressed original.
//   node compose.mjs <m|f>
import sharp from 'sharp';
const g=process.argv[2];
const dir=new URL('layers/'+g+'/',import.meta.url),path=name=>new URL(name,dir).pathname.slice(1);
const {width:W,height:H}=await sharp(path('base.png')).metadata();
const stack=async names=>sharp(path('base.png')).composite(names.map(name=>({input:path(name+'.png')}))).png().toBuffer();
const panels=[
  ['人台',await sharp(path('base.png')).png().toBuffer()],
  ['+上衣',await stack(['top'])],['+褲',await stack(['bottom'])],['+鞋',await stack(['shoes'])],
  ['全套分層',await stack(['bottom','shoes','top'])],['原穿上圖',await sharp(path('dressed-aligned.png')).png().toBuffer()],
];
const scale=.45,pw=Math.round(W*scale),ph=Math.round(H*scale);
const tiles=await Promise.all(panels.map(async ([,buf])=>sharp(buf).resize(pw,ph).toBuffer()));
await sharp({create:{width:pw*panels.length,height:ph,channels:4,background:'#efe9dd'}})
  .composite(tiles.map((input,i)=>({input,left:i*pw,top:0}))).png().toFile(path('sheet.png'));
// close-ups where layers meet: waist/hem and ankles
const full=await stack(['bottom','shoes','top']);
const crop=(y,h)=>sharp(full).extract({left:Math.round(W*.2),top:Math.round(H*y),width:Math.round(W*.6),height:Math.round(H*h)}).png().toBuffer();
const [waist,feet]=await Promise.all([crop(.38,.22),crop(.82,.17)]);
await sharp(waist).png().toFile(path('closeup-waist.png'));
await sharp(feet).png().toFile(path('closeup-feet.png'));
console.log('sheet',path('sheet.png'));
