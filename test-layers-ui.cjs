// Layered mannequin figures, body-type choice, worn view in free mixing and
// item size specs.
//   node test-layers-ui.cjs        (WARDROBE_LAYER_SHOTS=<dir> for screenshots)
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {mkdir}=require('node:fs/promises');
const {resolve}=require('node:path');
const {chromium}=require('playwright');

async function run(){
  const port=4331,origin='http://127.0.0.1:'+port+'/';
  const server=spawn(process.execPath,['serve.cjs'],{stdio:['ignore','pipe','inherit'],
    env:{...process.env,WARDROBE_STUDIO_PORT:String(port)}});
  let browser;
  try{
    await Promise.race([once(server.stdout,'data'),once(server,'exit').then(([code])=>{throw Error('Server exited '+code);})]);
    browser=await chromium.launch({channel:'msedge'});
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const shots=process.env.WARDROBE_LAYER_SHOTS;
    if(shots)await mkdir(shots,{recursive:true});
    const shot=async name=>{if(shots)await page.screenshot({path:resolve(shots,name+'.png'),animations:'disabled'});};
    await page.goto(origin);
    await page.waitForFunction(()=>typeof figurePlan==='function');

    // Manifest: every exported layer has art, every mannequin has a pose and head anchors.
    const manifest=await page.evaluate(()=>{
      const out={layers:0,missingArt:[],mannequins:[]};
      for(const [type,lines] of Object.entries(BodyFit.mannequins.types))for(const [line,entry] of Object.entries(lines)){
        const index=BodyFit.mannequinIndex(line,type);
        out.mannequins.push({type,line,index,pose:!!entry.pose,anchors:!!HeadFit.anchors[index]});
        for(const name of Object.keys(entry.layers)){out.layers++;if(!mannequinArt[type]?.[line]?.[name])out.missingArt.push(type+'/'+line+'/'+name);}
      }
      return out;
    });
    assert.ok(manifest.mannequins.some(m=>m.type==='regular'&&m.line==='m')&&manifest.mannequins.some(m=>m.type==='regular'&&m.line==='f'),'Both regular mannequins exist.');
    assert.deepEqual(manifest.missingArt,[],'Every layer in the manifest has art.');
    for(const m of manifest.mannequins)assert.ok(m.pose&&m.anchors,'Mannequin '+m.type+'/'+m.line+' has pose and head anchors.');

    // Body type choice: nearest available mannequin, rest warped.
    const choice=await page.evaluate(()=>{
      const all=()=>true,regular=type=>type==='regular';
      return {
        normal:BodyFit.mannequinFor('m',{height:178,weight:72,shape:'regular'},all).type,
        heavy:BodyFit.mannequinFor('m',{height:178,weight:98,shape:'soft'},all),
        light:BodyFit.mannequinFor('f',{height:164,weight:44,shape:'lean'},all),
        fallback:BodyFit.mannequinFor('m',{height:178,weight:98,shape:'soft'},regular),
        none:BodyFit.mannequinFor('m',{height:178,weight:72,shape:'regular'},()=>false),
      };
    });
    assert.equal(choice.normal,'regular');
    assert.equal(choice.heavy.type,'full');
    assert.equal(choice.heavy.profile.shape,'regular','A soft shape is used up by the full mannequin.');
    assert.ok(choice.heavy.profile.weight<80,'Weight left for warping is relative to the full mannequin.');
    assert.equal(choice.light.type,'lean');
    assert.equal(choice.fallback.type,'regular');
    assert.equal(choice.fallback.profile.weight,98,'Without a full mannequin the regular one is warped by the whole difference.');
    assert.equal(choice.none,null);

    // Plans: layered when every garment has a layer, else illustration or flat-lay.
    const plans=await page.evaluate(()=>{
      const body=line=>currentBody(line);
      const layered=[];
      for(const [j,look] of showcases.entries()){const plan=figurePlan(outfitOfLook(j),body(look.line));layered.push(plan?.type||(plan?.look!=null?'look':'none'));}
      const custom=db.items.length;
      db.items.push({n:'自訂外套',k:1,s:0,p:'m'});
      const mixed=figurePlan({a:[custom,22,42],line:'m',open:false},body('m'));
      db.items.pop();
      const openPlan=[...Object.entries(BodyFit.mannequins.types.regular?.f?.layers||{})].some(([n])=>n==='50o')
        ?figurePlan({a:[45,50,77,85],open:true,line:'f'},body('f')):null;
      return {layered,mixed,open:openPlan&&openPlan.layers.map(l=>l.name+(l.clip?'^'+l.clip:''))};
    });
    assert.ok(plans.layered.every(type=>type!=='none'),'Every curated outfit has a figure: '+plans.layered);
    assert.equal(plans.mixed,null,'An item without a layer falls back to flat-lay.');
    if(plans.open)assert.deepEqual(plans.open,['base','85','77','45^50o','50o'],'Inner top is clipped under the open outer layer.');

    // A layered stage figure is painted and wider for a heavier body.
    const layeredLook=plans.layered.findIndex(type=>type==='regular');
    const widths=await page.evaluate(async j=>{
      const outfit=outfitOfLook(j),line=outfit.line,canvas=document.createElement('canvas');
      canvas.width=340;canvas.height=BodyFit.canvasHeight;document.body.append(canvas);
      const width=async body=>{
        await renderBodyCanvas(canvas,outfit,BodyFit.profileOf(body,line),null);
        const data=canvas.getContext('2d').getImageData(0,0,340,canvas.height).data;
        let painted=0,widest=0;
        for(let y=0;y<canvas.height;y++){let row=0;for(let x=0;x<340;x++)if(data[(y*340+x)*4+3]>128)row++;painted+=row;if(y>canvas.height*.45&&y<canvas.height*.55)widest=Math.max(widest,row);}
        return {painted,widest,type:canvas.dataset.mannequin};
      };
      const base=await width(null),heavy=await width({...BodyFit.defaults[line],weight:BodyFit.defaults[line].weight*1.35,shape:'soft'});
      canvas.remove();
      return {base,heavy};
    },layeredLook>=0?layeredLook:0);
    if(layeredLook>=0){
      assert.ok(widths.base.painted>20000,'Layered figure is drawn: '+JSON.stringify(widths));
      assert.ok(widths.heavy.widest>widths.base.widest*1.08,'Heavier body is wider at the hips: '+JSON.stringify(widths));
    }

    // Free mixing: worn view toggle draws the draft on the mannequin.
    const wearable=await page.evaluate(()=>{
      for(const line of ['m','f']){
        const art=BodyFit.mannequins.types.regular?.[line]?.layers||{};
        const pick=k=>Object.keys(art).map(Number).find(i=>Number.isInteger(i)&&item(i)?.k===k&&item(i).p===line);
        const top=Object.keys(art).map(Number).find(i=>Number.isInteger(i)&&item(i)?.k<2&&item(i).p===line);
        if(top!=null&&pick(2)!=null&&pick(3)!=null)return {line,a:[top,pick(2),pick(3)]};
      }
      return null;
    });
    if(wearable){
      await page.evaluate(w=>{db.series=w.line;draft=w.a;opened=false;page=1;render();},wearable);
      await page.getByRole('button',{name:'穿上',exact:true}).click();
      await page.locator('.studio canvas[data-painted=true]').waitFor();
      await shot('01-mix-worn');
      await page.getByRole('button',{name:'平鋪',exact:true}).click();
      await page.locator('.studio .flat').waitFor();
    }

    // Size specs: edit, fit notes, saved and validated in backups.
    await page.evaluate(()=>{db.series='m';page=2;render();detail(22);});
    await page.locator('.spec-box summary').click();
    await page.fill('.spec-box [name=model]','461234');
    await page.fill('.spec-box [name=size]','L');
    await page.fill('.spec-box [name=waist]','84');
    await page.fill('.spec-box [name=inseam]','76');
    await page.click('#spec-save');
    await page.locator('.fit-notes li').first().waitFor();
    await shot('02-spec');
    const spec=await page.evaluate(()=>({stored:JSON.parse(localStorage.getItem('wearFriendsMirrorV1')).items[22].spec,notes:fitNotes(22).map(n=>n[1]),shoe:itemSpec(40).model,
      overflow:document.documentElement.scrollWidth>innerWidth}));
    assert.deepEqual(spec.stored,{model:'461234',size:'L',chart:{waist:84,inseam:76}});
    assert.equal(spec.notes.length,2);
    assert.equal(spec.shoe,'CW2288-111','Known model numbers come with the catalog.');
    assert.equal(spec.overflow,false);
    const backups=await page.evaluate(()=>{
      const good=JSON.parse(JSON.stringify(db));
      const variant=change=>{const copy=JSON.parse(JSON.stringify(db));change(copy.items[22]);return validBackup(copy);};
      return {good:validBackup(good),noSpec:variant(item=>delete item.spec),badKey:variant(item=>item.spec.chart.color=3),
        tooBig:variant(item=>item.spec.chart.waist=500),longModel:variant(item=>item.spec.model='x'.repeat(41)),extra:variant(item=>item.spec.note='x')};
    });
    assert.deepEqual(backups,{good:true,noSpec:true,badKey:false,tooBig:false,longModel:false,extra:false});
    await page.setViewportSize({width:320,height:700});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Spec form fits 320px.');

    assert.deepEqual(errors,[]);
    console.log('PASS: mannequin manifest, body-type choice and fallback, layered plans and open clipping, heavier body wider, worn view in free mixing, size specs with fit notes, backup validation, 320px.');
  }finally{
    await browser?.close();
    server.kill();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
