const aboutFrame = document.querySelector('.about-frame')
const hint = document.querySelector('.about-hold-hint')
const fabric = aboutFrame.querySelector('.about-fabric')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const sculptures = [...aboutFrame.querySelectorAll('.about-statue')]
const controls = 'a, button, input, select, textarea, [contenteditable], [role="button"]'
const live = new AbortController()
const scrollKeys = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '])
const keysHeld = new Set()

// The focus point, approach and brief rest vary with each scene.
const beats = [
  { focus: .55, pace: 560, brake: 590, rest: .32 },
  { focus: .53, pace: 690, brake: 385, rest: .60, approach: 1.10, truck: -38, shift: 70, scale: .905, light: .65 },
  { focus: .58, pace: 622, brake: 530, rest: .36, approach: 1.02, truck: 18, shift: 83, scale: .944, light: .79 },
  { focus: .57, pace: 650, brake: 300, rest: .96, approach: 1.32, truck: -50, shift: 104, scale: .859, light: .54 }
]

let enabled = !location.hash && scrollY === 0
let routeDirty = true
let route
let frame
let wakeTimer
let lastTime
let position = scrollY
let expected = scrollY
let speed = 0
let next = 0
let rest = 0
let reverseUntil = 0
let manualUntil = 0
let held
let touching = false
let pointer
let hintPoint

function listen(target, event, handle, options = {}) {
  target.addEventListener(event, handle, { ...options, signal: live.signal })
}

function measure() {
  const viewport = innerHeight
  const limit = Math.max(0, document.documentElement.scrollHeight - viewport)
  const intro = aboutFrame.querySelector('.about-intro-copy')
  const boxes = [intro, ...aboutFrame.querySelectorAll('.about-labor-text')]
  const scenes = boxes.map((text, i) => {
    const box = text.getBoundingClientRect()
    const art = sculptures[i - 1]
    const beat = beats[i]
    const point = Math.min(limit, Math.max(0, scrollY + (box.top + box.bottom) / 2 - viewport * beat.focus))
    return { ...beat, point, art, approach: viewport * beat.approach }
  })
  route = { limit, scenes, motionScale: Math.min(1, Math.max(.42, aboutFrame.clientWidth / 1920)), anchors: [0, ...scenes.map(scene => scene.point), limit] }
  routeDirty = false
}

function resetFromScroll() {
  position = expected = scrollY
  next = route?.scenes.findIndex(scene => scene.point > position + 1) ?? 0
  if (next < 0) next = route.scenes.length
  speed = 0
  rest = 0
  lastTime = undefined
}

function renderDepth() {
  if (reducedMotion.matches) return
  const { anchors, motionScale } = route
  for (let i = 1; i < anchors.length; i++) {
    const end = anchors[i]
    const start = anchors[i - 1]
    if (position > end || end <= start) continue
    const phase = (position - start) / (end - start)
    const fabricDepth = Math.sin(Math.PI * phase) ** 2
    const sceneTruck = route.scenes[i - 1]?.truck ?? 0
    const fabricTruck = Math.max(-16, Math.min(16, -sceneTruck * .32))
    fabric.style.setProperty('--fabric-truck', `${(fabricTruck * fabricDepth * motionScale).toFixed(3)}px`)
    fabric.style.setProperty('--fabric-shift', `${(-36 * fabricDepth * motionScale).toFixed(3)}px`)
    break
  }
  for (const scene of route.scenes) {
    if (!scene.art) continue
    const t = Math.min(1, Math.max(0, 1 - (scene.point - position) / scene.approach))
    const depth = t * t * (3 - 2 * t)
    if (scene.depth === depth) continue
    scene.depth = depth
    // A lower origin on Perseverance keeps its plinth anchored during the climb.
    scene.art.style.setProperty('--scene-truck', `${scene.truck * (1 - depth) * motionScale}px`)
    scene.art.style.setProperty('--scene-shift', `${-scene.shift * (1 - depth) * motionScale}px`)
    scene.art.style.setProperty('--scene-scale', String(scene.scale + (1 - scene.scale) * depth))
    scene.art.style.setProperty('--scene-light', String(scene.light + (1 - scene.light) * depth))
  }
}

