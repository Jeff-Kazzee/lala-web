// Browser test against the built files. The browser never needs a network connection.
const {chromium,firefox,webkit} = require('playwright-core')
const assert = require('node:assert/strict')
const {resolve} = require('node:path')

async function earlyInput(page,scenario,touch) {
  const enter=page.locator('.invite')
  const sound=page.locator('[data-cue=sound]')
  const activate=button=>touch ? button.tap() : button.click()
  if(scenario==='single' || scenario==='failed') return activate(enter)
  await activate(sound)
  if(scenario==='no-audio'){
    await page.locator('[data-cue=sound]:disabled').waitFor()
    assert.equal(await sound.innerText(),'No audio')
    return activate(enter)
  }
  assert.equal(await sound.getAttribute('aria-pressed'),'true','sound must react before the module loads')
  if(scenario==='drag'){
    const {x,y,width,height}=await enter.boundingBox()
    await page.mouse.move(x+width/2,y+height/2)
    await page.mouse.down()
    await page.mouse.move(x+width+50,y+height+50,{steps:10})
    await page.mouse.up()
  } else if(scenario==='skip'){
    await enter.press('Enter')
    await activate(page.locator('.wings a'))
    await page.locator('#home:visible').waitFor()
  } else {
    // A second physical tap must not enqueue a second history entry.
    const {x,y,width,height}=await enter.boundingBox()
    await activate(enter)
    if(touch) await page.touchscreen.tap(x+width/2,y+height/2)
    else await page.mouse.click(x+width/2,y+height/2)
  }
}

// Hold a real dependency so the ticket is visible before the tour can run.
async function firstPaint(browser,width,height,{hash='',javaScriptEnabled=true,scenario='idle'}={}) {
  const touch=width<700
  const ticket=javaScriptEnabled && (!hash || hash==='#play')
  const holdArt=ticket && scenario==='idle'
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,javaScriptEnabled})
  page.setDefaultTimeout(12000)
  if(scenario==='no-audio') await page.addInitScript(()=>{
    window.AudioContext=class {resume(){return Promise.reject(new Error('Device unavailable'))}}
  })
  const requests=new Set()
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  let resume
  const gate=new Promise(resolve=>{resume=resolve})
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    assert.equal(url.origin,'https://lala.test')
    requests.add(url.pathname)
    if(holdArt && /\.(webp|woff2|ttf|svg)$/.test(url.pathname)) await gate
    if(javaScriptEnabled && url.pathname==='/puppets/women.js'){
      await gate
      if(scenario==='failed') return route.abort()
    }
    await route.fulfill({path:resolve('dist',url.pathname.slice(1)||'index.html')})
  })
  try {
    await page.goto('https://lala.test/'+hash,{waitUntil:'commit'})
    await page.locator('#product').waitFor({state:'attached'})
    // Wait for a styled frame while the tour module is still unavailable.
    if(!javaScriptEnabled) await page.waitForLoadState('load')
    else await page.evaluate(async()=>{
      if(document.querySelector('main').dataset.ticket==='true'){
        await Promise.all(['500 72px TicketSerif','700 16px TicketSans','600 22px TicketHand']
          .map(face=>document.fonts.load(face)))
      }
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    })
    const measure=()=>page.locator('.logotype,.seal,.heart,.event,.hint,.wings a')
      .evaluateAll(parts=>parts.map(part=>[part.offsetWidth,part.offsetHeight]))
    const verify=async(showTicket)=>{
      assert.equal(await page.locator('#product').isVisible(),!showTicket,'product visibility at '+(hash||'/'))
      assert.equal(await page.locator('.invite').isVisible(),showTicket,'ticket visibility')
      assert.equal(await page.locator('.play').isVisible(),false)
      assert.equal(await page.locator('[data-cue=back]').isVisible(),false)
      if(showTicket) assert(await page.locator('.left.drape').isVisible())
      else assert(await page.locator(hash||'#home').isVisible())
    }
    await verify(ticket)
    assert.equal(await page.locator('#theatre[data-ready=true]').count(),0)
    const initial=holdArt && await measure()
    if(scenario!=='idle') {
      await earlyInput(page,scenario,touch)
      if(scenario!=='skip') assert(await page.locator('.hint .wait').isVisible())
    }
    resume()
    await page.waitForLoadState('load')
    if(scenario==='failed'){
      await page.locator('#theatre[data-failed]').waitFor()
      await page.locator('.wings a').click()
      await page.locator('#home:visible').waitFor()
      await verify(false)
    } else {
      if(javaScriptEnabled) await page.locator('#theatre[data-ready=true]').waitFor({state:'attached'})
      if(scenario==='idle' && ticket){
        await page.evaluate(()=>document.fonts.ready)
        assert.deepEqual(await measure(),initial,'late assets moved the ticket')
        const portrait=width/height<=4/5
        assert(requests.has(portrait?'/portrait.webp':'/curtain.webp'),'missing curtain')
        for(const asset of [portrait?'/curtain.webp':'/portrait.webp','/stage.webp','/finale.webp','/lake.webp','/opening-moving.webp']){
          assert(!requests.has(asset),'unneeded ticket download '+asset)
        }
      } else if(scenario==='skip'){
        await verify(false)
        await page.locator('.return').click()
        await page.locator('.invite:visible').waitFor()
      } else if(scenario!=='idle'){
        await page.locator('#theatre[data-page=hello]').waitFor()
        const sound=await page.locator('[data-cue=sound]').getAttribute('aria-pressed')
        assert.equal(sound,['single','no-audio'].includes(scenario)?'false':'true')
        await page.locator('[data-cue=back]').click()
        await page.locator('#theatre[data-page=start] .invite').waitFor()
      }
      await verify(ticket)
    }
    assert.deepEqual(errors,[])
    console.log('First paint passed',width,hash||'/',javaScriptEnabled?scenario:'no script')
  } finally {
    resume()
    await page.close()
  }
}

