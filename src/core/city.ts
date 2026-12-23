import { clamp, clamp01, ease, noise1, operate, REF, refConfig, smooth } from './physics'

/**
 * An island with its own small grid: no cable to anywhere else, so supply and
 * demand have to match at every moment. All demand figures are illustrative
 * round numbers and are listed on the page.
 */
export type Kind = 'home' | 'flats' | 'hospital' | 'school' | 'office' | 'factory' | 'mall' | 'station' | 'lights' | 'cars'

/** A bump around hour c, wrapping past midnight. */
const bump = (h: number, c: number, w: number) => {
  const d = Math.abs(((h - c + 36) % 24) - 12)
  return Math.exp(-((d / w) ** 2))
}
const open = (h: number, a: number, b: number) => smooth(a - 0.8, a + 0.6, h) * (1 - smooth(b - 0.6, b + 0.8, h))
const dark = (h: number) => 1 - smooth(5.6, 6.8, h) * (1 - smooth(17.6, 18.8, h))
const people = (h: number) => 0.55 + 0.5 * bump(h, 7.5, 1.4) + 1.15 * bump(h, 19.6, 2.7)

export interface KindInfo {
  id: Kind
  name: string
  one: string
  /** Average demand of one unit over a day, kW */
  avg: number
  /** 0 is served first, high numbers are switched off first */
  rank: number
  shape: (h: number) => number
  basis: string
}

const raw: KindInfo[] = [
  { id: 'home', name: 'Houses', one: 'House', avg: 1.2, rank: 1, shape: people, basis: '1.2 kW each on average, about 10,500 kWh a year, close to the United States average' },
  { id: 'flats', name: 'Apartment buildings', one: 'Apartment building', avg: 20, rank: 4, shape: people, basis: '20 kW each: 25 apartments at 0.8 kW' },
  { id: 'hospital', name: 'Hospital', one: 'Hospital', avg: 250, rank: 2, shape: (h) => 0.92 + 0.2 * bump(h, 13, 4.5), basis: '250 kW, day and night: a small community hospital' },
  { id: 'school', name: 'School', one: 'School', avg: 50, rank: 3, shape: (h) => 0.25 + 2.4 * open(h, 7.6, 16), basis: '50 kW on average, about 130 kW during lessons' },
  { id: 'office', name: 'Offices', one: 'Office block', avg: 60, rank: 6, shape: (h) => 0.35 + 1.6 * open(h, 8, 18.2), basis: '60 kW each on average, 120 kW in working hours' },
  { id: 'factory', name: 'Factories', one: 'Factory', avg: 250, rank: 8, shape: (h) => 0.45 + 0.85 * open(h, 6, 22), basis: '250 kW each on average, two shifts' },
  { id: 'mall', name: 'Shopping centre', one: 'Shopping centre', avg: 150, rank: 7, shape: (h) => 0.25 + 1.55 * open(h, 9, 21), basis: '150 kW on average, 270 kW when open' },
  { id: 'station', name: 'Railway station', one: 'Railway station', avg: 90, rank: 5, shape: (h) => 0.15 + 0.9 * open(h, 5, 23.6) + 0.5 * bump(h, 8, 1.3) + 0.5 * bump(h, 17.6, 1.5), basis: '90 kW on average, with the trains' },
  { id: 'lights', name: 'Streetlights', one: 'Streetlights', avg: 5, rank: 0, shape: dark, basis: '10 kW for all of them, only after dark' },
  { id: 'cars', name: 'Electric car chargers', one: 'Car chargers', avg: 45, rank: 9, shape: (h) => 0.15 + 1.6 * bump(h, 20, 3.2) + 0.7 * bump(h, 1, 3), basis: '45 kW on average, most of it in the evening' },
]
for (const k of raw) {
  // Scale each daily shape so that its mean is exactly 1
  let m = 0
  for (let i = 0; i < 288; i++) m += k.shape(i / 12) / 288
  const f = k.shape
  k.shape = (h) => f(h) / m
}
export const KINDS = Object.fromEntries(raw.map((k) => [k.id, k])) as Record<Kind, KindInfo>
export const KIND_LIST = raw.map((k) => k.id)

export interface Load {
  id: number
  kind: Kind
  /** Position on the island, in scene units */
  x: number
  z: number
  rot: number
  /** Footprint and height, for picking */
  w: number
  d: number
  h: number
  /** Small differences between neighbours */
  k: number
  on: boolean
  got: boolean
  /** Smoothed 0 to 1, drives the lights */
  fed: number
  need: number
  wait: number
}

