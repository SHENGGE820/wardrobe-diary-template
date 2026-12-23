// Trying sizes in the app: pick a size, change the body, type label numbers, and make sure
// wardrobes saved before this feature look exactly as they did.
//   node test-fit-ui.cjs        (WARDROBE_FIT_SHOTS=<folder> keeps screenshots)
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {mkdir}=require('node:fs/promises');
const {resolve}=require('node:path');
const {chromium}=require('playwright');

async function run(){
  const port=4332,origin='http://127.0.0.1:'+port+'/';
  const server=spawn(process.execPath,['serve.cjs'],{cwd:__dirname,stdio:['ignore','pipe','inherit'],env:{...process.env,WARDROBE_STUDIO_PORT:String(port)}});
  let browser;
  try{
    await Promise.race([once(server.stdout,'data'),once(server,'exit').then(([code])=>{throw Error('Server exited '+code);})]);
    browser=await chromium.launch({channel:'msedge'});
    const shots=process.env.WARDROBE_FIT_SHOTS;
    if(shots)await mkdir(shots,{recursive:true});
    const open=async(viewport,colorScheme='light')=>{
      const mobile=viewport.width<700,context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,colorScheme});
      const page=await context.newPage(),errors=[],dialogs=[];let answer=true;page.setDefaultTimeout(10000);
      page.on('pageerror',error=>errors.push(error.message));
      page.on('dialog',d=>{dialogs.push(d.message());return answer?d.accept():d.dismiss();});
      await page.goto(origin);await page.waitForFunction(()=>typeof figurePlan==='function');
      const canvas=page.locator('.studio canvas');
      return {page,errors,dialogs,canvas,context,
        answer:v=>answer=v,
        stored:()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wearFriendsMirrorV1'))),
        wear:(line,items,isOpen=false)=>page.evaluate(([line,items,isOpen])=>{db.series=line;draft=items;opened=isOpen;page=1;mixView='body';render();},[line,items,isOpen]),
        chip:(row,name)=>page.locator('.size-row').nth(row).getByRole('button',{name:new RegExp('^'+name)}),
        // the picture once it has stopped changing, as a short fingerprint
        drawn:async()=>{
          await page.locator('.studio canvas[data-painted=true]').waitFor();
          let last='',same=0;
          for(let n=0;n<80&&same<4;n++){
            const now=await canvas.evaluate(c=>c.dataset.fitted+'|'+c.toDataURL());
            same=now===last?same+1:0;last=now;await page.waitForTimeout(60);
          }
          return last;
        },
        // how many pixels of the figure are covered
        covered:()=>canvas.evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)n+=d[i]>127;return n/d.length*4;}),
        shot:async name=>{if(shots)await page.screenshot({path:resolve(shots,name+'.png'),animations:'disabled'});}};
    };

    const desktop=async()=>{
      const t=await open({width:1180,height:900}),{page,chip,drawn,stored}=t;
      // Nothing chosen: the ready-made figure, and nothing written.
      await t.wear('m',[0,22,40]);
      const plain=await drawn();
      assert.ok(!plain.startsWith('true'),'Without a size the figure stays the ready-made one.');
      assert.equal(await page.locator('.size-row').count(),2,'Both garments of this outfit offer sizes.');
      assert.equal((await stored())?.items?.[0]?.spec,undefined);
      // Picking draws the garment to size; a bigger one covers more.
      await chip(0,'M').click();
      assert.ok((await drawn()).startsWith('true'));const small=await t.covered();
      await chip(0,'XL').click();const big=await drawn(),large=await t.covered();
      assert.ok(large>small*1.005,'XL covers more than M: '+small+' '+large);
      assert.equal(await chip(0,'XL').getAttribute('aria-pressed'),'true');
      const spec=(await stored()).items[0].spec;
      assert.equal(spec.size,'XL');assert.ok(spec.chart.chest>0&&spec.chart.length>0);
      await page.locator('.size-row').nth(0).getByText('和你比',{exact:false}).waitFor();
      await t.shot('sizes-desktop');
      // It survives a reload, and picking it again takes it off.
      await page.reload();await page.waitForFunction(()=>typeof figurePlan==='function');
      await t.wear('m',[0,22,40]);assert.equal(await drawn(),big,'Same picture after a reload.');
      await chip(0,'XL').click();assert.equal(await drawn(),plain,'Back to the ready-made figure.');
      assert.equal((await stored()).items[0].spec,undefined);
      // The body editor changes picture and verdict together.
      await chip(1,'M').click();const before=await drawn(),wasTag=await chip(1,'M').innerText();
      await page.locator('.size-panel').getByRole('button',{name:'輸入身高體重'}).click();
      await page.locator('#fit-preview[data-painted=true]').waitFor();
      await page.getByLabel('身高（cm）',{exact:true}).fill('170');await page.getByLabel('體重（kg）',{exact:true}).fill('84');
      await page.getByRole('button',{name:'套用身形'}).click();
      await page.locator('.size-body').getByText('170 cm · 84 kg',{exact:false}).waitFor();
      assert.notEqual(await drawn(),before);
      const nowTag=await chip(1,'M').innerText();
      assert.notEqual(nowTag,wasTag,'M trousers fit differently 12 kg later.');
      assert.match(nowTag,/緊|穿不下/);
      // Outside the measured bodies the old figure is used and the page says so.
      await page.evaluate(()=>save(()=>{db.bodies={...db.bodies,m:{height:170,weight:120,shape:'regular'}};}));
      await t.wear('m',[0,22,40]);assert.ok(!(await drawn()).startsWith('true'));
      await page.locator('.size-panel .warn').getByText('公斤',{exact:false}).waitFor();
      // Clothes that would not close are marked next to the picture.
      await page.evaluate(()=>save(()=>{db.bodies.m={height:178,weight:98,shape:'belly'in BodyFit.shapes?'belly':'regular',waist:112};}));
      await t.wear('m',[0,22,40]);await drawn();
      assert.match(await chip(1,'M').innerText(),/穿不下/);
      await page.locator('.size-warn').getByText('示意',{exact:false}).waitFor();
      // Numbers from a label: kept, drawn, and only replaced after asking.
      await page.evaluate(()=>save(()=>{delete db.bodies.m;const chart=fitChart(0,'M');db.items[0].spec={size:'M 吊牌',chart:{...chart,chest:chart.chest+2}};}));
      await t.wear('m',[0,22,40]);const own=await drawn();assert.ok(own.startsWith('true'));
      t.answer(false);await chip(0,'L').click();assert.equal(t.dialogs.length,1);assert.match(t.dialogs[0],/已經有你填的尺寸/);
      assert.equal((await stored()).items[0].spec.size,'M 吊牌');
      t.answer(true);await chip(0,'L').click();assert.equal(t.dialogs.length,2);assert.equal((await stored()).items[0].spec.size,'L');
      // Numbers of a very different garment are kept but not drawn.
      await page.evaluate(()=>save(()=>{db.items[0].spec={chart:{length:30,chest:20,shoulder:15,sleeve:5}};delete db.items[22].spec;}));
      await t.wear('m',[0,22,40]);assert.ok(!(await drawn()).startsWith('true'),'A child-size chart is not stretched onto the drawing.');
      assert.equal((await stored()).items[0].spec.chart.chest,20);
      assert.deepEqual(t.errors,[]);await t.context.close();
    };

    const jacketAndSkirt=async()=>{
      const t=await open({width:1180,height:900}),{page,chip,drawn}=t;
      // Buttoned up the jacket is the ready-made drawing and the page says how to see sizes.
      await t.wear('m',[0,8,22,41],false);await chip(1,'L').click();
      await page.locator('.size-row').nth(1).getByText('敞開',{exact:false}).waitFor();
      assert.ok(!(await drawn()).startsWith('true'));
      await t.wear('m',[0,8,22,41],true);const l=await drawn();assert.ok(l.startsWith('true'));
      await chip(1,'M').click();assert.notEqual(await drawn(),l);
      // Women: shirt over a skirt, each with its own size.
      await t.wear('f',[52,73,85]);await chip(0,'M').click();await chip(1,'S').click();
      const s=await drawn();assert.ok(s.startsWith('true'));
      await chip(1,'XL').click();assert.notEqual(await drawn(),s);
      const spec=(await t.stored()).items[73].spec;assert.equal(spec.size,'XL');
      // A tee and jeans, both to size, on a body typed in; the label numbers of jeans need no rise.
      await t.wear('f',[44,65,85]);await chip(0,'S').click();await chip(1,'M').click();
      const slim=await drawn(),room=await t.covered();assert.ok(slim.startsWith('true'));
      await chip(0,'XL').click();await chip(1,'XL').click();assert.notEqual(await drawn(),slim);
      assert.ok(await t.covered()>room*1.01,'Bigger tee and jeans cover more.');
      await t.shot('sizes-tee-jeans');
      assert.deepEqual(Object.keys((await t.stored()).items[65].spec.chart).sort(),['hem','hip','length','thigh','waist']);
      // Every pairing of the eight with everything else that can be worn with it gets a figure.
      const missing=await page.evaluate(()=>{
        const bad=[];
        for(const i of Object.keys(fitItems).map(Number)){
          db.items[i].spec={size:'M',chart:fitChart(i,'M')};
          const line=item(i).p,bottom=item(i).k===2;
          for(let n=0;n<88;n++){
            if(item(n).p!==line||item(n).k===3||(item(n).k===2)===bottom)continue;
            for(const isOpen of [false,true]){
              const a=[i,n,line==='m'?40:85].sort((x,y)=>x-y),plan=figurePlan({a,open:isOpen,line},currentBody(line));
              if(!plan||(i!==8&&!plan.fitted))bad.push([i,n,isOpen]);
            }
          }
        }
        return bad;
      });
      assert.deepEqual(missing,[]);
      // The item's own page shows the same chips and where the numbers come from.
      await page.evaluate(()=>detail(22));
      const box=page.locator('#pop');await box.locator('.size-chips').first().waitFor();
      assert.match(await box.locator('a[href*="caco.com.tw"]').first().getAttribute('href'),/^https:/);
      assert.deepEqual(t.errors,[]);await t.context.close();
    };

    const oldData=async()=>{
      const t=await open({width:390,height:844},'dark'),{page,drawn,stored}=t;
      // A wardrobe saved before sizes existed: same figure for every outfit, and still a valid backup.
      const same=await page.evaluate(async()=>{
        const old=fresh();old.bodies={m:{height:172,weight:68,shape:'regular'}};old.items[20].spec={model:'A1',size:'L',chart:{waist:84,inseam:76}};
        localStorage.setItem(key,JSON.stringify(old));
        return old.items[20].spec;
      });
      await page.reload();await page.waitForFunction(()=>typeof figurePlan==='function');
      assert.deepEqual((await stored()).items[20].spec,same);
      await t.wear('m',[0,22,40]);assert.ok(!(await drawn()).startsWith('true'));
      assert.equal(await page.evaluate(()=>[[0,22,40],[2,30,41],[10,22,42]].every(a=>!figurePlan({a,open:false,line:'m'},currentBody('m')).fitted)),true);
      await t.chip(0,'M').click();assert.ok((await drawn()).startsWith('true'));
      const valid=await page.evaluate(()=>{const copy=JSON.parse(localStorage.getItem(key));return Object.values(copy.items).every(i=>!i.spec||specIsValid(i.spec));});
      assert.equal(valid,true,'What is stored passes the check used when a backup is read.');
      const wide=()=>page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
      assert.equal(await wide(),false);await t.shot('sizes-phone-dark');
      // Small targets and sideways scrolling on the narrowest phone.
      await page.setViewportSize({width:320,height:568});await page.waitForTimeout(200);assert.equal(await wide(),false);
      const least=await page.locator('.size-chips button').evaluateAll(list=>Math.min(...list.map(b=>Math.min(b.offsetWidth,b.offsetHeight))));
      assert.ok(least>=40,'Size buttons can be tapped: '+least);
      assert.deepEqual(t.errors,[]);await t.context.close();
    };

    await Promise.all([desktop(),jacketAndSkirt(),oldData()]);
    console.log('PASS: sizes picked, stored, removed and replaced with consent; body changes picture and verdict; range and 穿不下 notes; open jacket; skirt; every pairing; old wardrobes unchanged; 320 px.');
  }finally{await browser?.close();server.kill();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
