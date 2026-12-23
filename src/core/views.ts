/**
 * Hand-off between the page and the 3D stages. The page writes what the visitor
 * asked for; the stages read it every frame, and write back where things ended
 * up on screen so labels can sit on top of the right parts.
 */
export interface ScreenPoint {
  x: number
  y: number
  on: boolean
}

export const views = {
  points: new Map<string, ScreenPoint>(),
  point(key: string): ScreenPoint {
    let p = views.points.get(key)
    if (!p) views.points.set(key, (p = { x: 0, y: 0, on: false }))
    return p
  },

  hero: {
    /** 0 = opening shot, 1 = hands on the rotor */
    focus: 0,
    /** 0 to 1 while the finale flies back to the start */
    fly: 0,
  },
  anatomy: { part: null as string | null },
  exploded: {
    /** Set by the buttons; null follows the scroll position */
    manual: null as number | null,
    value: 0,
    yaw: 0,
    pitch: 0,
    zoom: 1,
    /** Housing opacity, 1 = painted steel, 0 = glass */
    solid: 1,
    paused: false,
    part: null as string | null,
    /** Which part is under this screen point? Supplied by the 3D stage. */
    pick: null as null | ((x: number, y: number) => string | null),
  },
  drive: {
    /** Teeth on the pinion: sets the ratio */
    pinion: 9,
    /** Slow the picture down so the fast shaft can be followed */
    slow: true,
    yaw: 0,
  },
  gen: {
    /** Position in the induction story: 0 title, 1 to 5 the five steps */
    step: 0,
    yaw: 0,
    /** Live values of the highlighted coil in the cutaway, -1 to 1 */
    show: { flux: 0, emf: 0, w: 0 },
    /** Bench experiment */
    rpm: 0,
    angle: 0,
    distance: 0.8,
    field: 0.6,
    turns: 160,
    load: true,
    slow: false,
    reverse: false,
    motor: 90,
    held: null as null | 'magnet' | 'slide',
    flux: 0,
    emf: 0,
    amps: 0,
    watts: 0,
    freq: 0,
    hitTest: null as null | ((x: number, y: number) => 'magnet' | 'slide' | null),
    grabAt: null as null | ((x: number, y: number, what: 'magnet' | 'slide') => void),
    dragTo: null as null | ((x: number, y: number) => void),
  },
  types: {
    x: 0, // smoothed gallery position 0..3
    pitch: 0,
    wind: 8,
    /** Extra wind from moving the mouse */
    gust: 0,
    yaw: 0,
    gate: 0.65,
    head: 70,
    heat: 0.7,
    steam: 0.75,
    air: 0.7,
    fuel: 0.6,
    /** Outputs in kW, written by the models */
    out: [0, 0, 0, 0],
  },
  /** Position along the ten stops, 0 to 9 */
  journey: {
    pos: 0,
    on: { lamp: true, laptop: true, tv: true, fridge: true, washer: true, kettle: false } as Record<string, boolean>,
  },
  city: {
    yaw: 0.42,
    tilt: 0.36,
    zoom: 1,
    hover: -1,
    dragging: false,
    /** Which building is under this screen point? Supplied by the 3D stage. */
    pick: null as null | ((x: number, y: number) => number),
  },
}