async function run(browser,width,height,motion) {
  const page=await browser.newPage({viewport:{width,height},reducedMotion:motion})
  const errors=[]
  page.setDefaultTimeout(12000)
  page.on('pageerror',error=>errors.push(error.message))
  page.on('requestfailed',request=>errors.push(request.url()))
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    assert.equal(url.origin,'https://lala.test')
    return route.fulfill({path:resolve('dist',url.pathname.slice(1)||'index.html')})
  })
  await page.goto('https://lala.test/')
  const find=s=>page.locator(s)
  const cue=id=>find('[data-cue="'+id+'"]:visible').first()
  const click=id=>cue(id).click()
  const at=async id=>find('[data-page="'+id+'"]:visible').waitFor()
  await find('#theatre[data-ready=true]').waitFor()
  await at('start')
  await click('sound')
  await click('sound')
  await cue('enter').press('Enter')
  await at('hello')
  await click('app')
  await find('[popovertarget="opening"]:visible').first().click()
  await find('#opening img').evaluate(i=>i.decode())
  await page.keyboard.press('Escape')
  await click('join')
  if(width>700) await cue('2').dragTo(cue('1'))
  else {await cue('2').press('Enter');await cue('1').press('Space')}
  await at('tied')
  await click('write')
  const input=find('#words')
  await input.fill('  ')
  await click('send')
  await at('wish')
  const wish='晴天 <3 & good company'
  await input.fill(wish)
  await click('gold')
  await click('send')
  await click('1')
  await at('ask')
  await find('.wings [popovertarget=guide]').click()
  assert.equal(await cue('inbox').getAttribute('aria-pressed'),'true')
  for(const tab of ['decision','files','crew']){
    await click(tab)
    assert.equal(await cue(tab).getAttribute('aria-pressed'),'true')
  }
  await page.keyboard.press('Escape')
  await click('deny')
  await at('denied')
  await click('again')
  await click('allow')
  await click('inspect')
  assert.equal(await find('.proof .quote').innerText(),wish)
  await click('edit')
  await input.fill('A second wish')
  await click('send')
  await click('allow')
  await click('inspect')
  await click('accept')
  assert.equal(await find('.lantern .quote').innerText(),'A second wish')
  await find('.lantern').click()
  await at('end')
  await find('[data-step=end] .primary').click()
  assert.equal(await find('.installer:visible').count(),4)
  await page.keyboard.press('Escape')
  await find('[data-step=end] a').click()
  await find('#window:visible').waitFor()
  await find('label[for=night]').click()
  await find('.night img').evaluate(i=>i.decode())
  await find('.return').click()
  await at('end')
  await click('restart')
  await at('start')
  await find('.wings a').click()
  await find('#home:visible').waitFor()
  await find('.return').click()
  await at('start')
  assert.deepEqual(errors,[])
  await page.close()
  console.log('Passed',width,height,motion)
}
async function main(){
  const engine={chromium,firefox,webkit}[process.env.LALA_BROWSER || 'chromium']
  const browser=await engine.launch({
    executablePath:engine===chromium ? process.env.CHROME : engine.executablePath(),
    proxy:{server:'http://127.0.0.1:1'}
  })
  try{
    for(const [width,height] of [[1280,800],[390,844]]){
      for(const scenario of ['single','double','idle']) await firstPaint(browser,width,height,{scenario})
    }
    await firstPaint(browser,1280,800,{scenario:'drag'})
    await firstPaint(browser,390,844,{scenario:'skip'})
    await firstPaint(browser,390,844,{scenario:'failed'})
    await firstPaint(browser,390,844,{scenario:'no-audio'})
    await firstPaint(browser,390,844,{hash:'#play'})
    for(const hash of ['#home','#tour','#window','#story']) await firstPaint(browser,1280,800,{hash})
    await firstPaint(browser,390,844,{javaScriptEnabled:false})
    await run(browser,1280,800,'no-preference')
    await run(browser,390,844,'reduce')
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
