import { useEffect, useId, useLayoutEffect, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import { engine, gsap, SplitText, type StageId, type Tick } from '@/core/engine'
import { clamp, ease } from '@/core/physics'
import { pointer } from '@/core/pointer'
import { sound } from '@/core/audio'
import { ui, useUI } from '@/core/store'

/* ---------- Sections and pinned tracks ---------- */

const onScreen = new WeakSet<Element>()
let io: IntersectionObserver | null = null
const watch = (el: Element) => {
  io ??= new IntersectionObserver(
    (es) => es.forEach((e) => (e.isIntersecting ? onScreen.add(e.target) : onScreen.delete(e.target))),
    { rootMargin: '12% 0px' },
  )
  io.observe(el)
  return () => io?.unobserve(el)
}

/**
 * Per-frame work that stops by itself when its part of the page is off screen.
 */
export function useTick(fn: Tick, order = 0) {
  const live = useRef(fn)
  useLayoutEffect(() => {
    live.current = fn
  })
  const host = useRef<Element | null>(null)
  useEffect(() => engine.add((t, dt) => {
    if (host.current && !onScreen.has(host.current)) return
    live.current(t, dt)
  }, order), [order])
  return (el: Element | null) => {
    if (!el) return
    host.current = el
    return watch(el)
  }
}

export function Section({ id, label, accent, className = '', children }: { id: string; label: string; accent?: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    engine.sections.set(id, ref.current!)
    return () => void engine.sections.delete(id)
  }, [id])
  return (
    <section ref={ref} id={id} aria-label={label} className={`relative ${className}`} style={accent ? ({ '--accent': accent } as CSSProperties) : undefined}>
      {children}
    </section>
  )
}

/** A tall region whose content stays pinned while it scrolls past. */
export function Track({ id, stage = null, vh, className = '', children }: { id: string; stage?: StageId | null; vh: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const t = engine.track(id)
    t.el = ref.current!
    t.stage = stage
    engine.measure()
    return () => void engine.tracks.delete(id)
  }, [id, stage])
  return (
    <div ref={ref} className="relative" style={{ height: `${vh}vh` }}>
      <div className={`sticky top-0 h-[100svh] overflow-clip ${className}`}>{children}</div>
    </div>
  )
}

/* ---------- Text ---------- */

/** Headline that sets itself letter by letter the first time it is seen. */
export function Headline({ as: Tag = 'h2', className = 'display d2', children, delay = 0 }: { as?: 'h1' | 'h2' | 'h3'; className?: string; children: ReactNode; delay?: number }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || ui().reduced) return
    let split: SplitText | null = null
    let tl: gsap.core.Tween | null = null
    let dead = false
    void document.fonts.ready.then(() => {
      if (dead) return
      split = SplitText.create(el, { type: 'words,chars', aria: 'auto' })
      tl = gsap.from(split.chars, {
        yPercent: 60,
        opacity: 0,
        filter: 'blur(8px)',
        duration: 0.8,
        ease: 'power3.out',
        delay,
        stagger: { each: 0.022 },
        clearProps: 'filter',
        scrollTrigger: { trigger: el, start: 'top 84%', once: true },
      })
    })
    return () => {
      dead = true
      tl?.scrollTrigger?.kill()
      tl?.kill()
      split?.revert()
    }
  }, [delay])
  return (
    <Tag ref={ref} className={className}>
      {children}
    </Tag>
  )
}

/** Extra depth, shown only in Engineering Mode. */
export function Eng({ children }: { children: ReactNode }) {
  return useUI((s) => s.level) === 'engineering' ? <>{children}</> : null
}
export function Easy({ children }: { children: ReactNode }) {
  return useUI((s) => s.level) === 'beginner' ? <>{children}</> : null
}

