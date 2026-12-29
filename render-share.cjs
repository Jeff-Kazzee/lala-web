// Export the theatre's own characters, scenery and lettering for link previews.
// Optional artwork task. The Blood build only needs the checked-in exports.
const {chromium}=require('playwright-core')
const {resolve}=require('node:path')
const {mkdirSync}=require('node:fs')
const origin='https://art.lala.test'

const card=`<!doctype html>
<meta charset="utf-8">
<style>
@font-face{font-family:Alegreya;src:url(/alegreya-500.woff2);font-weight:500}
@font-face{font-family:Hand;src:url(/caveat.woff2);font-weight:600}
@font-face{font-family:Sans;src:url(/alegreya-sans-700.woff2);font-weight:700}
*{box-sizing:border-box}
body{margin:0;position:relative;overflow:hidden;background:#ffe0a7 url(/stage.webp) center/100% 100% no-repeat;
  width:100vw;height:100vh;color:#822115}
.title{position:absolute;left:50%;top:102px;translate:-50% 0;text-align:center;
  text-shadow:0 3px #fff1c9;z-index:1;white-space:nowrap}
.logo{font:500 210px/.98 Alegreya;letter-spacing:-.046em;display:flex;justify-content:center;
  align-items:center;gap:.12em;line-height:.94}
.logo img{width:.25em;rotate:5deg;margin:.115em 0 0 .025em}
.byline{font:600 58px/1.05 Hand;color:#522315;letter-spacing:-.028em;margin-top:9px}
.cast{position:absolute;left:8.6%;right:8.6%;bottom:16%;display:flex;justify-content:space-between}
.actor{width:276px;position:relative}
.actor canvas{display:block;width:100%;aspect-ratio:3/4;filter:drop-shadow(4px 6px 2px #4b19053d)}
.actor:before{content:"";position:absolute;left:27.27%;width:38.3%;height:2000px;bottom:100%;
  border-inline:1.4px solid #562a1973}
.actor:after{content:"";position:absolute;left:59.85%;bottom:100%;height:2000px;border-left:1px solid #562a196b}
.actor:last-child:after{left:40.15%}
.actor:last-child canvas{transform:scaleX(-1)}
.actor:last-child:before{left:34.43%}
.hull{width:128%;position:absolute;left:-14%;bottom:-6%}
.ribbon{position:absolute;width:100%;left:0;top:0;height:100%;filter:drop-shadow(0 2px 0 #fbd685);
  fill:none;stroke:#bd2719;stroke-width:5;stroke-linecap:round;stroke-linejoin:round}
.brand{position:absolute;font:700 22px/1 Sans;letter-spacing:.175em;left:50%;bottom:76px;translate:-50%;
  color:#6a2617;text-shadow:0 1px 0 #ffe7bd}
.square{background-size:110% 100%}
.square .actor:before,.square .actor:after{transform-origin:0 100%;transform:skewX(17deg)}
.square .actor:last-child:before,.square .actor:last-child:after{transform:skewX(-17deg)}
.square .title{top:101px}
.square .logo{font-size:245px}
.square .byline{font-size:62px}
.square .cast{left:11%;right:11%;bottom:17%}
.square .actor{width:340px}
.square .brand{bottom:105px;font-size:31px}
.square .ribbon{stroke-width:6}
</style>
<div class="title">
  <div class="logo">Lala<img src="/seal.svg"></div>
  <div class="byline">Your AI coding crew</div>
</div>
<div class="cast">
  <div class="actor"><canvas></canvas><img class="hull" src="/boat.svg"></div>
  <div class="actor"><canvas></canvas><img class="hull" src="/boat.svg"></div>
</div>
<svg class="ribbon"><path /></svg>
<div class="brand">JUSTLALAAPP.XYZ</div>`

async function exportCard(browser,side,filename) {
  const width=side?1080:1200, height=side?1080:630
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,reducedMotion:'reduce'})
  await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if (u.origin!==origin) return route.abort()
    if(u.pathname==='/') return route.fulfill({contentType:'text/html',body:card})
    return route.fulfill({path:resolve('assets',u.pathname.slice(1))})
  })
  await page.goto(origin+'/')
  await page.evaluate(async square=>{
    document.body.classList.toggle('square',square)
    const {puppet}=await import('/puppets.js')
    const [lead,bride]=document.querySelectorAll('canvas')
    puppet(lead,0,'talk')
    puppet(bride,2,'talk')
    document.querySelector('.ribbon path').setAttribute('d',square
      ? 'M 345 675 C 451 768 472 799 527 772 C 580 746 542 651 501 682 C 451 718 514 768 540 789 C 566 768 629 718 579 682 C 538 651 500 746 553 772 C 608 799 629 768 735 675'
      : 'M 288 346 C 382 482 490 482 573 455 C 646 431 596 371 569 394 C 535 423 588 459 600 472 C 612 459 665 423 631 394 C 604 371 554 431 627 455 C 710 482 818 482 906 346')
    await document.fonts.ready
    await Promise.all(Array.from(document.images,i=>i.decode()))
  },side)
  await page.screenshot({path:'.cache/'+filename+'.png',scale:'css'})
  if(!side) await page.screenshot({path:'assets/'+filename+'.jpg',type:'jpeg',quality:92,scale:'css'})
  if(!side) {
    // Export the same heart used in the SVG tab icon. Touch icons need an opaque ground.
    for(const size of [96,180]){
      await page.setViewportSize({width:size,height:size})
      await page.setContent('<style>body{margin:0;background:'+(size===96?'transparent':'#ffefc9')+'}img{display:block;'+(size===96?'width:100%':'width:80%;margin:10% auto')+'}</style><img src="/heart.svg">')
      await page.locator('img').evaluate(img=>img.decode())
      const icon=size===96?'favicon-96':'apple-touch-icon'
      await page.screenshot({path:'assets/'+icon+'.png',scale:'css',omitBackground:size===96})
    }
  }
  await page.close()
}
async function main(){
  mkdirSync('.cache',{recursive:true})
  const browser=await chromium.launch({executablePath:process.env.CHROME,proxy:{server:'http://127.0.0.1:1'}})
  try{
    await exportCard(browser,false,'lala-social')
    await exportCard(browser,true,'lala-square')
  }finally{await browser.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
