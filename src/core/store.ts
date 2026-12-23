import { create } from 'zustand'
import type { HomeBasis } from './physics'

export type Level = 'beginner' | 'engineering'
export type Tier = 'high' | 'medium' | 'low'
export type ControlMode = 'auto' | 'circle' | 'drag' | 'wind'

/** Things worth remembering between visits. */
interface Saved {
  level: Level
  homeBasis: HomeBasis
  experiments: string[]
  challenges: string[]
  quizScore: number | null
  quizAnswers: Record<number, boolean>
  name: string
  peakKW: number
  energyKWh: number
  buildings: number
  seenGuide: boolean
  quality: Tier | 'auto'
}

interface UI extends Saved {
  ready: boolean
  webgl: boolean
  tier: Tier
  reduced: boolean
  sound: boolean
  active: string
  mode: ControlMode
  /** True once the visitor has taken the controls in the hero. */
  focus: boolean
  part: string | null
  guideOpen: boolean
  paused: boolean
  set: (p: Partial<UI>) => void
  completeExperiment: (id: string) => void
  completeChallenge: (id: string) => void
  resetProgress: () => void
}

const KEY = 'power-of-motion:v1'
const blank: Saved = {
  level: 'beginner',
  homeBasis: 'us',
  experiments: [],
  challenges: [],
  quizScore: null,
  quizAnswers: {},
  name: '',
  peakKW: 0,
  energyKWh: 0,
  buildings: 0,
  seenGuide: false,
  quality: 'auto',
}

function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...blank, ...(JSON.parse(raw) as Partial<Saved>) }
  } catch {
    /* storage can be blocked; the site works without it */
  }
  return blank
}

const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()

function detectTier(): Tier {
  const q = params.get('q')
  if (q === 'high' || q === 'medium' || q === 'low') return q
  const nav = navigator as Navigator & { deviceMemory?: number }
  const cores = nav.hardwareConcurrency ?? 4
  const mem = nav.deviceMemory ?? 8
  const coarse = matchMedia('(pointer: coarse)').matches
  if (coarse && (cores <= 4 || mem <= 3)) return 'low'
  if (coarse || cores <= 4 || mem <= 4) return 'medium'
  return 'high'
}

function detectWebGL(): boolean {
  if (params.has('nogl')) return false
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
}

const saved = load()

export const useUI = create<UI>()((set, get) => ({
  ...saved,
  ready: false,
  webgl: detectWebGL(),
  tier: saved.quality !== 'auto' && !params.has('q') ? saved.quality : detectTier(),
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  sound: false, // always off until the visitor asks for it
  active: 'overview',
  mode: 'auto',
  focus: false,
  part: null,
  guideOpen: false,
  paused: false,
  set: (p) => set(p),
  completeExperiment: (id) => {
    if (!get().experiments.includes(id)) set({ experiments: [...get().experiments, id] })
  },
  completeChallenge: (id) => {
    if (!get().challenges.includes(id)) set({ challenges: [...get().challenges, id] })
  },
  resetProgress: () =>
    set({ experiments: [], challenges: [], quizScore: null, quizAnswers: {}, peakKW: 0, energyKWh: 0, buildings: 0 }),
}))

export const ui = () => useUI.getState()

let timer = 0
useUI.subscribe((s) => {
  clearTimeout(timer)
  timer = window.setTimeout(() => {
    try {
      const out = Object.fromEntries(Object.keys(blank).map((k) => [k, s[k as keyof Saved]]))
      localStorage.setItem(KEY, JSON.stringify(out))
    } catch {
      /* ignore */
    }
  }, 400)
})
