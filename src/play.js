// The stage is a local simulation. No prompts, permissions or files leave the page.
import { puppet } from '/puppets.js'

const $ = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const stage = $('#theatre')
const menu = $('#program')
const input = $('#words')
const quiet = matchMedia('(prefers-reduced-motion: reduce)')
const cue = id => stage.querySelector('[data-cue="'+id+'"]')
const names = ['Lead', 'Petrel', 'Tern']
const history = []
// Percentages refer to the same regions in both real desktop screenshots.
const places = {
  crew: [61,7,23,16,'Follow the boats.', 'Petrel is fixing the clock. Tern will check the fix. Each working agent gets a boat, while your lead stays with you in chat.'],
  inbox: [1,34,19,14,'Someone needs you.', 'The clock is fixed, but the crew needs a decision. Open Needs you to pick up the conversation.'],
  files: [70,34,29,28,'Check their work.', 'The crew changed two files. Open the clock code and its test, then check the results against your goal.'],
  decision: [22,60,46,20,'Keep it or try again?', 'The clock now shows the right hour. Choose “Accept it” to save the fix on this branch or “Not yet” to ask for another pass.']
}
const overview = [0,0,100,100,$('#place').textContent,$('#explain').textContent]
const pins = all('[data-pin]')
function saveChapter(fields) {
  window.history.replaceState({...window.history.state,...fields},'')
}
function highlight(place) {
  const [x,y,w,h,title,text]=places[place] || overview
  const frame=$('.frame')
  const picture=$('.picture')
  const full=cue('overview')
  const wasPin=pins.includes(document.activeElement)
  const wasFull=document.activeElement===full
  const previous=frame.dataset.zoom
  frame.dataset.zoom=place || ''
  for(const pin of pins){
    const id=pin.dataset.pin
    const [left,top,width,height]=places[id]
    pin.style.left=left+width/2+'%'
    pin.style.top=top+height/2+'%'
    pin.hidden=!!place
    cue(id).setAttribute('aria-pressed',id===place)
  }
  // Keep the selected region centered without ever revealing an empty edge.
  const scale=Math.max(1,Math.min(3.75,78/w,66/h))
  const pan=center=>Math.min(0,Math.max(100-scale*100,50-center*scale))
  const tr='translate('+pan(x+w/2)+'%,'+pan(y+h/2)+'%)'
  picture.style.transform=tr+' scale('+scale+')'
  const spot=$('.spot')
  spot.hidden=!place
  spot.style.cssText='left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%'
  full.hidden=!place
  $('#place').textContent=title
  $('#explain').textContent=text
  if(!quiet.matches) $('#place').animate([{translate:'0 5px',opacity:.3},{translate:'0 0',opacity:1}],{duration:330})
  if(wasPin) full.focus({preventScroll:true})
  if(wasFull && previous) pins.find(p=>p.dataset.pin===previous).focus({preventScroll:true})
  saveChapter({place})
}

// Keep the selected detail in view when the screenshot is wider than the phone.
$('#enlarge').addEventListener('toggle',event=>{
  if(event.newState!=='open') return
  const [x,y,w,h]=places[$('.frame').dataset.zoom] || overview
  const glass=$('.magnifier')
  glass.scrollLeft=(x+w/2)*glass.scrollWidth/100-glass.clientWidth/2
  glass.scrollTop=(y+h/2)*glass.scrollHeight/100-glass.clientHeight/2
})

