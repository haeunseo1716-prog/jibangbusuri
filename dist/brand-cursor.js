const cursorDevice = matchMedia('(any-hover: hover) and (any-pointer: fine)')
const cursorMotion = matchMedia('(prefers-reduced-motion: reduce)')
const cursorContrast = matchMedia('(forced-colors: active)')
const root = document.documentElement
const cursor = document.createElement('div')
cursor.className = 'brand-cursor'
cursor.hidden = true
cursor.setAttribute('aria-hidden', 'true')
cursor.innerHTML = '<span class="brand-cursor-ring"></span><span class="brand-cursor-halo"></span><span class="brand-cursor-wave"></span>'
document.body.append(cursor)
const wave = cursor.lastElementChild
let frame
let position

function hideCursor() {
  root.removeAttribute('data-brand-cursor')
  cursor.hidden = true
  cursor.removeAttribute('data-pressed')
  wave.removeAttribute('data-playing')
}

function updateCursor(event) {
  const target = event.target
  if (event.pointerType !== 'mouse' || !cursorDevice.matches || cursorContrast.matches ||
      !(target instanceof Element) ||
      target.closest('.atlas-orbit, .story-videos a, input, textarea, select, [contenteditable], iframe')) {
    hideCursor()
    return
  }

  root.setAttribute('data-brand-cursor', '')
  cursor.hidden = false
  cursor.toggleAttribute('data-interactive', !!target.closest('a[href], button:enabled, [role="button"]'))
  position = [event.clientX, event.clientY]
  if (frame === undefined) {
    frame = requestAnimationFrame(() => {
      cursor.style.transform = `translate3d(${position[0]}px, ${position[1]}px, 0)`
      frame = undefined
    })
  }
}

document.addEventListener('pointermove', updateCursor, { passive: true })
document.addEventListener('pointerover', updateCursor, { passive: true })
document.documentElement.addEventListener('pointerleave', hideCursor)
window.addEventListener('blur', hideCursor)
window.addEventListener('pagehide', hideCursor)
cursorDevice.addEventListener('change', hideCursor)
cursorContrast.addEventListener('change', hideCursor)

document.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.pointerType !== 'mouse' || cursor.hidden) return
  cursor.setAttribute('data-pressed', '')
  wave.removeAttribute('data-playing')
  if (!cursorMotion.matches) {
    requestAnimationFrame(() => {
      if (!cursor.hidden) wave.setAttribute('data-playing', '')
    })
  }
}, { passive: true })

for (const eventName of ['pointerup', 'pointercancel']) {
  window.addEventListener(eventName, () => cursor.removeAttribute('data-pressed'))
}
