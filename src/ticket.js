// This small part of the show runs before the ticket is painted. It owns
// gestures and audio throughout, even if a puppet module takes a while.
(() => {
  const root = document.currentScript.parentElement
  const moduleURL = document.currentScript.dataset.play
  const app = () => /^#(home|tour|story|window)$/.test(location.hash)
  let enter, pending, drag, sound, muted = true

  function setView() {
    root.dataset.ticket = !app()
    if (app() && pending) {
      pending.removeAttribute('aria-busy')
      pending = null
    }
  }
  setView()
  window.addEventListener('hashchange', setView)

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
    const stage = ticket.closest('#theatre')
    if (app() || pending || stage.dataset.page !== 'start') return
    if (stage.hasAttribute('data-failed')) {
      location.reload()
    } else if (enter) {
      enter()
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

  root.addEventListener('click', e => {
    const button = e.target.closest('[data-cue]')
    if (!button) return
    if (button.dataset.cue === 'enter') tear(button)
    if (button.dataset.cue === 'sound') toggleSound(button)
  })

  root.addEventListener('pointerdown', e => {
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
  root.addEventListener('pointermove', e => {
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
    root.addEventListener(event, release)
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const stage = root.querySelector('#theatre')
    try {
      const {start} = await import(moduleURL)
      enter = start(foley)
      window.removeEventListener('hashchange', setView)
    } catch (error) {
      stage.dataset.failed = 'true'
      const ticket = stage.querySelector('.invite')
      ticket.setAttribute('aria-label','The show couldn’t load. Retry or skip to the app.')
      ticket.removeAttribute('aria-busy')
      pending = null
      console.error('Could not load the show',error)
      return
    }
    if (pending) {
      pending.removeAttribute('aria-busy')
      pending = null
      if (!app()) enter()
    }
  })
})()
