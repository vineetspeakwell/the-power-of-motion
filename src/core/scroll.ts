import { engine } from './engine'
import { clamp, ease, smooth } from './physics'
import { views } from './views'

/** Scroll positions that both the 3D scenes and the flat version share. */

/** Four exhibits: rest on each, glide between them. */
export function stepTypes(dt: number) {
  const raw = engine.track('types').p * 3.6 - 0.12
  const i = Math.floor(clamp(raw, 0, 3))
  const want = clamp(i + smooth(0.52, 0.98, raw - i), 0, 3)
  views.types.x += (want - views.types.x) * ease(dt, 0.16)
}

/** Title, ten stops, wide view. Returns the raw position, the stop, and the share of the wide view. */
export function journeyAt() {
  const q = clamp(engine.track('journey').p * 12.1 - 0.75, -0.75, 11.2)
  const i = clamp(Math.floor(q), 0, 8)
  const k = clamp(i + smooth(0.34, 0.98, q - i), 0, 9)
  views.journey.pos = q < 0 ? 0 : k
  return { q, k, end: smooth(9.45, 10.7, q) }
}

export function explodeGoal() {
  const t = engine.track('exploded')
  return t.enter > 0.3 ? (views.exploded.manual ?? clamp((t.p - 0.08) / 0.62, 0, 1)) : 0
}
