// This small part of the show runs before the ticket is painted. It owns
// gestures and audio throughout, even if a puppet module takes a while.
(() => {
  const stage = document.currentScript.parentElement
  const moduleURL = document.currentScript.dataset.play
  const chapter = () => /^#(home|tour|story|window)$/.test(location.hash) ? location.hash.slice(1) : ''
  let show, pending, chapterButton, drag, sound, muted = true

  function setView() {
    const leaf = chapter()
    if (leaf && pending) {
      pending.removeAttribute('aria-busy')
      pending = null
    }
    stage.dataset.chapter = leaf
    if (show) show.route(leaf)
    else stage.dataset.page = leaf ? 'book' : 'start'

    // A direct chapter link needs no curtain. Once seen, keep it for transitions.
    if (!leaf && !stage.hasAttribute('data-ticket')) {
      stage.dataset.ticket = 'true'
      // The paper and controls are live immediately. Let the three embedded
      // fonts settle together so fallback lettering never moves the ticket art.
      if (document.fonts) {
        const faces = ['500 72px TicketSerif','700 16px TicketSans','600 22px TicketHand']
        stage.dataset.printing = 'true'
        Promise.allSettled(faces.map(face=>document.fonts.load(face)))
          .then(()=>delete stage.dataset.printing)
      }
    }
  }
  setView()
  window.addEventListener('hashchange', () => {
    chapterButton?.removeAttribute('aria-busy')
    chapterButton = null
    stage.querySelectorAll('[popover]:popover-open').forEach(panel=>panel.hidePopover())
    setView()
  })

  // Short paper, wood and bell effects, enabled only by the sound control.
  function foley(kind) {
    if (muted || sound?.state !== 'running') return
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

  function tear(ticket) {
    if (chapter() || pending || stage.dataset.page !== 'start') return
    if (stage.hasAttribute('data-failed')) {
      location.reload()
    } else if (show) {
      show.perform('enter')
    } else {
      pending = ticket
      ticket.setAttribute('aria-busy','true')
    }
  }

  async function toggleSound(button) {
    const label = button.querySelector('span')
    muted = !muted
    button.setAttribute('aria-pressed', !muted)
    label.textContent = muted ? 'Sound off' : 'Sound on'
    if (muted) return
    try {
      // Start inside the original user gesture, including during module fetch.
      sound ??= new AudioContext()
      await sound.resume()
      foley('sound')
    } catch {
      // A blocked audio device must never stop the show.
      muted = true
      button.disabled = true
      button.setAttribute('aria-pressed', 'false')
      label.textContent = 'No audio'
    }
  }

  stage.addEventListener('click', e => {
    const button = e.target.closest('[data-cue]')
    if (!button) {
      const link = e.target.closest('#program a')
      if (link) link.closest('#program').hidePopover()
      return
    }
    // A visitor can follow a direct chapter link before the rig is ready.
    if (!show && !stage.hasAttribute('data-failed') && button.closest('.leaf')) {
      chapterButton?.removeAttribute('aria-busy')
      chapterButton = button
      button.setAttribute('aria-busy','true')
    }
    if (button.dataset.cue === 'enter') tear(button)
    if (button.dataset.cue === 'sound') toggleSound(button)
  })

  stage.addEventListener('pointerdown', e => {
    const ticket = e.target.closest('.invite')
    if (!ticket || e.button !== 0 || drag || pending) return
    drag = {ticket, id:e.pointerId, x:e.clientX, y:e.clientY}
    ticket.setPointerCapture(e.pointerId)
  })
  function release(e) {
    if (drag?.id !== e.pointerId) return
    drag.ticket.style.removeProperty('--pull')
    drag = null
  }
  stage.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return
    const {ticket,x,y} = drag
    const pull = Math.min(1, Math.hypot(x-e.clientX,y-e.clientY)/80)
    ticket.style.setProperty('--pull',pull)
    if (pull === 1) {
      release(e)
      tear(ticket)
    }
  })
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    stage.addEventListener(event, release)
  }

  document.addEventListener('DOMContentLoaded', async () => {
    try {
      const {start} = await import(moduleURL)
      show = start(foley)
      setView()
    } catch (error) {
      stage.dataset.failed = 'true'
      const ticket = stage.querySelector('.invite')
      ticket.setAttribute('aria-label','The show couldn’t load. Retry or skip to the app.')
      ticket.removeAttribute('aria-busy')
      pending = null
      chapterButton?.removeAttribute('aria-busy')
      chapterButton = null
      console.error('Could not load the show',error)
      return
    }
    if (chapterButton) {
      chapterButton.removeAttribute('aria-busy')
      if (chapterButton.offsetWidth) show.perform(chapterButton.dataset.cue)
      chapterButton = null
    }
    if (pending) {
      pending.removeAttribute('aria-busy')
      pending = null
      if (!chapter()) show.perform('enter')
    }
  })
})()
