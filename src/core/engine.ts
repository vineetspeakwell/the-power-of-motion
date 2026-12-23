import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import Lenis from 'lenis'
import { clamp01 } from './physics'

gsap.registerPlugin(ScrollTrigger, SplitText)

/**
 * One requestAnimationFrame loop for the whole site. GSAP's ticker is the
 * clock; Lenis, the physics, every canvas and the 3D renderer run from here.
 */
export type Tick = (time: number, dt: number) => void

interface Sub {
  fn: Tick
  order: number
}

export type StageId = 'world' | 'drive' | 'generator' | 'types' | 'journey' | 'city'

/** A pinned stretch of the page that owns the 3D canvas while it is on screen. */
export interface Track {
  id: string
  stage: StageId | null
  el: HTMLElement
  top: number
  height: number
  /** 0 to 1 through the pinned stretch */
  p: number
  /** 0 to 1 while it scrolls into view */
  enter: number
  /** 0 to 1 while it scrolls out of view */
  leave: number
  visible: boolean
  /** Share of the viewport it covers */
  cover: number
  /** Its content stays in place while the page scrolls */
  pinned: boolean
}

let subs: Sub[] = []

const blankTrack = (id: string): Track => ({
  id,
  stage: null,
  el: null as unknown as HTMLElement,
  top: 0,
  height: 1,
  p: 0,
  enter: 0,
  leave: 0,
  visible: false,
  cover: 0,
  pinned: true,
})

export const engine = {
  time: 0,
  dt: 0,
  vw: innerWidth,
  vh: innerHeight,
  scrollY: 0,
  progress: 0,
  lenis: null as Lenis | null,
  /** Set by tests to stop the clock and step frames by hand. */
  manual: false,
  tracks: new Map<string, Track>(),
  sections: new Map<string, HTMLElement>(),
  stage: null as Track | null,

  add(fn: Tick, order = 0) {
    subs = [...subs, { fn, order }].sort((a, b) => a.order - b.order)
    return () => {
      subs = subs.filter((s) => s.fn !== fn)
    }
  },

  track(id: string): Track {
    let t = engine.tracks.get(id)
    if (!t) {
      t = blankTrack(id)
      engine.tracks.set(id, t)
    }
    return t
  },

  measure() {
    engine.vw = document.documentElement.clientWidth
    engine.vh = innerHeight
    for (const t of engine.tracks.values()) {
      if (!t.el?.isConnected) continue
      const r = t.el.getBoundingClientRect()
      t.top = r.top + scrollY
      t.height = r.height
    }
  },

  readScroll() {
    engine.scrollY = scrollY
    const max = document.documentElement.scrollHeight - engine.vh
    engine.progress = max > 0 ? clamp01(scrollY / max) : 0
    let best: Track | null = null
    for (const t of engine.tracks.values()) {
      if (!t.el?.isConnected) {
        t.visible = false
        t.cover = 0
        continue
      }
      const y = t.top - engine.scrollY
      const b = y + t.height
      t.p = clamp01(-y / Math.max(1, t.height - engine.vh))
      t.enter = clamp01(1 - y / engine.vh)
      t.leave = clamp01(1 - b / engine.vh)
      t.cover = clamp01((Math.min(b, engine.vh) - Math.max(y, 0)) / engine.vh)
      t.visible = t.cover > 0
      if (t.stage && t.visible && (!best || t.cover > best.cover)) best = t
    }
    engine.stage = best
  },

  step(time: number, dt: number) {
    engine.time = time
    engine.dt = dt
    engine.readScroll()
    for (const s of subs) s.fn(time, dt)
  },

  start(smooth: boolean) {
    engine.measure()
    if (smooth) {
      const l = new Lenis({ autoRaf: false, lerp: 0.11, wheelMultiplier: 0.95, touchMultiplier: 1 })
      l.on('scroll', ScrollTrigger.update)
      engine.lenis = l
    }
    gsap.ticker.lagSmoothing(0)
    let last = 0
    gsap.ticker.add((t) => {
      if (engine.manual) return
      // Clamp long gaps (background tabs) so nothing leaps on return.
      const dt = Math.min(0.05, Math.max(0.001, t - last))
      last = t
      engine.lenis?.raf(t * 1000)
      engine.step(engine.time + dt, dt)
    })
    const remeasure = () => {
      engine.measure()
      engine.lenis?.resize()
    }
    addEventListener('resize', remeasure)
    new ResizeObserver(remeasure).observe(document.body)
  },

  scrollTo(target: HTMLElement | number, instant = false) {
    const y = typeof target === 'number' ? target : target.getBoundingClientRect().top + scrollY
    if (engine.lenis && !instant) engine.lenis.scrollTo(y, { duration: 1.6 })
    else scrollTo({ top: y, behavior: 'auto' })
  },

  goTo(id: string, instant = false) {
    const el = engine.sections.get(id)
    if (el) engine.scrollTo(el, instant)
  },
}

export { gsap, ScrollTrigger, SplitText }
