(() => {
  const qualities = ['maxresdefault', 'sddefault', 'hqdefault']
  for (const link of document.querySelectorAll('.story-videos a')) {
    const image = link.querySelector('img')
    const id = new URL(link.href).pathname.slice(1)
    let quality = 0

    function loadThumbnail() {
      image.src = `https://i.ytimg.com/vi/${id}/${qualities[quality]}.jpg`
    }

    function tryNextThumbnail() {
      quality++
      if (quality < qualities.length) loadThumbnail()
      else image.hidden = true
    }

    image.addEventListener('error', tryNextThumbnail)
    // YouTube may return a small placeholder for an unavailable resolution.
    image.addEventListener('load', () => {
      if (image.naturalWidth < 320) tryNextThumbnail()
    })
    loadThumbnail()
  }
})();

(() => {
  const carousel = document.querySelector('.story-carousel')
  if (!carousel) return

  const stage = carousel.querySelector('.story-carousel-stage')
  const rail = stage.querySelector('.story-videos')
  const slides = Array.from(rail.children)
  const status = carousel.querySelector('.story-carousel-status')
  const botanical = carousel.closest('.brand-feature').querySelector('.brand-botanical')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const faceWidth = 800
  const faceHeight = faceWidth * 9 / 16
  const radius = (faceWidth / 2 + 52) / Math.tan(Math.PI / slides.length)
  const turn = 360 / slides.length
  slides.forEach((slide, index) => slide.style.setProperty('--card-angle', `${index * turn}deg`))

  let active = slides.findIndex(slide => slide.classList.contains('is-center'))
  let target = active
  let position = active
  let scale = 1
  let frame = 0
  let gesture
  let suppressClick = false
  let inView = false
  let playing = !motion.matches
  let player
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
  const indexOfTurn = value => ((value % slides.length) + slides.length) % slides.length
  const mix = (a, b, fraction) => a + (b - a) * fraction

  function render() {
    rail.style.setProperty('--ring-turn', `${-position * turn}deg`)
    slides.forEach((slide, index) => {
      // Always take the shorter circular distance, including across the seam.
      const distance = Math.abs(index - position - slides.length * Math.round((index - position) / slides.length))
      const prominence = Math.max(0, 1 - distance)
      slide.style.setProperty('--mono', String(1 - prominence))
      slide.style.setProperty('--contrast', String(mix(1.23, 1, prominence)))
      slide.style.setProperty('--light', String(mix(.87, 1, prominence)))
    })
  }

  function removePlayer() {
    player?.remove()
    player = undefined
  }

  function syncPlayback() {
    if (!playing || !inView || document.hidden || frame || gesture?.dragging) {
      removePlayer()
      return
    }
    if (player) return
    const link = slides[active].querySelector('a')
    const id = new URL(link.href).pathname.slice(1)
    const params = new URLSearchParams({
      autoplay: '1', mute: '1', loop: '1', playlist: id, playsinline: '1',
      controls: '0', disablekb: '1', rel: '0',
    })
    player = document.createElement('iframe')
    player.className = 'story-carousel-player'
    player.title = slides[active].dataset.title
    player.tabIndex = -1
    player.setAttribute('aria-hidden', 'true')
    player.setAttribute('allow', 'autoplay; encrypted-media')
    player.src = `https://www.youtube-nocookie.com/embed/${id}?${params}`
    slides[active].append(player)
  }

  function settle(index) {
    frame = 0
    active = indexOfTurn(index)
    target = position = active
    slides.forEach((slide, i) => {
      const link = slide.querySelector('a')
      const current = i === active
      slide.classList.toggle('is-center', current)
      link.tabIndex = current ? 0 : -1
      if (current) link.setAttribute('aria-current', 'true')
      else link.removeAttribute('aria-current')
    })
    status.textContent = `${active + 1} / ${slides.length} · ${slides[active].dataset.title}`
    render()
    syncPlayback()
  }

  function snap(index, velocity = 0) {
    target = index
    cancelAnimationFrame(frame)
    if (motion.matches || (Math.abs(position - target) < .001 && Math.abs(velocity) < .02)) {
      if (active !== indexOfTurn(target)) removePlayer()
      settle(target)
      return
    }
    removePlayer()
    let last = performance.now()
    const destination = target
    function spring(now) {
      const dt = clamp((now - last) / 1000, .001, .024)
      last = now
      velocity += ((destination - position) * 155 - velocity * 22) * dt
      position += velocity * dt
      if (Math.abs(position - destination) < .002 && Math.abs(velocity) < .025) {
        settle(destination)
        return
      }
      render()
      frame = requestAnimationFrame(spring)
    }
    frame = requestAnimationFrame(spring)
  }

  function resize() {
    const width = stage.clientWidth
    if (!width) return
    scale = Math.min(1, Math.max(width / 1920, Math.min(.78, width / 1030)))
    const height = (faceHeight + 116) * scale
    carousel.style.setProperty('--stage-height', `${height}px`)
    carousel.style.setProperty('--card-width', `${faceWidth * scale}px`)
    carousel.style.setProperty('--ring-radius', `${radius * scale}px`)
    carousel.style.setProperty('--perspective', `${2000 * scale}px`)
    const cut = stage.getBoundingClientRect().top + (height - faceHeight * scale) / 2 - botanical.getBoundingClientRect().top
    botanical.style.setProperty('--botanical-top-cut', `${Math.max(0, cut)}px`)
    render()
  }

  function finishGesture(event, cancelled) {
    if (gesture?.id !== event.pointerId) return
    const drag = gesture
    gesture = undefined
    if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId)
    carousel.classList.remove('is-dragging')
    if (!drag.dragging) return
    suppressClick = true
    const velocity = cancelled || event.timeStamp - drag.lastTime > 100 ? 0 : drag.velocity
    const projected = position + clamp(velocity * .19, -1.4, 1.4)
    snap(Math.round(projected), velocity)
  }

  stage.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || gesture) return
    suppressClick = false
    gesture = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      start: position, last: position, lastTime: event.timeStamp, velocity: 0,
    }
  })
  stage.addEventListener('pointermove', event => {
    if (gesture?.id !== event.pointerId) return
    const dx = event.clientX - gesture.x
    const dy = event.clientY - gesture.y
    if (!gesture.dragging) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        gesture = undefined
        return
      }
      if (Math.abs(dx) < 8) return
      cancelAnimationFrame(frame)
      frame = 0
      gesture.start = position
      gesture.last = position
      gesture.lastTime = event.timeStamp
      gesture.dragging = true
      stage.setPointerCapture(event.pointerId)
      carousel.classList.add('is-dragging')
      removePlayer()
    }
    position = gesture.start - dx / (600 * scale)
    const dt = Math.max((event.timeStamp - gesture.lastTime) / 1000, .008)
    gesture.velocity = mix(gesture.velocity, clamp((position - gesture.last) / dt, -9, 9), .55)
    gesture.last = position
    gesture.lastTime = event.timeStamp
    if (!motion.matches) render()
  })
  window.addEventListener('pointerup', event => finishGesture(event, false))
  window.addEventListener('pointercancel', event => finishGesture(event, true))
  stage.addEventListener('lostpointercapture', event => finishGesture(event, true))
  stage.addEventListener('dragstart', event => event.preventDefault())
  stage.addEventListener('click', event => {
    if (suppressClick && event.detail !== 0) {
      event.preventDefault()
      suppressClick = false
      return
    }
    const index = slides.indexOf(event.target.closest('li'))
    if (index >= 0 && index !== active) {
      event.preventDefault()
      snap(index + slides.length * Math.round((position - index) / slides.length))
    }
  })

  carousel.addEventListener('keydown', event => {
    if (gesture?.dragging) return
    if (event.key === ' ' && event.target === carousel) {
      event.preventDefault()
      playing = !playing
      status.textContent = playing ? '자동 재생 켜짐' : '자동 재생 꺼짐'
      syncPlayback()
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      snap(target + (event.key === 'ArrowLeft' ? -1 : 1))
    }
  })
  motion.addEventListener('change', () => {
    if (motion.matches) {
      playing = false
      cancelAnimationFrame(frame)
      removePlayer()
      settle(target)
    }
  })
  document.addEventListener('visibilitychange', syncPlayback)

  carousel.classList.add('is-enhanced')
  resize()
  settle(active)
  new ResizeObserver(resize).observe(stage)
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    syncPlayback()
  }, { threshold: .35 }).observe(stage)
})();
