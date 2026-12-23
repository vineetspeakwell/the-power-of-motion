import { useEffect, useRef } from 'react'
import { TAU } from '@/core/physics'
import { pointer } from '@/core/pointer'
import { rotor } from '@/core/rotorControl'
import { sim } from '@/core/sim'
import { useUI } from '@/core/store'
import { views } from '@/core/views'
import { cursorHint } from './Cursor'
import { useTick } from './kit'

/** Vibration on phones is opt-in, from the hero controls. */
export const haptic = { on: false }

/** Transparent layer that turns touches and presses on the rotor into grabs. */
export function RotorZone({ hub, tip, lock }: { hub: string; tip: string; lock: boolean }) {
  const disc = useRef<HTMLDivElement>(null)
  const locked = useRef(lock)
  locked.current = lock
  const mode = useUI((s) => s.mode)
  const buzz = useRef(0)
  const host = useTick(() => {
    const h = views.point(hub)
    const p = views.point(tip)
    const el = disc.current
    if (!el) return
    const r = Math.hypot(p.x - h.x, p.y - h.y) * 1.14
    el.style.width = el.style.height = `${r * 2}px`
    el.style.transform = `translate(${h.x - r}px,${h.y - r}px)`
    const over = rotor.enabled && rotor.over && !pointer.touch
    cursorHint.label = !over ? null : sim.mode === 'drag' || rotor.bladeUnder() ? 'drag' : sim.mode === 'wind' ? 'generate' : 'rotate'
    // One short tick per blade passing, if the visitor asked for vibration
    const third = Math.floor((sim.angle * 3) / TAU)
    if (third !== buzz.current) {
      buzz.current = third
      if (haptic.on && sim.manual && Math.abs(sim.rpm) > 3) navigator.vibrate?.(8)
    }
  })
  useEffect(() => () => void (cursorHint.label = null), [])

  useEffect(() => {
    // Hold the page still only while a finger is really turning the rotor.
    const el = disc.current!
    const stop = (e: TouchEvent) => {
      if ((locked.current || rotor.dragging) && e.cancelable) e.preventDefault()
    }
    el.addEventListener('touchmove', stop, { passive: false })
    return () => el.removeEventListener('touchmove', stop)
  }, [])

  return (
    <div
      ref={(el) => {
        disc.current = el
        return host(el)
      }}
      data-surface
      data-cursor="rotate"
      tabIndex={0}
      role="group"
      aria-label="Turbine rotor. Press the left or right arrow key to push it, and space to slow it."
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') sim.push(1)
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') sim.push(-1)
        else if (e.key === ' ') sim.stop()
        else return
        rotor.explicit = true
        e.preventDefault()
      }}
      onPointerDown={(e) => {
        const touch = e.pointerType === 'touch'
        const free = sim.mode === 'drag' || (touch && sim.mode === 'auto')
        if (sim.mode === 'wind') return
        if (touch && sim.mode === 'circle') return
        if (rotor.grab(e.clientX, e.clientY, free)) rotor.explicit = true
      }}
      className={`absolute left-0 top-0 rounded-full outline-offset-[-6px] ${lock ? 'touch-none' : 'touch-pan-y'} ${mode === 'drag' ? 'cursor-grab active:cursor-grabbing' : ''}`}
    />
  )
}
