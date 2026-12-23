import { clamp, ease } from './physics'

/** Everything the page needs to know about the mouse or finger. */
export const pointer = {
  x: innerWidth * 0.6,
  y: innerHeight * 0.4,
  /** -1 to 1, y up */
  nx: 0.2,
  ny: 0.2,
  /** Smoothed -1 to 1, for parallax and lighting */
  sx: 0,
  sy: 0,
  /** Smoothed velocity, px/s */
  vx: 0,
  vy: 0,
  speed: 0,
  down: false,
  touch: false,
  seen: false,
}

let dx = 0
let dy = 0

export function initPointer() {
  // Nothing here uses the browser's own drag and drop, and it would cut a pointer drag short
  document.addEventListener('dragstart', (e) => e.preventDefault())
  const move = (e: PointerEvent) => {
    if (pointer.seen) {
      dx += e.clientX - pointer.x
      dy += e.clientY - pointer.y
    }
    pointer.x = e.clientX
    pointer.y = e.clientY
    pointer.nx = (e.clientX / innerWidth) * 2 - 1
    pointer.ny = 1 - (e.clientY / innerHeight) * 2
    pointer.touch = e.pointerType === 'touch'
    pointer.seen = true
  }
  addEventListener('pointermove', move, { passive: true })
  addEventListener(
    'pointerdown',
    (e) => {
      pointer.x = e.clientX
      pointer.y = e.clientY
      pointer.touch = e.pointerType === 'touch'
      pointer.nx = (e.clientX / innerWidth) * 2 - 1
      pointer.ny = 1 - (e.clientY / innerHeight) * 2
      pointer.down = true
    },
    { passive: true },
  )
  const up = () => (pointer.down = false)
  addEventListener('pointerup', up, { passive: true })
  addEventListener('pointercancel', up, { passive: true })
}

export function tickPointer(_t: number, dt: number) {
  const k = ease(dt, 0.07)
  pointer.vx += (clamp(dx / dt, -6000, 6000) - pointer.vx) * k
  pointer.vy += (clamp(dy / dt, -6000, 6000) - pointer.vy) * k
  dx = 0
  dy = 0
  pointer.speed = Math.hypot(pointer.vx, pointer.vy)
  const s = ease(dt, 0.35)
  pointer.sx += (pointer.nx - pointer.sx) * s
  pointer.sy += (pointer.ny - pointer.sy) * s
}
