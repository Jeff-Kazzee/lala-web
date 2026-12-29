// Browser test against the built files. The browser never needs a network connection.
const {chromium,firefox,webkit} = require('playwright-core')
const assert = require('node:assert/strict')
const {resolve} = require('node:path')
const {readFileSync} = require('node:fs')

async function chapter(page,hash,ready=true) {
  const theatre=page.locator(ready?'#theatre[data-page=book]':'#theatre')
  await theatre.locator('#product '+(hash==='#window'?'#tour #window':hash)).waitFor()
  assert.equal(await theatre.locator('#product :is(#home,#story,#tour):visible').count(),1,
    'only the requested chapter should be on stage at '+hash)
}

async function downloads(page,source) {
  await page.locator(source+' [popovertarget=downloads]').click()
  await page.locator('#downloads').waitFor()
  assert.equal(await page.locator('#downloads .installer:visible').count(),4)
  await page.keyboard.press('Escape')
  await page.locator('#downloads').waitFor({state:'hidden'})
}

// Wait for a lazy image to be visible and loaded before asking the engine to
// decode it. WebKit aborts decode() if the pending image source is activated.
async function seeImage(page,selector) {
  const image=page.locator(selector)
  await image.waitFor()
  await page.waitForFunction(s=>{
    const img=document.querySelector(s)
    return img?.complete && img.naturalWidth>0
  },selector)
  await image.evaluate(img=>img.decode())
}

async function watchOpening(page,source) {
  await page.locator(source+' [popovertarget=opening]').click()
  await seeImage(page,'#opening img')
  await page.keyboard.press('Escape')
  await page.locator('#opening').waitFor({state:'hidden'})
}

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
    await activate(page.locator('.wings a.skip[href="#home"]'))
    await page.locator('#home:visible').waitFor()
  } else {
    // A second physical tap must not enqueue a second history entry.
    const {x,y,width,height}=await enter.boundingBox()
    await activate(enter)
    if(touch) await page.touchscreen.tap(x+width/2,y+height/2)
    else await page.mouse.click(x+width/2,y+height/2)
  }
}

