import './style.css'
import * as T from 'three'
import { cam, hero, boss, draw, lighting, canvas, performanceMode, scene, resize, setQuality, snapshot, type Quality } from './view'
import { DuelCamera, views } from './camera'
import { Duel, type Signal, type Action } from './duel'
import { Effects } from './effects'
import { Score } from './sound'
import { clamp, random, v } from './art'

const $ = <E extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<E>(selector)!
const audio = new Score(),
  fx = new Effects(scene)
const keys = new Set<string>()
const rig = new DuelCamera(cam)
const guide = $<HTMLDialogElement>('#guide')
const notice = $('#notice')
const restore = $('#restore')
const overlay = $('#overlay'),
  resume = $('#continue'),
  restart = $('#restart')
const feedback = $('#feedback'),
  phase = $('#phase'),
  sound = $('#sound')
const health = $('#health'),
  stamina = $('#stamina'),
  spirit = $('#spirit'),
  enemyHp = $('#boss-hp'),
  posture = $('#posture i')
const stick = $('#stick'),
  knob = $('#stick i')
const labels: Partial<Record<Signal, string>> = {
  parry: 'Perfect parry',
  stagger: 'Posture broken',
  rage: 'Phase II  •  Cinder awakened',
  ultimate: 'Keris Spirit',
  empty: 'Spirit not yet full',
  tired: 'Stamina depleted',
}
let messageTime = 0,
  paused = false,
  ready = false,
  held = false,
  worldTime = 0.6
let duel = new Duel(signal)
let jx = 0,
  jy = 0,
  touchId = -1
let last = 0
let slashId = -1
let clean = false
let saving = false
let noticeTimeout = 0

function notify(text: string) {
  notice.textContent = text
  notice.classList.add('visible')
  clearTimeout(noticeTimeout)
  noticeTimeout = window.setTimeout(() => notice.classList.remove('visible'), 1750)
}
function setClean(on: boolean) {
  clean = on
  document.body.classList.toggle('clean',on)
  restore.hidden = !on
  notice.classList.remove('visible')
  if (on) release()
}

function openGuide() {
  if (!ready) return
  release()
  guide.showModal()
  audio.playing = false
  if (duel.state==='fighting') void audio.ctx?.suspend()
}
function closeGuide() {
  if (!guide.open) return
  guide.close()
  last = performance.now()
  if (!paused && duel.state==='fighting') audio.awaken()
}

function select(group: string, index:number) {
  document.querySelectorAll(group+' button').forEach((o,i)=>o.setAttribute('aria-pressed', String(i===index)))
}
function changeCamera(index: number) {
  rig.preset = index
  select('#camera',index)
  if (!guide.open) notify(views[index]+' camera')
}
function paintStill(){
  if(!ready) return
  rig.update(duel,0,worldTime,fx.shake,fx.kick,true)
  draw(worldTime,duel.enemy.phase===2)
}
async function saveSnapshot() {
  if(!ready || saving) return
  saving=true
  try {
    const image = await snapshot(worldTime,duel.enemy.phase===2)
    if(!image) throw new Error('No PNG')
    const a = document.createElement('a')
    const url = URL.createObjectURL(image)
    a.href=url
    a.download='Taming-Sari-'+new Date().toISOString().replace(/[:.]/g,'-')+'.png'
    a.click()
    window.setTimeout(()=>URL.revokeObjectURL(url),30000)
    notify('Snapshot saved')
  } catch {
    notify('Could not save snapshot')
  } finally {
    saving=false
  }
}
function updateSoundButton() {
  sound.classList.toggle('muted', audio.muted)
  const text = audio.muted ? 'Enable audio' : 'Mute audio'
  sound.setAttribute('aria-label', text)
  sound.title = text + ' (M)'
  $('#guide-sound span').textContent = audio.muted ? 'Unmute' : 'Mute'
}