/** The street plan. Letters are blocks, one cell is 5.4 units. */
export const PITCH = 5.4
export const PLAN = [
  '...hhhhhhh...',
  '..hhappahhub.',
  '.hhaoooHHaFF.',
  '.hpaooooMMFF.',
  '.hhaoSSCChh..',
  '..hTTTTTh....',
]
export const COLS = 13
export const ROWS = PLAN.length
export const cellX = (c: number) => (c - (COLS - 1) / 2) * PITCH
export const cellZ = (r: number) => (r - (ROWS - 1) / 2) * PITCH

const rand = (n: number) => {
  const s = Math.sin(n * 91.7 + 13.1) * 43758.5453
  return s - Math.floor(s)
}

function build(): Load[] {
  const out: Load[] = []
  const add = (kind: Kind, x: number, z: number, rot: number, w: number, d: number, h: number) => {
    const id = out.length
    out.push({ id, kind, x, z, rot, w, d, h, k: 0.86 + rand(id + 3) * 0.28, on: true, got: false, fed: 0, need: 0, wait: 0 })
  }
  const done = new Set<string>()
  PLAN.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      const x = cellX(c)
      const z = cellZ(r)
      if (ch === 'h') {
        // Five houses to a block, facing the streets
        for (const [dx, dz, a] of [[-1.35, -1.2, 0], [0, -1.35, 0], [1.35, -1.2, 0], [-0.8, 1.2, Math.PI], [0.85, 1.2, Math.PI]] as const)
          add('home', x + dx + (rand(x * 7 + dz + dx) - 0.5) * 0.12, z + dz, a, 1.02, 1.15, 1.02 + rand(x + z * 3 + dx) * 0.2)
      } else if (ch === 'a') {
        for (const dx of [-1.02, 1.02]) add('flats', x + dx, z + (dx > 0 ? 0.25 : -0.25), 0, 1.6, 2.7, 2.5 + rand(x * 3 + dx + z) * 1.7)
      } else if (ch === 'o') add('office', x, z, 0, 2.5, 2.5, 5.2 + rand(x * 5 + z * 2) * 4.6 + (r === 3 && c === 5 ? 3.4 : 0))
      else if (ch !== '.' && ch !== 'p' && ch !== 'u' && ch !== 'b' && !done.has(ch === 'F' ? `F${r}` : ch)) {
        done.add(ch === 'F' ? `F${r}` : ch)
        const n = [...row].filter((q) => q === ch).length
        const cx = x + ((n - 1) * PITCH) / 2
        if (ch === 'H') add('hospital', cx, z, 0, 8.4, 3.4, 3.7)
        if (ch === 'S') add('school', cx, z, 0, 8, 3.2, 1.9)
        if (ch === 'M') add('mall', cx, z, 0, 8.6, 3.6, 1.6)
        if (ch === 'F') add('factory', cx, z, 0, 8, 3.2, 3.9)
        if (ch === 'T') add('station', cx, z, 0, 14, 3.4, 2.1)
        if (ch === 'C') add('cars', cx, z, 0, 8, 3, 1)
      }
    }),
  )
  add('lights', 0, 0, 0, 0, 0, 0)
  return out
}

export type ChallengeId = 'homes' | 'hospital' | 'day'
export interface Run {
  id: ChallengeId
  state: 'run' | 'won' | 'lost'
  /** 0 to 1 */
  progress: number
  /** Simulated hours since the start */
  hours: number
  /** Simulated hours with a switched-on building in the dark */
  out: number
  hold: number
  text: string
}

/** Wind through the day for the longer challenges, m/s. */
export const FORECAST: Record<'hospital' | 'day', [number, number][]> = {
  hospital: [[7, 9.4], [9, 9], [10.6, 7.4], [11.6, 4.2], [13, 3.9], [14, 6.6], [15.2, 9.2], [17, 9.6]],
  day: [[0, 11.4], [4, 11], [7, 9.6], [9.5, 8.4], [11.5, 6], [14, 5], [16, 6.4], [18, 8.6], [20, 10.4], [24, 11.2]],
}
export function forecast(id: 'hospital' | 'day', h: number) {
  const f = FORECAST[id]
  if (h <= f[0]![0]) return f[0]![1]
  for (let i = 0; i < f.length - 1; i++) {
    const [a, va] = f[i]!
    const [b, vb] = f[i + 1]!
    if (h <= b) return va + (vb - va) * smooth(a, b, h)
  }
  return f[f.length - 1]![1]
}

