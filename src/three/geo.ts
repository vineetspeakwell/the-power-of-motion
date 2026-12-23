import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lerp, smooth, TAU } from '@/core/physics'

/** Every model on the site is generated here from numbers: no asset files. */

export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** Skin a stack of closed rings. All rings need the same number of points. */
export function loft(rings: THREE.Vector3[][], capStart = false, capEnd = false): THREE.BufferGeometry {
  const n = rings[0]!.length
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  rings.forEach((ring, j) => {
    for (let i = 0; i <= n; i++) {
      const p = ring[i % n]!
      pos.push(p.x, p.y, p.z)
      uv.push(i / n, j / (rings.length - 1))
    }
  })
  const w = n + 1
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const a = j * w + i
      idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1)
    }
  const cap = (ring: THREE.Vector3[], flip: boolean) => {
    const c = ring.reduce((s, p) => s.add(p), v3()).multiplyScalar(1 / n)
    const o = pos.length / 3
    pos.push(c.x, c.y, c.z)
    uv.push(0.5, 0.5)
    ring.forEach((p) => {
      pos.push(p.x, p.y, p.z)
      uv.push(0.5, 0.5)
    })
    for (let i = 0; i < n; i++) {
      const a = o + 1 + i
      const b = o + 1 + ((i + 1) % n)
      if (flip) idx.push(o, b, a)
      else idx.push(o, a, b)
    }
  }
  if (capStart) cap(rings[0]!, false)
  if (capEnd) cap(rings[rings.length - 1]!, true)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // Weld the shading across the seam of each ring.
  const nor = g.attributes.normal as THREE.BufferAttribute
  for (let j = 0; j < rings.length; j++) {
    const a = j * w
    const b = a + n
    const x = nor.getX(a) + nor.getX(b)
    const y = nor.getY(a) + nor.getY(b)
    const z = nor.getZ(a) + nor.getZ(b)
    const l = Math.hypot(x, y, z) || 1
    nor.setXYZ(a, x / l, y / l, z / l)
    nor.setXYZ(b, x / l, y / l, z / l)
  }
  return g
}

/** NACA four-digit section, unit chord. t runs 0..2pi from the trailing edge over the top. */
export function airfoil(theta: number, thick: number, camber = 0.035, pos = 0.4): [number, number] {
  const x = (1 + Math.cos(theta)) / 2
  const yt =
    5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)
  const yc =
    x < pos ? (camber / pos ** 2) * (2 * pos * x - x * x) : (camber / (1 - pos) ** 2) * (1 - 2 * pos + 2 * pos * x - x * x)
  return [x, yc + (theta <= Math.PI ? yt : -yt)]
}

/** Shape of the blade along its span: chord, twist and thickness at radius r (metres, 20 m rotor). */
export function bladeStation(r: number) {
  const s = (r - 1) / 19
  const root = 1 - smooth(1.1, 4.4, r) // 1 at the round root, 0 once it is a true airfoil
  const chord = r < 4.4 ? lerp(0.86, 1.9, smooth(1.2, 4.4, r)) : lerp(1.9, 0.52, ((r - 4.4) / 15.6) ** 0.85)
  const tip = smooth(19.3, 20, r)
  return {
    root,
    chord: chord * (1 - tip * 0.72),
    twist: 15.5 * Math.pow(1 - Math.min(1, (r - 1) / 19), 1.75) - 0.4,
    thick: lerp(lerp(0.36, 0.16, Math.min(1, s * 2.1)), 0.14, s),
    bend: 0.75 * s * s,
  }
}