/** A number that updates straight in the DOM, without re-rendering React. */
export function Live({ get, every = 0.07, className = 'num' }: { get: () => string; every?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const last = useRef({ t: 0, s: '' })
  const host = useTick((t) => {
    if (t - last.current.t < every) return
    last.current.t = t
    const s = get()
    if (s !== last.current.s && ref.current) ref.current.textContent = last.current.s = s
  })
  return (
    <span
      ref={(el) => {
        ref.current = el
        return host(el)
      }}
      className={className}
    >
      {get()}
    </span>
  )
}

export function Readout({ label, get, unit, big = false, className = '' }: { label: ReactNode; get: () => string; unit?: ReactNode; big?: boolean; className?: string }) {
  return (
    <div className={className}>
      <div className="text-[0.8125rem] leading-tight text-mist">{label}</div>
      <div className={`mt-1 whitespace-nowrap leading-none ${big ? 'text-[clamp(1.9rem,3vw,2.9rem)]' : 'text-[1.35rem]'}`}>
        <Live get={get} />
        {unit != null && <span className="unit">{unit}</span>}
      </div>
    </div>
  )
}

/* ---------- Controls ---------- */

/** Pulls a control gently toward a nearby pointer. */
export function useMagnet(strength = 0.28, reach = 46) {
  const pos = useRef({ x: 0, y: 0 })
  const el = useRef<HTMLElement | null>(null)
  const host = useTick((_t, dt) => {
    const e = el.current
    if (!e) return
    const p = pos.current
    let tx = 0
    let ty = 0
    if (!pointer.touch && pointer.seen && !ui().reduced) {
      const r = e.getBoundingClientRect()
      const cx = r.left - p.x + r.width / 2
      const cy = r.top - p.y + r.height / 2
      const dx = pointer.x - cx
      const dy = pointer.y - cy
      if (Math.abs(dx) < r.width / 2 + reach && Math.abs(dy) < r.height / 2 + reach) {
        tx = clamp(dx * strength, -14, 14)
        ty = clamp(dy * strength, -10, 10)
      }
    }
    if (Math.abs(tx - p.x) + Math.abs(ty - p.y) < 0.02) return
    const k = ease(dt, 0.12)
    p.x += (tx - p.x) * k
    p.y += (ty - p.y) * k
    e.style.transform = `translate(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px)`
  })
  return (n: HTMLElement | null) => {
    el.current = n
    return host(n)
  }
}

export function Button({ kind = 'line', small, cursor = 'explore', className = '', onClick, children, ...p }: { kind?: 'go' | 'line'; small?: boolean; cursor?: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const ref = useMagnet()
  return (
    <button
      type="button"
      ref={ref}
      data-cursor={cursor}
      className={`btn ${kind === 'go' ? 'btn-go' : 'btn-line'} ${small ? 'btn-sm' : ''} ${className}`}
      onClick={(e) => {
        sound.click(kind === 'go' ? 660 : 880)
        onClick?.(e)
      }}
      {...p}
    >
      {children}
    </button>
  )
}

export function Slider({ label, value, min, max, step = 1, onChange, unit = '', show, note, accent }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; unit?: string; show?: string; note?: ReactNode; accent?: string }) {
  const id = useId()
  const text = show ?? String(value)
  return (
    <div style={accent ? ({ '--accent': accent } as CSSProperties) : undefined}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[0.9rem] font-medium text-silver">
          {label}
        </label>
        <output htmlFor={id} className="num whitespace-nowrap text-[1rem]">
          {text}
          {unit && <span className="unit">{unit}</span>}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="fader"
        data-cursor="drag"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={`${text} ${unit}`.trim()}
        style={{ '--p': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(e) => onChange(+e.target.value)}
      />
      {note && <p className="small -mt-0.5">{note}</p>}
    </div>
  )
}

export function Choice<T extends string>({ label, value, options, onChange, className = '' }: { label: string; value: T; options: { id: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; className?: string }) {
  const list = useRef<HTMLDivElement>(null)
  return (
    <div
      ref={list}
      role="radiogroup"
      aria-label={label}
      className={`flex flex-wrap gap-2 ${className}`}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
        if (!d) return
        e.preventDefault()
        const i = options.findIndex((o) => o.id === value)
        const n = (i + d + options.length) % options.length
        onChange(options[n]!.id)
        ;(list.current?.children[n] as HTMLElement | undefined)?.focus()
      }}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          tabIndex={o.id === value ? 0 : -1}
          title={o.title}
          className="chip"
          onClick={() => {
            sound.click(760)
            onChange(o.id)
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ on, onChange, children, className = '' }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={`chip ${className}`}
      onClick={() => {
        sound.click(on ? 620 : 980)
        onChange(!on)
      }}
    >
      <span className={`relative inline-block h-[18px] w-8 rounded-full transition-colors ${on ? 'bg-[var(--accent)]' : 'bg-silver/25'}`} aria-hidden="true">
        <span className={`absolute top-[3px] h-3 w-3 rounded-full transition-all ${on ? 'left-[17px] bg-night' : 'left-[3px] bg-silver'}`} />
      </span>
      {children}
    </button>
  )
}

/** Button that repeats while held: the alternative to dragging. */
export function Hold({ onHold, children, className = '', label }: { onHold: () => void; children: ReactNode; className?: string; label: string }) {
  const t = useRef(0)
  const stop = () => clearInterval(t.current)
  useEffect(() => stop, [])
  return (
    <button
      type="button"
      className={`chip select-none ${className}`}
      aria-label={label}
      data-cursor="hold"
      onPointerDown={() => {
        onHold()
        t.current = window.setInterval(onHold, 90)
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onHold()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  )
}

/** Sharp canvas that redraws only while visible. Sizes itself to its box. */
export function Draw({ paint, className = '', label, order = 5, max = 2, ...rest }: { paint: (g: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => void; className?: string; label: string; order?: number; max?: number } & Omit<React.HTMLAttributes<HTMLCanvasElement>, 'aria-label'>) {
  const ref = useRef<HTMLCanvasElement>(null)
  const box = useRef({ w: 0, h: 0, d: 1 })
  useEffect(() => {
    const el = ref.current!
    const ro = new ResizeObserver(() => {
      const d = Math.min(devicePixelRatio || 1, max)
      const w = el.clientWidth
      const h = el.clientHeight
      box.current = { w, h, d }
      el.width = Math.max(1, Math.round(w * d))
      el.height = Math.max(1, Math.round(h * d))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [max])
  const host = useTick((t, dt) => {
    const { w, h, d } = box.current
    const g = ref.current?.getContext('2d')
    if (!g || w < 4) return
    g.setTransform(d, 0, 0, d, 0, 0)
    paint(g, w, h, t, dt)
  }, order)
  return (
    <canvas
      ref={(el) => {
        ref.current = el
        return host(el)
      }}
      role="img"
      aria-label={label}
      className={`block h-full w-full ${className}`}
      {...rest}
    />
  )
}
