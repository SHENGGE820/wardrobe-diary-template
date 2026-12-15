import {existsSync,readFileSync} from 'node:fs';
import {catalog} from '../studio/catalog.js';

const indexById=new Map(catalog.map((item,index)=>[item.id,index]));
const ids=keys=>keys.map(key=>{
  if(!indexById.has(key))throw new Error('Unknown wardrobe item '+key);
  return indexById.get(key);
});
const curated=[
  ['m','日系輕熟','海軍藍 Polo 配沙色直筒褲，鞋面用白色收乾淨。','上班','夏',['m-top-12','m-bottom-3','m-shoes-1']],
  ['m','日系工裝','軍綠工作襯衫單穿，袖口反摺一次。','外出','夏',['m-top-6','m-bottom-1','m-shoes-2']],
  ['m','俐落通勤','牛津襯衫搭打褶寬褲，褲腳自然落在鞋面。','上班','冬',['m-top-11','m-bottom-11','m-shoes-3']],
  ['m','週末街頭','酒紅大學 T 搭弧形水洗牛仔褲，配灰色復古跑鞋。','外出','冬',['m-top-16','m-bottom-16','m-shoes-4']],
  ['f','休閒簡約','奶油白 T 前襬稍微紮進牛仔褲，讓高腰線露出來。','外出','夏',['f-top-1','f-bottom-1','f-shoes-1']],
  ['f','日系工裝','短版牛仔外套搭苔綠繭型工裝褲，袖口反摺一次。','外出','冬',['f-top-7','f-bottom-6','f-shoes-3']],
  ['f','俐落通勤','府綢襯衫搭海軍藍九分褲，衣襬留一半在外。','上班','夏',['f-top-11','f-bottom-12','f-shoes-2']],
  ['f','日系輕熟','榛果色針織配灰杏百褶裙，用白鞋保持輕快。','上班','冬',['f-top-5','f-bottom-15','f-shoes-4']],
];
// Model numbers only where the product page identifies them.
const models={
  'm|Air Force 1 ’07｜全白':'CW2288-111','f|Air Force 1 ’07｜全白':'DD8959-100',
  'm|Samba OG｜白黑':'B75806','f|Samba OG｜白黑':'B75806',
  'm|Chuck 70｜黑白':'162058C','m|574 Core｜灰白':'ML574EVG',
};
export const items=catalog.map(({name,cut,category,line,source,brand})=>({
  n:name,k:category==='top'?(['work','hood','cardigan'].includes(cut)?1:0):category==='bottom'?2:3,
  s:0,p:line,cut,source,brand,...(models[line+'|'+name]?{model:models[line+'|'+name]}:{}),
  ...(['tee','pocket','crop'].includes(cut)?{u:true}:{}),
}));
// The owner's own clothes (me/closet.json, written by tools/me.mjs; see AGENTS.md) follow the
// built-in items, in the order they were added, so their index never changes.
const kinds={top:0,outer:1,bottom:2,shoes:3};
for(const own of readOwnCloset())items.push({n:own.name,k:kinds[own.cat],s:0,p:own.line,cut:own.cat,own:true,
  ...(own.brand?{brand:own.brand}:{}),...(own.model?{model:own.model}:{})});
function readOwnCloset(){
  const file=new URL('../me/closet.json',import.meta.url);
  if(!existsSync(file))return [];
  const list=JSON.parse(readFileSync(file,'utf8'));
  if(!Array.isArray(list)||!list.every(own=>own&&typeof own.name==='string'&&own.name&&['m','f'].includes(own.line)&&own.cat in kinds))
    throw new Error('me/closet.json: every entry needs a name, line m|f and cat top|outer|bottom|shoes.');
  return list;
}
export const looks=curated.map(([line,title,tip,g,s,keys])=>({line,title,tip,g,s,ids:ids(keys)}));
export const featured=looks.flatMap(look=>look.ids);
export const rainLooks=[
  ['m','外出','軍綠九分搭配','搭降落傘褲和好擦拭的皮革風休閒鞋。',['m-top-6','m-bottom-8','m-shoes-2']],
  ['m','上班','藍灰短褲腳','深藍九分褲留出腳踝，減少褲腳接觸積水。',['m-top-11','m-bottom-12','m-shoes-1']],
  ['f','外出','灰藍短褲腳','用工裝短褲搭低筒鞋，視雨勢換上自己的雨鞋。',['f-top-7','f-bottom-9','f-shoes-1']],
  ['f','上班','白襯衫和九分褲','九分長度露出鞋口，較好整理下襬。',['f-top-11','f-bottom-12','f-shoes-4']],
].map(([line,s,t,tip,keys])=>({line,g:'雨天',s,t,tip,a:ids(keys),open:false}));