export const MAX_TURBINES = 12
export const MAX_BATTERY = 20
/** Hours the battery needs to fill or empty completely. */
export const BATTERY_HOURS = 4
const ETA = 0.94 // one way; about 88% for a full cycle
const cfg = refConfig()

export const loads = build()
const order = [...loads].sort((a, b) => KINDS[a.kind].rank - KINDS[b.kind].rank || a.id - b.id)
/** Everything with walls. Streetlights and chargers are loads, not buildings. */
export const BUILDINGS = loads.filter((l) => l.kind !== 'lights' && l.kind !== 'cars').length

export const city = {
  turbines: 3,
  wind: 9,
  /** Hours, 0 to 24 */
  clock: 20.4,
  /** 0 = paused, 1 = a quarter of an hour per second, 3 = three times that */
  speed: 1,
  battery: 4,
  charge: 2,

  v: 9,
  /** All in kW */
  gen: 0,
  demand: 0,
  served: 0,
  surplus: 0,
  deficit: 0,
  flow: 0,
  hz: 50,
  powered: 0,
  wanted: 0,
  homes: 0,
  run: null as Run | null,
  /** Time of the last win, for the celebration */
  wonAt: -99,
  time: 0,
  onWin: null as null | ((id: ChallengeId) => void),
  onLose: null as null | (() => void),
}

export const groupOn = (k: Kind) => loads.some((l) => l.kind === k && l.on)
export function setGroup(k: Kind, on: boolean) {
  for (const l of loads) if (l.kind === k) l.on = on
}
export function groupStats(k: Kind) {
  let n = 0
  let fed = 0
  let on = 0
  let kw = 0
  for (const l of loads) {
    if (l.kind !== k) continue
    n++
    if (l.on) {
      on++
      kw += l.need
      if (l.got) fed++
    }
  }
  return { n, on, fed, kw }
}

export function setBattery(mwh: number) {
  // Keep the same share of charge when the size changes
  const share = city.battery > 0 ? city.charge / city.battery : 0.5
  city.battery = mwh
  city.charge = mwh * share
}

export const windLocked = () => city.run?.state === 'run' && city.run.id !== 'homes'

export function startChallenge(id: ChallengeId) {
  city.run = { id, state: 'run', progress: 0, hours: 0, out: 0, hold: 0, text: '' }
  city.speed = 1
  for (const l of loads) {
    l.on = id === 'day' || (id === 'homes' ? l.kind === 'home' || l.kind === 'lights' : l.kind === 'hospital' || l.kind === 'school')
    l.wait = 0
  }
  if (id === 'homes') Object.assign(city, { turbines: 0, wind: 7, battery: 0, charge: 0, clock: 19.5 })
  if (id === 'hospital') Object.assign(city, { turbines: 3, battery: 0, charge: 0, clock: 7 })
  if (id === 'day') Object.assign(city, { turbines: 8, battery: 8, charge: 4, clock: 0 })
}
export function stopChallenge() {
  city.run = null
  if (city.speed === 0) city.speed = 1
}