/** A lofted blade pointing up +Y, leading edge toward +X, suction side facing downwind (-Z). */
export function bladeGeometry(stations = 40, around = 28): THREE.BufferGeometry {
  const rings: THREE.Vector3[][] = []
  for (let j = 0; j <= stations; j++) {
    const f = j / stations
    const r = 1 + 19 * (f < 0.3 ? f * 0.9 : 0.27 + (f - 0.3) * (0.73 / 0.7))
    const s = bladeStation(r)
    const tw = (s.twist * Math.PI) / 180
    const ring: THREE.Vector3[] = []
    for (let i = 0; i < around; i++) {
      const th = (i / around) * TAU
      const [ax, ay] = airfoil(th, s.thick)
      const cx = 0.5 + 0.5 * Math.cos(th)
      const cy = 0.5 * Math.sin(th)
      const axis = lerp(0.3, 0.5, s.root)
      const x = (axis - lerp(ax, cx, s.root)) * s.chord
      const z = -lerp(ay, cy, s.root) * s.chord
      ring.push(v3(x * Math.cos(tw) - z * Math.sin(tw), r, x * Math.sin(tw) + z * Math.cos(tw) + s.bend))
    }
    rings.push(ring)
  }
  return loft(rings, true, true)
}

/** Superellipse outline, used for the nacelle and other machined housings. */
export function superEllipse(hw: number, hh: number, z: number, y = 0, e = 4, n = 48): THREE.Vector3[] {
  const out: THREE.Vector3[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU
    const c = Math.cos(a)
    const s = Math.sin(a)
    const k = (Math.abs(c) ** e + Math.abs(s) ** e) ** (-1 / e)
    out.push(v3(c * k * hw, s * k * hh + y, z))
  }
  return out
}

/** Revolve [radius, z] pairs around the Z axis. */
export function turned(profile: [number, number][], seg = 48): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(Math.max(r, 0.0001), z)),
    seg,
  )
  g.rotateX(Math.PI / 2)
  return g
}

/** Cylinder along Z with small chamfers so edges catch the light. */
export function rod(r: number, z0: number, z1: number, seg = 40, chamfer = 0.02, r2 = r): THREE.BufferGeometry {
  const c = Math.min(chamfer, Math.abs(z1 - z0) * 0.3)
  const [a, b, ra, rb] = z0 < z1 ? [z0, z1, r, r2] : [z1, z0, r2, r]
  return turned(
    [
      [0, a],
      [ra - c, a],
      [ra, a + c],
      [rb, b - c],
      [rb - c, b],
      [0, b],
    ],
    seg,
  )
}

/** Hollow ring along Z. */
export function sleeve(ri: number, ro: number, z0: number, z1: number, seg = 48, c = 0.02): THREE.BufferGeometry {
  return turned(
    [
      [ri, z0],
      [ro - c, z0],
      [ro, z0 + c],
      [ro, z1 - c],
      [ro - c, z1],
      [ri, z1],
      [ri, z0],
    ],
    seg,
  )
}

export function block(w: number, h: number, d: number, r = 0.05, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01))
  g.translate(x, y, z)
  return g
}

/** Straight bar between two points. */
export function bar(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6): THREE.BufferGeometry {
  const d = b.clone().sub(a)
  const g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.clone().normalize()))
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return g
}

export function tube(points: THREE.Vector3[], r: number, seg = 48, radial = 8, closed = false): THREE.TubeGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed, 'centripetal'), seg, r, radial, closed)
}

