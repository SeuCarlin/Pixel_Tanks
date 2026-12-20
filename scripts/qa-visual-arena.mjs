import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch(), errors=[];
const folder='output/web-game/visual-arena';
await mkdir(folder,{recursive:true});
try {
  for(let [weapon,width,height] of [['fanBurst',1280,720],['plasmaCore',390,844],['pulseMine',1024,768]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:width<500});
    page.setDefaultTimeout(12000);
    page.on('pageerror',error=>errors.push(error.message));
    const state=()=>page.evaluate(()=>JSON.parse(window.render_game_to_text()));
    const shot=label=>page.screenshot({path:folder+'/'+weapon+'-'+label+'.png'});
    await page.addInitScript(()=>localStorage.setItem('tankTutorialSeen','1'));
    await page.goto(process.argv[2]||'http://localhost:3000/');
    await page.click('#audioPromptSkip');
    await page.keyboard.type('test');
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='playing');
    // Configure the fixture before switching to the compact HUD.
    await page.setViewportSize({width:1280,height:720});
    await page.click('#debugToggle');
    await page.selectOption('#debugWeapon',weapon);
    await page.click('#debugClose');
    if (width < 500) {
      await page.setViewportSize({width,height});
      await shot('portrait');
      [width,height] = [height,width];
      for (const w of [568,640,844]) {
        await page.setViewportSize({width:w,height:w===844?390:320});
        await page.waitForTimeout(250);
        const fits=await page.locator('.controls').evaluate(bar=>{
          const items=[...bar.children].filter(el=>el.offsetWidth);
          return items.every(el=>{
            const box=el.getBoundingClientRect();
            return box.left>=0 && box.right<=innerWidth;
          }) && ['fireButton','passButton'].every(id=>{
            const button=document.getElementById(id);
            return button.offsetHeight>=44 && button.scrollWidth<=button.clientWidth;
          });
        });
        assert.ok(fits,'Touch HUD is clipped at '+w);
      }
    }
    await page.setViewportSize({width,height});
    await page.waitForTimeout(1100);
    await shot('aim');
    const preview=await page.locator('#comboPreview').boundingBox();
    const canvas=await page.locator('#gameCanvas').boundingBox();
    assert.ok(preview && preview.x+preview.width < canvas.x+canvas.width*.85, 'Preview overlaps minimap');
    await page.click('#fireButton');
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).shots.length);
    await shot('launch');
    const first=await state();
    await page.waitForTimeout(370);
    await shot('flight');
    const mid=await state();
    console.log(weapon,first.shots.length,first.shots[0]?.weapon,first.shots[0]?.index,mid.shots[0]?.index,mid.camera.zoom);
    assert.equal(first.shots[0].weapon,weapon);
    if(weapon==='plasmaCore') {
      assert.ok(mid.shots[0]?.canActivatePlasma);
      await page.tap('#fireButton');
      await page.waitForFunction(()=>{const s=JSON.parse(window.render_game_to_text());return s.plasmaCores.length || s.shots.some(p=>p.plasmaStopped);});
    }
    await page.waitForFunction(()=>{const s=JSON.parse(window.render_game_to_text());return !s.shots.length||s.shots.some(p=>p.exploded||p.plasmaStopped);});
    await shot('impact');
    await page.waitForTimeout(550);
    await shot('after');
    await page.click('#leaveButton');
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