const hhmm = (h: number) => {
  const m = Math.round((((h % 24) + 24) % 24) * 60)
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
export const clockText = () => hhmm(Math.floor(city.clock * 12) / 12)

function judge(dt: number, dh: number) {
  const r = city.run
  if (!r || r.state !== 'run') return
  r.hours += dh
  const win = () => {
    r.state = 'won'
    r.progress = 1
    city.wonAt = city.time
    city.onWin?.(r.id)
  }
  const lose = (text: string) => {
    r.state = 'lost'
    r.text = text
    city.onLose?.()
  }
  if (r.id === 'homes') {
    r.progress = city.homes / 100
    r.hold = city.homes >= 100 ? r.hold + dt : 0
    if (r.hold > 2.5) win()
    return
  }
  const dead = loads.filter((l) => l.on && !l.got && l.wait > 0.0)
  if (r.id === 'hospital') {
    r.progress = clamp01(r.hours / 10)
    const need = loads.filter((l) => l.kind === 'hospital' || l.kind === 'school')
    if (need.some((l) => !l.on)) return lose('Both the hospital and the school have to stay switched on.')
    // A short grace period to get started
    if (r.hours > 0.35 && need.some((l) => !l.got)) {
      const why = city.v < 5.5 ? (city.battery < 1 ? `The wind dropped at ${hhmm(city.clock)} and there was no battery to cover it.` : `The battery ran empty at ${hhmm(city.clock)}. A larger one, or more turbines to fill it, would help.`) : `Demand rose above supply at ${hhmm(city.clock)}. Add a turbine.`
      return lose(why)
    }
    if (r.hours >= 10) win()
    return
  }
  r.progress = clamp01(r.hours / 24)
  const on = loads.filter((l) => l.on && l.kind !== 'lights' && l.kind !== 'cars').length
  if (on < 100 || !groupOn('hospital')) return lose('At least 100 buildings, with the hospital, have to stay switched on.')
  if (dead.length && r.hours > 0.35) r.out += dh
  if (r.out > 1) return lose(`Outages passed one hour at ${hhmm(city.clock)}. Try more turbines, a larger battery, or switch the factories off while the wind is weak.`)
  if (r.hours >= 24) win()
}

/** One step of the island grid. */
export function stepCity(t: number, dt: number) {
  const c = city
  c.time = t
  const running = c.run?.state === 'run'
  const dh = c.run && !running ? 0 : dt * 0.25 * c.speed
  c.clock = (c.clock + dh) % 24
  const h = c.clock
  // Weather: the slider sets it, except in the challenges that bring their own
  const base = running && c.run!.id !== 'homes' ? forecast(c.run!.id as 'hospital' | 'day', c.run!.id === 'day' ? Math.min(24, c.run!.hours) : h) : c.wind
  if (windLocked()) c.wind = base
  const gust = base * (1 + 0.05 * noise1(t * 0.45, 3) + 0.03 * noise1(t * 1.3, 9))
  c.v += (gust - c.v) * ease(dt, 0.4)
  const one = operate(c.v, cfg, c.v > REF.cutOut).elec
  c.gen = one * c.turbines

  // What each load asks for right now
  c.demand = 0
  for (const l of loads) {
    l.need = KINDS[l.kind].avg * KINDS[l.kind].shape(h) * (l.kind === 'home' || l.kind === 'flats' || l.kind === 'office' ? l.k : 1)
    if (l.on) c.demand += l.need
    if (l.wait > 0) l.wait -= dt
  }

  // Serve the most important loads first, for as long as the power lasts
  const capKW = (c.battery / BATTERY_HOURS) * 1000
  const reserve = c.battery > 0 ? Math.min(capKW, ((c.charge * ETA) / 0.02) * 1000) : 0
  const avail = c.gen + reserve
  let left = avail
  c.served = c.powered = c.wanted = c.homes = 0
  for (const l of order) {
    const building = l.kind !== 'lights' && l.kind !== 'cars'
    if (!l.on) {
      l.got = false
      l.wait = 0
    } else {
      if (building) c.wanted++
      const ok = l.got ? l.need <= left : l.wait <= 0 && l.need * 1.05 + avail * 0.012 <= left
      if (!ok && (l.got || l.wait <= 0)) l.wait = 0.5 + rand(l.id + t) * 0.5
      if (ok) l.wait = 0
      l.got = ok
      if (ok) {
        left -= l.need
        c.served += l.need
        if (building) c.powered++
        if (l.kind === 'home') c.homes++
      }
    }
    l.fed += ((l.got ? 1 : 0) - l.fed) * ease(dt, l.got ? 0.16 + rand(l.id) * 0.3 : 0.07)
  }

  // Whatever does not match goes into, or comes out of, the battery
  const net = c.gen - c.served
  if (net >= 0) {
    const room = dh > 0 ? ((c.battery - c.charge) / ETA / dh) * 1000 : 0
    const into = c.battery > 0 ? Math.min(net, capKW, c.charge >= c.battery - 1e-6 ? 0 : dh > 0 ? room : net) : 0
    c.charge = clamp(c.charge + ((into * ETA) / 1000) * dh, 0, c.battery)
    c.flow = into
    c.surplus = net - into
  } else {
    c.charge = clamp(c.charge + (net / ETA / 1000) * dh, 0, c.battery)
    c.flow = net
    c.surplus = 0
  }
  c.deficit = Math.max(0, c.demand - c.served)

  // Frequency sags when loads outrun supply and rises when nothing can absorb it
  const want = 50 - clamp((c.deficit / Math.max(60, c.demand)) * 0.9, 0, 0.9) + clamp((c.surplus / Math.max(200, c.gen)) * 0.25, 0, 0.25)
  c.hz += (want + 0.015 * noise1(t * 2.1, 5) - c.hz) * ease(dt, 0.35)
  judge(dt, dh)
}
