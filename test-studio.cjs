const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {mkdir}=require('node:fs/promises');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const port=4318;
const url='http://127.0.0.1:'+port+'/';

async function run() {
  const server=spawn(process.execPath,['serve.cjs','--prototype'],{stdio:['ignore','pipe','pipe'],env:{...process.env,WARDROBE_STUDIO_PORT:String(port)}});
  let browser;
  try {
    await Promise.race([
      once(server.stdout,'data'),
      once(server,'exit').then(([code])=>{throw new Error('Preview server exited: '+code);}),
    ]);
    browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']});
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const shots=process.env.WARDROBE_STUDIO_SHOTS;
    if(shots) await mkdir(shots,{recursive:true});
    const snap=async (name,scope=page)=>{
      if(shots) await scope.screenshot({path:resolve(shots,name+'.png'),animations:'disabled'});
    };
    const active=()=>page.locator('section.standalone:not([hidden])');
    const tab=async label=>page.getByRole('navigation',{name:'主選單'}).getByRole('button',{name:label,exact:true}).click();
    await page.goto(url);
    await page.locator('#rack-items .piece').first().waitFor();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.locator('#avatar').isVisible(),true,'The illustrated figure should be visible');
    assert.equal(await page.evaluate(()=>new Uint32Array(document.querySelector('#avatar').getContext('2d')
      .getImageData(0,0,document.querySelector('#avatar').width,document.querySelector('#avatar').height).data.buffer).some(Boolean)),true);
    assert.equal(await page.locator('#rack-items .piece').count(),20);
    await snap('01-studio-mobile');

    const overflow=async current=>assert.equal(await current.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await overflow(page);
    await page.getByRole('button',{name:'調整人台'}).click();
    await page.getByLabel('預設人台',{exact:true}).selectOption('f');
    await page.getByLabel('身高（cm）',{exact:true}).fill('168');
    await page.getByLabel('體重（kg）',{exact:true}).fill('67');
    await page.getByLabel('身形',{exact:true}).selectOption('athletic');
    await page.getByText('選填更多身體尺寸',{exact:true}).click();
    await page.getByLabel('腿內長（cm）',{exact:true}).fill('78');
    await page.getByLabel('肩寬（cm）',{exact:true}).fill('42');
    await snap('02-body');
    await page.getByRole('button',{name:'套用人台'}).click();
    assert.match(await page.locator('#body-caption').textContent(),/女生.*168 cm.*67 kg.*肩背較寬/);
    const stored=async ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wardrobeFriendsStudioV1')));
    assert.equal((await stored()).bodies.f.inseam,78);
    await page.getByRole('button',{name:'下一套穿搭',exact:true}).click();
    assert.match((await stored()).outfit.top,/^f-top-/);
    await page.getByRole('button',{name:'上一套穿搭',exact:true}).click();
    await page.getByRole('button',{name:'看臉',exact:true}).click();
    await page.getByRole('button',{name:'看全身',exact:true}).click();

    if(process.env.WARDROBE_FACE_FIXTURE) {
      await page.getByRole('button',{name:'調整人台'}).click();
      await page.getByRole('button',{name:'編輯頭像照片'}).click();
      await page.locator('#portrait-file').setInputFiles(process.env.WARDROBE_FACE_FIXTURE);
      await page.getByText(/已定位人臉/).waitFor({timeout:40000});
      await page.getByLabel('裁切臉型').selectOption('heart');
      await page.getByLabel('大小',{exact:true}).fill('110');
      await snap('03-crop');
      await page.getByRole('button',{name:'套用頭像'}).click();
      const state=await stored();
      assert.match(state.portraits.f,/^data:image\/webp/);
      assert.equal(state.bodies.f.face,'heart');
      await page.getByRole('button',{name:'看臉',exact:true}).click();
      await snap('head-fitted-internal');
      await page.getByRole('button',{name:'看全身',exact:true}).click();
      await page.reload();
      await page.getByRole('button',{name:'調整人台'}).click();
      await page.getByRole('button',{name:'編輯頭像照片'}).click();
      await page.getByRole('img',{name:'目前頭像'}).waitFor();
      await page.getByRole('button',{name:'使用預設臉模'}).click();
      assert.equal((await stored()).portraits.f,'');
    }

    await tab('衣櫥');
    for(const profile of ['m','f']) {
      await active().getByLabel('衣櫥系列').selectOption(profile);
      for(const [category,count] of [['上衣',20],['下身',20],['鞋子',4]]) {
        await active().getByRole('button',{name:category,exact:true}).click();
        assert.equal(await active().locator('.piece').count(),count,profile+' '+category);
      }
    }
    await active().getByRole('button',{name:'下身',exact:true}).click();
    await active().getByRole('searchbox').fill('百褶');
    assert.equal(await active().locator('.piece').count(),1);
    await active().getByRole('button',{name:/^灰杏百褶中長裙/}).click();
    await active().getByRole('searchbox').fill('');
    await snap('04-closet');
    await tab('試衣間');
    assert.match(await page.locator('#wearing').textContent(),/灰杏百褶中長裙/);

    await page.getByRole('button',{name:'收藏這套'}).click();
    await page.getByLabel('穿搭名稱').fill('週末逛街');
    await page.getByRole('button',{name:'加入收藏',exact:true}).click();
    await tab('收藏');
    await page.getByRole('heading',{name:'週末逛街'}).waitFor();
    await snap('05-saved');
    await page.getByRole('button',{name:'重穿',exact:true}).click();
    await page.getByRole('button',{name:'記下穿搭'}).click();
    await page.getByLabel('穿搭名稱').fill('週末出門');
    await page.getByRole('button',{name:'儲存紀錄',exact:true}).click();
    await tab('紀錄');
    await page.getByRole('heading',{name:'週末出門'}).waitFor();

    await tab('衣櫥');
    await page.getByRole('button',{name:'新增單品'}).click();
    await page.getByLabel('品名').fill('我的白T');
    await page.getByLabel('類別',{exact:true}).selectOption('top');
    await page.getByRole('button',{name:'加入衣櫥'}).click();
    assert.equal(await active().locator('.piece').count(),1);
    await active().getByRole('button',{name:/^我的白T/}).click();

    await page.getByRole('button',{name:'設定與備份'}).click();
    await page.getByRole('button',{name:'深色模式'}).click();
    await page.getByRole('button',{name:'關閉',exact:true}).click();
    await tab('試衣間');
    await snap('06-dark');
    const desktop=await context.newPage({viewport:{width:1280,height:880}});
    await desktop.setViewportSize({width:1280,height:880});
    await desktop.goto(url);
    await desktop.locator('#rack-items .piece').first().waitFor();
    await snap('07-desktop',desktop);
    await overflow(desktop);
    const presentation=await browser.newPage({viewport:{width:1240,height:935}});
    await presentation.goto(url);
    await presentation.locator('#rack-items .piece').first().waitFor();
    await presentation.getByRole('button',{name:/^天藍牛津襯衫/}).click();
    await presentation.locator('#rack-tools').getByRole('button',{name:'下身',exact:true}).click();
    await presentation.getByRole('button',{name:/^水洗藍寬直牛仔褲/}).click();
    await snap('08-preview',presentation);
    await page.setViewportSize({width:320,height:690});
    await overflow(page);
    for(const label of ['衣櫥','收藏','紀錄','試衣間']){await tab(label);await overflow(page);}

    await page.evaluate(()=>navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('heading',{name:'試衣間'}).waitFor();
    assert.equal(await page.locator('#avatar').isVisible(),true);
    await context.setOffline(false);
    const local=await browser.newPage({viewport:{width:390,height:844}});
    await local.goto(pathToFileURL(resolve('dist/index.html')).href);
    await local.locator('#rack-items .piece').first().waitFor();
    assert.equal(await local.locator('#rack-items .piece').count(),20);
    if(process.env.WARDROBE_FACE_FIXTURE) {
      await local.getByRole('button',{name:'調整人台'}).click();
      await local.getByRole('button',{name:'編輯頭像照片'}).click();
      await local.locator('#portrait-file').setInputFiles(process.env.WARDROBE_FACE_FIXTURE);
      await local.getByText(/你仍可手動裁切/).waitFor();
      await local.getByRole('button',{name:'套用頭像'}).click();
      assert.match(await local.evaluate(()=>JSON.parse(localStorage.getItem('wardrobeFriendsStudioV1')).portraits.m),/^data:image\//);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: 88 garments/shoes, illustrated figure, instant outfits, fit data, '+(process.env.WARDROBE_FACE_FIXTURE?'local face detection and crop, ':'')+
      'wardrobe, custom items, favorites, diary, themes, 320/390/1280 px, file route, offline PWA.');
  } finally {
    await browser?.close();
    server.kill();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