function tell(beat) {
  cleanup()
  const story=$('#story')
  const earlier=cue('earlier'), later=cue('later')
  const focus=document.activeElement
  story.dataset.beat=beat
  $('#beat-count').textContent=' · '+beat+' / 3'
  all('.beat').forEach((section,i)=>section.hidden=i+1!==beat)
  earlier.hidden=beat===1
  later.hidden=beat===3
  later.textContent=beat===1?'To the wedding →':'Then what? →'
  $('#story .choices a').hidden=beat!==3
  if(earlier.hidden && focus===earlier) later.focus({preventScroll:true})
  if(later.hidden && focus===later) $('#story .choices a').focus({preventScroll:true})
  const poses=[['bow','talk'],['celebrate','celebrate'],['work','work']][beat-1]
  all('.bride canvas').forEach((c,i)=>dispose.push(puppet(c,i+1,poses[i])))
  sprinkle($('.fireflies'),beat===2?32:16,beat===2?'petal':'spark')
  saveChapter({beat})
}
const originalThread = $('.thread path').getAttribute('d')
const initial = () => ({page:'start', wish:input.defaultValue, ink:'red', builder:1, intro:'wedding', revision:false, files:{}, picked:null})
let state = initial()
let dispose = [], foley

function sprinkle(target, n, className) {
  target.replaceChildren()
  if (quiet.matches) return
  for (let i=0;i<n;i++) {
    const p = document.createElement('i')
    p.className = className
    p.style.cssText = 'left:'+Math.random()*98+'%;--delay:'+(-Math.random()*12)+'s;--speed:'+(7+Math.random()*8)+'s;--scale:'+(.5+Math.random())+';'
    target.append(p)
  }
}

function script() {
  const b = names[state.builder], c = names[3-state.builder]
  return {
    hello: ['I · The invitation','You made it!','I’m your lead agent in Lala. You’re just in time for the wedding.'],
    vows: ['II · The wedding', state.intro === 'app' ? 'It is. Blame the brides.' : 'Seventeen AI agents.',
      'One proposed while they were working on chip software. They built a game for the wedding. The lake was their idea.'],
    tie: ['II · The wedding','A little help with the silk?', 'Drag the silk between the boats, or tap each boat once.'],
    tied: ['II · The wedding','There. Now they’re a crew.', 'Half an hour into the wedding, they were back at work. Let’s give them a job.'],
    wish: ['III · New session',state.revision ? 'What should we change?' : 'Make a wish for the newlyweds.',
      'I’ll ask the crew to put your words on a lantern. Try it here with a pretend project.'],
    cast: ['IV · Build','Who should write the wish?', 'Pick a builder. The other agent will check her work with fresh eyes.'],
    ask: ['V · Needs you','Let '+b+' write this file?', 'You’re in Ask first mode. This grants one edit. You’ll decide whether to keep it later.'],
    denied: ['V · Needs you','The brush stays still.', 'You said no. '+b+' hasn’t written anything. You can change the request or let her ask again.'],
    inspect: ['VI · Check',c+' brought the proof.', b+' wrote the file. '+c+' checked the words against your wish. Want to see for yourself?'],
    review: ['VI · Check','Accept what Build did?', 'Accept to save the work on the session branch. Choose Not yet to send a change back to the lead.'],
    launch: ['VII · The send-off','Your wish is ready.', 'Saved on lala/wedding in this demo. Your main branch is untouched. Tap the lantern to send it up.'],
    end: ['Curtain call','A wish for seventeen brides.', 'That’s one session in Lala. In the desktop app, you can bring the work into your project when you’re ready.']
  }[state.page]
}

function cleanup() {
  dispose.forEach(stop=>stop())
  dispose=[]
}

