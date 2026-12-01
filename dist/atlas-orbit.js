const gallery = document.querySelector('.atlas-orbit')
const exhibition = gallery.closest('.atlas-exhibition')
const cards = [...gallery.querySelectorAll('.orbit-card')]
const status = gallery.querySelector('#orbit-status')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const turn = 2 * Math.PI
const step = turn / cards.length
const speed = turn / 90_000
const manualDelay = 2000

let angle = 0
let width = 0
let visible = false
let userPaused = false
let pointer
let suppressPointerClick = false
let manualUntil = 0
let hover
let focus
let frameId
let wakeId
let previousTime
let wheelVelocity = 0
let listeners

function draw() {
  const radius = width * .29
  const elevation = .12
  const camera = width * 1.65
  const depth = cards.map((card, index) => {
    const phase = angle + index * step
    const distance = Math.cos(phase) * radius
    const scale = camera / (camera - distance)
    const x = Math.sin(phase) * radius * scale
    const y = distance * elevation * scale
    card.style.transform = `translate(-50%, -50%) translate3d(${x}px, ${y}px, 0) scale(${scale})`
    const light = .59 - x / width * .8 - y / width * .8
    card.style.setProperty('--orbit-light', light.toFixed(3))
    return { card, distance }
  })

  depth.sort((a, b) => a.distance - b.distance)
  depth.forEach(({ card, distance }, rank) => {
    card.style.zIndex = String(distance < 0 ? rank + 1 : rank + 11)
  })
}

function stop() {
  cancelAnimationFrame(frameId)
  clearTimeout(wakeId)
  frameId = wakeId = previousTime = undefined
}

function endWheel() {
  wheelVelocity = 0
  gallery.removeAttribute('data-wheel')
}

function sync() {
  stop()
  if (!visible || document.hidden || pointer?.dragging || motion.matches) {
    endWheel()
    return
  }

  if (!wheelVelocity) {
    if (userPaused || hover || focus) return
    const remaining = manualUntil - performance.now()
    if (remaining > 0) {
      wakeId = setTimeout(sync, remaining)
      return
    }
  }

  function rotate(time) {
    if (previousTime !== undefined) {
      const elapsed = time - previousTime
      if (wheelVelocity) {
        const decay = Math.exp(-elapsed / 220)
        angle = (angle + wheelVelocity * 220 * (1 - decay)) % turn
        wheelVelocity *= decay
        if (Math.abs(wheelVelocity) < speed * .4) {
          draw()
          endWheel()
          sync()
          return
        }
      } else {
        angle = (angle + elapsed * speed) % turn
      }
    }
    previousTime = time
    draw()
    frameId = requestAnimationFrame(rotate)
  }
  frameId = requestAnimationFrame(rotate)
}

function move(delta) {
  endWheel()
  angle = (angle + delta) % turn
  manualUntil = performance.now() + manualDelay
  draw()
  sync()
}

