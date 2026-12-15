const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {mkdir}=require('node:fs/promises');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

async function run(){
  const port=4322,origin='http://127.0.0.1:'+port+'/';
  const server=spawn(process.execPath,['serve.cjs'],{stdio:['ignore','pipe','inherit'],
    env:{...process.env,WARDROBE_STUDIO_PORT:String(port)}});
  let browser;
  try{
    await Promise.race([once(server.stdout,'data'),once(server,'exit').then(([code])=>{throw Error('Server exited '+code);})]);
    browser=await chromium.launch({channel:'msedge'});
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin);
    const shots=process.env.WARDROBE_FIT_SHOTS;
    if(shots)await mkdir(shots,{recursive:true});
    const shot=async name=>{
      if(shots){
        await page.waitForFunction(()=>!document.getElementById('msg').textContent);
        await page.evaluate(()=>document.activeElement?.blur());
        await page.screenshot({path:resolve(shots,name+'.png'),animations:'disabled'});
      }
    };
    const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wearFriendsMirrorV1')));
    const editor=()=>page.getByRole('button',{name:'調整身形',exact:true}).click();
    const choose=async name=>{
      await page.locator('#series').click();
      await page.getByRole('button',{name,exact:true}).click();
    };
    // Reopening a saved copy of the wardrobe from before the body editor
    // must retain its chosen series and clothing statuses.
    await page.evaluate(()=>{
      const old=fresh();
      delete old.bodies;
      old.items[0].s=1;
      localStorage.setItem(key,JSON.stringify(old));
    });
    await page.reload();
    assert.equal((await stored()).bodies,undefined);
    await page.locator('.stage .person').first().evaluate(async el=>{if(el.tagName==='IMG')await el.decode();else for(let n=0;n<200&&el.dataset.painted!=='true';n++)await new Promise(r=>setTimeout(r,50));});
    await page.getByRole('button',{name:'下一套',exact:true}).click();
    await page.locator('.stage .person').first().evaluate(async el=>{if(el.tagName==='IMG')await el.decode();else for(let n=0;n<200&&el.dataset.painted!=='true';n++)await new Promise(r=>setTimeout(r,50));});
    await shot('01-original');
    await editor();
    await page.locator('#fit-preview[data-painted=true]').waitFor();
    const baseline=await page.locator('#fit-preview').evaluate(canvas=>canvas.toDataURL());
    await page.getByLabel('身高（cm）',{exact:true}).fill('184');
    await page.getByLabel('體重（kg）',{exact:true}).fill('88');
    await page.getByLabel('身形',{exact:true}).selectOption('broad');
    await page.getByText('進階比例（選填）',{exact:true}).click();
    await page.getByLabel('肩寬（cm）',{exact:true}).fill('53');
    await page.getByLabel('腿內長（cm）',{exact:true}).fill('87');
    await page.waitForFunction(old=>document.getElementById('fit-preview').toDataURL()!==old,baseline);
    assert.equal(await page.locator('#fit-preview').evaluate(node=>node.clientHeight<=node.parentElement.clientHeight),true,
      'The whole figure preview must fit inside the mirror');
    await page.locator('.fit-options').evaluate(node=>{node.scrollTop=0;});
    await shot('02-controls');
    await page.getByRole('button',{name:'套用身形',exact:true}).click();
    const applied=await stored();
    assert.equal(applied.items[0].s,1);
    assert.deepEqual(applied.bodies.m,{shape:'broad',height:184,weight:88,shoulders:53,inseam:87});
    assert.match(await page.locator('.look-panel h2').textContent(),/日系工裝/);
    await page.locator('.stage canvas[data-painted=true]').waitFor();
    await shot('03-fitted');

    await page.reload();
    await page.locator('.stage canvas[data-painted=true]').waitFor();
    await editor();
    assert.equal(await page.getByLabel('身高（cm）',{exact:true}).inputValue(),'184');
    await page.getByRole('button',{name:'預覽下一套',exact:true}).click();
    await page.locator('#fit-look-caption').getByText(/日系工裝/).waitFor();
    await page.getByRole('button',{name:'恢復預設',exact:true}).click();
    assert.equal(await page.getByLabel('身高（cm）',{exact:true}).inputValue(),'178');
    await page.getByRole('button',{name:'取消',exact:true}).click();
    assert.equal((await stored()).bodies.m.height,184,'Cancel must leave saved fit unchanged');

    await choose('女裝');
    await page.locator('.stage .person').first().evaluate(async el=>{if(el.tagName==='IMG')await el.decode();else for(let n=0;n<200&&el.dataset.painted!=='true';n++)await new Promise(r=>setTimeout(r,50));});
    await editor();
    assert.equal(await page.getByLabel('身高（cm）',{exact:true}).inputValue(),'164');
    await page.getByLabel('身形',{exact:true}).selectOption('soft');
    await page.getByRole('button',{name:'套用身形',exact:true}).click();
    await page.locator('.stage canvas[data-painted=true]').waitFor();
    await shot('04-women');
    assert.equal((await stored()).bodies.m.shape,'broad');
    assert.equal((await stored()).bodies.f.shape,'soft');
    const exported=await page.evaluate(()=>JSON.parse(localStorage.getItem(key)));
    assert.equal(await page.evaluate(value=>validBackup(value),exported),true);
    const invalid=structuredClone(exported);
    invalid.bodies.f.height='very tall';
    assert.equal(await page.evaluate(value=>validBackup(value),invalid),false);
    await page.setViewportSize({width:320,height:690});
    await editor();
    assert.equal(await page.evaluate(()=>document.querySelector('dialog').scrollWidth>document.querySelector('dialog').clientWidth),false);
    await page.getByRole('button',{name:'取消',exact:true}).click();
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    await page.locator('.stage canvas[data-painted=true]').waitFor();
    await context.setOffline(false);

    const restored=await browser.newPage({viewport:{width:390,height:844}});
    await restored.goto(origin);
    restored.once('dialog',dialog=>dialog.accept());
    await restored.locator('#file').setInputFiles({
      name:'friends-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))
    });
    await restored.locator('.stage canvas[data-painted=true]').waitFor();
    assert.equal(await restored.evaluate(()=>JSON.parse(localStorage.getItem('wearFriendsMirrorV1')).bodies.m.shoulders),53);
    const local=await browser.newPage({viewport:{width:390,height:844}});
    await local.goto(pathToFileURL(resolve('dist-mirror/index.html')).href);
    await local.getByRole('button',{name:'調整身形',exact:true}).click();
    await local.locator('#fit-preview[data-painted=true]').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS: original art, saved wardrobe compatibility, sliders and dimensions, preview swap, isolated profiles, restore/cancel, backup, 320px, offline and file entry.');
  }finally{
    await browser?.close();
    server.kill();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