function render(focus=true) {
  cleanup()
  const p = state.page
  stage.dataset.page=p
  const isStart = p==='start'
  const cast = ['tie','tied','cast'].includes(p)
  const lantern = ['launch','end'].includes(p)
  stage.dataset.ink=state.ink
  stage.classList.toggle('together',p==='tied')
  stage.classList.remove('spooling')
  $('.invite').inert = !isStart
  $('.play').hidden = isStart
  cue('back').hidden = isStart
  $('.player').hidden = cast || lantern
  $('.cast').hidden = !cast
  $('.lantern').hidden = !lantern
  $('.lantern').disabled = p==='end'
  all('[data-step]').forEach(row=>row.hidden=row.dataset.step!==p)
  all('.quote').forEach(el=>el.textContent=state.wish)
  const file = state.files['wish.txt']
  if(p==='review') {
    const matches = Object.keys(state.files).length===1 && file===state.wish
    $('#evidence').textContent=matches?'One file changed · Exact wording':'The text needs another pass.'
    $('.proof .quote').textContent=file
    cue('accept').disabled=!matches
  }
  input.setCustomValidity('')
  input.value=state.wish
  for(const color of ['red','gold','jade']) cue(color).setAttribute('aria-pressed',color===state.ink)
  sprinkle($('.fireflies'),p==='end'?34:25,p==='end'?'petal':'spark')
  if(isStart) {
    if(focus) $('.invite').focus({preventScroll:true})
    return
  }
  const [act,line,aside]=script()
  $('#act').textContent=act
  $('#line').textContent=line
  $('#aside').textContent=aside
  if (!quiet.matches) {
    for (const el of [$('.speech'),$('.responses')]) {
      el.animate([{opacity:0,translate:'0 -18px',rotate:'-1deg'},{opacity:1,translate:'0 0'}],
        {duration:430,delay:el.matches('.responses')?150:0,fill:'backwards',easing:'ease-out'})
    }
  }
  if(cast) {
    for (const boat of all('.boat')) {
      boat.disabled=p==='tied'
      const look=Number(boat.dataset.cue)
      boat.setAttribute('aria-label',(p==='cast'?'Choose builder ':'Tie silk to ')+names[look])
      dispose.push(puppet(boat.querySelector('canvas'),look,p==='tied'?'celebrate':'wave'))
    }
    $('.thread path').setAttribute('d',originalThread)
    const picked=p==='tie' && state.picked
    all('.boat').forEach(el=>el.classList.toggle('picked',el.dataset.cue===picked))
    if(picked) pickBoat(picked)
  } else if(!lantern) {
    const look = p==='ask' ? state.builder : ['inspect','review'].includes(p) ? 3-state.builder : 0
    const pose = {hello:'wave',vows:'talk',ask:'work',inspect:'bow',denied:'bow'}[p] || 'talk'
    dispose.push(puppet($('.player canvas'),look,pose))
  }
  stage.scrollTop=0
  $('.play').scrollTop=0
  if(focus) $('#line').focus({preventScroll:true})
}

function go(page, changes={}) {
  history.push({...state})
  state={...state,...changes,page}
  render()
}
function pickBoat(id) {
  state.picked=id
  cue(id).classList.add('picked')
  $('#aside').textContent='Now tie the loose end to '+names[3-Number(id)]+'.'
  stage.classList.add('spooling')
}
function perform(action) {
  foley(action)
  if(menu.matches(':popover-open')) menu.hidePopover()
  if(Object.hasOwn(places,action)){
    highlight(cue(action).getAttribute('aria-pressed')==='true' ? null : action)
    return
  }
  switch(action) {
    case 'overview': highlight(null);break
    case 'earlier': tell(Number($('#story').dataset.beat)-1);break
    case 'later': tell(Number($('#story').dataset.beat)+1);break
    case 'back': state=history.pop() || initial();render();break
    case 'restart': history.length=0;state=initial();render();break
    case 'enter':
    case 'meet': go('hello');break
    case 'wedding':
    case 'app': go('vows',{intro:action});break
    case 'join': go('tie',{picked:null});break
    case '1':
    case '2': {
      if(state.page==='cast') {go('ask',{builder:Number(action)});break}
      if(state.page!=='tie') break
      const picked=$('.boat.picked')
      if(picked && picked!==cue(action)) {
        foley('join')
        go('tied')
      } else {
        pickBoat(action)
      }
      break
    }
    case 'write': go('wish');break
    case 'edit': go('wish',{revision:['review','denied'].includes(state.page)});break
    case 'red':
    case 'jade':
    case 'gold':
      state.ink=stage.dataset.ink=action
      for(const color of ['red','gold','jade']) cue(color).setAttribute('aria-pressed',color===action)
      break
    case 'send':
      if(!input.value.trim()) {input.focus();input.setCustomValidity('Write a wish first.');input.reportValidity();break}
      state.wish=input.value.trim()
      go(state.revision?'ask':'cast')
      break
    case 'allow': go('inspect',{files:{'wish.txt':state.wish}});break
    case 'deny': go('denied');break
    case 'again': go('ask');break
    case 'inspect': go('review');break
    case 'accept': go('launch');break
    case 'release': if(state.page==='launch') go('end');break
  }
}