function signal(key: Signal, position: T.Vector3) {
  audio.cue(key)
  fx.trigger(key, position)
  const text = labels[key]
  if (text && (!['empty', 'tired'].includes(key) || messageTime <= 0)) {
    feedback.textContent = text
    messageTime = key === 'rage' ? 1.98 : key === 'empty' ? 1.2 : 0.86
  }
}
function release() {
  keys.clear()
  held = false
  jx = jy = 0
  touchId = slashId = -1
  knob.style.transform = ''
}
function showMenu(pause: boolean) {
  const win = duel.state === 'victory'
  setClean(false)
  overlay.hidden = false
  $('#overlay h1').textContent = pause ? 'Paused' : win ? 'Warden vanquished' : 'You fell'
  $('#overlay p').textContent = pause
    ? 'Strike and parry to charge Keris Spirit. Break the Warden’s posture for stronger hits. Roll through fire waves and escape the triangular runes.'
    : win
      ? 'The flames of Gunung Ledang yield to the Keris Taming Sari.'
      : 'Parry as the mace descends or dodge through the blow. Let your stamina recover between combos.'
  resume.textContent = pause ? 'Resume' : win ? 'Duel again' : 'Try again'
  restart.hidden = !pause
  release()
  audio.playing = false
  if (pause) void audio.ctx?.suspend()
  resume.focus({ preventScroll: true })
}
function pause() {
  if (!ready || duel.state === 'victory' || duel.state === 'defeat') return
  if (paused) {
    unpause()
    return
  }
  paused = true
  showMenu(true)
}
function unpause() {
  overlay.hidden = true
  paused = false
  last = performance.now()
  if(duel.state==='fighting') audio.awaken()
}
function reset() {
  if(!ready) return
  duel = new Duel(signal)
  closeGuide()
  audio.reset()
  release()
  unpause()
  fx.reset()
  messageTime = 0
  performanceMode(false)
  render(0,true)
}
function toggleSound() {
  audio.toggle(!paused && !guide.open && duel.state==='fighting')
  updateSoundButton()
  try {localStorage.setItem('ledang.muted',String(audio.muted))} catch { /* Private browsing */ }
}
const levels: Quality[] = ['Auto','Low','Med','High']
function changeQuality(index:number) {
  setQuality(levels[index])
  select('#quality',index)
  paintStill()
}
try {
  audio.muted = localStorage.getItem('ledang.muted')==='true'
  const preferred = levels.indexOf(localStorage.getItem('ledang.quality') as Quality)
  if(preferred>=0) changeQuality(preferred)
} catch { /* Storage is optional, including in the portable file. */ }
updateSoundButton()
document.querySelectorAll<HTMLButtonElement>('#quality button').forEach((button,index)=>{
  button.onclick=()=>{
    changeQuality(index)
    try {localStorage.setItem('ledang.quality',levels[index])} catch { /* Private browsing */ }
  }
})
document.querySelectorAll<HTMLButtonElement>('#camera button').forEach((button,index)=>{
  button.onclick=()=>changeCamera(index)
})
$('#snapshot').onclick = $('#guide-shot').onclick = saveSnapshot
$('#help').onclick = $('#pause-guide').onclick = openGuide
$('#close-guide').onclick = closeGuide
$('#guide-sound').onclick = toggleSound
$('#guide-restart').onclick = reset
$('#hide').onclick = $('#guide-hide').onclick = () => {
  closeGuide()
  if(paused) unpause()
  setClean(true)
}
restore.onclick = () => setClean(false)
guide.addEventListener('cancel',(e)=>{e.preventDefault();closeGuide()})
guide.addEventListener('click', (e)=>{
  const r=guide.getBoundingClientRect()
  if(e.target===guide && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)) closeGuide()
})
resume.onclick = () => (paused ? unpause() : reset())
restart.onclick = reset
sound.onclick = toggleSound
$('#pause').onclick = pause
function activate() {
  if (!ready || paused || guide.open || !overlay.hidden) return false
  if (duel.state === 'waiting') {
    audio.awaken()
    duel.start()
    performanceMode(true)
  }
  return duel.state === 'fighting'
}
function command(action: Action) {
  if (activate()) duel.input(action)
}
const actions: Record<string, Action> = {
  ShiftLeft: 'roll',
  ShiftRight: 'roll',
  KeyQ: 'ultimate',
  KeyE: 'ultimate',
}
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return
  if(!ready) return
  if (e.key==='?' || e.code==='Slash') {
    e.preventDefault()
    return guide.open ? closeGuide() : openGuide()
  }
  switch(e.code) {
    case 'KeyR': return reset()
    case 'KeyP': return void saveSnapshot()
    case 'KeyM': return toggleSound()
    case 'KeyH':
      if (overlay.hidden || paused) {
        closeGuide()
        if(paused) unpause()
        setClean(!clean)
      }
      return
    case 'KeyC': return changeCamera((rig.preset+1)%views.length)
  }
  if(guide.open) return
  if(e.code==='Escape') return pause()
  if (e.code in actions) command(actions[e.code])
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code) && activate()) keys.add(e.code)
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('contextmenu', (e) => e.preventDefault())
window.addEventListener('blur', () => {
  release()
  if (duel.state === 'fighting' && !paused && !guide.open) pause()
})
addEventListener('resize',()=>{
  resize()
  paintStill()
})
canvas.addEventListener('pointerdown',(e)=>{
  if (e.pointerType==='touch' && clean) {
    e.preventDefault()
    setClean(false)
  }
})
// Mouse events also fire for a second button pressed while a slash is held.
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0) {
    command('slash')
    held = true
  } else if (e.button === 2) command('parry')
})
for (const button of document.querySelectorAll<HTMLElement>('[data-move]')) {
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    const action = button.dataset.move as Action
    command(action)
    if (action === 'slash') { held = true; slashId=e.pointerId }
  })
}
function drag(e: PointerEvent) {
  if (e.pointerId !== touchId) return
  const b = stick.getBoundingClientRect()
  const x = ((e.clientX - b.left) / b.width) * 2 - 1,
    y = ((e.clientY - b.top) / b.height) * 2 - 1
  const magnitude = Math.max(1, Math.hypot(x, y))
  jx = x / magnitude
  jy = -y / magnitude
  knob.style.transform = 'translate(' + jx * 77 + '%,' + -jy * 77 + '%)'
}
stick.addEventListener('pointerdown', (e) => {
  if (touchId !== -1 || !activate()) return
  touchId = e.pointerId
  stick.setPointerCapture(touchId)
  drag(e)
})
stick.addEventListener('pointermove', drag)
function up(e: PointerEvent) {
  if (touchId === e.pointerId) {
    touchId = -1
    jx = jy = 0
    knob.style.transform = ''
  } else if (e.pointerId===slashId) { slashId=-1; held=false }
}
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) held = false
})
window.addEventListener('pointerup', up)
window.addEventListener('pointercancel', up)
function controls() {
  const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS')) + jy
  const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + jx
  const { axis, move } = duel
  move.set(axis.x * forward - axis.z * right, 0, axis.z * forward + axis.x * right).clampLength(0, 1)
  if (held && !duel.queued && duel.player.pose === 'idle') duel.input('slash')
}

