import * as THREE from 'three'
import { views } from '@/core/views'
import type { Pose } from './stage-types'

/** Small helpers for scroll-driven cameras. */
export const pose = (p: THREE.Vector3, t: THREE.Vector3, fov = 34, sx = 0.5, sy = 0.5): Pose => ({ p, t, fov, sx, sy })

export const mixPose = (a: Pose, b: Pose, k: number): Pose => ({
  p: a.p.clone().lerp(b.p, k),
  t: a.t.clone().lerp(b.t, k),
  fov: THREE.MathUtils.lerp(a.fov, b.fov, k),
  sx: THREE.MathUtils.lerp(a.sx, b.sx, k),
  sy: THREE.MathUtils.lerp(a.sy, b.sy, k),
})

/** Keyframes [position 0..1, pose] with eased segments. */
export function track(keys: [number, Pose][], x: number): Pose {
  if (x <= keys[0]![0]) return keys[0]![1]
  for (let i = 0; i < keys.length - 1; i++) {
    const [a, pa] = keys[i]!
    const [b, pb] = keys[i + 1]!
    if (x <= b) return mixPose(pa, pb, THREE.MathUtils.smootherstep(x, a, b))
  }
  return keys[keys.length - 1]![1]
}

/** Keeps a scene of a given width in frame on narrow screens. */
export const fitFov = (fov: number, aspect: number, minHorizontal: number) => {
  const half = Math.tan((minHorizontal * Math.PI) / 360) / aspect
  return Math.max(fov, (Math.atan(half) * 360) / Math.PI)
}

const up = new THREE.Vector3(0, 1, 0)
const m = new THREE.Matrix4()
const q = new THREE.Quaternion()

export class Rig {
  private cur: Pose | null = null
  /** Set true for one frame to jump instead of glide */
  cut = false

  apply(cam: THREE.PerspectiveCamera, want: Pose, dt: number, w: number, h: number, tau = 0.16, near?: number, far = 9000) {
    if (!this.cur || this.cut) {
      this.cur = mixPose(want, want, 0)
      this.cut = false
    } else {
      const k = 1 - Math.exp(-dt / tau)
      const c = this.cur
      c.p.lerp(want.p, k)
      c.t.lerp(want.t, k)
      c.fov += (want.fov - c.fov) * k
      c.sx += (want.sx - c.sx) * k
      c.sy += (want.sy - c.sy) * k
    }
    const c = this.cur
    cam.position.copy(c.p)
    m.lookAt(c.p, c.t, up)
    cam.quaternion.setFromRotationMatrix(m)
    q.copy(cam.quaternion)
    cam.fov = c.fov
    cam.aspect = w / h
    const d = c.p.distanceTo(c.t)
    cam.near = near ?? THREE.MathUtils.clamp(d * 0.03, 0.05, 1.2)
    cam.far = far
    cam.setViewOffset(w, h, -(c.sx - 0.5) * w, -(c.sy - 0.5) * h, w, h)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
}

const _v = new THREE.Vector3()
/** Project a world position into page pixels so a DOM label can sit on it. */
export function put(key: string, world: THREE.Vector3, cam: THREE.Camera, w: number, h: number) {
  _v.copy(world).project(cam)
  const p = views.point(key)
  p.x = (_v.x * 0.5 + 0.5) * w
  p.y = (0.5 - _v.y * 0.5) * h
  p.on = _v.z > -1 && _v.z < 1 && p.x > -60 && p.x < w + 60 && p.y > -60 && p.y < h + 60
  return p
}
