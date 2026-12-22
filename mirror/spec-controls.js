// Model number, size and size-chart measurements per item, with a fit note
// against the saved body. Stored as db.items[i].spec; all fields optional.
const fieldsOf=i=>fitItems[i]?.fields??specFields[specKind(i)];
const specKind=i=>item(i).k<2?'top':item(i).k===2?'bottom':item(i).k===3?'shoes':null;
function specIsValid(spec){
  if(spec===undefined)return true;
  if(!spec||typeof spec!=='object'||Array.isArray(spec))return false;
  const keys=['model','size','chart'];
  if(!Object.keys(spec).every(key=>keys.includes(key)))return false;
  if(spec.model!==undefined&&(typeof spec.model!=='string'||spec.model.length>40))return false;
  if(spec.size!==undefined&&(typeof spec.size!=='string'||spec.size.length>12))return false;
  if(spec.chart!==undefined){
    const names=[...Object.values(specFields),...Object.values(fitItems).map(fit=>fit.fields)].flat().map(([key])=>key);
    if(!spec.chart||typeof spec.chart!=='object'||Array.isArray(spec.chart))return false;
    if(!Object.entries(spec.chart).every(([key,value])=>names.includes(key)&&Number.isFinite(value)&&value>0&&value<=200))return false;
  }
  return true;
}
function itemSpec(i){
  const own=item(i).spec||{};
  return {model:own.model??seed[i]?.model??'',size:own.size??'',chart:{...own.chart}};
}
// Fit notes compare garment measurements with the body (saved or estimated).
function fitNotes(i){
  const spec=itemSpec(i),chart=spec.chart,line=item(i).p,body=db.bodies?.[line];
  const est=key=>BodyFit.estimate(line,body,key),notes=[];
  const sized=fitItems[i]&&fitSize(i),verdict=sized&&fitVerdict(i,sized.cm);
  if(verdict)return [[verdict.text,verdict.tag],...(verdict.length?[[verdict.length,'長度']]:[])];
  if(specKind(i)==='top'){
    if(chart.chest){
      const ease=chart.chest*2-est('chest');
      notes.push(['胸圍鬆份 '+(ease>0?'+':'')+ease.toFixed(0)+' cm',ease<4?'偏緊':ease<12?'合身':ease<24?'寬鬆':'Oversize']);
    }
    if(chart.shoulder){
      const diff=chart.shoulder-est('shoulders');
      notes.push(['肩線 '+(diff>0?'+':'')+diff.toFixed(1)+' cm',diff<-1.5?'肩線偏窄':diff<=3?'肩線剛好':'落肩']);
    }
  }
  if(specKind(i)==='bottom'){
    if(chart.waist){
      const diff=chart.waist-est('waist');
      notes.push(['腰圍 '+(diff>0?'+':'')+diff.toFixed(0)+' cm',diff<-1?'偏緊':diff<=4?'合身':'偏鬆，可能要繫皮帶']);
    }
    if(chart.hip){
      const ease=chart.hip-est('hips');
      notes.push(['臀圍鬆份 '+(ease>0?'+':'')+ease.toFixed(0)+' cm',ease<2?'偏緊':ease<10?'合身':'寬鬆']);
    }
    if(chart.inseam){
      const diff=chart.inseam-est('inseam');
      notes.push(['褲長 '+(diff>0?'+':'')+diff.toFixed(0)+' cm',diff<-8?'九分或短褲長度':diff<-3?'略短，會露腳踝':diff<=4?'長度剛好':'偏長，褲腳會堆疊']);
    }
  }
  return notes;
}
function specSection(i){
  const kind=specKind(i);if(!kind)return '';
  const spec=itemSpec(i),line=item(i).p;
  const field=([key,label])=>'<label class=spec-field><span>'+label+'</span><input type=number inputmode=decimal min=1 max=200 step=0.5 name="'+key+'" value="'+(spec.chart[key]??'')+'" placeholder="cm"></label>';
  const notes=fitNotes(i),fit=fitItems[i];
  const bodyNote=db.bodies?.[line]?'依你設定的身形比對':'尚未設定身形，先用預設身形估算';
  return '<details class=spec-box'+(spec.model||spec.size||Object.keys(spec.chart).length?' open':'')+'><summary>型號與尺寸'+(fit?'（可試尺碼）':'')+'</summary>'+
    (fit?sizeChips(i)+'<p class=spec-hint>點尺碼會帶入同類商品的<a target="_blank" rel="noopener noreferrer" href="'+fit.source+'">官方尺寸表</a>。有自己的吊牌時，把下面的數字改成你的，人台會照著畫。</p>':'')+
    (fit&&!fitWho(line,db.bodies?.[line])?'<p class=spec-hint>'+rangeNote(line,db.bodies?.[line])+'</p>':'')+'<div class=spec-grid>'+
    '<label class=spec-field><span>型號／品號</span><input name=model maxlength=40 value="'+esc(spec.model)+'" placeholder="例：吊牌或官網上的編號"></label>'+
    '<label class=spec-field><span>尺碼</span><input name=size maxlength=12 value="'+esc(spec.size)+'" placeholder="'+(kind==='shoes'?'例：26.5':'例：M')+'"></label>'+
    fieldsOf(i).map(field).join('')+'</div>'+
    (specFields[kind].length?'<p class=spec-hint>尺寸表數字可在官網商品頁「尺寸表」找到。'+bodyNote+'。</p>':'')+
    '<ul class=fit-notes>'+notes.map(([value,verdict])=>'<li><b>'+verdict+'</b> '+value+'</li>').join('')+'</ul>'+
    '<div class=actions><button type=button class=main id=spec-save>儲存尺寸</button></div></details>';
}
function bindSpec(i){
  const button=$('spec-save');if(!button)return;
  button.onclick=()=>{
    const box=button.closest('.spec-box'),value=name=>box.querySelector('[name="'+name+'"]');
    const shown=fieldsOf(i).map(([key])=>key);
    const chart=Object.fromEntries(Object.entries(itemSpec(i).chart).filter(([key])=>!shown.includes(key)));
    for(const key of shown){const input=value(key);if(input.value!==''&&input.validity.valid)chart[key]=input.valueAsNumber;}
    const spec={};
    const model=value('model').value.trim(),size=value('size').value.trim();
    if(model&&model!==seed[i]?.model)spec.model=model;
    if(!model&&seed[i]?.model)spec.model='';
    if(size)spec.size=size;
    if(Object.keys(chart).length)spec.chart=chart;
    if(!specIsValid(spec))return alert('尺寸格式不正確。');
    save(()=>{if(Object.keys(spec).length)db.items[i].spec=spec;else delete db.items[i].spec;});
    detail(i);
  };
}