/** Spur gear along Z. Teeth are cut to a pitch circle so meshing pairs line up. */
export function gear(teeth: number, pitchR: number, width: number, bore = 0.12, holes = true): THREE.BufferGeometry {
  const m = (2 * pitchR) / teeth
  const ro = pitchR + m * 0.95
  const rr = pitchR - m * 1.15
  const p = TAU / teeth
  const s = new THREE.Shape()
  const at = (r: number, a: number) => [Math.cos(a) * r, Math.sin(a) * r] as const
  for (let i = 0; i < teeth; i++) {
    const a = i * p
    const pts: [number, number][] = [
      [rr, a - p * 0.34],
      [pitchR, a - p * 0.245],
      [ro, a - p * 0.13],
      [ro, a + p * 0.13],
      [pitchR, a + p * 0.245],
      [rr, a + p * 0.34],
    ]
    pts.forEach(([r, t], k) => {
      const [x, y] = at(r, t)
      if (i === 0 && k === 0) s.moveTo(x, y)
      else s.lineTo(x, y)
    })
  }
  s.closePath()
  const hole = (x: number, y: number, r: number) => {
    const h = new THREE.Path()
    h.absarc(x, y, r, 0, TAU, true)
    s.holes.push(h)
  }
  hole(0, 0, bore)
  if (holes && pitchR > 0.75) {
    const k = 6
    const rm = (rr * 0.92 + bore * 2.4) / 2
    const hr = Math.min((rr * 0.86 - bore * 2.4) / 2, (rm * Math.PI) / k - 0.08)
    if (hr > 0.06) for (let i = 0; i < k; i++) hole(Math.cos((i / k) * TAU) * rm, Math.sin((i / k) * TAU) * rm, hr)
  }
  const g = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: true,
    bevelSize: m * 0.06,
    bevelThickness: m * 0.08,
    bevelSegments: 1,
    curveSegments: 10,
  })
  g.translate(0, 0, -width / 2)
  return g
}

/** Internal ring gear along Z. */
export function ringGear(teeth: number, pitchR: number, outer: number, width: number): THREE.BufferGeometry {
  const m = (2 * pitchR) / teeth
  const s = new THREE.Shape()
  s.absarc(0, 0, outer, 0, TAU, false)
  const h = new THREE.Path()
  const p = TAU / teeth
  for (let i = 0; i < teeth; i++) {
    const a = -i * p
    const pts: [number, number][] = [
      [pitchR + m, a + p * 0.36],
      [pitchR - m * 0.85, a + p * 0.14],
      [pitchR - m * 0.85, a - p * 0.14],
      [pitchR + m, a - p * 0.36],
    ]
    pts.forEach(([r, t], k) => {
      const x = Math.cos(t) * r
      const y = Math.sin(t) * r
      if (i === 0 && k === 0) h.moveTo(x, y)
      else h.lineTo(x, y)
    })
  }
  h.closePath()
  s.holes.push(h)
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false, curveSegments: 40 })
  g.translate(0, 0, -width / 2)
  return g
}

/** Ring sector (angles in radians, in the XY plane) with depth along Z. */
export function sector(ri: number, ro: number, a0: number, a1: number, z0: number, z1: number, seg = 24) {
  const s = new THREE.Shape()
  s.absarc(0, 0, ro, a0, a1, false)
  s.absarc(0, 0, ri, a1, a0, true)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false, curveSegments: seg })
  g.translate(0, 0, z0)
  return g
}

/** Merge many small parts into one draw call. */
export function weld(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k)
    if (!n.attributes.uv)
      n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position!.count * 2), 2))
    if (!n.attributes.normal) n.computeVertexNormals()
    return n
  })
  const out = mergeGeometries(clean, false)
  if (!out) throw new Error('Could not merge geometry')
  return out
}

/** A ring of bolt heads around Z. */
export function bolts(count: number, radius: number, z: number, size = 0.045, offset = 0): THREE.BufferGeometry {
  return weld(
    Array.from({ length: count }, (_, i) => {
      const a = (i / count) * TAU + offset
      const g = new THREE.CylinderGeometry(size, size, size * 1.3, 6)
      g.rotateX(Math.PI / 2)
      g.translate(Math.cos(a) * radius, Math.sin(a) * radius, z)
      return g
    }),
  )
}

/** Deterministic random numbers, so the landscape is the same on every visit. */
export function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const hash2 = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
export function noise2(x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  return lerp(
    lerp(hash2(ix, iy), hash2(ix + 1, iy), ux),
    lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), ux),
    uy,
  )
}
export function fbm2(x: number, y: number, oct = 4): number {
  let a = 0.5
  let s = 0
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x, y)
    const nx = x * 1.6 + y * 1.2 + 13.7
    y = y * 1.6 - x * 1.2 + 7.1
    x = nx
    a *= 0.5
  }
  return s
}
