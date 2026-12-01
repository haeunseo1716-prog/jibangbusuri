const figure = document.querySelector('#heracles')
const buttons = [...document.querySelectorAll('[data-pose]')]
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const neutral = { src: figure.getAttribute('src'), alt: figure.alt }
const videoType = 'video/webm; codecs="vp9"'

let selection
let pending
let visibleVideo

function release(player) {
  if (!player) return
  player.pause()
  player.removeAttribute('src')
  player.load()
  player.remove()
}

function cancelPending() {
  const previous = pending
  pending = undefined
  release(previous)
}

async function showStill(request) {
  const still = new Image()
  still.src = `assets/main/heracles-${request.button.dataset.pose}.webp`
  try {
    await still.decode()
  } catch {
    return
  }

  if (request !== selection) return
  figure.src = still.src
  figure.alt = request.description
  figure.hidden = false
  const previous = visibleVideo
  visibleVideo = undefined
  release(previous)
}

function supportsTransparency(player) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  try {
    const ctx = canvas.getContext('2d')
    ctx.drawImage(player, 0, 0, 1, 1, 0, 0, 1, 1)
    return ctx.getImageData(0, 0, 1, 1).data[3] < 255
  } catch {
    return false
  }
}

function selectPose(button) {
  const request = { button, description: `헤라클레스의 ${button.textContent.trim()} 자세` }
  selection = request
  cancelPending()
  visibleVideo?.pause()
  for (const item of buttons) item.setAttribute('aria-pressed', String(item === button))

  const player = document.createElement('video')
  if (reducedMotion.matches || !player.canPlayType(videoType)) {
    void showStill(request)
    return
  }

  player.className = 'scene-layer pose-video'
  player.muted = true
  player.defaultMuted = true
  player.playsInline = true
  player.preload = 'none'
  player.hidden = true
  player.setAttribute('aria-label', request.description)
  pending = player

  function fallback() {
    if (request !== selection || (pending !== player && visibleVideo !== player)) return
    if (pending === player) cancelPending()
    void showStill(request)
  }

  player.addEventListener('error', fallback, { once: true })
  player.addEventListener('playing', () => {
    if (request !== selection || pending !== player) return
    if (!supportsTransparency(player)) {
      fallback()
      return
    }

    const previous = visibleVideo
    pending = undefined
    visibleVideo = player
    figure.hidden = true
    player.hidden = false
    if (previous) previous.hidden = true
    release(previous)
  }, { once: true })

  figure.after(player)
  player.src = `assets/main/poses/${button.dataset.pose}.webm`
  player.play().catch(fallback)
}

for (const button of buttons) {
  button.disabled = false
  button.addEventListener('click', () => selectPose(button))
}

reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches && selection) {
    cancelPending()
    visibleVideo?.pause()
    void showStill(selection)
  }
})

addEventListener('pagehide', () => {
  selection = undefined
  cancelPending()
  const previous = visibleVideo
  visibleVideo = undefined
  release(previous)
  figure.src = neutral.src
  figure.alt = neutral.alt
  figure.hidden = false
  for (const button of buttons) button.setAttribute('aria-pressed', 'false')
})
