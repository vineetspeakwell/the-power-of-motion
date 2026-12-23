import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { EXPLODED } from '@/content/parts'
import { engine } from '@/core/engine'
import { clamp, smooth } from '@/core/physics'
import { sound } from '@/core/audio'
import { views } from '@/core/views'
import { Icon } from '@/ui/icons'
import { Eng, Headline, Section, Slider, Toggle, Track, useTick } from '@/ui/kit'
import { FORM } from '@/content/sections'

const X = views.exploded

/**
 * Drag to orbit, pinch to zoom, tap to choose. Vertical swipes on a phone still
 * scroll the page.
 */
export function useOrbit(on: { rotate: (dx: number, dy: number) => void; zoom: (k: number) => void; tap: (x: number, y: number) => void }) {
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const moved = useRef(0)
  const gap = useRef(0)
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button) return
      pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      moved.current = 0
      gap.current = 0
      ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    },
    onPointerMove: (e: React.PointerEvent) => {
      const p = pts.current.get(e.pointerId)
      if (!p) return
      const dx = e.clientX - p.x
      const dy = e.clientY - p.y
      p.x = e.clientX
      p.y = e.clientY
      moved.current += Math.abs(dx) + Math.abs(dy)
      if (pts.current.size === 2) {
        const [a, b] = [...pts.current.values()] as [{ x: number; y: number }, { x: number; y: number }]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (gap.current) on.zoom(d / gap.current)
        gap.current = d
      } else on.rotate(dx, dy)
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (pts.current.delete(e.pointerId) && moved.current < 7) on.tap(e.clientX, e.clientY)
      gap.current = 0
    },
    onPointerCancel: (e: React.PointerEvent) => {
      pts.current.delete(e.pointerId)
      gap.current = 0
    },
  }
}

