import { useEffect, useRef } from 'react'
import { engine } from '@/core/engine'
import { ease } from '@/core/physics'
import { pointer } from '@/core/pointer'
import { sim } from '@/core/sim'
import { ui, useUI } from '@/core/store'

const LABELS: Record<string, string> = {
  rotate: 'Rotate',
  drag: 'Drag',
  explore: 'Explore',
  generate: 'Generate',
  hold: 'Hold',
  zoom: 'Zoom',
  inspect: 'Inspect',
  connect: 'Connect',
  power: 'Power up',
}

/** Lets 3D scenes choose the label when the thing under the pointer is not a DOM element. */
export const cursorHint = { label: null as string | null }

const ELECTRIC = new Set(['generator', 'grid', 'finale'])

/** Follows the native cursor, which stays visible over text, links and form controls. */
export function Cursor() {
  const ring = useRef<HTMLDivElement>(null)
  const dot = useRef<HTMLDivElement>(null)
  const tag = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const reduced = useUI((s) => s.reduced)

  useEffect(() => {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const g = cv.current!.getContext('2d')!
    let target: Element | null = null
    const over = (e: PointerEvent) => (target = e.target as Element)
    addEventListener('pointerover', over, { passive: true })
    const size = () => {
      const d = Math.min(devicePixelRatio, 1.5)
      cv.current!.width = innerWidth * d
      cv.current!.height = innerHeight * d
      g.setTransform(d, 0, 0, d, 0, 0)
    }
    size()
    addEventListener('resize', size)
    const at = { x: pointer.x, y: pointer.y, s: 1, a: 0, press: 0 }
    const bits: { x: number; y: number; vx: number; vy: number; l: number }[] = []
    const trail: { x: number; y: number; l: number }[] = []
    let shown = ''
    let dirty = false
    let accent = '#00E5FF'
    let look = 0

    const off = engine.add((t, dt) => {
      const r = ring.current!
      const vis = pointer.seen && !pointer.touch && ui().ready ? 1 : 0
      at.a += (vis - at.a) * ease(dt, 0.12)
      r.style.opacity = dot.current!.style.opacity = String(at.a)
      if (at.a < 0.01) return
      const el = target?.closest?.('[data-cursor]') ?? null
      const disabled = (el as HTMLButtonElement | null)?.disabled
      const key = disabled ? null : (el?.getAttribute('data-cursor') ?? null)
      const surface = !!target?.closest?.('[data-surface]')
      const name = key === 'none' ? null : key && !(surface && el?.hasAttribute('data-surface')) ? key : (cursorHint.label ?? key)
      const label = name ? (LABELS[name] ?? '') : ''
      if (label !== shown) {
        shown = label
        tag.current!.textContent = label
        tag.current!.style.opacity = label ? '1' : '0'
      }
      at.press += ((pointer.down ? 1 : 0) - at.press) * ease(dt, 0.07)
      const want = (label ? 1.7 : target?.closest?.('a,button,[role=button]') ? 1.45 : 1) * (1 - 0.24 * at.press)
      at.s += (want - at.s) * ease(dt, 0.1)
      const k = ease(dt, 0.055)
      at.x += (pointer.x - at.x) * k
      at.y += (pointer.y - at.y) * k
      // The ring stretches along the direction of travel
      const st = Math.min(0.3, pointer.speed / 6000)
      const ang = Math.atan2(pointer.vy, pointer.vx)
      r.style.transform = `translate(${at.x}px,${at.y}px) rotate(${ang}rad) scale(${at.s * (1 + st)},${at.s * (1 - st)})`
      dot.current!.style.transform = `translate(${pointer.x}px,${pointer.y}px)`
      tag.current!.style.transform = `translate(${at.x}px,${at.y + 30 * at.s}px) translateX(-50%)`

      if (t - look > 0.4) {
        look = t
        accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || accent
      }
      if (reduced) return
      const electric = ELECTRIC.has(ui().active) || (ui().active === 'overview' && sim.manual && sim.level > 0.35)
      if (pointer.speed > 160 && Math.random() < Math.min(0.75, pointer.speed / 1800) && bits.length < 46)
        bits.push({ x: pointer.x, y: pointer.y, vx: pointer.vx * 0.06 + (Math.random() - 0.5) * 60, vy: pointer.vy * 0.06 + (Math.random() - 0.5) * 60, l: 1 })
      if (electric && pointer.speed > 90) trail.push({ x: pointer.x, y: pointer.y, l: 1 })
      if (trail.length > 26) trail.shift()
      if (!bits.length && !trail.length && !dirty) return
      g.clearRect(0, 0, innerWidth, innerHeight)
      dirty = bits.length + trail.length > 0
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]!
        b.l -= dt * 1.9
        if (b.l <= 0) {
          bits.splice(i, 1)
          continue
        }
        b.x += b.vx * dt
        b.y += b.vy * dt
        g.globalAlpha = b.l * 0.75
        g.fillStyle = electric ? '#FFE600' : accent
        g.fillRect(b.x - 1, b.y - 1, 2, 2)
      }
      for (let i = trail.length - 1; i >= 0; i--) if ((trail[i]!.l -= dt * 3.1) <= 0) trail.splice(i, 1)
      if (trail.length > 2) {
        // Two jagged strands around the recent path
        for (let s = 0; s < 2; s++) {
          g.strokeStyle = s ? '#FFE600' : '#8fe9ff'
          g.lineWidth = s ? 1.6 : 0.9
          for (let i = 1; i < trail.length; i++) {
            const a = trail[i - 1]!
            const b = trail[i]!
            g.globalAlpha = b.l * b.l * (s ? 0.85 : 0.6)
            g.beginPath()
            g.moveTo(a.x + (Math.random() - 0.5) * 7, a.y + (Math.random() - 0.5) * 7)
            g.lineTo((a.x + b.x) / 2 + (Math.random() - 0.5) * 11, (a.y + b.y) / 2 + (Math.random() - 0.5) * 11)
            g.lineTo(b.x + (Math.random() - 0.5) * 7, b.y + (Math.random() - 0.5) * 7)
            g.stroke()
          }
        }
      }
      g.globalAlpha = 1
    }, 30)
    return () => {
      off()
      removeEventListener('pointerover', over)
      removeEventListener('resize', size)
    }
  }, [reduced])

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90] overflow-clip max-[0px]:hidden">
      <canvas ref={cv} className="absolute inset-0 h-full w-full" />
      <div ref={ring} className="absolute left-0 top-0 -ml-[17px] -mt-[17px] h-[34px] w-[34px] rounded-full border opacity-0" style={{ borderColor: 'var(--accent)', boxShadow: '0 0 18px color-mix(in srgb, var(--accent) 45%, transparent)' }} />
      <div ref={dot} className="absolute left-0 top-0 -ml-[3px] -mt-[3px] h-1.5 w-1.5 rounded-full bg-white opacity-0" style={{ boxShadow: '0 0 12px 3px var(--accent)' }} />
      <div ref={tag} className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-night/85 px-2.5 py-0.5 text-[0.75rem] font-semibold opacity-0 transition-opacity" />
    </div>
  )
}
