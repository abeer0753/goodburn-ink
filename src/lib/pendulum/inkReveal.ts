import { flushSync } from 'react-dom'

const clamp = (n: number) => Math.min(1, Math.max(0, n))
const smooth = (n: number) => n * n * (3 - 2 * n)

// A continuous, repeatable grain field. Sample it in paper coordinates so
// fine veins stay attached to the same place as the ink soaks through.
function paperNoise() {
  const grain = new Float32Array(256 * 256)
  for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 2 - 1
  return (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y)
    const u = smooth(x - i), v = smooth(y - j)
    const l = i & 255, r = (i + 1) & 255
    const a = (j & 255) << 8, b = ((j + 1) & 255) << 8
    return (grain[a + l] * (1 - u) + grain[a + r] * u) * (1 - v)
      + (grain[b + l] * (1 - u) + grain[b + r] * u) * v
  }
}

// Cache the ink's arrival times. Warping twice folds the outer wash into
// branching tendrils and isolated drops instead of a circular outline.
function diffusion(w: number, h: number, x: number, y: number) {
  const noise = paperNoise()
  const field = new Float32Array(w * h)
  const curl = new Float32Array(w * h)
  const unit = Math.min(w, h) * .23
  const reach = Math.hypot(Math.max(x, w - x), Math.max(y, h - y))
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k++) {
      const dx = i - x, dy = j - y
      const d = Math.sqrt(dx * dx + dy * dy)
      const u = dx / unit, v = dy / unit
      const a = u + .58 * noise(u + 7, v) + .13 * noise(3 * u, 3 * v)
      const b = v + .58 * noise(u, v + 9) + .13 * noise(3 * u + 6, 3 * v)
      const p = a + .36 * noise(a * 2, b * 2 + 15)
      const q = b + .36 * noise(a * 2 + 22, b * 2)
      const flow = .52 * noise(p, q) + .26 * noise(2 * p, 2 * q)
        + .13 * noise(5 * p, 5 * q) + .06 * noise(12 * p, 12 * q)
        + .03 * noise(31 * u, 31 * v)
      const spread = Math.min(d * .67, unit * 1.15, (reach - d) * .8)
      field[k] = d + spread * flow
      curl[k] = spread * .13 * noise(a * 3 - 17, b * 3)
    }
  }
  return { field, curl, reach, unit }
}

// A translucent fringe, a dark wet edge, and progressively denser pigment.
// Precompute both directions so the animation only needs a lookup per pixel.
function wash(dark: boolean, opening: boolean) {
  const colors = new Uint8ClampedArray(256 * 4)
  const pigment = dark ? [201, 167, 107] : [39, 32, 44]
  for (let i = 0; i < 256; i++) {
    const t = i / 255
    const density = clamp(smooth(t) + Math.sin(t * 24) * .08 * Math.sin(t * Math.PI))
    const edge = Math.exp(-((t - .38) ** 2) * 900)
    const sheen = (1 - t) * (Math.sin(t * 34) * 8 + Math.sin(t * 11) * 17)
    for (let c = 0; c < 3; c++) {
      colors[i * 4 + c] = pigment[c] + (dark ? 1 : -1) * (sheen + edge * 34)
    }
    colors[i * 4 + 3] = 255 * (opening ? 1 - density : density)
  }
  return new Uint32Array(colors.buffer)
}

export function revealInInk(origin: Pick<MouseEvent, 'clientX' | 'clientY'> | undefined, dark: boolean, enter: () => void) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return enter()
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return enter()
  canvas.setAttribute('aria-hidden', 'true')
  canvas.className = 'ink-reveal'
  document.body.appendChild(canvas)

  const scale = Math.min(1, 840 / Math.max(innerWidth, innerHeight))
  const w = canvas.width = Math.ceil(innerWidth * scale)
  const h = canvas.height = Math.ceil(innerHeight * scale)
  const x = origin ? clamp(origin.clientX / innerWidth) * w : w / 2
  const y = origin ? clamp(origin.clientY / innerHeight) * h : h / 2
  const image = ctx.createImageData(w, h)
  const pixels = new Uint32Array(image.data.buffer)
  const soak = wash(dark, false), clear = wash(dark, true)
  let ink: ReturnType<typeof diffusion> | undefined
  let swapped = false, frame = 0
  const start = performance.now()
  const finish = () => {
    cancelAnimationFrame(frame)
    window.clearTimeout(timeout)
    canvas.remove()
    if (!swapped) enter()
  }
  const durationScale = 1.4
  const timeout = window.setTimeout(finish, 1325 * durationScale + 800)

  ctx.fillStyle = dark ? '#c9a76b' : '#27202c'
  ctx.beginPath()
  ctx.arc(x, y, 6 * scale, 0, Math.PI * 2)
  ctx.fill()

  function draw(now: number) {
    if (!ctx) return
    const elapsed = (now - start) / durationScale
    if (!ink) {
      ink = diffusion(w, h, x, y)
      frame = requestAnimationFrame(draw)
      return
    }
    if (!swapped && elapsed >= 630) {
      ctx.fillRect(0, 0, w, h)
      swapped = true
      flushSync(enter)
    }
    if (elapsed >= 1325) return finish()
    const t = swapped ? clamp((elapsed - 700) / 625) : clamp(elapsed / 630)
    const { field, curl, reach, unit } = ink
    const width = unit * (.07 + .68 * Math.sin(t * Math.PI))
    const front = smooth(t) * (reach + unit * .12) - (swapped ? unit * .06 : 0)
    const drift = Math.sin(t * 5) * (swapped ? -1 : 1)
    const palette = swapped ? clear : soak
    const slope = 255 / width
    for (let i = 0; i < pixels.length; i++) {
      const density = 128 + (front - field[i] + drift * curl[i]) * slope
      pixels[i] = palette[density <= 0 ? 0 : density >= 255 ? 255 : density | 0]
    }
    ctx.putImageData(image, 0, 0)
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
}
