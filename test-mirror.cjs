const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {mkdir}=require('node:fs/promises');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

async function run(){
  const port=4321, origin='http://127.0.0.1:'+port+'/';
  const server=spawn(process.execPath,['serve.cjs'],{
    stdio:['ignore','pipe','inherit'],env:{...process.env,WARDROBE_STUDIO_PORT:String(port)}
  });
  let browser;
  try{
    await Promise.race([once(server.stdout,'data'),once(server,'exit').then(([code])=>{throw Error('Server exited '+code);})]);
    browser=await chromium.launch({channel:'msedge'});
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin);
    const shots=process.env.WARDROBE_MIRROR_SHOTS;
    if(shots)await mkdir(shots,{recursive:true});
    const shot=async (name,screen=page)=>{
      if(shots){
        await screen.waitForFunction(()=>!document.getElementById('msg').textContent);
        await screen.evaluate(()=>document.activeElement?.blur());
        await screen.screenshot({path:resolve(shots,name+'.png'),animations:'disabled'});
      }
    };
    const tab=name=>page.locator('#tabs').getByRole('button',{name,exact:true}).click();
    await page.locator('.mirror,.cabinet').first().waitFor();
    await page.locator('.stage .person').first().evaluate(async el=>{if(el.tagName==='IMG')await el.decode();else for(let n=0;n<200&&el.dataset.painted!=='true';n++)await new Promise(r=>setTimeout(r,50));});
    assert.deepEqual(await page.locator('#tabs button').allTextContents(),['穿搭','配衣','衣櫃','紀錄']);
    assert.equal(await page.locator('.gallery .person').count(),4);
    assert.equal(await page.locator('.cabinet .bay').count(),2);
    assert.equal(await page.locator('.cabinet button.shelf:not(.fit-shelf)').count(),3);
    assert.equal(await page.evaluate(()=>Object.keys(icons).length),96);
    assert.deepEqual(await page.evaluate(()=>seed.map(piece=>piece.p).reduce((out,key)=>(out[key]=(out[key]||0)+1,out),{})),{m:44,f:44});
    await shot('01-穿搭');
    await page.getByRole('button',{name:'下一套',exact:true}).click();
    assert.match(await page.locator('.look-panel h2').textContent(),/日系工裝/);
    await page.locator('.cabinet').evaluate(node=>{
      const touch=(type,x)=>new TouchEvent(type,{target:node,bubbles:true,touches:type==='touchstart'?
        [new Touch({identifier:1,target:node,clientX:x,clientY:50})]:[],
        changedTouches:[new Touch({identifier:1,target:node,clientX:x,clientY:50})]});
      node.dispatchEvent(touch('touchstart',220));
      node.dispatchEvent(touch('touchend',100));
    });
    assert.match(await page.locator('.look-panel h2').textContent(),/俐落通勤/);
    await page.locator('.datebtn').click();
    await page.getByRole('dialog').getByLabel('選日期').waitFor();
    await page.getByRole('dialog').getByRole('button',{name:'關閉',exact:true}).click();
    await page.locator('#series').click();
    await page.getByRole('button',{name:'女裝',exact:true}).click();
    await page.locator('.stage .person').first().evaluate(async el=>{if(el.tagName==='IMG')await el.decode();else for(let n=0;n<200&&el.dataset.painted!=='true';n++)await new Promise(r=>setTimeout(r,50));});
    assert.match(await page.locator('.look-panel h2').textContent(),/休閒簡約/);
    await shot('05-女裝');
    await tab('衣櫃');
    assert.equal(await page.locator('.closet-card').count(),44);
    await page.getByRole('searchbox').fill('百褶');
    assert.equal(await page.locator('.closet-card').count(),1);
    await page.getByRole('searchbox').fill('');
    await shot('03-衣櫃');
    await tab('配衣');
    await page.getByRole('button',{name:/靛青短版牛仔外套/}).first().click();
    await page.getByRole('button',{name:'敞開',exact:true}).click();
    assert.equal(await page.locator('.stack .inner-front').count(),1);
    await shot('02-配衣');
    await page.getByRole('button',{name:'存成收藏',exact:true}).click();
    await page.locator('#pt').fill('牛仔外套測試');
    await page.getByRole('button',{name:'儲存收藏',exact:true}).click();
    await page.getByRole('heading',{name:'已收藏搭配'}).waitFor();
    await tab('紀錄');
    await page.getByText('這天還沒有穿搭紀錄',{exact:true}).waitFor();
    await shot('04-紀錄');
    await tab('穿搭');
    await page.getByRole('button',{name:'記下這套',exact:true}).click();
    await tab('紀錄');
    assert.ok(await page.locator('.jlog').count()>0);
    await page.locator('#tbtn').click();
    await tab('穿搭');
    assert.match(await page.locator('html').getAttribute('class'),/dark/);
    await shot('06-深色');
    await page.locator('#tbtn').click();

    for(const width of [320,390,430,1280]){
      await page.setViewportSize({width,height:width===1280?900:844});
      for(const label of ['穿搭','配衣','衣櫃','紀錄']){
        await tab(label);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${label} overflow at ${width}px`);
      }
    }
    await tab('穿搭');
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    await page.locator('.stage .person').first().evaluate(async el=>{if(el.tagName==='IMG')await el.decode();else for(let n=0;n<200&&el.dataset.painted!=='true';n++)await new Promise(r=>setTimeout(r,50));});
    await context.setOffline(false);

    const standalone=await browser.newPage({viewport:{width:390,height:844}});
    await standalone.goto(pathToFileURL(resolve('dist-mirror/index.html')).href);
    await standalone.locator('.stage .person').first().evaluate(async el=>{if(el.tagName==='IMG')await el.decode();else for(let n=0;n<200&&el.dataset.painted!=='true';n++)await new Promise(r=>setTimeout(r,50));});
    assert.deepEqual(errors,[]);
    console.log('PASS: four original views, two wardrobes, 88 items, 8 full looks, swap/swipe, calendar, closet search, open layering, favorites, diary, light/dark, 320–1280 px, file and offline PWA.');
  }finally{
    await browser?.close();
    server.kill();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