stage.addEventListener('click',e=>{
  const pin=e.target.closest('[data-pin]')
  if(pin){perform(pin.dataset.pin);return}
  const button=e.target.closest('[data-cue]')
  // The inline ticket controls keep ownership across startup.
  if(button && !['enter','sound'].includes(button.dataset.cue)) perform(button.dataset.cue)
})
input.addEventListener('input',()=>{input.setCustomValidity('');state.wish=input.value})
input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();perform('send')}})

// While the cord is held, draw the loose end exactly under the finger.
const cast=$('.cast')
let drag=null
cast.addEventListener('pointerdown',e=>{
  const from=e.target.closest('.boat')
  if(!from || state.page!=='tie' || e.button!==0)return
  drag={from,x:e.clientX,y:e.clientY,moved:false}
  from.setPointerCapture(e.pointerId)
})
cast.addEventListener('pointermove',e=>{
  if(!drag || state.page!=='tie')return
  if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6 && !drag.moved)return
  drag.moved=true
  const path=$('.thread path')
  const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(path.getScreenCTM().inverse())
  const x=drag.from===cue('1')?130:670
  path.setAttribute('d','M'+x+' 33 Q'+(x+point.x)/2+' '+(80+point.y/2)+' '+point.x+' '+point.y)
  stage.classList.add('dragging')
})
function finishDrag(e){
  if(!drag)return
  const {from,moved}=drag
  drag=null
  stage.classList.remove('dragging')
  $('.thread path').setAttribute('d',originalThread)
  if(!moved || e.type!=='pointerup')return
  const to=document.elementFromPoint(e.clientX,e.clientY)?.closest('.boat')
  if(to && from!==to && state.page==='tie'){
    foley('join')
    go('tied')
  }
}
cast.addEventListener('pointerup',finishDrag)
cast.addEventListener('pointercancel',finishDrag)
// The program uses the same stage. Opening it pauses the current act
// without modifying the wish, the cast or the visitor's Back history.
function route(chapter) {
  if(menu.matches(':popover-open')) menu.hidePopover()
  stage.dataset.ready='true'
  stage.scrollTop=0
  if(!chapter) {
    render(location.hash==='#play')
    return
  }
  cleanup()
  stage.dataset.page='book'
  $('.play').hidden=true
  $('.invite').inert=true
  cue('back').hidden=true
  const saved=window.history.state || {}
  if(chapter!=='story') sprinkle($('.fireflies'),16,'spark')
  if(chapter==='home') dispose.push(puppet($('.host canvas'),0,'wave'))
  if(chapter==='story') tell([1,2,3].includes(saved.beat)?saved.beat:1)
  if(chapter==='tour' || chapter==='window') {
    const context={ask:'inbox',denied:'inbox',inspect:'files',review:'decision',launch:'decision',end:'decision'}
    const place=chapter==='window'?null:context[state.page] || null
    highlight(saved.place===null || Object.hasOwn(places,saved.place) ? saved.place : place)
  }
  const leaf=$(chapter==='window'?'#tour':'#'+chapter)
  leaf.scrollTop=0
  leaf.focus({preventScroll:true})
}
export function start(playSound) {
  foley=playSound
  return {route,perform}
}
