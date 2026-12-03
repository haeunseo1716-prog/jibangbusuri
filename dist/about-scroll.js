const aboutReducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const readingGroups = [...document.querySelectorAll('.about-intro-copy, .about-labor-copy')]
const sculptures = [...document.querySelectorAll('.about-art')]
const travelSpeed = 580
const readingSeconds = 3
const pointerHolds = new Set()
let frame
let lastTime
let position
let expectedPosition
let route
let routeDirty = true
let manualUntil = 0
let enabled = !location.hash && scrollY === 0
let touching = false

function smoothstep(value) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * t * (t * (6 * t - 15) + 10)
}

function readingWindow(start, end, recoveryEnd) {
  const width = end - start
  const transitions = Array.from({ length: 96 }, (_, index) => 1 - smoothstep((index + .5) / 96))
  let slow = 1
  let fast = travelSpeed
  // Solve the integral of distance / speed once for each measured reading window.
  for (let i = 0; i < 22; i++) {
    const trial = (slow + fast) / 2
    const duration = width / transitions.length * transitions.reduce(
      (sum, fraction) => sum + 1 / (trial + (travelSpeed - trial) * fraction), 0
    )
    if (duration > readingSeconds) slow = trial
    else fast = trial
  }
  return { start, end, recoveryEnd, minimum: (slow + fast) / 2 }
}

function measureRoute() {
  const viewport = window.innerHeight
  const limit = Math.max(0, document.documentElement.scrollHeight - viewport)
  const offset = scrollY
  const range = document.createRange()
  const windows = readingGroups.map(group => {
    const paragraphs = group.querySelectorAll('p')
    range.setStart(paragraphs[0], 0)
    const last = paragraphs[paragraphs.length - 1]
    range.setEnd(last, last.childNodes.length)
    const { top, bottom } = range.getBoundingClientRect()
    let start = bottom + offset - viewport
    let end = top + offset
    // When the copy is taller than the viewport, slow down around its center.
    if (start >= end) {
      const center = (start + end) / 2
      start = center - viewport * .15
      end = center + viewport * .15
    }
    const safeEnd = Math.max(0, Math.min(limit, end))
    return { start: Math.min(Math.max(0, start), safeEnd), end: safeEnd }
  }).filter(({ start, end }) => end > start)
  const reading = windows.map(({ start, end }, index) =>
    readingWindow(start, end, Math.min(end + 92, windows[index + 1]?.start ?? limit))
  )
  routeDirty = false
  return { limit, reading, tailLength: Math.min(330, limit - (reading.at(-1)?.recoveryEnd ?? 0)) }
}

function speedAt(point) {
  const { limit, reading, tailLength } = route
  const section = reading.find(({ start, end, recoveryEnd }) => point >= start && point <= Math.max(end, recoveryEnd))
  let cruise = travelSpeed
  if (section) {
    const { start, end, recoveryEnd, minimum } = section
    const fraction = point <= end
      ? 1 - smoothstep((point - start) / (end - start))
      : smoothstep((point - end) / (recoveryEnd - end))
    cruise = minimum + (travelSpeed - minimum) * fraction
  }
  if (!tailLength) return cruise
  const tail = Math.min(1, Math.max(0, (limit - point) / tailLength))
  const arrival = 1 + (tail ** .8 - 1) * smoothstep(1 - tail)
  return cruise * arrival
}

function stopAboutScroll() {
  cancelAnimationFrame(frame)
  frame = undefined
}

function syncPosition() {
  position = expectedPosition = scrollY
  lastTime = undefined
}

function advanceAboutScroll(time) {
  if (routeDirty) route = measureRoute()
  if (touching || pointerHolds.size || time < manualUntil) {
    syncPosition()
    frame = requestAnimationFrame(advanceAboutScroll)
    return
  }

  const dt = lastTime === undefined ? 0 : Math.min(time - lastTime, 50) / 1000
  lastTime = time
  const speed = speedAt(position)
  position = Math.min(route.limit, position + dt * speedAt(position + speed * dt / 2))
  const finished = route.limit - position < .09
  if (finished) position = route.limit
  window.scrollTo({ top: position, behavior: 'instant' })
  expectedPosition = scrollY
  if (finished) stopAboutScroll()
  else frame = requestAnimationFrame(advanceAboutScroll)
}

function startAboutScroll() {
  if (frame !== undefined || !enabled || document.hidden || aboutReducedMotion.matches) return
  if (routeDirty) route = measureRoute()
  syncPosition()
  if (position >= route.limit) return
  frame = requestAnimationFrame(advanceAboutScroll)
}

function invalidateRoute() {
  routeDirty = true
}

const aboutSizeObserver = new ResizeObserver(invalidateRoute)
for (const target of [document.querySelector('.about-frame'), ...readingGroups, ...sculptures]) {
  aboutSizeObserver.observe(target)
}
addEventListener('resize', invalidateRoute, { passive: true })
for (const sculpture of sculptures) sculpture.addEventListener('load', invalidateRoute)
document.fonts.ready.then(invalidateRoute)
document.fonts.addEventListener('loadingdone', invalidateRoute)

addEventListener('wheel', event => {
  if (!enabled || aboutReducedMotion.matches || event.ctrlKey || event.shiftKey ||
      Math.abs(event.deltaX) > Math.abs(event.deltaY) || !event.deltaY || !event.cancelable) return
  event.preventDefault()
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1
  window.scrollTo({ top: scrollY + event.deltaY * unit * 1.5, behavior: 'instant' })
  syncPosition()
  startAboutScroll()
}, { passive: false })

addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' && event.button === 0) pointerHolds.add(event.pointerId)
}, { passive: true })
for (const type of ['pointerup', 'pointercancel']) {
  addEventListener(type, event => {
    if (!pointerHolds.delete(event.pointerId)) return
    syncPosition()
    startAboutScroll()
  }, { passive: true })
}
for (const type of ['touchstart', 'touchend', 'touchcancel']) {
  addEventListener(type, event => {
    touching = event.touches.length > 0
    if (!touching) syncPosition()
  }, { passive: true })
}
addEventListener('scroll', () => {
  if (Math.abs(scrollY - expectedPosition) <= 1) return
  // Keep native touch momentum, keyboard and scrollbar input ahead of auto-scroll.
  manualUntil = performance.now() + 50
  syncPosition()
  startAboutScroll()
}, { passive: true })
addEventListener('scrollend', () => {
  manualUntil = 0
}, { passive: true })
addEventListener('hashchange', () => {
  enabled = !location.hash
  if (enabled) startAboutScroll()
  else stopAboutScroll()
})
addEventListener('pagehide', stopAboutScroll)
addEventListener('blur', () => {
  pointerHolds.clear()
  touching = false
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopAboutScroll()
  else startAboutScroll()
})
aboutReducedMotion.addEventListener('change', event => {
  if (event.matches) stopAboutScroll()
  else startAboutScroll()
})

document.fonts.ready.then(startAboutScroll)