function runnable(time) {
  return enabled && !reducedMotion.matches && !document.hidden && held === undefined && !touching &&
    keysHeld.size === 0 && time >= reverseUntil && time >= manualUntil && (!route || position < route.limit - .1)
}

function renderHint(dt, time) {
  const show = enabled && !reducedMotion.matches && !document.hidden && pointer &&
    (held !== undefined || runnable(time))
  hint.hidden = !show
  if (!show) {
    hintPoint = undefined
    return false
  }
  const holding = held !== undefined
  const label = holding ? '이어서 감상' : '잠시 멈추기'
  if (hint.textContent !== label) hint.textContent = label
  hint.toggleAttribute('data-held', holding)
  const x = Math.max(6, Math.min(innerWidth - hint.offsetWidth - 6, pointer.x + 16))
  const y = Math.max(6, Math.min(innerHeight - hint.offsetHeight - 6, pointer.y + 20))
  hintPoint ??= { x, y }
  const ease = 1 - Math.exp(-dt * 24)
  hintPoint.x += (x - hintPoint.x) * ease
  hintPoint.y += (y - hintPoint.y) * ease
  hint.style.transform = `translate3d(${hintPoint.x}px,${hintPoint.y}px,0)`
  return Math.abs(x - hintPoint.x) + Math.abs(y - hintPoint.y) > .25
}

function schedule() {
  if (frame === undefined && !document.hidden) frame = requestAnimationFrame(tick)
}

function tick(time) {
  frame = undefined
  const dt = lastTime === undefined ? 1 / 60 : Math.min((time - lastTime) / 1000, .05)
  lastTime = time
  if (routeDirty && held === undefined) {
    const oldScene = route?.scenes[next]
    measure()
    if (!rest && (!oldScene || route.scenes[next]?.point < position - .5)) resetFromScroll()
  }

  if (runnable(time)) {
    if (rest > 0) {
      rest = Math.max(0, rest - dt)
      if (!rest) next++
    } else {
      const scene = route.scenes[next]
      const target = scene?.point ?? route.limit
      const distance = Math.max(0, target - position)
      const brake = scene?.brake ?? 410
      speed = Math.min(scene?.pace ?? 650, speed + 570 * dt, Math.sqrt(2 * brake * distance))
      if (distance <= Math.max(.4, speed * dt)) {
        position = target
        speed = 0
        rest = scene?.rest ?? 0
      } else {
        position += speed * dt
      }
      expected = position
      window.scrollTo({ top: position, behavior: 'instant' })
      renderDepth()
    }
  }

  const following = renderHint(dt, time)
  if (runnable(time) || following) schedule()
  else lastTime = undefined
}

function pauseMotion() {
  speed = 0
  lastTime = undefined
  schedule()
}

function scheduleWake() {
  clearTimeout(wakeTimer)
  if (document.hidden || !enabled || reducedMotion.matches) return
  const delay = Math.max(reverseUntil, manualUntil) - performance.now()
  if (delay > 0) wakeTimer = setTimeout(scheduleWake, delay + 1)
  else schedule()
}

function reverseInput() {
  reverseUntil = performance.now() + 5000
  pauseMotion()
  scheduleWake()
}

function release() {
  if (held === undefined && !touching) return
  held = undefined
  touching = false
  pauseMotion()
  scheduleWake()
}

