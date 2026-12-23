import * as THREE from 'three'
import { clamp, ease, lerp, smooth, TAU } from '@/core/physics'
import { plant, stepPlants } from '@/core/plants'
import { pointer } from '@/core/pointer'
import { ui } from '@/core/store'
import { stepTypes } from '@/core/scroll'
import { views } from '@/core/views'
import { Flow } from './flow'
import { bar, bladeGeometry, block, bolts, fbm2, rng, rod, sector, sleeve, tube, turned, v3, weld } from './geo'
import { disposeTree, glowSprite, mats } from './materials'
import { fitFov, pose, put, Rig } from './rig'
import { makeStudio } from './studio'
import { WindField } from './world/effects'
import type { Frame, StageFactory } from './stage-types'

/** Angles kept when a horizontal casing is cut open toward the viewer */
const OPEN0 = 3.5
const OPEN1 = Math.PI * 2 + 1.2
/** Distance between exhibits */
const GAP = 34
/** Turn geometry made along Z so it lies along X */
const alongX = (g: THREE.BufferGeometry) => g.rotateY(Math.PI / 2)

/** Part of a turned shell, for cutaway casings. */
function shellPart(profile: [number, number][], a0: number, a1: number, seg = 48) {
  // LatheGeometry measures its angle from +Z toward +X; this maps it onto angles in the XY plane.
  const g = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), seg, a0 + Math.PI / 2, a1 - a0)
  g.rotateX(Math.PI / 2)
  return g
}

/** A wheel of blades, as used in steam and gas turbines. */
function bladedWheel(hub: number, tip: number, n: number, w: number, twist: number, x: number) {
  const parts: THREE.BufferGeometry[] = [rod(hub, -w / 2, w / 2, 40, 0.015)]
  for (let i = 0; i < n; i++) parts.push(block(0.022, tip - hub + 0.02, w * 1.05, 0.004).rotateY(twist).translate(0, (hub + tip) / 2, 0).rotateZ((i / n) * TAU))
  return alongX(weld(parts)).translate(x, 0, 0)
}