function syncHud(dt: number) {
  const { player, enemy } = duel
  health.style.transform = 'scaleX(' + player.hp * 0.01 + ')'
  const hpText=String(Math.ceil(player.hp))
  if($('#hp-count').textContent!==hpText) $('#hp-count').textContent=hpText
  stamina.style.transform = 'scaleX(' + duel.stamina * 0.01 + ')'
  spirit.style.transform = 'scaleX(' + duel.spirit * 0.01 + ')'
  enemyHp.style.transform = 'scaleX(' + enemy.hp * 0.01 + ')'
  $('#vitals .lost').style.transform=health.style.transform
  $('#blood .lost').style.transform=enemyHp.style.transform
  posture.style.transform = 'scaleX(' + duel.posture * 0.01 + ')'
  $('#vitals').classList.toggle('charged', duel.spirit >= 100)
  const phaseName = enemy.phase === 2 ? 'Phase II' : ''
  if (phase.textContent !== phaseName) phase.textContent = phaseName
  $('#damage').style.opacity = String(fx.pain)
  messageTime -= dt
  feedback.style.opacity = String(clamp(messageTime * 3.6))
}
function render(dt: number, snap=false) {
  const { player, enemy } = duel
  controls()
  const time = duel.update(dt)
  const elapsed = duel.state === 'waiting' ? dt : time
  worldTime += elapsed
  hero.root.position.copy(player.pos)
  boss.root.position.copy(enemy.pos)
  hero.root.rotation.y = player.pose === 'roll' ? Math.atan2(duel.roll.x, duel.roll.z) : player.angle
  boss.root.rotation.y = enemy.angle
  hero.pose(player, worldTime)
  boss.pose(enemy, worldTime)
  const rage = enemy.phase === 2
  lighting.rim.intensity = rage ? 2.64 : 0.77
  if (rage && enemy.hp > 0 && time > 0) {
    const core = boss.core.getWorldPosition(v(0, 0, 0))
    fx.sparks.create(core, false, Math.floor(random()+time*111), 1.3)
  }
  if (player.pose === 'ultimate') fx.sparks.create(hero.tip.getWorldPosition(v(0, 0, 0)), true, Math.floor(random()+time*240), 2.4)
  if (enemy.hp > 0 && elapsed > 0) {
    // Sparks break away from the hot stone along the mace head.
    const origin = boss.tip.getWorldPosition(v(0, 0, 0))
    origin.y += 0.49
    fx.sparks.create(origin, false, Math.floor(random() + elapsed * (rage ? 65 : 23)), 2.31)
  }
  fx.update(duel, elapsed, worldTime,cam)
  audio.step(0,player.stride,player.speed)
  audio.step(1,enemy.stride,enemy.speed)
  audio.phase = enemy.phase
  audio.playing = duel.state === 'fighting'
  rig.update(duel,dt,worldTime,fx.shake,fx.kick,snap)
  syncHud(dt)
  draw(worldTime, rage)
  if (duel.endTime > 1.29 && overlay.hidden) showMenu(false)
}
function loop(now: number) {
  requestAnimationFrame(loop)
  if (paused || document.hidden || !overlay.hidden) return
  if (guide.open) {
    const dt = Math.min(.1, (now-last)/1000)
    last=now
    rig.update(duel,dt,worldTime,fx.shake,fx.kick)
    draw(worldTime,duel.enemy.phase===2)
    return
  }
  const dt = Math.min(0.105, Math.max(0, (now - last) / 1000))
  last = now
  render(dt)
}
T.DefaultLoadingManager.onLoad = () => {
  render(0,true)
  ready = true
  last=performance.now()
  $('#loading').classList.add('loaded')
  requestAnimationFrame(loop)
}