function activate() {
  listeners = new AbortController()
  const { signal } = listeners
  gallery.hidden = false
  width = gallery.clientWidth
  draw()

  const sizeObserver = new ResizeObserver(([entry]) => {
    width = entry.contentRect.width
    draw()
  })
  sizeObserver.observe(gallery)

  const visibilityObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio > 0
    sync()
  })
  visibilityObserver.observe(gallery)

  function clearHover() {
    hover?.removeAttribute('data-hover')
    hover = undefined
  }

  cards.forEach((card, index) => {
    card.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse' || pointer) return
      clearHover()
      hover = card
      card.setAttribute('data-hover', '')
      sync()
    }, { signal })
    card.addEventListener('pointerleave', () => {
      if (hover !== card) return
      clearHover()
      sync()
    }, { signal })
    card.addEventListener('focus', () => {
      focus = card
      if (card.matches(':focus-visible') && Math.cos(angle + index * step) <= 0) {
        angle = -index * step
        draw()
      }
      sync()
    }, { signal })
    card.addEventListener('blur', () => {
      focus = undefined
      sync()
    }, { signal })
    if (card.matches('a')) {
      card.addEventListener('click', event => {
        if (event.detail && suppressPointerClick) event.preventDefault()
      }, { signal })
    }
  })

  gallery.addEventListener('keydown', event => {
    if (event.code === 'Space' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault()
      if (event.repeat || motion.matches) return
      userPaused = !userPaused
      status.textContent = userPaused ? '자동 회전 정지' : '자동 회전 재개'
      sync()
      return
    }
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    const direction = event.key === 'ArrowRight' ? 1 : -1
    const current = cards.indexOf(document.activeElement)
    const front = Math.round(-angle / step)
    const index = ((current < 0 ? front : current) + direction + cards.length * 2) % cards.length
    angle = -index * step
    move(0)
    cards[index].focus({ preventScroll: true })
  }, { signal })

  exhibition.addEventListener('wheel', event => {
    if (!event.cancelable || event.ctrlKey || event.metaKey) return
    const bounds = exhibition.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width
    const y = (event.clientY - bounds.top) / bounds.height
    const overOrbit = ((x - .5025) / .43) ** 2 + ((y - .338) / .14) ** 2 <= 1
    const overSphere = ((x - .5025) / .13) ** 2 + ((y - .545) / .108) ** 2 <= 1
    const between = Math.abs(x - .5025) <= .13 && y >= .338 && y <= .545
    if (!overOrbit && !overSphere && !between) return

    const horizontal = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)
    const delta = horizontal ? event.deltaX || event.deltaY : event.deltaY
    if (!delta) return
    event.preventDefault()
    if (motion.matches) {
      move(Math.sign(delta) * step)
      return
    }

    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? width : 1
    const impulse = Math.max(-.008, Math.min(.008, delta * units / width * .04))
    if (Math.sign(impulse) !== Math.sign(wheelVelocity)) wheelVelocity = 0
    wheelVelocity = Math.max(-.012, Math.min(.012, wheelVelocity + impulse))
    if (Math.abs(wheelVelocity) < speed * .4) {
      endWheel()
      return
    }
    const wasRunning = frameId !== undefined
    manualUntil = performance.now() + manualDelay
    gallery.setAttribute('data-wheel', '')
    if (!wasRunning) sync()
  }, { passive: false, signal })

  gallery.addEventListener('pointerdown', event => {
    if (!event.isPrimary) return
    suppressPointerClick = false
    if (event.pointerType !== 'touch') return
    clearHover()
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, start: event.clientX }
  }, { signal })

  gallery.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return
    const delta = event.clientX - pointer.x
    if (!pointer.dragging) {
      if (Math.abs(delta) < 8 || Math.abs(delta) <= Math.abs(event.clientY - pointer.y)) return
      pointer.dragging = true
      suppressPointerClick = true
      gallery.setPointerCapture(event.pointerId)
    }
    if (motion.matches && Math.abs(event.clientX - pointer.start) < 32) return
    pointer.x = event.clientX
    pointer.start = event.clientX
    move(motion.matches ? Math.sign(delta) * step : delta / width * 4)
  }, { signal })

  function finishDrag(event) {
    if (pointer?.id !== event.pointerId) return
    if (pointer.dragging) manualUntil = performance.now() + manualDelay
    pointer = undefined
    sync()
  }

  for (const type of ['pointerup', 'pointercancel']) {
    gallery.addEventListener(type, finishDrag, { signal })
  }
  gallery.addEventListener('lostpointercapture', event => {
    if (event.target === gallery) finishDrag(event)
  }, { signal })

  document.addEventListener('visibilitychange', sync, { signal })
  motion.addEventListener('change', sync, { signal })

  addEventListener('pagehide', () => {
    listeners.abort()
    sizeObserver.disconnect()
    visibilityObserver.disconnect()
    stop()
    endWheel()
    visible = false
    pointer = focus = undefined
    clearHover()
  }, { once: true, signal })
}

activate()
addEventListener('pageshow', event => {
  if (event.persisted) activate()
})