// Reproduce a network pause before the inline ticket script reaches the browser.
// No product page or pale scenery should appear under the incoming curtains.
async function partialEntry(browser) {
  const html=readFileSync('dist/index.html','utf8')
  const boundary=html.indexOf('<script data-play')
  assert(boundary>html.indexOf('id="theatre"'))
  const page=await browser.newPage()
  const assets=[]
  try{
    await page.route('**/*',route=>{
      const path=new URL(route.request().url()).pathname
      if(path==='/') return route.fulfill({contentType:'text/html',body:html.slice(0,boundary)})
      assets.push(path)
      return route.fulfill({path:resolve('dist',path.slice(1))})
    })
    await page.goto('https://lala.test/')
    const color=await page.locator('#theatre').evaluate(el=>getComputedStyle(el).backgroundColor)
    assert.equal(color,'rgb(144, 14, 18)')
    assert(!assets.includes('/stage.webp'),'the lake was fetched before the ticket script')
    console.log('Partial HTML passed')
  } finally {await page.close()}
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
    // Only the embedded lettering should be ready while external art is held.
    if(ticket) await page.locator('#theatre[data-ticket]:not([data-printing])').waitFor()
    if(!javaScriptEnabled) await page.waitForLoadState('load')
    else await page.evaluate(async showTicket=>{
      if(showTicket){
        for(const face of ['500 72px TicketSerif','700 16px TicketSans','600 22px TicketHand']){
          if(!document.fonts.check(face)) throw new Error('Ticket font unavailable: '+face)
        }
      }
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    },ticket)
    const measure=()=>page.locator('.invite :is(.logotype,.seal,.heart,.event,.hint),.wings a.skip')
      .evaluateAll(parts=>parts.map(part=>[part.offsetWidth,part.offsetHeight]))
    assert.equal(await page.locator('.hero,.intro,.steps,footer,header').count(),0,'old landing page')
    assert.equal(await page.locator('#theatre #product').count(),1,'chapters must be inside the theatre')
    const verify=async(showTicket,ready=false)=>{
      assert(await page.locator('#theatre').isVisible())
      assert.equal(await page.locator('#product').isVisible(),!showTicket,'product visibility at '+(hash||'/'))
      assert.equal(await page.locator('.invite').isVisible(),showTicket,'ticket visibility')
      assert.equal(await page.locator('.play').isVisible(),false)
      assert.equal(await page.locator('[data-cue=back]').isVisible(),false)
      if(showTicket){
        assert(await page.locator('.left.drape').isVisible())
        if(ready) assert.equal(await page.locator('#theatre').getAttribute('data-page'),'start')
      } else await chapter(page,hash||'#home',ready)
    }
    await verify(ticket)
    assert.equal(await page.locator('#theatre[data-ready=true]').count(),0)
    const initial=holdArt && await measure()
    const earlyChoice=scenario==='chapter'
    const choice=earlyChoice && page.locator(hash==='#story'?'[data-cue=later]':'[data-cue=files]')
    if(earlyChoice) {
      await choice.tap()
      assert.equal(await choice.getAttribute('aria-busy'),'true')
    } else if(scenario!=='idle') {
      await earlyInput(page,scenario,touch)
      if(scenario!=='skip') assert(await page.locator('.hint .wait').isVisible())
    }
    resume()
    await page.waitForLoadState('load')
    if(scenario==='failed'){
      await page.locator('#theatre[data-failed]').waitFor()
      await page.locator('.wings a.skip[href="#home"]').click()
      await page.locator('#home:visible').waitFor()
      await verify(false)
    } else {
      if(javaScriptEnabled) await page.locator('#theatre[data-ready=true]').waitFor({state:'attached'})
      if(earlyChoice){
        if(hash==='#story') await page.locator('#story[data-beat="2"]').waitFor()
        else await page.locator('.frame[data-zoom=files]').waitFor()
        assert.equal(await choice.getAttribute('aria-busy'),null)
      } else if(scenario==='idle' && ticket){
        await page.evaluate(()=>document.fonts.ready)
        assert.deepEqual(await measure(),initial,'late assets moved the ticket')
        const portrait=width/height<=4/5
        assert(requests.has(portrait?'/portrait.webp':'/curtain.webp'),'missing curtain')
        const card=new URL(await page.locator('meta[property="og:image"]').getAttribute('content'))
        for(const asset of [card.pathname,portrait?'/curtain.webp':'/portrait.webp','/stage.webp','/finale.webp','/lake.webp','/opening-moving.webp','/opening.webp','/window.webp','/window-night.webp','/lead.webp','/hooke.webp','/averroes.webp','/invitation.jpg']){
          assert(!requests.has(asset),'unneeded ticket download '+asset)
        }
      } else if(scenario==='skip'){
        await verify(false,true)
        await page.locator('.wings a.return[href="#play"]').click()
        await page.locator('.invite:visible').waitFor()
      } else if(scenario!=='idle'){
        await page.locator('#theatre[data-page=hello]').waitFor()
        const sound=await page.locator('[data-cue=sound]').getAttribute('aria-pressed')
        assert.equal(sound,['single','no-audio'].includes(scenario)?'false':'true')
        await page.locator('[data-cue=back]').click()
        await page.locator('#theatre[data-page=start] .invite').waitFor()
      }
      await verify(ticket,javaScriptEnabled)
      if(!ticket){
        assert(!requests.has('/curtain.webp') && !requests.has('/portrait.webp'),
          'a direct chapter should not download the offstage curtain')
      }
      if(!javaScriptEnabled){
        await downloads(page,'#home')
        await page.locator('.plain[href="#story"]').click()
        await chapter(page,'#story')
        assert.equal(await page.locator('.beat:visible').count(),3)
        await page.locator('.plain[href="#tour"]').click()
        await chapter(page,'#tour')
        await page.locator('label[for=night]').click()
        // No script means the browser eagerly loads both native images.
        const night=page.locator('.night img')
        await night.waitFor()
        assert(await night.evaluate(img=>img.complete && img.naturalWidth>0))
        await downloads(page,'#tour')
      }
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
  const at=async id=>{
    await find('#theatre[data-page="'+id+'"]').waitFor()
    assert.equal(await find('#product').isVisible(),false,'chapter left open at '+id)
  }
  const returnTo=async id=>{
    await find('.wings a.return[href="#play"]').click()
    await at(id)
  }
  await find('#theatre[data-ready=true]').waitFor()
  await at('start')
  await click('sound')
  await click('sound')
  await cue('enter').press('Enter')
  await at('hello')
  await click('app')
  await watchOpening(page,'[data-step=vows]')
  await click('join')
  if(width>700) await cue('2').dragTo(cue('1'))
  else {
    await cue('2').press('Enter')
    await find('.wings [popovertarget=program]').click()
    await find('#program a[href="#tour"]').click()
    await chapter(page,'#tour')
    await returnTo('tie')
    assert.equal(await find('.boat.picked').getAttribute('data-cue'),'2')
    await cue('1').press('Space')
  }
  await at('tied')
  await click('write')
  const input=find('#words')
  await input.fill('  ')
  await click('send')
  await at('wish')
  const wish='晴天 <3 & good company'
  await input.fill(wish)
  await click('gold')
  // The wedding chapter must resume this exact draft, including its ink.
  await find('.wings [popovertarget=program]').click()
  await find('#program a[href="#story"]').click()
  await chapter(page,'#story')
  const beat=async n=>{
    await find('#story[data-beat="'+n+'"]').waitFor()
    assert.equal(await find('.beat:visible').count(),1)
    assert.equal(await find('.bride canvas:visible').count(),2)
  }
  await beat(1)
  await cue('later').press('Enter')
  await beat(2)
  await watchOpening(page,'#story')
  await click('earlier')
  await beat(1)
  await click('later')
  await click('later')
  await beat(3)
  await find('#story a[href="#tour"]').click()
  await chapter(page,'#tour')
  await find('.frame [data-pin=files]').click()
  await find('.frame[data-zoom=files]').waitFor()
  await find('.expand').click()
  await seeImage(page,'#enlarge .light')
  if(width<600) await page.waitForFunction(()=>{
    const m=document.querySelector('.magnifier')
    const middle=m.scrollWidth*.845
    return middle>=m.scrollLeft && middle<=m.scrollLeft+m.clientWidth
  })
  await page.goBack()
  await chapter(page,'#story')
  await beat(3)
  assert.equal(await find('[popover]:popover-open').count(),0)
  await page.goForward()
  await chapter(page,'#tour')
  await find('.frame[data-zoom=files]').waitFor()
  await click('overview')
  assert.equal(await find('[data-pin]:visible').count(),4)
  await find('[data-pin=crew]').press('Space')
  await find('.frame[data-zoom=crew]').waitFor()
  await returnTo('wish')
  assert.equal(await input.inputValue(),wish)
  assert.equal(await cue('gold').getAttribute('aria-pressed'),'true')
  await click('send')
  await click('1')
  await at('ask')
  await find('.wings a.inside[href="#tour"]').click()
  await chapter(page,'#tour')
  assert.equal(await cue('inbox').getAttribute('aria-pressed'),'true')
  for(const tab of ['decision','files','crew']){
    await click(tab)
    assert.equal(await cue(tab).getAttribute('aria-pressed'),'true')
  }
  await returnTo('ask')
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
  await downloads(page,'[data-step=end]')
  await find('[data-step=end] a[href="#window"]').click()
  await chapter(page,'#window')
  await find('#tour label[for=night]').click()
  await seeImage(page,'#tour .night img')
  await find('#tour .expand').click()
  await seeImage(page,'#enlarge .dark')
  await find('#enlarge .close').click()
  await returnTo('end')
  await click('restart')
  await at('start')
  await find('.wings a.skip[href="#home"]').click()
  await chapter(page,'#home')
  await downloads(page,'#home')
  await find('#home a[href="#window"]').click()
  await chapter(page,'#window')
  await page.goBack()
  await chapter(page,'#home')
  await returnTo('start')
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
    await partialEntry(browser)
    for(const [width,height] of [[1280,800],[390,844]]){
      for(const scenario of ['single','double','idle']) await firstPaint(browser,width,height,{scenario})
    }
    await firstPaint(browser,1280,800,{scenario:'drag'})
    await firstPaint(browser,390,844,{scenario:'skip'})
    await firstPaint(browser,390,844,{scenario:'failed'})
    await firstPaint(browser,390,844,{scenario:'no-audio'})
    await firstPaint(browser,390,844,{hash:'#play'})
    for(const hash of ['#home','#tour','#window','#story']) await firstPaint(browser,1280,800,{hash})
    for(const hash of ['#story','#tour']) await firstPaint(browser,320,568,{hash,scenario:'chapter'})
    await firstPaint(browser,390,844,{javaScriptEnabled:false})
    await run(browser,1280,800,'no-preference')
    await run(browser,390,844,'reduce')
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
