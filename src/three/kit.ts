import * as THREE from 'three'
import { TAU } from '@/core/physics'
import { bar, block, rng, rod, v3, weld } from './geo'

/** Lattice transmission tower with six arms. Base at the origin, lines run along X. */
export function pylon(h = 14): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const r = 0.055
  const w = (y: number) => (y < h * 0.62 ? 1.7 - (y / (h * 0.62)) * 1.2 : 0.5 - ((y - h * 0.62) / (h * 0.38)) * 0.22)
  const c = (y: number, i: number) => v3(i < 2 ? w(y) : -w(y), y, i % 2 ? w(y) : -w(y))
  const ys: number[] = []
  let y = 0
  let s = h * 0.16
  while (y < h * 0.97) {
    ys.push(y)
    y += s
    s = Math.max(h * 0.052, s * 0.82)
  }
  ys.push(h)
  for (let k = 0; k < ys.length - 1; k++) {
    const a = ys[k]!
    const b = ys[k + 1]!
    for (const [i, j] of [[0, 1], [1, 3], [3, 2], [2, 0]] as const) {
      parts.push(bar(c(a, i), c(b, i), r * 1.35, 4), bar(c(a, i), c(b, j), r * 0.75, 4), bar(c(a, j), c(b, i), r * 0.75, 4))
      if (k) parts.push(bar(c(a, i), c(a, j), r * 0.75, 4))
    }
  }
  for (const [f, len] of [[0.62, 2.5], [0.76, 3.0], [0.9, 2.2]] as const) {
    const yy = h * f
    for (const d of [1, -1]) {
      const tip = v3(0, yy, d * (len + 0.2))
      for (const i of [d > 0 ? 1 : 0, d > 0 ? 3 : 2]) parts.push(bar(c(yy, i), tip, r, 4), bar(c(yy + h * 0.05, i), tip, r, 4))
      parts.push(rod(0.05, 0, 0.8, 8, 0.01).rotateX(Math.PI / 2).translate(tip.x, tip.y, tip.z))
      for (let k = 0; k < 4; k++) parts.push(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10).translate(tip.x, tip.y - 0.16 - k * 0.17, tip.z))
    }
  }
  return weld(parts)
}
/** Where the wires hang on a tower of height h. */
export const pylonArms = (h = 14): [number, number][] => [[0.62, 2.5], [0.76, 3.0], [0.9, 2.2]].flatMap(([f, l]) => [1, -1].map((d) => [h * f! - 0.82, d * (l! + 0.2)] as [number, number]))

/** Points along a hanging wire. */
export function sag(a: THREE.Vector3, b: THREE.Vector3, drop: number, n = 14): THREE.Vector3[] {
  return Array.from({ length: n }, (_, i) => {
    const t = i / n
    const p = a.clone().lerp(b, t)
    p.y -= 4 * drop * t * (1 - t)
    return p
  })
}

/** Oil-filled power transformer: tank, radiators, bushings. Low-voltage side faces -X. */
export function transformerGeo(s = 1) {
  const tank = weld([
    block(3.4, 2.5, 2.1, 0.08, 0, 1.6, 0),
    block(3.7, 0.16, 2.4, 0.03, 0, 2.92, 0),
    block(3.9, 0.3, 2.5, 0.03, 0, 0.18, 0),
    ...[1, -1].flatMap((d) => Array.from({ length: 13 }, (_, i) => block(0.07, 1.8, 0.62, 0.02, -1.4 + i * 0.235, 1.55, d * 1.42))),
    ...[1, -1].flatMap((d) => [block(3.0, 0.14, 0.2, 0.04, 0, 2.5, d * 1.42), block(3.0, 0.14, 0.2, 0.04, 0, 0.62, d * 1.42)]),
    rod(0.36, -1.0, 1.0, 28, 0.05).rotateY(Math.PI / 2).translate(0.3, 4.1, -0.86),
    bar(v3(-0.3, 2.9, -0.86), v3(-0.3, 3.9, -0.86), 0.06, 8),
    bar(v3(0.9, 2.9, -0.86), v3(0.9, 3.9, -0.86), 0.06, 8),
  ])
  const por: THREE.BufferGeometry[] = []
  const tips: THREE.BufferGeometry[] = []
  for (const z of [-0.62, 0, 0.62]) {
    for (let k = 0; k < 9; k++) por.push(new THREE.CylinderGeometry(0.2 - k * 0.006, 0.24 - k * 0.006, 0.12, 18).translate(1.05, 3.12 + k * 0.2, z))
    por.push(new THREE.CylinderGeometry(0.1, 0.12, 1.9, 12).translate(1.05, 3.9, z))
    tips.push(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 10).translate(1.05, 5.05, z))
    for (let k = 0; k < 3; k++) por.push(new THREE.CylinderGeometry(0.13, 0.17, 0.11, 16).translate(-1.15, 3.1 + k * 0.18, z))
    tips.push(new THREE.CylinderGeometry(0.05, 0.05, 0.26, 10).translate(-1.15, 3.66, z))
  }
  const out = { tank, porcelain: weld(por), tips: weld(tips) }
  Object.values(out).forEach((g) => g.scale(s, s, s))
  return out
}

/** A round-topped street tree. */
export function treeGeo(seed = 1) {
  const r = rng(seed)
  return weld([
    new THREE.CylinderGeometry(0.05, 0.08, 0.7, 6).translate(0, 0.35, 0),
    ...Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * TAU
      return new THREE.IcosahedronGeometry(0.34 + r() * 0.12, 1).translate(Math.cos(a) * 0.2, 0.92 + r() * 0.34, Math.sin(a) * 0.2)
    }),
  ])
}

export function carGeo() {
  return weld([block(1.0, 0.24, 0.46, 0.06, 0, 0.22, 0), block(0.52, 0.2, 0.4, 0.07, -0.04, 0.42, 0)])
}
