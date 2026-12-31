import { useCallback, useRef } from 'react'
import { Euler, Matrix4, Vector3, MathUtils } from 'three'
import './card-depth.css'

// Three and CSS matrix3d use the same column order. Project the actual DOM
// surface so text stays sharp and the card's controls remain accessible.
export function useCardDepth() {
  const cleanup = useRef<(() => void) | undefined>(undefined)
  return useCallback((card: HTMLElement | null) => {
    cleanup.current?.()
    cleanup.current = undefined
    if (!card) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const target = new Vector3()
    const pose = new Vector3()
    const rotation = new Euler()
    const matrix = new Matrix4()
    let frame = 0, last = 0
    let start: { x: number; y: number; id: number } | null = null

    function draw(now: number) {
      if (!card) return
      const dt = Math.min((now - last) / 1000, .05)
      last = now
      pose.lerp(target, 1 - Math.exp(-dt * (start ? 22 : 13)))
      const done = pose.distanceToSquared(target) < .00001
      if (done) pose.copy(target)
      const { x, y, z } = pose
      matrix.makeRotationFromEuler(rotation.set(-y * .115, x * .165, 0))
      matrix.setPosition(0, -4 * z, 24 * z)
      const style = card.style
      style.setProperty('--card-pose', 'matrix3d(' + matrix.elements.join(',') + ')')
      style.setProperty('--glint-x', (50 + x * 47) + '%')
      style.setProperty('--glint-y', (50 + y * 47) + '%')
      style.setProperty('--glint-alpha', String(.23 * z))
      style.setProperty('--shadow-x', (-x * 14) + 'px')
      style.setProperty('--shadow-y', (14 + z * 13 - y * 7) + 'px')
      style.setProperty('--photo-x', (-x * 6) + 'px')
      style.setProperty('--photo-y', (-y * 6) + 'px')
      if (done) card.removeAttribute('data-tilting')
      frame = done ? 0 : requestAnimationFrame(draw)
    }
    const animate = () => {
      if (frame) return
      card.setAttribute('data-tilting', '')
      last = performance.now()
      frame = requestAnimationFrame(draw)
    }
    const reset = () => {
      start = null
      target.set(0, 0, 0)
      if (motion.matches) {
        cancelAnimationFrame(frame)
        pose.copy(target)
        draw(performance.now())
      } else animate()
    }
    const move = (e: PointerEvent) => {
      if (!e.isPrimary || motion.matches || (e.pointerType === 'touch' && !start)) return
      const rect = card.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const x = start ? (e.clientX - start.x) / (rect.width * .35) : (e.clientX - rect.left) * 2 / rect.width - 1
      const y = start ? (e.clientY - start.y) / (rect.height * .3) : (e.clientY - rect.top) * 2 / rect.height - 1
      target.set(MathUtils.clamp(x, -1, 1), MathUtils.clamp(y, -1, 1), start ? 1 : .68)
      animate()
    }
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || motion.matches) return
      start = { x: e.clientX, y: e.clientY, id: e.pointerId }
      move(e)
    }
    const leave = () => { if (!start) reset() }
    const end = (e: PointerEvent) => { if (start?.id === e.pointerId) reset() }
    const controller = new AbortController()
    const options = { signal: controller.signal, passive: true }
    card.addEventListener('pointerdown', down, options)
    card.addEventListener('pointermove', move, options)
    card.addEventListener('pointerleave', leave, options)
    window.addEventListener('pointerup', end, options)
    window.addEventListener('pointercancel', end, options)
    window.addEventListener('blur', reset, options)
    motion.addEventListener('change', reset, options)
    cleanup.current = () => {
      controller.abort()
      card.removeAttribute('data-tilting')
      cancelAnimationFrame(frame)
      for (const name of ['card-pose','glint-x','glint-y','glint-alpha','shadow-x','shadow-y','photo-x','photo-y']) {
        card.style.removeProperty('--' + name)
      }
    }
  }, [])
}