listen(aboutFrame, 'pointermove', event => {
  pointer = event.pointerType === 'mouse' && !event.target.closest(controls)
    ? { x: event.clientX, y: event.clientY }
    : undefined
  schedule()
}, { passive: true })
listen(aboutFrame, 'pointerleave', () => {
  pointer = undefined
  schedule()
})
listen(aboutFrame, 'pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0 || event.target.closest(controls) ||
      !enabled || reducedMotion.matches || (route && position >= route.limit - .1)) return
  held = event.pointerId
  pauseMotion()
}, { passive: true })
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  listen(window, type, event => {
    if (event.pointerId === held) release()
  }, { passive: true })
}
listen(window, 'keydown', event => {
  if (!scrollKeys.has(event.key) || event.ctrlKey || event.altKey || event.metaKey ||
      event.target.closest?.(controls)) return
  keysHeld.add(event.key)
  manualUntil = performance.now() + 100
  pauseMotion()
})
listen(window, 'keyup', event => {
  if (!keysHeld.delete(event.key)) return
  manualUntil = Math.max(manualUntil, performance.now() + 100)
  scheduleWake()
})
listen(window, 'blur', () => {
  keysHeld.clear()
  pointer = undefined
  release()
  schedule()
})
listen(aboutFrame, 'touchstart', event => {
  if (event.target.closest(controls)) return
  touching = true
  pauseMotion()
}, { passive: true })
for (const type of ['touchend', 'touchcancel']) {
  listen(window, type, event => {
    if (!event.touches.length) release()
  }, { passive: true })
}

listen(window, 'wheel', event => {
  if (!enabled || reducedMotion.matches || event.ctrlKey || event.shiftKey ||
      Math.abs(event.deltaX) > Math.abs(event.deltaY) || !event.deltaY) return
  if (event.deltaY < 0) {
    reverseInput()
  } else if (event.cancelable) {
    event.preventDefault()
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1
    window.scrollTo({ top: scrollY + event.deltaY * unit * 1.5, behavior: 'instant' })
    resetFromScroll()
    if (route && held === undefined) renderDepth()
    manualUntil = performance.now() + 50
    scheduleWake()
  }
}, { passive: false })

listen(window, 'scroll', () => {
  if (Math.abs(scrollY - expected) <= 1) return
  const movingUp = scrollY < expected
  resetFromScroll()
  if (route && held === undefined) renderDepth()
  if (movingUp && performance.now() < reverseUntil) reverseInput()
  else {
    manualUntil = performance.now() + 50
    scheduleWake()
  }
}, { passive: true })

const observer = new ResizeObserver(() => {
  routeDirty = true
  schedule()
})
observer.observe(aboutFrame)
for (const image of sculptures) observer.observe(image)
listen(window, 'resize', () => {
  routeDirty = true
  schedule()
}, { passive: true })
listen(window, 'hashchange', () => {
  enabled = !location.hash
  resetFromScroll()
  schedule()
})
listen(document, 'visibilitychange', () => {
  if (document.hidden) {
    keysHeld.clear()
    cancelAnimationFrame(frame)
    frame = undefined
    clearTimeout(wakeTimer)
    hint.hidden = true
    pointer = undefined
    held = undefined
    touching = false
    lastTime = undefined
    speed = 0
  } else scheduleWake()
})
listen(reducedMotion, 'change', () => {
  if (reducedMotion.matches) {
    for (const art of sculptures) {
      art.style.removeProperty('--scene-truck')
      art.style.removeProperty('--scene-shift')
      art.style.removeProperty('--scene-scale')
      art.style.removeProperty('--scene-light')
    }
  }
  routeDirty = true
  resetFromScroll()
  scheduleWake()
  schedule()
})
listen(window, 'pagehide', event => {
  keysHeld.clear()
  cancelAnimationFrame(frame)
  frame = undefined
  clearTimeout(wakeTimer)
  hint.hidden = true
  pointer = undefined
  held = undefined
  touching = false
  lastTime = undefined
  if (!event.persisted) {
    observer.disconnect()
    live.abort()
  }
})
listen(window, 'pageshow', event => {
  if (event.persisted) scheduleWake()
})
document.fonts.ready.then(() => {
  if (!live.signal.aborted) {
    routeDirty = true
    schedule()
  }
})
