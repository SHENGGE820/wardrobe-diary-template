const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {mkdir,mkdtemp,writeFile,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {join,resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

// Stand-in photos: another outfit's painted head, enlarged on a plain
// backdrop, so the test needs no personal photo. Real photos can be given
// with WARDROBE_FACE_PHOTOS="men.jpg;women.jpg" (screenshots only).
async function makeFixture(page,donor){
  return Buffer.from((await page.evaluate(async donor=>{
    const image=new Image();image.src=lookArt[donor];await image.decode();
    const box=[95,0,150,140],zoom=7,canvas=document.createElement('canvas');
    canvas.width=box[2]*zoom;canvas.height=box[3]*zoom;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#b9c2c9';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,box[0],box[1],box[2],box[3],0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/png');
  },donor)).split(',')[1],'base64');
}

async function run(){
  const port=4323,origin='http://127.0.0.1:'+port+'/';
  const server=spawn(process.execPath,['serve.cjs'],{stdio:['ignore','pipe','inherit'],
    env:{...process.env,WARDROBE_STUDIO_PORT:String(port)}});
  let browser;
  const temp=await mkdtemp(join(tmpdir(),'wardrobe-face-'));
  try{
    await Promise.race([once(server.stdout,'data'),once(server,'exit').then(([code])=>{throw Error('Server exited '+code);})]);
    browser=await chromium.launch({channel:'msedge'});
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin);
    const shots=process.env.WARDROBE_FACE_SHOTS;
    if(shots)await mkdir(shots,{recursive:true});
    const shot=async (name,target=page)=>{
      if(!shots)return;
      await page.waitForFunction(()=>!document.getElementById('msg').textContent);
      await page.evaluate(()=>document.activeElement?.blur());
      await target.screenshot({path:resolve(shots,name+'.png'),animations:'disabled'});
    };
    const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wearFriendsMirrorV1')));
    const fixtures={};
    const real=(process.env.WARDROBE_FACE_PHOTOS||'').split(';').filter(Boolean);
    for(const [n,[line,donor]] of [['m',2],['f',6]].entries()){
      fixtures[line]=real[n]||join(temp,'front-'+line+'.png');
      if(!real[n])await writeFile(fixtures[line],await makeFixture(page,donor));
    }
    // A wardrobe saved before photo heads existed, with a body fit and a
    // diary entry, must keep both.
    await page.evaluate(()=>{
      const old=fresh();
      delete old.faces;
      old.bodies={m:{shape:'broad',height:184,weight:80}};
      old.logs['2026-12-01']=[{a:[...showcases[0].ids],t:'舊紀錄',note:'保留',open:false}];
      old.items[3].s=2;
      localStorage.setItem(key,JSON.stringify(old));
    });
    await page.reload();
    await page.locator('.stage canvas[data-painted=true]').waitFor();
    // Compares the stage figure with the same outfit and body without a
    // photo head: the head changes, nothing below the neck does.
    const headOnly=(target=page)=>target.evaluate(async()=>{
      const stageCanvas=document.querySelector('.stage canvas.fitted-person');
      const outfit=outfitFromCanvas(stageCanvas),plan=figurePlan(outfit,currentBody(outfit.line));
      const plain=document.createElement('canvas');
      plain.width=stageCanvas.width;plain.height=stageCanvas.height;
      BodyFit.draw(plain,await figureBase(plan),plan.line,plan.index,plan.profile);
      const a=stageCanvas.getContext('2d').getImageData(0,0,plain.width,plain.height).data;
      const b=plain.getContext('2d').getImageData(0,0,plain.width,plain.height).data;
      // a row counts once three pixels differ: single resampling specks are noise
      let lastRow=-1,changed=0;const perRow=new Uint16Array(plain.height);
      for(let i=0;i<a.length;i+=4){
        if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])+Math.abs(a[i+3]-b[i+3])>12){
          const y=Math.floor(i/4/plain.width);if(++perRow[y]>=3)lastRow=y;changed++;
        }
      }
      return {lastRow,changed,height:plain.height};
    });
    const headChanged=async(target=page)=>{
      const diff=await headOnly(target);
      assert.ok(diff.changed>250,'The head should change on stage: '+JSON.stringify(diff));
      // mannequin heads sit a little lower in the frame than the original illustrations
      assert.ok(diff.lastRow<diff.height*(real.length?.35:.27),'Only the head may change: '+JSON.stringify(diff));
    };

    for(const [line,label] of [['m','男裝'],['f','女裝']]){
      const n=line==='m'?0:4;
      if(line==='f'){
        await page.locator('#series').click();
        await page.getByRole('button',{name:label,exact:true}).click();
        await page.locator('.stage .person').first().evaluate(async el=>{if(el.tagName==='IMG')await el.decode();else for(let n=0;n<200&&el.dataset.painted!=='true';n++)await new Promise(r=>setTimeout(r,50));});
      }
      await page.getByRole('button',{name:'更換頭像',exact:true}).click();
      await page.getByRole('button',{name:'選擇正面照',exact:true}).waitFor();
      await page.locator('#face-file').setInputFiles(fixtures[line]);
      await page.getByText('已自動去背',{exact:false}).waitFor({timeout:60000});
      await page.locator('#face-caption').getByText('換頭預覽').waitFor();
      await shot('0'+(n+1)+'-'+line+'-auto');
      // Sliders move the head; returning them restores the preview.
      const before=await page.locator('#face-preview').evaluate(canvas=>canvas.toDataURL());
      await page.getByLabel('上下',{exact:true}).fill('6');
      await page.waitForFunction(old=>document.getElementById('face-preview').toDataURL()!==old,before);
      await page.getByLabel('上下',{exact:true}).fill('0');
      await page.waitForFunction(old=>document.getElementById('face-preview').toDataURL()===old,before);
      await page.getByRole('button',{name:'套用頭像',exact:true}).click();
      await page.locator('.stage canvas[data-painted=true]').waitFor();
      const face=(await stored()).faces[line];
      assert.match(face.img,/^data:image\/(webp|png);base64,/);
      assert.ok(face.img.length<250000,'The saved head should stay small: '+face.img.length);
      assert.equal(face.auto,true);
      assert.deepEqual(face.adjust,{size:100,x:0,y:0,angle:0});
      assert.equal(face.tone,60);
      await shot('0'+(n+2)+'-'+line+'-stage');
      await shot('0'+(n+3)+'-'+line+'-mirror',page.locator('.stage'));
      await headChanged();
      assert.equal(await page.locator('.gallery canvas.person').count(),4);
    }
    let state=await stored();
    assert.equal(state.logs['2026-12-01'][0].note,'保留');
    assert.equal(state.items[3].s,2);
    assert.equal(state.bodies.m.height,184);
    assert.notEqual(state.faces.m.img,state.faces.f.img);

    // Body changes keep the head; switching outfits repaints it.
    await page.getByRole('button',{name:'調整身形',exact:true}).click();
    await page.locator('#fit-preview[data-painted=true]').waitFor();
    await page.getByLabel('身高（cm）',{exact:true}).fill('170');
    await page.getByLabel('身形',{exact:true}).selectOption('soft');
    await page.getByRole('button',{name:'套用身形',exact:true}).click();
    await page.locator('.stage canvas[data-painted=true]').waitFor();
    await headChanged();
    await page.getByRole('button',{name:'下一套',exact:true}).click();
    await page.locator('.stage canvas[data-painted=true]').waitFor();
    await headChanged();
    await shot('09-f-body-next');

    // Reopening edits the saved head; cancelling discards changes.
    await page.getByRole('button',{name:'更換頭像',exact:true}).click();
    await page.getByText('目前的頭像',{exact:false}).waitFor();
    await page.getByLabel('大小',{exact:true}).fill('108');
    await page.getByRole('button',{name:'換回預設臉',exact:true}).click();
    await page.locator('#face-caption').getByText('預設臉').waitFor();
    await page.getByRole('button',{name:'取消',exact:true}).click();
    assert.equal((await stored()).faces.f.img,state.faces.f.img,'Cancel must keep the saved head');
    assert.equal((await stored()).faces.f.adjust.size,100);
    await page.getByRole('button',{name:'更換頭像',exact:true}).click();
    await page.locator('#face-caption').getByText('換頭預覽').waitFor();
    await page.getByLabel('大小',{exact:true}).fill('106');
    await page.getByLabel('膚色貼近插畫',{exact:true}).fill('30');
    await page.getByRole('button',{name:'套用頭像',exact:true}).click();
    await page.locator('.stage canvas[data-painted=true]').waitFor();
    state=await stored();
    assert.deepEqual([state.faces.f.adjust.size,state.faces.f.tone,state.faces.f.auto],[106,30,true]);
    assert.equal(state.faces.f.img,(await stored()).faces.f.img);

    // Switching to manual on a web address, then back to automatic.
    await page.getByRole('button',{name:'更換頭像',exact:true}).click();
    await page.locator('#face-file').setInputFiles(fixtures.f);
    await page.getByRole('button',{name:'改用手動裁切',exact:true}).click();
    await page.locator('.face-form.manual').waitFor();
    await page.getByRole('button',{name:'改回自動去背',exact:true}).click();
    await page.getByText('已自動去背',{exact:false}).waitFor();
    await page.getByRole('button',{name:'取消',exact:true}).click();

    // Backup and restore keep both heads; bad heads are refused.
    const exported=await stored();
    assert.equal(await page.evaluate(value=>validBackup(value),exported),true);
    const f=exported.faces.f;
    for(const broken of [{...f,img:'https://example.test/a.png'},{...f,tone:300},{...f,skin:[1,2]},
      {...f,adjust:{...f.adjust,size:300}},{...f,auto:'yes'},{img:f.img,tone:80,mask:'face'}]){
      assert.equal(await page.evaluate(value=>validBackup(value),{...exported,faces:{...exported.faces,f:broken}}),false,JSON.stringify(broken).slice(-80));
    }
    assert.equal(await page.evaluate(value=>validBackup(value),{...exported,faces:{x:f}}),false);
    const restored=await context.newPage();
    restored.on('pageerror',error=>errors.push(error.message));
    await restored.goto(origin);
    await restored.evaluate(()=>localStorage.clear());
    await restored.reload();
    restored.once('dialog',dialog=>dialog.accept());
    await restored.locator('#file').setInputFiles({name:'friends-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
    await restored.locator('.stage canvas[data-painted=true]').waitFor();
    const back=await restored.evaluate(()=>JSON.parse(localStorage.getItem(key)));
    assert.deepEqual(back.faces,exported.faces);
    assert.equal(back.logs['2026-12-01'][0].note,'保留');
    await restored.close();

    // Narrow screens and offline reopen.
    for(const width of [320,390]){
      await page.setViewportSize({width,height:width===320?640:844});
      await page.getByRole('button',{name:'更換頭像',exact:true}).click();
      await page.locator('#face-caption').getByText('換頭預覽').waitFor();
      assert.equal(await page.evaluate(()=>{const d=document.querySelector('dialog');return d.scrollWidth>d.clientWidth;}),false,'Face panel overflows at '+width);
      if(width===320)await shot('10-320-panel');
      await page.getByRole('button',{name:'取消',exact:true}).click();
    }
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    await page.locator('.stage canvas[data-painted=true]').waitFor();
    await headChanged();
    await context.setOffline(false);

    // One tap back to the painted face, per series.
    await page.getByRole('button',{name:'更換頭像',exact:true}).click();
    await page.getByRole('button',{name:'換回預設臉',exact:true}).click();
    await page.getByRole('button',{name:'套用頭像',exact:true}).click();
    await page.locator('.stage canvas[data-painted=true]').waitFor();
    state=await stored();
    assert.equal(state.faces.f,undefined);
    assert.ok(state.faces.m);
    assert.equal((await headOnly()).changed,0);

    // Direct file open: no detector, the head is lined up by hand.
    const local=await browser.newPage({viewport:{width:390,height:844}});
    local.on('pageerror',error=>errors.push(error.message));
    await local.goto(pathToFileURL(resolve('dist-mirror/index.html')).href);
    await local.getByRole('button',{name:'更換頭像',exact:true}).click();
    await local.locator('#face-file').setInputFiles(fixtures.m);
    await local.getByText('直接開檔時無法自動去背',{exact:false}).waitFor();
    const box=await local.locator('#face-crop').boundingBox();
    await local.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await local.mouse.down();
    await local.mouse.move(box.x+box.width/2+10,box.y+box.height/2-8,{steps:3});
    await local.mouse.up();
    if(shots)await local.screenshot({path:resolve(shots,'11-file-manual.png')});
    await local.getByRole('button',{name:'套用頭像',exact:true}).click();
    await local.locator('.stage canvas[data-painted=true]').waitFor();
    const manual=await local.evaluate(()=>JSON.parse(localStorage.getItem(key)).faces.m);
    assert.equal(manual.auto,false);
    await headChanged(local);
    assert.deepEqual(errors,[]);
    console.log('PASS: automatic face and hair cut-out for men and women, size/position sliders, body fit and outfit switch, cancel, tone, manual switch, backup validation and restore, saved diary, 320px, offline, default face, and manual crop on direct file open.');
  }finally{
    await browser?.close();
    server.kill();
    await rm(temp,{recursive:true,force:true});
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
