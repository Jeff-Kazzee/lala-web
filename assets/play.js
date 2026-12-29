// The stage is a local simulation. No prompts, permissions or files leave the page.
import { puppet } from './puppets.js'

const $ = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const stage = $('#theatre')
const menu = $('#program')
const input = $('#words')
const quiet = matchMedia('(prefers-reduced-motion: reduce)')
const cue = id => stage.querySelector('[data-cue="'+id+'"]')
const names = ['Lead', 'Petrel', 'Tern']
const history = []
const places = {
  crew: [62,8,22,15,'See the two boats? Petrel and Tern are out on a job. Each working agent gets her own boat.'],
  inbox: [1,34,19,14,'When the crew needs your permission, look under Needs you. Here the team is waiting for a decision about a tide clock.'],
  files: [70,34,29,28,'Open the goal, the checker’s evidence and the changed files side by side with the conversation.'],
  decision: [22,60,46,20,'Open See evidence before you decide. Accept it saves the work on its branch. Not yet lets you ask for another pass.']
}
function highlight(place){
  const [x,y,w,h,text]=places[place]
  for (const id of Object.keys(places)) cue(id).setAttribute('aria-pressed',place===id)
  $('.spot').style.cssText='left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%'
  $('#explain').textContent=text
}
$('#guide').addEventListener('beforetoggle',e=>{
  if(e.newState==='open')highlight(({ask:'inbox',denied:'inbox',inspect:'files',review:'decision',launch:'decision',end:'decision'})[state.page]||'crew')
})
const originalThread = $('.thread path').getAttribute('d')
const initial = () => ({page:'start', wish:input.defaultValue, ink:'red', builder:1, intro:'wedding', revision:false, files:{}})
let state = initial()
let dispose = [], sound, muted = true

// Short paper, wood and bell effects, enabled only by the sound control.
function foley(kind) {
  if (muted || !sound) return
  const now = sound.currentTime
  const noise = kind === 'enter'
  const source = noise ? sound.createBufferSource() : sound.createOscillator()
  const gain = sound.createGain()
  let duration = .13
  if (noise) {
    duration = .44
    const b = sound.createBuffer(1, sound.sampleRate * duration, sound.sampleRate)
    const data = b.getChannelData(0)
    for (let i=0;i<data.length;i++) data[i] = (Math.random()*2-1)*(.7+.3*Math.cos(i/120))
    source.buffer = b
  } else {
    const ring = ['release','accept','join','inspect','sound'].includes(kind)
    if (ring) duration = .95
    source.frequency.value = ring ? 880 : 390
    if (!ring) source.frequency.exponentialRampToValueAtTime(110,now+.09)
  }
  gain.gain.setValueAtTime(.001,now)
  gain.gain.exponentialRampToValueAtTime(noise ? .065 : .09,now+.014)
  gain.gain.exponentialRampToValueAtTime(.0001,now+duration)
  source.connect(gain).connect(sound.destination)
  source.start(now)
  source.stop(now+duration)
}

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
    all('.boat').forEach(el=>el.classList.remove('picked'))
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
function perform(action) {
  foley(action)
  if(menu.matches(':popover-open')) menu.hidePopover()
  if(Object.hasOwn(places,action)){highlight(action);return}
  switch(action) {
    case 'sound': {
      sound ??= new AudioContext()
      muted=!muted
      if(!muted) {sound.resume();foley('sound')}
      cue('sound').setAttribute('aria-pressed',!muted)
      cue('sound').querySelector('span').textContent=muted?'Sound off':'Sound on'
      break
    }
    case 'back': state=history.pop() || initial();render();break
    case 'restart': history.length=0;state=initial();render();break
    case 'enter':
    case 'meet': go('hello');break
    case 'wedding':
    case 'app': go('vows',{intro:action});break
    case 'join': go('tie');break
    case '1':
    case '2': {
      if(state.page==='cast') {go('ask',{builder:Number(action)});break}
      if(state.page!=='tie') break
      const picked=$('.boat.picked')
      if(picked && picked!==cue(action)) {
        foley('join')
        go('tied')
      } else {
        cue(action).classList.add('picked')
        $('#aside').textContent='Now tie the loose end to '+names[3-Number(action)]+'.'
        stage.classList.add('spooling')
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
  const button=e.target.closest('[data-cue]')
  if(button && !(button===ticket && state.page!=='start')) perform(button.dataset.cue)
})
input.addEventListener('input',()=>{input.setCustomValidity('');state.wish=input.value})
input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();perform('send')}})

// The ticket also works as a normal button for taps and keyboard activation.
const ticket=$('.invite')
let start
ticket.addEventListener('pointerdown',e=>{
  if(e.button!==0)return
  start=[e.clientX,e.clientY]
  ticket.setPointerCapture(e.pointerId)
})
ticket.addEventListener('pointermove',e=>{
  if(!start)return
  const pull=Math.min(1,Math.hypot(start[0]-e.clientX,start[1]-e.clientY)/80)
  ticket.style.setProperty('--pull',pull)
  if(pull>=1){start=null;perform('enter')}
})
for (const event of ['pointerup','pointercancel','lostpointercapture']) ticket.addEventListener(event,()=>{
  start=null
  ticket.style.removeProperty('--pull')
})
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
function route(){
  if(menu.matches(':popover-open')) menu.hidePopover()
  const app=['#home','#tour','#story','#window'].includes(location.hash)
  stage.dataset.ready="true"
  stage.hidden=app
  $('#product').hidden=!app
  if(app){
    cleanup()
    $(location.hash).scrollIntoView()
  }else{
    window.scrollTo(0,0)
    render(location.hash==='#play')
  }
}
window.addEventListener('hashchange',route)
route()
