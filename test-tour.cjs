// Browser test against the built files. The browser never needs a network connection.
const {chromium} = require('playwright-core')
const assert = require('node:assert/strict')
const {resolve} = require('node:path')

async function firstPaint(browser,width,height,hash='',javaScriptEnabled=true) {
  const page=await browser.newPage({viewport:{width,height},javaScriptEnabled})
  let resume
  const gate=new Promise(resolve=>{resume=resolve})
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    assert.equal(url.origin,'https://lala.test')
    if(javaScriptEnabled && url.pathname==='/play.js') await gate
    await route.fulfill({path:resolve('dist',url.pathname.slice(1)||'index.html')})
  })
  try {
    await page.goto('https://lala.test/'+hash,{waitUntil:'commit'})
    await page.locator('#product').waitFor({state:'attached'})
    // Wait for a styled frame while the tour module is still unavailable.
    if(!javaScriptEnabled) await page.waitForLoadState('load')
    else await page.evaluate(async()=>{
      await Promise.all([...document.querySelectorAll('link[rel=stylesheet]')]
        .map(link=>link.sheet || new Promise(done=>link.onload=done)))
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    })
    const ticket=javaScriptEnabled && (!hash || hash==='#play')
    const verify=async()=>{
      assert.equal(await page.locator('#product').isVisible(),!ticket,'product visibility at '+(hash||'/'))
      assert.equal(await page.locator('.invite').isVisible(),ticket,'ticket visibility')
      assert.equal(await page.locator('.play').isVisible(),false)
      assert.equal(await page.locator('[data-cue=back]').isVisible(),false)
      if(ticket) assert(await page.locator('.left.drape').isVisible())
      else assert(await page.locator(hash||'#home').isVisible())
    }
    await verify()
    resume()
    await page.waitForLoadState('load')
    await verify()
    console.log('First paint passed',width,hash||'/',javaScriptEnabled?'delayed script':'no script')
  } finally {
    resume()
    await page.close()
  }
}

async function run(browser,width,height,motion) {
  const page=await browser.newPage({viewport:{width,height},reducedMotion:motion})
  const errors=[]
  page.setDefaultTimeout(5500)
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
  const browser=await chromium.launch({executablePath:process.env.CHROME,proxy:{server:'http://127.0.0.1:1'}})
  try{
    await firstPaint(browser,1280,800)
    await firstPaint(browser,390,844)
    await firstPaint(browser,390,844,'#play')
    for(const hash of ['#home','#tour','#window','#story']) await firstPaint(browser,1280,800,hash)
    await firstPaint(browser,390,844,'',false)
    await run(browser,1280,800,'no-preference')
    await run(browser,390,844,'reduce')
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
