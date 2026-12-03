const gallery = document.querySelector('.atlas-orbit')
const cards = [...gallery.querySelectorAll('.orbit-card')]
const faces = cards.map(card => card.querySelector('.orbit-card-face'))
const labels = [...gallery.querySelectorAll('.orbit-new')]
const status = gallery.querySelector('#orbit-status')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const turn = 2 * Math.PI
const step = turn / cards.length
const speed = turn / 90_000

let angle = 0
let width = 0
let visible = false
let userPaused = false
let pointer
let suppressPointerClick = false
let hover
let lastDragPoint
let focus
let frameId
let previousTime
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
    faces[index].style.setProperty('--orbit-light', light.toFixed(3))
    return { card, distance }
  })

  depth.sort((a, b) => a.distance - b.distance)
  depth.forEach(({ card, distance }, rank) => {
    card.style.zIndex = String(distance < 0 ? rank + 1 : rank + 11)
  })
}

// Keep the glyph texture stable while the card is translated and scaled.
function rasterizeLabels() {
  const density = Math.min(4, Math.max(2, Math.ceil(devicePixelRatio * 1.5)))
  for (const label of labels) {
    const canvas = label.querySelector('canvas') || document.createElement('canvas')
    const rows = [...label.querySelectorAll('span, strong')]
    canvas.width = Math.ceil(label.offsetWidth * density)
    canvas.height = Math.ceil(label.offsetHeight * density)
    const ctx = canvas.getContext('2d')
    if (!ctx || !canvas.width || !canvas.height) continue
    ctx.scale(density, density)
    ctx.textAlign = 'center'
    for (const row of rows) {
      const style = getComputedStyle(row)
      ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      const metrics = ctx.measureText(row.textContent)
      const baseline = row.offsetTop + (row.offsetHeight + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2
      ctx.fillStyle = getComputedStyle(label).color
      ctx.fillText(row.textContent, label.offsetWidth / 2, baseline)
    }
    canvas.setAttribute('aria-hidden', 'true')
    if (!canvas.parentElement) label.append(canvas)
    label.setAttribute('data-raster', '')
  }
}

function stop() {
  cancelAnimationFrame(frameId)
  frameId = previousTime = undefined
}

function sync() {
  stop()
  if (!visible || document.hidden || pointer?.dragging || motion.matches || userPaused || hover || focus) return

  function rotate(time) {
    if (previousTime !== undefined) angle = (angle + (time - previousTime) * speed) % turn
    previousTime = time
    draw()
    frameId = requestAnimationFrame(rotate)
  }
  frameId = requestAnimationFrame(rotate)
}

function activate() {
  listeners = new AbortController()
  const { signal } = listeners
  gallery.hidden = false
  width = gallery.clientWidth
  draw()
  let labelsReady = false
  document.fonts.ready.then(() => {
    if (signal.aborted) return
    labelsReady = true
    rasterizeLabels()
  })

  const sizeObserver = new ResizeObserver(([entry]) => {
    width = entry.contentRect.width
    draw()
    if (labelsReady) rasterizeLabels()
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
      if (event.pointerType !== 'mouse' || pointer || lastDragPoint) return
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
    draw()
    cards[index].focus({ preventScroll: true })
  }, { signal })

  gallery.addEventListener('dragstart', event => event.preventDefault(), { signal })

  gallery.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return
    suppressPointerClick = false
    const card = event.target.closest('.orbit-card')
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, card }
  }, { signal })

  window.addEventListener('pointermove', event => {
    if (lastDragPoint &&
        (Math.abs(event.clientX - lastDragPoint.x) > 2 || Math.abs(event.clientY - lastDragPoint.y) > 2)) {
      lastDragPoint = undefined
      const card = document.elementFromPoint(event.clientX, event.clientY)?.closest('.orbit-card')
      if (!pointer && event.pointerType === 'mouse' && gallery.contains(card)) {
        hover = card
        card.setAttribute('data-hover', '')
        sync()
      }
    }
    if (pointer?.id !== event.pointerId) return

    const delta = event.clientX - pointer.x
    if (!pointer.dragging) {
      if (Math.abs(delta) < 6 || Math.abs(delta) <= Math.abs(event.clientY - pointer.y)) return
      pointer.dragging = true
      suppressPointerClick = true
      clearHover()
      if (pointer.card && document.activeElement === pointer.card && !pointer.card.matches(':focus-visible')) pointer.card.blur()
      gallery.setPointerCapture(event.pointerId)
      gallery.setAttribute('data-dragging', '')
      sync()
    }
    if (motion.matches && Math.abs(delta) < 24) return
    pointer.x = event.clientX
    angle = (angle + (motion.matches ? Math.sign(delta) * step : delta / width * 4)) % turn
    draw()
  }, { signal })

  function finishDrag(event) {
    if (pointer?.id !== event.pointerId) return
    if (pointer.dragging && event.pointerType === 'mouse') {
      lastDragPoint = { x: event.clientX, y: event.clientY }
    }
    pointer = undefined
    gallery.removeAttribute('data-dragging')
    sync()
  }

  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, finishDrag, { signal })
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
    visible = false
    pointer = focus = lastDragPoint = undefined
    gallery.removeAttribute('data-dragging')
    clearHover()
  }, { once: true, signal })
}

activate()
addEventListener('pageshow', event => {
  if (event.persisted) activate()
})