const create: StageFactory = async (gl, tier, step) => {
  const M = mats()
  const low = tier === 'low'
  const st = makeStudio(gl, tier, { floor: -2.3, size: 11, glow: '#0a3c6c', far: 260 })
  const { scene } = st
  const N = (n: number) => Math.round(n * (low ? 0.4 : tier === 'medium' ? 0.75 : 1))

  const exhibits = [0, 1, 2, 3].map((i) => {
    const g = new THREE.Group()
    g.position.x = i * GAP
    scene.add(g)
    return g
  })
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D) => {
    const o = new THREE.Mesh(g, m)
    o.castShadow = o.receiveShadow = true
    parent.add(o)
    return o
  }
  const edgeM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#00E5FF').multiplyScalar(1.5) })
  const plinth = (p: THREE.Group, w: number, d: number) => {
    mesh(block(w, 0.7, d, 0.18, 0, -1.95, 0), M.dark, p)
    const e = mesh(block(w - 0.5, 0.025, d - 0.5, 0.01, 0, -2.285, 0), edgeM, p)
    e.castShadow = false
  }
  /** Small cutaway generator lying along X, used by three of the exhibits. */
  const generator = (p: THREE.Object3D, x: number, y: number, r: number, len: number) => {
    const g = new THREE.Group()
    g.position.set(x, y, 0)
    p.add(g)
    const a0 = OPEN0
    const a1 = OPEN1
    mesh(alongX(weld([sector(r * 0.72, r * 0.95, a0, a1, -len / 2 + 0.12, len / 2 - 0.12, 40)])).scale(1, 1, 1), M.lam, g)
    mesh(alongX(weld([sector(r * 0.98, r * 1.06, a0, a1, -len / 2, len / 2, 40), ...Array.from({ length: 16 }, (_, i) => {
      const a = a0 + 0.1 + ((a1 - a0 - 0.2) * i) / 15
      return block(0.03, r * 0.1, len * 0.9, 0.008).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1, 0)
    })])), M.castLight, g)
    const cu = M.copper.clone()
    const wind: THREE.BufferGeometry[] = []
    for (let i = 0; i < 18; i++) {
      const a = a0 + 0.1 + ((a1 - a0 - 0.5) * i) / 17
      const P = (an: number, rr: number, z: number) => v3(Math.cos(an) * rr, Math.sin(an) * rr, z)
      for (const q of [1, -1]) {
        const z = (len / 2 - 0.12) * q
        wind.push(tube([P(a, r * 0.78, z), P(a + 0.05, r * 0.82, z + 0.1 * q), P(a + 0.17, r * 0.87, z + 0.16 * q), P(a + 0.29, r * 0.9, z + 0.1 * q), P(a + 0.34, r * 0.9, z)], r * 0.032, 12, 5))
      }
    }
    mesh(alongX(weld(wind)), cu, g)
    const rot = new THREE.Group()
    g.add(rot)
    mesh(alongX(rod(r * 0.44, -len / 2 + 0.16, len / 2 - 0.16, 36, 0.02)), M.dark, rot)
    for (let i = 0; i < 4; i++) {
      const c = (i * TAU) / 4
      mesh(alongX(sector(r * 0.44, r * 0.66, c - 0.6, c + 0.6, -len / 2 + 0.18, len / 2 - 0.18, 12)), i % 2 ? M.magS : M.magN, rot)
    }
    mesh(weld([block(len * 0.8, 0.2, r * 0.6, 0.04, 0, -r * 1.12, r * 0.55), block(len * 0.8, 0.2, r * 0.6, 0.04, 0, -r * 1.12, -r * 0.55)]), M.cast, g)
    return { group: g, rot, cu }
  }
  const lampOf = (p: THREE.Object3D, x: number, y: number, z: number) => {
    const m = new THREE.MeshBasicMaterial({ color: '#2a2410' })
    mesh(new THREE.SphereGeometry(0.16, 20, 14).translate(x, y, z), m, p).castShadow = false
    const h = glowSprite('#ffd873', 1, 0)
    h.position.set(x, y, z)
    p.add(h)
    return (k: number) => {
      m.color.setRGB(0.1 + 5 * k, 0.09 + 3.8 * k, 0.05 + 1.2 * k)
      ;(h.material as THREE.SpriteMaterial).opacity = k * 0.8
      h.scale.setScalar(0.6 + k * 2.6)
    }
  }

  /* ================= Wind ================= */
  await step('Setting up the wind exhibit')
  const W = exhibits[0]!
  plinth(W, 14, 9)
  /** Low hills that rise toward the back and fade out at the rim */
  const hill = (x: number, z: number) => {
    const e = Math.hypot(x / 1.5, z) / 4.25
    const back = smooth(0.6, -3.6, z) * smooth(0.6, 3.2, Math.abs(x + 0.4) + 0.9)
    return (0.1 + fbm2(x * 0.5 + 9, z * 0.5, 4) * 0.85 + back * fbm2(x * 0.8, z * 0.8 + 3, 4) * 2.9) * (1 - smooth(0.7, 1, e) ** 2) * (0.25 + 0.75 * smooth(0.08, 0.36, e))
  }
  {
    const seg = new THREE.RingGeometry(0.01, 4.25, 96, 34)
    seg.rotateX(-Math.PI / 2)
    seg.scale(1.5, 1, 1)
    const p = seg.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(p.count * 3)
    const lo = new THREE.Color('#1c4f49')
    const hi = new THREE.Color('#6fae6a')
    const rock = new THREE.Color('#8ea2b4')
    const c = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      const y = hill(x, z)
      p.setY(i, y)
      const n = fbm2(x * 1.7 + 4, z * 1.7, 3)
      c.copy(lo).lerp(hi, THREE.MathUtils.clamp(y * 0.75 + n * 0.9 - 0.25, 0, 1))
      if (y > 1.25) c.lerp(rock, smooth(1.25, 1.7, y))
      col.set([c.r, c.g, c.b], i * 3)
    }
    seg.setAttribute('color', new THREE.BufferAttribute(col, 3))
    seg.computeVertexNormals()
    const land = mesh(seg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), W)
    land.position.y = -1.6
    const r = rng(8)
    const tr: THREE.BufferGeometry[] = []
    for (let i = 0; i < 26; i++) {
      const a = r() * TAU
      const d = 1.6 + r() * 2.2
      const x = Math.cos(a) * d * 1.45
      const z = Math.sin(a) * d
      const s = 0.35 + r() * 0.4
      const y = -1.62 + hill(x, z)
      if (y > -0.5) continue
      for (let k = 0; k < 3; k++) tr.push(new THREE.ConeGeometry(s * (0.36 - k * 0.09), s * 0.62, 7).translate(x, y + s * (0.3 + k * 0.3), z))
    }
    mesh(weld(tr), new THREE.MeshStandardMaterial({ color: '#1d5347', roughness: 0.95 }), W)
  }
  mesh(weld([new THREE.CylinderGeometry(0.13, 0.24, 5.1, 28).translate(0, 0.95, 0), new THREE.CylinderGeometry(0.36, 0.44, 0.3, 28).translate(0, -1.42, 0)]), M.paint, W)
  const wHead = new THREE.Group()
  wHead.position.set(0, 3.62, 0)
  wHead.rotation.y = -0.42
  W.add(wHead)
  mesh(weld([block(0.46, 0.48, 1.2, 0.14, 0, 0.02, -0.18)]), M.paint, wHead)
  mesh(turned([[0.2, 0.4], [0.21, 0.6], [0.16, 0.74], [0.0, 0.8]], 32), M.paint, wHead)
  const wRotor = new THREE.Group()
  wRotor.position.z = 0.56
  wHead.add(wRotor)
  const wb = bladeGeometry(26, 18)
  const wBlades: THREE.Object3D[] = []
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group()
    arm.rotation.z = (-i * TAU) / 3
    wRotor.add(arm)
    const p = new THREE.Group()
    arm.add(p)
    const b = mesh(wb, M.paint, p)
    b.scale.set(0.2, 0.142, 0.2)
    wBlades.push(p)
  }
  const clouds: THREE.Group[] = []
  {
    const r = rng(31)
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Group()
      for (let k = 0; k < 13; k++) {
        const u = (k / 12 - 0.5) * 2
        const s = glowSprite(k % 3 ? '#e6f1fb' : '#9fc3e2', 1.5 * (1 - 0.5 * u * u) * (0.8 + r() * 0.5), 0.34)
        ;(s.material as THREE.SpriteMaterial).blending = THREE.NormalBlending
        s.position.set(u * 1.35, (1 - u * u) * 0.24 * r() - (k % 3 ? 0 : 0.16), r() * 0.5)
        c.add(s)
      }
      c.position.set(-6 + i * 3.6, 4.9 + r() * 1.2, -2.6 + r() * 1.2)
      W.add(c)
      clouds.push(c)
    }
  }
  const dir = v3(0.41, 0, -0.91)
  const wind = new WindField(low ? 110 : 260)
  wind.scale = 0.34
  wind.center.set(0, 2.2, 0)
  wind.half.set(7.4, 3.2, 4.8)
  scene.add(wind.mesh)
  const ray = new THREE.Raycaster()
  const push = v3()
  const right = v3()
  const up = v3()
  const fwd = v3()
  const wLamp = lampOf(W, 4.6, -1.2, 2.6)

  /* ================= Water ================= */
  await step('Filling the reservoir')
  const Y = exhibits[1]!
  plinth(Y, 17, 9)
  const base = -1.6
  const damS = new THREE.Shape()
  ;([[-1.2, base], [2.3, base], [0.4, 2.7], [0.15, 4.3], [-1.2, 4.3]] as const).forEach(([x, y], i) => (i ? damS.lineTo(x, y) : damS.moveTo(x, y)))
  damS.closePath()
  const intake = new THREE.Path()
  damS.holes.push(intake.absellipse(5e3, 0, 0.01, 0.01, 0, TAU))
  damS.holes.length = 0
  const dam = mesh(new THREE.ExtrudeGeometry(damS, { depth: 4.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }).translate(0, 0, -3.3), M.concrete, Y)
  dam.receiveShadow = true
  mesh(weld([block(1.7, 0.14, 4.4, 0.03, -0.5, 4.4, -1.25), ...Array.from({ length: 9 }, (_, i) => block(0.06, 0.3, 0.06, 0.01, 0.2, 4.6, -3.2 + i * 0.5)), block(0.05, 0.05, 4.1, 0.01, 0.2, 4.75, -1.2)]), M.dark, Y)
  const waterM = new THREE.MeshPhysicalMaterial({ color: '#0f7fc4', transparent: true, opacity: 0.52, roughness: 0.08, metalness: 0, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })
  const water = mesh(new THREE.BoxGeometry(6.6, 1, 4.1).translate(0, 0.5, 0), waterM, Y)
  water.position.set(-4.5, base, -1.25)
  water.castShadow = false
  const surf = new THREE.PlaneGeometry(6.6, 4.1, 40, 24)
  surf.rotateX(-Math.PI / 2)
  const surface = mesh(surf, new THREE.MeshPhysicalMaterial({ color: '#4cc3f5', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.75, clearcoat: 1, side: THREE.DoubleSide }), Y)
  surface.castShadow = false
  mesh(weld([block(0.12, 0.35, 4.3, 0.02, -7.85, base + 0.1, -1.25), block(6.7, 0.35, 0.12, 0.02, -4.5, base + 0.1, -3.36)]), M.dark, Y)
  // Penstock in front of the cut face
  const pen = [v3(-1.45, 0.75, 1.25), v3(-0.4, 0.55, 1.25), v3(1.0, -0.15, 1.25), v3(2.2, -0.72, 1.25), v3(3.0, -0.85, 1.35)]
  mesh(tube(pen, 0.42, 60, 28), M.glass, Y).castShadow = false
  mesh(weld([0.02, 0.33, 0.66, 0.97].map((t) => {
    const c = new THREE.CatmullRomCurve3(pen, false, 'centripetal')
    const g = new THREE.TorusGeometry(0.45, 0.05, 8, 36)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), c.getTangentAt(t)))
    const p = c.getPointAt(t)
    return g.translate(p.x, p.y, p.z)
  })), M.steel, Y)
  // Gate slides in front of the intake
  mesh(weld([block(0.12, 3.6, 0.12, 0.02, -1.5, 1.9, 0.74), block(0.12, 3.6, 0.12, 0.02, -1.5, 1.9, 1.76), block(0.3, 0.3, 1.3, 0.04, -1.5, 3.75, 1.25)]), M.dark, Y)
  const gate = mesh(weld([block(0.09, 1.05, 0.92, 0.02), block(0.05, 2.6, 0.05, 0.01, 0, 1.8, 0)]), M.yellow, Y)
  gate.position.set(-1.5, 0.75, 1.25)
  // Runner, spiral case, vertical generator
  const hx = 4.15
  const hz = 1.35
  const spiral = Array.from({ length: 36 }, (_, i) => {
    const t = i / 35
    const a = Math.PI + t * TAU * 0.96
    const R = lerp(1.02, 0.72, t)
    return v3(hx + Math.cos(a) * R, -0.85, hz + Math.sin(a) * R)
  })
  const spiralG = (() => {
    // A tube that narrows as it wraps round, so water is fed evenly
    const c = new THREE.CatmullRomCurve3(spiral)
    const g = new THREE.TubeGeometry(c, 90, 0.4, 18)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i <= 90; i++) {
      const o = c.getPointAt(i / 90)
      const k = lerp(1, 0.4, i / 90)
      for (let j = 0; j <= 18; j++) {
        const q = i * 19 + j
        p.setXYZ(q, o.x + (p.getX(q) - o.x) * k, o.y + (p.getY(q) - o.y) * k, o.z + (p.getZ(q) - o.z) * k)
      }
    }
    g.computeVertexNormals()
    return g
  })()
  mesh(spiralG, M.glass, Y).castShadow = false
  const hRot = new THREE.Group()
  hRot.position.set(hx, 0, hz)
  Y.add(hRot)
  const runner: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.5, 0.36, 0.1, 36).translate(0, -0.6, 0), new THREE.CylinderGeometry(0.2, 0.08, 0.5, 24).translate(0, -0.85, 0)]
  for (let i = 0; i < 12; i++) runner.push(block(0.028, 0.48, 0.34, 0.01).rotateY(0.75).translate(0.36, -0.86, 0).rotateY((i / 12) * TAU))
  mesh(weld(runner), M.brass, hRot)
  mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.0, 24).translate(0, 0.7, 0), M.polished, hRot)
  mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.62, 48).translate(0, 1.55, 0), M.dark, hRot)
  for (let i = 0; i < 10; i++) mesh(sector(0.62, 0.78, (i / 10) * TAU - 0.24, (i / 10) * TAU + 0.24, -0.29, 0.29, 6).rotateX(-Math.PI / 2).translate(0, 1.55, 0), i % 2 ? M.magS : M.magN, hRot)
  const hCu = M.copper.clone()
  const hs0 = 0.55
  const hs1 = TAU - 0.95
  // Opening faces the viewer
  const spinTo = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2).rotateY(-0.35)
  mesh(spinTo(weld([sector(0.86, 1.16, hs0, hs1, -0.36, 0.36, 48), sector(1.18, 1.26, hs0, hs1, -0.5, 0.5, 48)])).translate(hx, 1.55, hz), M.lam, Y)
  mesh(spinTo(weld(Array.from({ length: 22 }, (_, i) => {
    const a = hs0 + 0.08 + ((hs1 - hs0 - 0.4) * i) / 21
    return tube([v3(Math.cos(a) * 0.92, Math.sin(a) * 0.92, 0.36), v3(Math.cos(a + 0.1) * 1.0, Math.sin(a + 0.1) * 1.0, 0.52), v3(Math.cos(a + 0.25) * 1.08, Math.sin(a + 0.25) * 1.08, 0.36)], 0.032, 10, 5)
  }))).translate(hx, 1.55, hz), hCu, Y)
  mesh(weld([block(3.3, 0.16, 2.9, 0.04, hx + 0.05, 0.86, hz - 0.35), block(0.16, 2.4, 2.9, 0.04, hx + 1.65, -0.35, hz - 0.35), block(3.3, 2.2, 0.14, 0.04, hx + 0.05, 1.9, -0.6)]), new THREE.MeshStandardMaterial({ color: '#2c4058', roughness: 0.8 }), Y)
  mesh(new THREE.CylinderGeometry(0.42, 0.62, 0.55, 40, 1, true).translate(hx, -1.32, hz), M.glass, Y).castShadow = false
  const tail = mesh(block(3.0, 0.34, 3.2, 0.02, 7.0, base + 0.19, 0.6), waterM, Y)
  tail.castShadow = false
  const hydroF = new Flow(
    [v3(-6.2, 1.3, 0.2), v3(-3.4, 1.1, 0.8), ...pen, ...spiral.filter((_, i) => i % 3 === 1).slice(0, 9), v3(hx + 0.2, -1.0, hz), v3(hx + 0.15, -1.45, hz), v3(hx + 1.6, -1.5, hz - 0.2), v3(8.2, -1.42, 0.6)],
    N(420),
    [
      { at: 0, color: '#6fd0ff', spread: 0.8, size: 60, alpha: 0.12 },
      { at: 0.24, color: '#8fdcff', spread: 0.36, size: 70, alpha: 0.7 },
      { at: 0.5, color: '#c8f1ff', spread: 0.33, size: 80, alpha: 0.95 },
      { at: 0.78, color: '#e8faff', spread: 0.2, size: 76, alpha: 0.95 },
      { at: 1, color: '#6fd0ff', spread: 0.6, size: 64, alpha: 0.2 },
    ],
    true,
    11,
  )
  Y.add(hydroF.points)
  const hLamp = lampOf(Y, hx + 0.1, 2.75, 0.2)

  /* ================= Steam ================= */
  await step('Raising steam')
  const S = exhibits[2]!
  plinth(S, 18, 9)
  const bx = -6.3
  mesh(weld([block(2.7, 1.5, 2.7, 0.08, bx, base + 0.76, -0.2)]), new THREE.MeshStandardMaterial({ color: '#3a3f4b', roughness: 0.85 }), S)
  const mouth = mesh(block(1.7, 0.85, 0.06, 0.05, bx, base + 0.66, 1.16), new THREE.MeshBasicMaterial({ color: '#0a0503' }), S)
  mouth.castShadow = false
  const flames = Array.from({ length: 7 }, (_, i) => {
    const s = glowSprite(i % 2 ? '#ffb02e' : '#ff7a1f', 0.8, 0)
    s.position.set(bx - 0.66 + i * 0.22, base + 0.5, 1.24)
    S.add(s)
    return s
  })
  const fireGlow = new THREE.PointLight('#ff9a3c', 0, 9, 2)
  fireGlow.position.set(bx, base + 0.7, 2.4)
  S.add(fireGlow)
  // Boiler drum, with a window cut in the shell
  mesh(shellPart([[1.12, -0.95], [1.18, -0.85], [1.18, 0.95], [0.95, 1.3], [0.4, 1.5], [0.24, 1.52]], -Math.PI / 2 + 0.95, -Math.PI / 2 - 0.75 + TAU, 64).rotateX(-Math.PI / 2).translate(bx, 0.95, -0.2), Object.assign(M.castLight.clone(), { side: THREE.DoubleSide }), S)
  const boil = mesh(new THREE.CylinderGeometry(1.08, 1.08, 1, 40).translate(0, 0.5, 0), new THREE.MeshPhysicalMaterial({ color: '#2a9bdc', transparent: true, opacity: 0.55, roughness: 0.1, depthWrite: false }), S)
  boil.position.set(bx, 0.02, -0.2)
  boil.castShadow = false
  const bubbles = new Flow([v3(bx, 0.05, 0), v3(bx + 0.1, 0.6, 0.1), v3(bx - 0.1, 1.2, 0), v3(bx, 2.1, -0.1)], N(90), [{ at: 0, color: '#cfeeff', spread: 0.95, size: 36, alpha: 0.7 }, { at: 0.55, color: '#ffffff', spread: 0.95, size: 60, alpha: 0.7 }, { at: 1, color: '#ffffff', spread: 0.6, size: 120, alpha: 0.12 }], true, 21)
  S.add(bubbles.points)
  // Turbine along X with growing stages
  const ty = 1.05
  const sx0 = -1.7
  const sRot = new THREE.Group()
  sRot.position.y = ty
  S.add(sRot)
  mesh(alongX(rod(0.14, -2.6, 6.6, 28, 0.02)), M.polished, sRot)
  const stages = 7
  for (let i = 0; i < stages; i++) {
    const f = i / (stages - 1)
    mesh(bladedWheel(0.42 + f * 0.12, 0.66 + f * 0.86, 30 + i * 4, 0.15 + f * 0.05, 0.6, sx0 + 0.15 + i * 0.46), i % 2 ? M.steel : M.polished, sRot)
  }
  const cone: [number, number][] = [[0.74, sx0 - 0.28], [0.8, sx0 - 0.1], [1.66, sx0 + 3.1], [1.68, sx0 + 3.4]]
  mesh(alongX(shellPart(cone, OPEN0, OPEN1, 64)).translate(0, ty, 0), Object.assign(M.castLight.clone(), { side: THREE.DoubleSide }), S)
  mesh(alongX(weld([sector(0.7, 0.98, OPEN0, OPEN1, sx0 - 0.36, sx0 - 0.26, 40), sector(1.62, 1.86, OPEN0, OPEN1, sx0 + 3.36, sx0 + 3.46, 40)])).translate(0, ty, 0), M.dark, S)
  const pipe = [v3(bx, 2.35, -0.2), v3(bx, 3.35, -0.2), v3(bx + 1.0, 3.75, -0.2), v3(-3.2, 3.75, -0.1), v3(-2.3, 3.3, 0), v3(-2.05, 2.2, 0), v3(-1.95, 1.45, 0)]
  mesh(tube(pipe, 0.24, 90, 20), M.glass, S).castShadow = false
  const valve = mesh(weld([new THREE.TorusGeometry(0.34, 0.045, 8, 32).rotateX(Math.PI / 2).translate(0, 0.62, 0), bar(v3(0, 0, 0), v3(0, 0.62, 0), 0.04, 8), bar(v3(-0.34, 0.62, 0), v3(0.34, 0.62, 0), 0.03, 6), new THREE.CylinderGeometry(0.3, 0.3, 0.36, 24)]), M.yellow, S)
  valve.position.set(-4.1, 3.78, -0.12)
  // Condenser under the exhaust, with cold tubes
  mesh(weld([block(2.7, 0.08, 2.0, 0.02, 1.1, base + 0.1, 0), block(0.08, 1.15, 2.0, 0.02, -0.2, base + 0.64, 0), block(0.08, 1.15, 2.0, 0.02, 2.42, base + 0.64, 0), block(2.7, 1.15, 0.08, 0.02, 1.1, base + 0.64, -1.0)]), M.castLight, S)
  mesh(weld(Array.from({ length: 15 }, (_, i) => alongX(rod(0.055, -1.35, 1.45, 10, 0.01)).translate(1.1, base + 0.36 + Math.floor(i / 5) * 0.24, -0.6 + (i % 5) * 0.3))), new THREE.MeshStandardMaterial({ color: '#2aa8e8', metalness: 0.7, roughness: 0.25 }), S)
  const back = [v3(0.2, base + 0.14, 1.05), v3(-1.0, base + 0.16, 1.7), v3(-2.6, base + 0.16, 1.9), v3(-4.2, base + 0.2, 1.75), v3(-4.7, base + 0.8, 1.0), v3(-5.1, 0.25, 0.3)]
  mesh(tube(back, 0.13, 60, 14), M.glass, S).castShadow = false
  mesh(weld([alongX(rod(0.34, -0.3, 0.3, 28, 0.03)).translate(-2.6, base + 0.36, 1.9), block(0.9, 0.12, 0.7, 0.03, -2.6, base + 0.06, 1.9)]), M.yellow, S)
  const steamF = new Flow(
    [...pipe, v3(-1.8, ty + 0.2, 0.15), v3(-0.6, ty + 0.3, 0.25), v3(0.8, ty + 0.3, 0.35), v3(1.5, ty - 0.3, 0.4), v3(1.3, -0.5, 0.3), v3(1.1, base + 0.8, 0.2)],
    N(380),
    [
      { at: 0, color: '#ffffff', spread: 0.2, size: 90, alpha: 0.75 },
      { at: 0.55, color: '#ffffff', spread: 0.2, size: 90, alpha: 0.85 },
      { at: 0.66, color: '#fff1d6', spread: 0.62, size: 90, alpha: 0.7 },
      { at: 0.86, color: '#d8ecff', spread: 1.25, size: 130, alpha: 0.4 },
      { at: 1, color: '#8fd2ff', spread: 0.9, size: 90, alpha: 0.35 },
    ],
    true,
    23,
  )
  const waterF = new Flow(back, N(90), [{ at: 0, color: '#5fc6ff', spread: 0.08, size: 60, alpha: 0.95 }, { at: 1, color: '#5fc6ff', spread: 0.08, size: 60, alpha: 0.95 }], true, 5)
  S.add(steamF.points, waterF.points)
  const sGen = generator(S, 5.35, ty, 1.05, 2.4)
  mesh(weld([block(9.6, 0.2, 2.6, 0.05, 2.4, -0.42, -0.0).translate(0, 0, 0)]), new THREE.MeshStandardMaterial({ color: '#223349', roughness: 0.8, transparent: true, opacity: 0.0 }), S).visible = false
  mesh(weld([block(0.3, 1.5, 0.5, 0.04, 3.05, -0.55, 0), block(0.5, 0.3, 0.7, 0.05, 3.05, 0.78, 0), block(0.3, 1.5, 0.5, 0.04, -2.45, -0.55, 0), block(0.5, 0.3, 0.7, 0.05, -2.45, 0.78, 0), block(2.2, 1.35, 1.8, 0.05, 5.35, -0.82, 0)]), M.cast, S)
  const sLamp = lampOf(S, 7.6, 0.4, 0.8)

  /* ================= Gas ================= */
  await step('Lighting the gas turbine')
  const G = exhibits[3]!
  plinth(G, 18, 9)
  const gy = 0.95
  const gRot = new THREE.Group()
  gRot.position.y = gy
  G.add(gRot)
  mesh(alongX(rod(0.2, -5.9, 7.2, 32, 0.02)), M.polished, gRot)
  mesh(alongX(turned([[0.0, -6.35], [0.24, -6.15], [0.44, -5.75], [0.52, -5.35]], 32)), M.paint, gRot)
  const cs = 9
  for (let i = 0; i < cs; i++) {
    const f = i / (cs - 1)
    mesh(bladedWheel(0.56 + f * 0.5, 1.72 - f * 0.34, 30 + i * 3, 0.15, 0.7, -5.1 + i * 0.41), i % 2 ? M.steel : M.polished, gRot)
  }
  for (let i = 0; i < 4; i++) {
    const f = i / 3
    mesh(bladedWheel(0.98 - f * 0.1, 1.4 + f * 0.42, 36 - i * 2, 0.24, -0.62, 1.25 + i * 0.52), i < 2 ? M.copper : M.steel, gRot)
  }
  mesh(alongX(turned([[1.02, -1.55], [0.72, -1.2], [0.7, 0.8], [0.96, 1.05]], 40)), Object.assign(M.dark.clone(), { side: THREE.DoubleSide }), gRot)
  const cutA = OPEN0
  const cutB = OPEN1
  const ds = (m: THREE.MeshStandardMaterial) => Object.assign(m.clone(), { side: THREE.DoubleSide })
  mesh(alongX(shellPart([[2.5, -6.5], [2.2, -6.2], [1.86, -5.6], [1.8, -5.2], [1.46, -1.6], [1.62, -1.35]], cutA, cutB, 72)).translate(0, gy, 0), ds(M.castLight), G)
  mesh(alongX(shellPart([[2.28, -1.35], [2.36, -1.2], [2.36, 0.65], [2.2, 0.95], [1.5, 1.0], [1.95, 2.95], [2.0, 3.1]], cutA, cutB, 72)).translate(0, gy, 0), ds(M.castLight), G)
  mesh(alongX(weld([sector(1.44, 1.7, cutA, cutB, -1.62, -1.52, 48), sector(1.6, 2.36, cutA, cutB, -1.4, -1.3, 48), sector(1.46, 1.75, cutA, cutB, 0.98, 1.06, 48), sector(1.94, 2.2, cutA, cutB, 3.04, 3.14, 48)])).translate(0, gy, 0), M.dark, G)
  // Combustion cans round the shaft; the ones by the opening are see-through
  const cans: { m: THREE.Mesh; f: THREE.Sprite[]; core?: THREE.Mesh }[] = []
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2
    const c = v3(0, Math.sin(a) * 1.62, Math.cos(a) * 1.62)
    const open = Math.cos(a - 0.75) > 0.3
    const m = mesh(alongX(turned([[0.12, -1.15], [0.3, -0.95], [0.38, -0.6], [0.38, 0.35], [0.24, 0.8]], 28)).translate(0, gy + c.y, c.z), open ? M.glass : ds(M.steel), G)
    m.castShadow = !open
    const f: THREE.Sprite[] = []
    if (open)
      for (let k = 0; k < 4; k++) {
        const s = glowSprite(k < 1 ? '#7fd8ff' : k < 3 ? '#ffd35e' : '#ff9a3c', 0.6, 0)
        s.position.set(-0.8 + k * 0.36, gy + c.y, c.z)
        G.add(s)
        f.push(s)
      }
    let core: THREE.Mesh | undefined
    if (open) {
      core = mesh(new THREE.SphereGeometry(0.5, 20, 12).scale(1.5, 0.42, 0.42).translate(0, 0, 0), new THREE.MeshBasicMaterial({ color: '#ffb52e', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }), G)
      core.position.set(-0.3, gy + c.y, c.z)
      core.castShadow = false
    }
    cans.push({ m, f, core })
  }
  const gasLight = new THREE.PointLight('#ffb45a', 0, 9, 2)
  gasLight.position.set(-0.2, gy + 1.6, 2.6)
  G.add(gasLight)
  const airF = new Flow(
    [v3(-8.4, gy + 0.9, 1.2), v3(-6.6, gy + 0.75, 0.95), v3(-5.2, gy + 0.75, 0.9), v3(-3.2, gy + 0.85, 0.95), v3(-1.6, gy + 0.9, 1.0), v3(-1.1, gy + 1.05, 1.15), v3(-0.4, gy + 1.05, 1.15), v3(0.7, gy + 0.9, 0.95), v3(1.6, gy + 0.85, 0.9), v3(2.9, gy + 0.95, 0.95), v3(3.7, gy + 1.8, 0.4), v3(3.8, gy + 3.2, 0.1), v3(3.8, gy + 5.0, 0)],
    N(520),
    [
      { at: 0, color: '#8fdcff', spread: 1.3, size: 80, alpha: 0.35 },
      { at: 0.2, color: '#8fdcff', spread: 0.72, size: 70, alpha: 0.75 },
      { at: 0.44, color: '#c9f0ff', spread: 0.24, size: 60, alpha: 0.95 },
      { at: 0.52, color: '#ffd35e', spread: 0.26, size: 110, alpha: 1 },
      { at: 0.6, color: '#ffb347', spread: 0.28, size: 100, alpha: 0.95 },
      { at: 0.74, color: '#ff8a4a', spread: 0.48, size: 90, alpha: 0.6 },
      { at: 1, color: '#8b98a8', spread: 0.8, size: 170, alpha: 0.12 },
    ],
    true,
    41,
  )
  G.add(airF.points)
  // Exhaust stack
  mesh(weld([block(0.1, 2.4, 2.3, 0.03, 3.18, gy + 2.55, -0.5), block(0.1, 2.4, 2.3, 0.03, 4.5, gy + 2.55, -0.5), block(1.4, 2.4, 0.1, 0.03, 3.84, gy + 2.55, -1.62), block(1.4, 3.2, 0.1, 0.03, 3.84, gy - 0.2, -1.62), block(0.1, 3.2, 2.3, 0.03, 4.5, gy - 0.2, -0.5).translate(0, 0, 0)]), new THREE.MeshStandardMaterial({ color: '#41566e', metalness: 0.4, roughness: 0.5 }), G)
  const gGen = generator(G, 6.35, gy, 1.1, 2.3)
  mesh(weld([block(2.1, 1.2, 1.9, 0.05, 6.35, -0.92, 0), block(0.4, 0.9, 3.0, 0.05, -5.4, -1.15, 0), block(0.4, 0.9, 3.0, 0.05, -2.0, -1.15, 0), block(0.4, 0.7, 3.2, 0.05, 0.6, -1.3, 0), block(0.4, 0.9, 3.0, 0.05, 2.7, -1.15, 0)]), M.cast, G)
  const fuelPipe = [v3(-2.6, base + 0.2, 3.1), v3(-1.4, base + 0.3, 3.0), v3(-1.2, gy - 0.2, 2.9), v3(-1.15, gy + 0.8, 2.3), v3(-1.1, gy + 1.0, 1.7)]
  mesh(tube(fuelPipe, 0.07, 40, 10), M.yellow, G)
  mesh(bolts(1, 0, 0, 0.001), M.steel, G).visible = false
  mesh(sleeve(0.2, 0.3, -0.1, 0.1, 24), M.steel, G).visible = false
  const gLamp = lampOf(G, 8.1, 0.2, 0.9)

  /* ---------- Behaviour ---------- */
  const rig = new Rig()
  const V = views.types
  const spin = [0, 0, 0, 0]
  const cu = [null, hCu, sGen.cu, gGen.cu]
  const tags: [string, THREE.Vector3][][] = [
    [['blades', v3(-1.0, 5.6, 0.6)], ['nacelle', v3(0.3, 3.8, -0.3)], ['tower', v3(0.15, 1.2, 0)]],
    [['reservoir', v3(-5.2, 1.0, 0.8)], ['dam', v3(0.2, 3.4, 0.8)], ['gate', v3(-1.5, 2.2, 1.3)], ['penstock', v3(1.1, -0.1, 1.7)], ['hturbine', v3(hx - 0.4, -0.85, hz + 0.9)], ['hgenerator', v3(hx + 0.5, 1.6, hz + 1.0)]],
    [['heat', v3(bx, base + 0.6, 1.3)], ['boiler', v3(bx + 0.4, 1.4, 0.9)], ['steampipe', v3(-3.6, 3.75, 0.1)], ['sturbine', v3(0.2, 2.4, 0.4)], ['condenser', v3(1.6, base + 0.7, 1.0)], ['sgenerator', v3(5.4, 2.0, 0.5)], ['pump', v3(-2.6, base + 0.5, 2.2)]],
    [['intake', v3(-6.4, gy + 1.7, 1.2)], ['compressor', v3(-3.6, gy + 1.4, 1.0)], ['combustion', v3(-0.3, gy + 1.7, 1.4)], ['gturbine', v3(2.0, gy + 1.5, 1.0)], ['exhaust', v3(3.9, gy + 3.4, 0.3)], ['ggenerator', v3(6.4, gy + 1.0, 0.6)]],
  ]

  const update = (f: Frame) => {
    const { dt, t } = f
    stepTypes(dt)
    const run = ui().paused ? 0 : 1
    const mw = pointer.touch ? 0 : clamp(pointer.speed / 260, 0, 9)
    const near0 = V.x < 0.5 ? 1 : 0
    V.gust += (mw * near0 - V.gust) * ease(dt, mw > V.gust ? 0.3 : 1.6)
    stepPlants(dt)
    exhibits.forEach((g, i) => (g.visible = Math.abs(V.x - i) < 0.98))
    wind.mesh.visible = V.x < 0.5
    const px = (f.h * gl.getPixelRatio()) / 900
    const e = [plant.wind.kw / 500, plant.hydro.mw / 53, plant.steam.mw / 110, plant.gas.mw / 160].map((x) => clamp(x, 0, 1))
    cu.forEach((m, i) => m?.emissive.setRGB(0.9, 0.45, 0.06).multiplyScalar(e[i]! * 0.55 * (0.8 + 0.2 * Math.sin(t * 9))))

    if (W.visible) {
      const w = V.wind + V.gust
      spin[0]! += (plant.wind.rpm / 60) * TAU * dt * run
      wRotor.rotation.z = -spin[0]!
      wBlades.forEach((b) => (b.rotation.y = (-V.pitch * Math.PI) / 180))
      ray.setFromCamera(new THREE.Vector2(pointer.nx, pointer.ny), f.camera)
      f.camera.matrixWorld.extractBasis(right, up, fwd)
      const per = (2 * Math.tan((f.camera.fov * Math.PI) / 360)) / f.h
      push.set(0, 0, 0).addScaledVector(right, pointer.vx * per * 0.7).addScaledVector(up, -pointer.vy * per * 0.7)
      if (push.length() > 0.8) push.setLength(0.8)
      wind.u.uAspect.value = f.aspect
      wind.u.uPx.value = 1.5 / f.h
      wind.u.uGain.value = 1 - Math.min(1, V.x * 2)
      wind.update(dt * run, { t, wind: w, dir, hub: v3(0, 3.62, 0.5), axis: v3(-0.41, 0, 0.91), radius: 2.84, omega: (plant.wind.rpm / 60) * TAU, ray: ray.ray, push, gain: 1 })
      clouds.forEach((c, i) => {
        c.position.x += dt * run * w * 0.045 * (1 + i * 0.12)
        if (c.position.x > 7.4) c.position.x = -7.4
        const s = smooth(7.4, 5.6, Math.abs(c.position.x))
        c.scale.setScalar(Math.max(0.001, s))
      })
      wLamp(e[0]!)
    }
    if (Y.visible) {
      const level = lerp(1.6, 5.35, (V.head - 20) / 100)
      water.scale.y = level
      surface.position.set(-4.5, base + level, -1.25)
      const p = surf.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 2.1 + t * 1.3) * 0.02 + Math.cos(p.getZ(i) * 2.7 - t * 1.1) * 0.02)
      p.needsUpdate = true
      surf.computeVertexNormals()
      gate.position.y = 0.75 + V.gate * 1.05
      spin[1]! += plant.hydro.rpm * 0.03 * dt * run
      hRot.rotation.y = -spin[1]!
      hydroF.uPx.value = px
      hydroF.update(dt * run, 1.2 + plant.hydro.flow * 0.11, V.gate < 0.02 ? 0 : 0.3 + 0.7 * V.gate, { swirl: 0 })
      hLamp(e[1]!)
    }
    if (S.visible) {
      flames.forEach((s, i) => {
        const k = V.heat * (0.7 + 0.3 * Math.sin(t * 11 + i * 2.1) * Math.sin(t * 7.3 + i))
        ;(s.material as THREE.SpriteMaterial).opacity = k
        s.scale.set(0.55 + k * 0.5, 0.7 + k * 1.1, 1)
        s.position.y = base + 0.35 + k * 0.35
      })
      fireGlow.intensity = V.heat * (26 + 6 * Math.sin(t * 13))
      boil.scale.y = 1.05
      bubbles.uPx.value = steamF.uPx.value = waterF.uPx.value = px
      const s = plant.steam
      bubbles.update(dt * run, 0.4 + V.heat * 2.4, V.heat)
      steamF.update(dt * run, 1 + s.used * 0.085, clamp(s.used / 85, 0, 1), { swirl: 0 })
      waterF.update(dt * run, 0.3 + s.used * 0.02, clamp(s.used / 60, 0, 1))
      spin[2]! += (s.rpm / 3000) * 9 * dt * run
      sRot.rotation.x = spin[2]!
      sGen.rot.rotation.x = spin[2]!
      valve.rotation.y = V.steam * 5
      sLamp(e[2]!)
    }
    if (G.visible) {
      const g = plant.gas
      const hot = clamp(g.t3 / 1350, 0, 1)
      cans.forEach((c, i) => {
        if (c.core) {
          const q = V.fuel * (0.85 + 0.15 * Math.sin(t * 19 + i * 2))
          ;(c.core.material as THREE.MeshBasicMaterial).color.setRGB(2.6 * q, 1.35 * q, 0.35 * q)
          c.core.scale.set(0.5 + 0.7 * q, 0.6 + 0.5 * q, 0.6 + 0.5 * q)
        }
        c.f.forEach((s, k) => {
          const q = V.fuel * (0.72 + 0.28 * Math.sin(t * 17 + i * 3 + k * 1.7))
          ;(s.material as THREE.SpriteMaterial).opacity = q * (k === 3 ? 0.7 : 1)
          s.scale.set(0.9 + q * 1.2, 0.6 + q * 0.7, 1)
        })
      })
      gasLight.intensity = V.fuel * (30 + 8 * Math.sin(t * 21))
      airF.uPx.value = px
      airF.update(dt * run, 1.6 + V.air * 4.6, 0.25 + 0.75 * V.air, { boost: 0.55 + 0.45 * hot, swirl: 0 })
      spin[3]! += (g.rpm / 3000) * 10 * dt * run
      gRot.rotation.x = spin[3]!
      gGen.rot.rotation.x = spin[3]!
      gLamp(e[3]!)
    }

    const wide = f.w >= 1024
    const yaw = [0.18, 0.26, 0.2, 0.24]
    const pit = [0.1, 0.2, 0.16, 0.18]
    const i = clamp(Math.floor(V.x), 0, 2)
    const fr = V.x - i
    const Yaw = lerp(yaw[i]!, yaw[i + 1]!, fr) + V.yaw + pointer.sx * 0.1
    const Pit = lerp(pit[i]!, pit[i + 1]!, fr) + pointer.sy * 0.05
    const mid = Math.sin(fr * Math.PI)
    const tgt = v3(V.x * GAP, lerp([1.6, 1.0, 1.0, 1.35][i]!, [1.6, 1.0, 1.0, 1.35][i + 1]!, fr), 0)
    const D = 25 + mid * 7
    const p = pose(tgt.clone().add(v3(Math.sin(Yaw) * Math.cos(Pit), Math.sin(Pit), Math.cos(Yaw) * Math.cos(Pit)).multiplyScalar(D)), tgt, fitFov(33, f.aspect, 39), wide ? 0.655 : 0.5, wide ? 0.5 : 0.31)
    rig.apply(f.camera, p, dt, f.w, f.h, 0.1, 0.5, 600)
    st.key.position.set(tgt.x + 9, 19, 14)
    st.key.target.position.set(tgt.x, 0, 0)
    st.light(f, D, 0.4)
    tags.forEach((list, k) => {
      if (exhibits[k]!.visible) for (const [n, at] of list) put('type:' + n, at.clone().add(v3(k * GAP, 0, 0)), f.camera, f.w, f.h)
    })
  }

  return {
    scene,
    update,
    look: () => ({ bloom: 0.62, exposure: 1, vignette: 0.5 }),
    dispose() {
      disposeTree(scene)
      st.dispose()
    },
  }
}
export default create
