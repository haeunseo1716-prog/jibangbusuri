(() => {
  const buttons = document.querySelectorAll('.pose-list button')
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context || !CSS.supports('mask-image', 'linear-gradient(white, white)')) return

  const baselineMarker = document.createElement('span')
  baselineMarker.style.cssText =
    'display:inline-block;width:0;height:0;vertical-align:baseline'
  baselineMarker.setAttribute('aria-hidden', 'true')

  function renderMask(button) {
    const label = button.querySelector('.pose-label')
    const style = getComputedStyle(label)
    const buttonStyle = getComputedStyle(button)
    const bounds = button.getBoundingClientRect()
    const scale = bounds.height / parseFloat(buttonStyle.height)
    if (!scale) return

    const width = parseFloat(buttonStyle.width)
    const height = parseFloat(buttonStyle.height)
    const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`

    // The label's measured baseline includes its existing optical offset.
    label.append(baselineMarker)
    const baseline = (baselineMarker.getBoundingClientRect().top - bounds.top) / scale
    baselineMarker.remove()

    const density = Math.max(2, devicePixelRatio)
    canvas.width = Math.ceil(width * density)
    canvas.height = Math.ceil(height * density)
    context.scale(canvas.width / width, canvas.height / height)
    context.fillRect(0, 0, width, height)
    context.globalCompositeOperation = 'destination-out'
    context.font = font
    context.textAlign = 'center'
    context.fillText(label.textContent.trim(), width / 2, baseline)

    button.style.setProperty('--pose-knockout-mask', `url("${canvas.toDataURL()}")`)
    button.dataset.knockoutReady = ''
  }

  function renderMasks() {
    for (const button of buttons) renderMask(button)
  }

  document.fonts.ready.then(() => {
    renderMasks()
    const resizeObserver = new ResizeObserver(renderMasks)
    for (const button of buttons) resizeObserver.observe(button)
    window.addEventListener('resize', renderMasks)
  })
})()