export function Exploded() {
  const [part, setPart] = useState<string | null>(null)
  const [labels, setLabels] = useState(true)
  const [glass, setGlass] = useState(0)
  const [paused, setPaused] = useState(false)
  const [turning, setTurning] = useState(false)
  const [open, setOpen] = useState(false)
  const els = useRef<Record<string, HTMLDivElement | null>>({})
  const head = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const anchor = useRef(0)
  const surface = useRef<HTMLDivElement>(null)
  const cur = EXPLODED.find((e) => e.id === part)

  const choose = (id: string | null) => {
    X.part = id
    setPart(id)
    if (id) sound.click(720)
  }
  const manual = (v: number | null) => {
    X.manual = v
    anchor.current = engine.track('exploded').p
  }
  const fade = (g: number) => {
    setGlass(g)
    X.solid = 1 - g
  }

  const host = useTick((_t, dt) => {
    const t = engine.track('exploded')
    // Scrolling takes over again after a button press
    if (X.manual !== null && Math.abs(t.p - anchor.current) > 0.09) X.manual = null
    if (turning && !X.part) X.yaw += dt * 0.35
    const a = smooth(0.5, 0.95, t.enter)
    if (head.current) head.current.style.opacity = String(a * (part ? 0 : 1) * (1 - smooth(0.2, 0.34, t.p)))
    if (bar.current) bar.current.style.opacity = String(a)
    const o = views.exploded.value > 0.5
    if (o !== open) setOpen(o)
    // On narrow screens a label that would cover another one steps back
    const narrow = engine.vw < 900
    const taken: [number, number, number][] = []
    EXPLODED.forEach((e) => {
      const el = els.current[e.id]
      if (!el) return
      const p = views.point('part:' + e.id)
      const apart = smooth(0.35, 0.75, views.exploded.value)
      let v = p.on && labels ? a * apart * (part && part !== e.id ? 0.25 : 1) : 0
      if (narrow && v > 0) {
        const w = e.name.length * 6.6 + 18
        if (part ? part !== e.id : taken.some(([x, y, q]) => Math.abs(y - p.y) < 25 && Math.abs(x - p.x) < (q + w) / 2)) v = 0
        else taken.push([p.x, p.y, w])
      }
      el.style.opacity = String(v)
      el.style.pointerEvents = v > 0.2 ? 'auto' : 'none'
      el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`
    })
  })
  const orbit = useOrbit({
    rotate: (dx, dy) => {
      X.yaw += dx * 0.006
      X.pitch = clamp(X.pitch + dy * 0.005, -0.7, 1)
    },
    zoom: (k) => (X.zoom = clamp(X.zoom * k, 0.55, 3)),
    tap: (x, y) => {
      const id = X.pick?.(x, y) ?? null
      choose(id && EXPLODED.some((e) => e.id === id) ? (id === part ? null : id) : null)
    },
  })
  useEffect(() => {
    const el = surface.current!
    const wheel = (e: WheelEvent) => {
      // Trackpad pinch arrives as a wheel event with ctrl held. Plain scrolling is left alone.
      if (!e.ctrlKey) return
      e.preventDefault()
      X.zoom = clamp(X.zoom * Math.exp(-e.deltaY * 0.01), 0.55, 3)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const tool = 'chip !min-h-10 max-sm:!px-3'
  return (
    <Section id="exploded" label="Exploded view of the turbine" accent={FORM.motion}>
      <Track id="exploded" stage="world" vh={360}>
        <div ref={host} className="absolute inset-0">
          <div ref={surface} data-surface data-cursor="rotate" className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing" {...orbit} />

          <div ref={head} className="wrap pointer-events-none absolute inset-x-0 top-[94px]">
            <Headline className="display d2 max-w-[11em]">Take it apart, piece by piece.</Headline>
            <p className="lead mt-4">Scroll to separate the machine along its shaft. Drag to turn it. Select any piece to move in close.</p>
          </div>

          {EXPLODED.map((e) => (
            <div key={e.id} ref={(n) => void (els.current[e.id] = n)} className="absolute left-0 top-0 opacity-0 max-sm:[&_svg]:hidden">
              <svg className="pointer-events-none absolute overflow-visible" width="1" height="1" aria-hidden="true">
                <path d={`M0 0L${e.at[0]} ${e.at[1]}`} stroke="#BFCAD6" strokeOpacity=".6" />
                <circle r="2.5" fill="#00E5FF" />
              </svg>
              <button
                type="button"
                data-cursor="zoom"
                onClick={() => choose(part === e.id ? null : e.id)}
                aria-pressed={part === e.id}
                className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-md px-2.5 py-1 text-[0.84rem] font-medium backdrop-blur-sm transition-colors max-sm:!left-0 max-sm:!top-0 max-sm:px-1.5 max-sm:text-[0.7rem] ${part === e.id ? 'bg-cyan text-night' : 'bg-night/70 hover:bg-white hover:text-night'}`}
                style={{ left: e.at[0], top: e.at[1] + Math.sign(e.at[1]) * 14 }}
              >
                {e.name}
              </button>
            </div>
          ))}

          <AnimatePresence>
            {cur && (
              <motion.aside key={cur.id} aria-live="polite" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.35 }} className="glass absolute right-[var(--gutter)] top-[18vh] w-[min(380px,calc(100vw-2*var(--gutter)))] p-5 max-lg:bottom-[160px] max-lg:top-auto">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="display d3">{cur.name}</h3>
                  <button type="button" className="iconbtn -mr-2 -mt-1" aria-label="Back to the whole machine" onClick={() => choose(null)}>
                    <Icon.close />
                  </button>
                </div>
                <p className="mt-3 leading-relaxed">{cur.text}</p>
                <Eng>
                  <p className="body rule mt-3 pt-3 text-[0.95rem]">{cur.eng}</p>
                </Eng>
                {cur.id === 'gearbox' && (
                  <p className="body mt-3 text-[0.95rem]">
                    <strong className="text-white">Not every turbine has one.</strong> Direct-drive machines connect the rotor straight to a wide, ring-shaped generator with many magnetic poles. That removes the gears, at the price of a larger and heavier generator.
                  </p>
                )}
              </motion.aside>
            )}
          </AnimatePresence>

          <div ref={bar} className="wrap pointer-events-none absolute inset-x-0 bottom-[74px] opacity-0">
            <div className="glass nobar pointer-events-auto mx-auto flex w-fit max-w-full items-center gap-2 overflow-x-auto p-2" role="toolbar" aria-label="Model controls">
              <button type="button" className={tool} aria-pressed={open} onClick={() => manual(1)}>
                Explode
              </button>
              <button type="button" className={tool} aria-pressed={!open} onClick={() => manual(0)}>
                Assemble
              </button>
              <span className="h-6 w-px shrink-0 bg-[var(--line)]" />
              <button type="button" className={tool} aria-pressed={turning} onClick={() => setTurning(!turning)}>
                <Icon.cw /> <span className="whitespace-nowrap">Rotate Model</span>
              </button>
              <button type="button" className={tool} aria-label="Zoom in" title="Zoom In" onClick={() => (X.zoom = clamp(X.zoom * 1.25, 0.55, 3))}>
                <Icon.plus />
              </button>
              <button type="button" className={tool} aria-label="Zoom out" title="Zoom Out" onClick={() => (X.zoom = clamp(X.zoom / 1.25, 0.55, 3))}>
                <Icon.minus />
              </button>
              <button type="button" className={`${tool} whitespace-nowrap`} aria-pressed={glass > 0.8} onClick={() => fade(glass > 0.8 ? 0 : 0.95)}>
                X-Ray View
              </button>
              <button
                type="button"
                className={`${tool} whitespace-nowrap`}
                onClick={() => {
                  Object.assign(X, { yaw: 0, pitch: 0, zoom: 1 })
                  setTurning(false)
                  fade(0)
                  choose(null)
                  manual(null)
                }}
              >
                Reset View
              </button>
              <button
                type="button"
                className={`${tool} whitespace-nowrap`}
                aria-pressed={paused}
                onClick={() => {
                  X.paused = !paused
                  setPaused(!paused)
                }}
              >
                {paused ? <Icon.play /> : <Icon.pause />} {paused ? 'Resume' : 'Pause'} Animation
              </button>
              <Toggle on={labels} onChange={setLabels} className="!min-h-10 whitespace-nowrap">
                {labels ? 'Hide Labels' : 'Show Labels'}
              </Toggle>
              <div className="w-[190px] shrink-0 px-2">
                <Slider label="Housing" value={Math.round(glass * 100)} min={0} max={100} show={`${Math.round(glass * 100)}%`} unit="clear" onChange={(v) => fade(v / 100)} />
              </div>
            </div>
          </div>
        </div>
      </Track>
    </Section>
  )
}
