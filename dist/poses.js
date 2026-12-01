const figure = document.querySelector('#heracles')
const buttons = [...document.querySelectorAll('[data-pose]')]
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const neutral = { src: figure.getAttribute('src'), alt: figure.alt }
const videoType = 'video/webm; codecs="vp9"'

let selection
let video

function removeVideo() {
  if (!video) return
  const previous = video
  video = undefined
  previous.pause()
  previous.removeAttribute('src')
  previous.load()
  previous.remove()
  figure.hidden = false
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
  removeVideo()
  figure.src = still.src
  figure.alt = request.description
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
  removeVideo()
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
  video = player

  function fallback() {
    if (video !== player || request !== selection) return
    removeVideo()
    void showStill(request)
  }

  player.addEventListener('error', fallback, { once: true })
  player.addEventListener('playing', () => {
    if (video !== player || request !== selection) return
    if (!supportsTransparency(player)) {
      fallback()
      return
    }
    figure.hidden = true
    player.hidden = false
  }, { once: true })

  figure.src = neutral.src
  figure.alt = neutral.alt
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
    removeVideo()
    void showStill(selection)
  }
})

addEventListener('pagehide', () => {
  selection = undefined
  removeVideo()
  figure.src = neutral.src
  figure.alt = neutral.alt
  for (const button of buttons) button.setAttribute('aria-pressed', 'false')
})
