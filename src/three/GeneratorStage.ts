import * as THREE from 'three'
import { benchState, glowOf, stepBench } from '@/core/bench'
import { engine } from '@/core/engine'
import { clamp, ease, lerp, smooth, TAU } from '@/core/physics'
import { pointer } from '@/core/pointer'
import { sim } from '@/core/sim'
import { ui } from '@/core/store'
import { views } from '@/core/views'
import { cursorHint } from '@/ui/Cursor'
import { bar, block, bolts, rod, sector, sleeve, tube, turned, v3, weld } from './geo'
import { COL, disposeTree, energyMaterial, glowSprite, mats, textPlane } from './materials'
import { fitFov, mixPose, pose, put, Rig, track } from './rig'
import { makeStudio } from './studio'
import type { Frame, StageFactory } from './stage-types'

const POLES = 8
const TEETH = 12
/** The bench stands beside the cutaway on the same floor. */
const BX = 26

function makeBulb(size: number) {
  const g = new THREE.Group()
  const M = mats()
  const glass = new THREE.Mesh(
    turned([[0.18, -0.62], [0.24, -0.5], [0.42, -0.18], [0.5, 0.12], [0.44, 0.4], [0.26, 0.56], [0.0, 0.62]], 40).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: '#dff3ff', transparent: true, opacity: 0.22, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
  )
  const filM = new THREE.MeshBasicMaterial({ color: '#3a2a18' })
  const fil = new THREE.Mesh(
    tube(Array.from({ length: 40 }, (_, i) => {
      const t = i / 39
      return v3(lerp(-0.17, 0.17, t), 0.1 + Math.sin(t * Math.PI) * 0.06 + Math.sin(t * 60) * 0.018, Math.cos(t * 60) * 0.018)
    }), 0.009, 160, 5),
    filM,
  )
  const posts = new THREE.Mesh(weld([bar(v3(-0.07, -0.6, 0), v3(-0.17, 0.1, 0), 0.008, 6), bar(v3(0.07, -0.6, 0), v3(0.17, 0.1, 0), 0.008, 6)]), M.steel)
  const cap = new THREE.Mesh(
    weld([turned([[0.2, -1.0], [0.2, -0.62], [0.16, -0.58]], 28).rotateX(-Math.PI / 2), ...[0, 1, 2, 3].map((i) => new THREE.TorusGeometry(0.205, 0.022, 6, 28).rotateX(Math.PI / 2).translate(0, -0.94 + i * 0.09, 0))]),
    M.brass,
  )
  const halo = glowSprite('#ffd873', 1, 0)
  const core = glowSprite('#fff3c4', 1, 0)
  halo.position.y = core.position.y = 0.1
  g.add(glass, fil, posts, cap, halo, core)
  g.scale.setScalar(size)
  return {
    group: g,
    set(k: number) {
      filM.color.setRGB(0.12 + k * 9, 0.08 + k * 6.2, 0.05 + k * 2.2)
      const h = halo.material as THREE.SpriteMaterial
      h.opacity = clamp(k * 0.55, 0, 0.8)
      halo.scale.setScalar(1.6 + k * 4.4)
      ;(core.material as THREE.SpriteMaterial).opacity = clamp(k, 0, 1)
      core.scale.setScalar(0.5 + k * 1.1)
    },
  }
}

const create: StageFactory = async (gl, tier, step) => {
  const M = mats()
  const st = makeStudio(gl, tier, { floor: -3.6, size: 9, glow: '#08386b' })
  const { scene } = st
  const low = tier === 'low'
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = scene) => {
    const o = new THREE.Mesh(g, m)
    o.castShadow = o.receiveShadow = true
    parent.add(o)
    return o
  }

  /* ================= A. The cutaway ================= */
  await step('Cutting the generator open')
  const A = new THREE.Group()
  scene.add(A)
  const L = 1.35
  // The top right quarter is removed so the inside can be seen
  const cut0 = (82 * Math.PI) / 180
  const cut1 = (352 * Math.PI) / 180
  const ro = 2.95
  const ry = 2.42
  const ri = 1.7
  const lam: THREE.BufferGeometry[] = [sector(ry, ro, cut0, cut1, -L, L, 90)]
  const slots: number[] = []
  for (let i = 0; i < TEETH; i++) {
    const c = (i * TAU) / TEETH
    const half = 0.135
    const a = ((c % TAU) + TAU) % TAU
    if (a - half < cut0 || a + half > cut1) continue
    slots.push(c)
    lam.push(sector(ri + 0.13, ry + 0.02, c - half, c + half, -L, L, 6))
    lam.push(sector(ri, ri + 0.14, c - 0.2, c + 0.2, -L, L, 8)) // tooth shoe
  }
  mesh(weld(lam), M.lam, A)
  // Outer casing with fins, a thinner shell behind the laminations
  mesh(weld([sector(ro + 0.03, ro + 0.16, cut0, cut1, -L - 0.55, L + 0.18, 90), ...Array.from({ length: 34 }, (_, i) => {
    const a = cut0 + 0.06 + ((cut1 - cut0 - 0.12) * i) / 33
    return block(0.05, 0.2, 2 * L + 0.4, 0.015).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * (ro + 0.24), Math.sin(a) * (ro + 0.24), -0.18)
  }), sector(0.42, ro + 0.16, cut0, cut1, -L - 0.62, -L - 0.52, 60)]), M.castLight, A)
  mesh(weld([block(0.9, 0.5, 2.2, 0.06, 1.75, -3.1, -0.1), block(0.9, 0.5, 2.2, 0.06, -1.75, -3.1, -0.1), block(4.9, 0.22, 2.7, 0.05, 0, -3.42, -0.1)]), M.cast, A)
  mesh(bolts(4, 0.9, 0, 0.09).rotateX(Math.PI / 2).translate(0, -3.28, 0), M.polished, A)

  // One coil round each tooth, each with its own light
  const coils: { m: THREE.MeshStandardMaterial; a: number; mesh: THREE.Mesh }[] = []
  for (const c of slots) {
    const turns: THREE.BufferGeometry[] = []
    const n = low ? 4 : 6
    for (let k = 0; k < n; k++) {
      const r = lerp(ri + 0.24, ry - 0.1, k / (n - 1))
      const hw = 0.4 + 0.05 * (k / (n - 1)) + (r - 1.9) * 0.09
      const hl = L + 0.16
      const q = 0.17
      const pts: [number, number][] = [
        [-hw, -hl + q], [-hw, 0], [-hw, hl - q], [-hw + q, hl + 0.06], [0, hl + 0.1], [hw - q, hl + 0.06],
        [hw, hl - q], [hw, 0], [hw, -hl + q], [hw - q, -hl - 0.06], [0, -hl - 0.1], [-hw + q, -hl - 0.06],
      ]
      const curve = pts.map(([t, z]) => v3(Math.cos(c) * r - Math.sin(c) * t, Math.sin(c) * r + Math.cos(c) * t, z))
      turns.push(tube(curve, 0.058, low ? 40 : 72, low ? 5 : 8, true))
    }
    const m = M.copper.clone()
    coils.push({ m, a: c, mesh: mesh(weld(turns), m, A) })
  }

  await step('Magnetising the rotor')
  const rotorG = new THREE.Group()
  A.add(rotorG)
  mesh(weld([rod(0.3, -3.6, 3.7, 36, 0.04), rod(0.42, 1.62, 1.9, 36, 0.03), rod(0.42, -2.0, -1.62, 36, 0.03)]), M.polished, rotorG)
  mesh(weld([block(0.1, 0.07, 1.0, 0.02, 0, 0.31, 2.7)]), M.yellow, rotorG)
  mesh(rod(1.12, -L + 0.02, L - 0.02, 64, 0.03), M.dark, rotorG)
  mesh(bolts(8, 0.72, L, 0.06), M.polished, rotorG)
  for (let i = 0; i < POLES; i++) {
    const c = (i * TAU) / POLES
    const w = (TAU / POLES) * 0.43
    mesh(sector(1.12, 1.56, c - w, c + w, -L + 0.03, L - 0.03, 14), i % 2 ? M.magS : M.magN, rotorG)
    const t = textPlane(i % 2 ? 'S' : 'N', 0.42, i % 2 ? '#ffffff' : '#0a1a30')
    t.position.set(Math.cos(c) * 1.34, Math.sin(c) * 1.34, L + 0.012)
    t.rotation.z = c - Math.PI / 2
    rotorG.add(t)
  }
  // Magnetic field lines: out of each north pole, through the steel, into the souths
  const field = energyMaterial('#2aa5ff', 3, 0.16)
  field.mat.depthTest = true
  const lines: THREE.BufferGeometry[] = []
  for (let i = 0; i < POLES; i += 2) {
    for (const dir of [1, -1])
      for (let k = 0; k < 3; k++) {
        const c = (i * TAU) / POLES
        const d = 0.07 + k * 0.095
        const e = TAU / POLES - d
        const rr = 2.78 - k * 0.2
        const at = (a: number, r: number) => v3(Math.cos(c + dir * a) * r, Math.sin(c + dir * a) * r, L + 0.075 + k * 0.012)
        lines.push(tube([at(d, 1.5), at(d, 1.8), at(d, rr - 0.32), at(d + 0.07, rr - 0.05), at((d + e) / 2, rr), at(e - 0.07, rr - 0.05), at(e, rr - 0.32), at(e, 1.8), at(e, 1.5)], 0.017, 54, 5))
      }
  }
  const fieldMesh = new THREE.Mesh(weld(lines), field.mat)
  fieldMesh.renderOrder = 6
  rotorG.add(fieldMesh)

  // Terminals, wires and lamp
  mesh(weld([block(1.0, 0.62, 0.9, 0.05, 2.35, -2.35, 0.9)]), M.cast, A)
  const wires: THREE.Mesh[] = []
  const wireE = energyMaterial('#ffe600', 6, 0.05)
  const bulbA = makeBulb(1.15)
  bulbA.group.position.set(5.3, -1.05, 1.1)
  A.add(bulbA.group)
  mesh(weld([rod(0.62, 0, 0.16, 40, 0.03).rotateX(-Math.PI / 2).translate(5.3, -3.6, 1.1), rod(0.3, 0, 1.45, 32, 0.03).rotateX(-Math.PI / 2).translate(5.3, -3.5, 1.1)]), M.dark, A)
  for (const o of [-0.16, 0.16]) {
    const pts = [v3(2.85, -2.35 + o * 0.5, 0.9 + o), v3(3.5, -2.5, 1.0 + o), v3(4.1, -3.3, 1.1 + o), v3(4.7, -3.2, 1.1 + o), v3(5.05, -2.5, 1.1 + o * 0.6)]
    mesh(tube(pts, 0.05, 40, 8), M.rubber, A)
    const g = new THREE.Mesh(tube(pts, 0.075, 50, 8), wireE.mat)
    A.add(g)
    wires.push(g)
  }

  /* ================= B. The bench ================= */
  await step('Setting up the bench')
  const B = new THREE.Group()
  B.position.x = BX
  scene.add(B)
  const benchTop = -1.75
  mesh(block(10.2, 0.22, 4.4, 0.06, 1.05, benchTop - 0.11, -0.3), M.cast, B)
  mesh(weld([-3.7, 5.8].flatMap((x) => [-2.1, 1.5].map((z) => block(0.24, 1.75, 0.24, 0.04, x, benchTop - 0.98, z)))), M.dark, B)
  // Rail and carriage
  mesh(weld([block(4.5, 0.1, 0.14, 0.02, -1.6, benchTop + 0.06, 0.42), block(4.5, 0.1, 0.14, 0.02, -1.6, benchTop + 0.06, -0.42)]), M.polished, B)
  const car = new THREE.Group()
  B.add(car)
  mesh(weld([block(1.15, 0.2, 1.2, 0.05, 0, benchTop + 0.2, 0), rod(0.14, 0, 1.55, 24, 0.02).rotateX(-Math.PI / 2).translate(0, benchTop + 0.2, -0.42), sleeve(0.1, 0.22, -0.6, -0.22, 28)]), M.castLight, car)
  const dial = mesh(new THREE.RingGeometry(1.52, 1.6, 96), new THREE.MeshBasicMaterial({ color: '#4f6c8d', transparent: true, opacity: 0.55, side: THREE.DoubleSide }), car)
  dial.position.z = -0.3
  dial.castShadow = false
  const ticks = mesh(weld(Array.from({ length: 24 }, (_, i) => block(0.02, i % 6 ? 0.09 : 0.18, 0.01, 0.004).translate(0, 1.66, 0).rotateZ((i / 24) * TAU))), new THREE.MeshBasicMaterial({ color: '#7f9cbc' }), car)
  ticks.position.z = -0.3
  ticks.castShadow = false
  const magnet = new THREE.Group()
  car.add(magnet)
  mesh(rod(0.09, -0.55, 0.4, 20, 0.02), M.polished, magnet)
  const magN = mesh(block(1.32, 0.66, 0.5, 0.06, 0.66, 0, 0), M.magN.clone(), magnet)
  const magS = mesh(block(1.32, 0.66, 0.5, 0.06, -0.66, 0, 0), M.magS.clone(), magnet)
  for (const [ch, x, c] of [['N', 0.86, '#0a1a30'], ['S', -0.86, '#ffffff']] as const) {
    const t = textPlane(ch, 0.5, c)
    t.position.set(x, 0, 0.262)
    magnet.add(t)
  }
  // Dipole field lines, r = L sin^2(theta)
  const bf = energyMaterial('#2aa5ff', 3, 0.1)
  const bl: THREE.BufferGeometry[] = []
  for (const Lr of [1.9, 2.7, 3.7, 5.0, 6.8])
    for (const up of [1, -1]) {
      const pts: THREE.Vector3[] = []
      const t0 = Math.asin(Math.sqrt(Math.min(0.98, 1.25 / Lr))) * 0.86
      for (let i = 0; i <= 44; i++) {
        const t = lerp(t0, Math.PI - t0, i / 44)
        const r = Lr * Math.sin(t) ** 2
        pts.push(v3(Math.cos(t) * r * 1.1 + Math.cos(t) * 0.55, up * Math.sin(t) * r * 0.62, 0))
      }
      bl.push(tube(pts, 0.016, 70, 5))
    }
  const bfMesh = new THREE.Mesh(weld(bl), bf.mat)
  bfMesh.renderOrder = 6
  magnet.add(bfMesh)

  // Coil, redrawn when the number of turns changes
  const coilX = 2.35
  const coilM = M.copper.clone()
  const coilMesh = mesh(new THREE.BufferGeometry(), coilM, B)
  mesh(weld([block(0.12, 0.5, 1.4, 0.03, coilX - 0.85, benchTop + 0.25, 0), block(0.12, 0.5, 1.4, 0.03, coilX + 0.85, benchTop + 0.25, 0), block(2.0, 0.1, 1.7, 0.03, coilX, benchTop + 0.05, 0)]), M.castLight, B)
  let wound = 0
  const wind = (turns: number) => {
    wound = turns
    const n = clamp(Math.round(turns / 15), 2, 20)
    const pts: THREE.Vector3[] = []
    const seg = n * 22
    const len = 1.55
    for (let i = 0; i <= seg; i++) {
      const t = i / seg
      const a = t * n * TAU - Math.PI / 2
      pts.push(v3(coilX - len / 2 + t * len, Math.sin(a) * 1.22, Math.cos(a) * 1.22))
    }
    coilMesh.geometry.dispose()
    coilMesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * (low ? 26 : 40), Math.min(0.062, (len / n) * 0.36), low ? 5 : 8)
  }
  wind(views.gen.turns)

  // Lamp, switch and leads
  const bulbB = makeBulb(1.05)
  bulbB.group.position.set(5.25, 0.35, 0)
  B.add(bulbB.group)
  mesh(weld([rod(0.5, 0, 0.14, 36, 0.03).rotateX(-Math.PI / 2).translate(5.25, benchTop, 0), rod(0.26, 0, 1.1, 28, 0.03).rotateX(-Math.PI / 2).translate(5.25, benchTop, 0)]), M.dark, B)
  mesh(block(0.85, 0.12, 0.5, 0.03, 3.95, benchTop + 0.07, 1.05), M.dark, B)
  const lever = new THREE.Group()
  lever.position.set(3.65, benchTop + 0.17, 1.05)
  mesh(weld([block(0.66, 0.05, 0.1, 0.02, 0.33, 0, 0)]), M.brass, lever)
  mesh(block(0.2, 0.1, 0.13, 0.04, 0.7, 0.01, 0), M.rubber, lever)
  B.add(lever)
  mesh(weld([block(0.1, 0.16, 0.16, 0.02, 3.65, benchTop + 0.16, 1.05), block(0.1, 0.14, 0.16, 0.02, 4.22, benchTop + 0.15, 1.05)]), M.brass, B)
  const lead = energyMaterial('#ffe600', 5, 0.04)
  const y0 = benchTop + 0.08
  const runs = [
    [v3(coilX + 0.78, -1.2, 0), v3(coilX + 1.0, y0 + 0.1, 0.5), v3(3.3, y0, 1.0), v3(3.62, y0 + 0.02, 1.05)],
    [v3(4.26, y0 + 0.02, 1.05), v3(4.7, y0, 0.95), v3(5.0, y0 + 0.1, 0.45), v3(5.18, y0 + 0.5, 0.1)],
    [v3(5.35, y0 + 0.5, -0.1), v3(5.2, y0 + 0.02, -0.9), v3(3.6, y0, -1.3), v3(1.6, y0, -1.25), v3(coilX - 0.78, y0 + 0.2, -0.7), v3(coilX - 0.78, -1.2, 0)],
  ]
  for (const r of runs) {
    mesh(tube(r, 0.036, 50, 7), M.rubber, B)
    const g = new THREE.Mesh(tube(r, 0.058, 50, 7), lead.mat)
    B.add(g)
  }

  /* ---------- Behaviour ---------- */
  const rig = new Rig()
  const V = views.gen
  let spin = 0
  let ph = 0
  let fph = 0
  let eph = 0
  let cam: THREE.PerspectiveCamera | null = null
  let grabbed: null | { off: number; last: number } = null
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const face = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
  const hit = v3()
  const carX = () => lerp(-3.2, 0.02, benchState.dist)

  /** Pointer position on the plane of the magnet, relative to its axle. */
  const local = (x: number, y: number) => {
    if (!cam) return null
    ndc.set((x / engine.vw) * 2 - 1, 1 - (y / engine.vh) * 2)
    ray.setFromCamera(ndc, cam)
    if (!ray.ray.intersectPlane(face, hit)) return null
    return { x: hit.x - BX - carX(), y: hit.y }
  }
  V.hitTest = (x, y) => {
    const p = local(x, y)
    if (!p) return null
    const r = Math.hypot(p.x, p.y)
    if (r < 1.75) return 'magnet'
    if (Math.abs(p.x) < 1.1 && p.y < -1.2 && p.y > -2.1) return 'slide'
    return null
  }
  V.grabAt = (x, y, what) => {
    const p = local(x, y)
    if (!p) return
    V.held = what
    if (what === 'magnet') {
      grabbed = { off: V.angle - Math.atan2(p.y, p.x), last: Math.atan2(p.y, p.x) }
      benchState.hand = true
    } else grabbed = { off: carX() - (p.x + carX()), last: 0 }
  }
  V.dragTo = (x, y) => {
    const p = local(x, y)
    if (!p || !grabbed) return
    if (V.held === 'magnet') {
      const a = Math.atan2(p.y, p.x)
      let d = a - grabbed.last
      if (d > Math.PI) d -= TAU
      if (d < -Math.PI) d += TAU
      grabbed.last = a
      if (Math.hypot(p.x, p.y) > 0.22) pend += d
    } else if (V.held === 'slide') V.distance = clamp((p.x + carX() + grabbed.off + 3.2) / 3.22, 0, 1)
  }
  let pend = 0

  const update = (f: Frame) => {
    const { dt } = f
    cam = f.camera
    const Bt = engine.track('bench')
    const paused = ui().paused
    const toBench = smooth(0.15, 0.95, Bt.enter)
    A.visible = toBench < 0.98
    B.visible = toBench > 0.02
    const px = pointer.sx
    const py = pointer.sy

    /* A */
    if (A.visible) {
      const s = V.step
      const w = paused ? 0 : 0.42 + Math.min(3, Math.abs(sim.omega)) * 0.16
      spin += w * dt
      rotorG.rotation.z = -spin
      const showField = smooth(1.55, 2.2, s)
      const oneCoil = smooth(2.55, 3.1, s) * (1 - smooth(3.55, 4.0, s))
      const volts = smooth(3.5, 4.1, s)
      const live = smooth(4.55, 5.1, s)
      fph += dt * (paused ? 0 : 0.5)
      field.u.uPhase.value = fph
      field.u.uPower.value = showField * 0.62
      field.u.uBase.value = showField * 0.2
      fieldMesh.visible = showField > 0.01
      const p = POLES / 2
      coils.forEach(({ m, a }, i) => {
        // Voltage in each coil is the rate of change of the flux it holds
        const e = Math.sin(p * (-spin - a)) * (0.6 + w * 0.4)
        const fl = Math.cos(p * (-spin - a))
        const pick = i === 2 ? oneCoil : 0
        const g = Math.abs(e) ** 1.4 * volts * 0.85
        m.emissive.copy(e > 0 ? COL.yellow : COL.cyan).multiplyScalar(g)
        if (pick > 0.01) m.emissive.setRGB(0, 0.2 * pick * (0.25 + Math.abs(fl)), 0.62 * pick * (0.25 + Math.abs(fl)))
        const quiet = 1 - 0.6 * oneCoil * (i === 2 ? 0 : 1)
        m.color.set('#e08a4a').multiplyScalar(quiet)
      })
      const e0 = Math.sin(p * -spin)
      V.show = { flux: Math.cos(p * (-spin - (coils[2]?.a ?? 0))), emf: Math.sin(p * (-spin - (coils[2]?.a ?? 0))), w }
      eph += dt * (paused ? 0 : 0.9)
      wireE.u.uPhase.value = eph
      wireE.u.uPower.value = live * (0.55 + 0.45 * Math.abs(e0))
      wires.forEach((g) => (g.visible = live > 0.01))
      bulbA.set(live * (0.62 + 0.3 * e0 * e0))
      const at = coils[2]?.a ?? 2
      put('gen:coil', v3(Math.cos(at) * 2.1, Math.sin(at) * 2.1, L + 0.2), f.camera, f.w, f.h)
      put('gen:shaft', v3(0, 0, 3.4), f.camera, f.w, f.h)
      put('gen:rotor', v3(-0.9, -0.9, L), f.camera, f.w, f.h)
      put('gen:stator', v3(-2.0, 1.95, L), f.camera, f.w, f.h)
      put('gen:gap', v3(-1.62, 0.1, L), f.camera, f.w, f.h)
      put('gen:term', v3(2.6, -2.2, 1.3), f.camera, f.w, f.h)
      put('gen:bulb', v3(5.3, -0.3, 1.1), f.camera, f.w, f.h)
    }

    /* B */
    if (B.visible && !paused) {
      if (V.held === 'magnet') {
        V.angle += pend
        benchState.w += (pend / Math.max(dt, 0.004) - benchState.w) * ease(dt, 0.05)
        pend = 0
      }
      stepBench(dt)
    }
    if (B.visible) {
      car.position.x = carX()
      magnet.rotation.z = V.angle
      if (V.turns !== wound) wind(V.turns)
      ph += dt * 0.35
      bf.u.uPhase.value = ph
      bf.u.uPower.value = 0.12 + V.field * 0.62
      bf.u.uBase.value = 0.05 + V.field * 0.14
      const hot = V.held === 'magnet' ? 0.22 : 0
      ;(magN.material as THREE.MeshStandardMaterial).emissive.setRGB(0, hot * 0.7, hot)
      ;(magS.material as THREE.MeshStandardMaterial).emissive.setRGB(0, hot * 0.7, hot)
      const e = clamp(Math.abs(V.emf) / 7, 0, 1) ** 0.6
      coilM.emissive.copy(V.emf > 0 ? COL.yellow : COL.cyan).multiplyScalar(e * 0.75)
      lever.rotation.z += ((V.load ? 0 : 0.85) - lever.rotation.z) * ease(dt, 0.07)
      lead.u.uPhase.value += dt * 0.9
      lead.u.uPower.value = clamp(Math.abs(V.amps) / 0.5, 0, 1) ** 0.6
      bulbB.set(glowOf(V.watts))
      const x = BX + carX()
      put('bench:magnet', v3(x, 0, 0.3), f.camera, f.w, f.h)
      put('bench:car', v3(x, benchTop + 0.2, 0.6), f.camera, f.w, f.h)
      put('bench:coil', v3(BX + coilX, 1.3, 0), f.camera, f.w, f.h)
      put('bench:bulb', v3(BX + 5.25, 1.1, 0), f.camera, f.w, f.h)
    }
    const over = Bt.cover > 0.5 && !pointer.touch ? (V.held ?? V.hitTest?.(pointer.x, pointer.y)) : null
    cursorHint.label = over === 'magnet' ? 'rotate' : over === 'slide' ? 'drag' : null

    /* Camera */
    const wide = f.w >= 1024
    const yaw = V.yaw + px * 0.09
    const arc = (y: number, p: number, d: number, tgt: THREE.Vector3, fov: number, sx: number, sy: number) =>
      pose(tgt.clone().add(v3(Math.sin(y + yaw) * Math.cos(p + py * 0.05), Math.sin(p + py * 0.05), Math.cos(y + yaw) * Math.cos(p + py * 0.05)).multiplyScalar(d)), tgt, fov, sx, sy)
    const sx = wide ? 0.675 : 0.5
    const sy = wide ? 0.5 : 0.36
    const F = (d: number, h: number) => fitFov(d, f.aspect, h)
    const P = track(
      [
        [0, arc(0.62, 0.2, 15.6, v3(0.3, -0.2, 0), F(36, 36), wide ? 0.755 : 0.5, wide ? 0.52 : 0.36)],
        [1.1, arc(0.74, 0.22, 12.4, v3(0, 0, 0.7), F(34, 34), sx, sy)],
        [2.1, arc(0.12, 0.06, 13.4, v3(0, 0, 0), F(34, 34), sx, sy)],
        [3.1, arc(-0.14, 0.1, 11.2, v3(-0.35, 0.45, 0.6), F(33, 32), sx, sy)],
        [4.1, arc(0.42, 0.16, 13.0, v3(0, 0, 0), F(34, 34), sx, sy)],
        [5.1, arc(0.3, 0.1, 15.8, v3(1.7, -0.6, 0), F(35, 40), wide ? 0.665 : 0.5, sy)],
      ],
      V.step,
    )
    const bench = pose(v3(BX + 0.9 + px * 0.9, 2.5 + py * 0.5, 15.8), v3(BX + 0.95, -0.35, 0), F(33, 38), wide ? 0.338 : 0.5, wide ? 0.475 : 0.27)
    const mid = pose(v3(BX * 0.45, 3.4, 19), v3(BX * 0.45, -0.4, 0), 36)
    const k = toBench
    const q = k <= 0 ? P : k < 0.5 ? mixPose(P, mid, smooth(0, 0.5, k)) : mixPose(mid, bench, smooth(0.5, 1, k))
    rig.apply(f.camera, q, dt, f.w, f.h, ui().reduced ? 0.03 : 0.16, 0.3, 400)
    // Shadows and light follow whichever exhibit is on show
    st.key.target.position.set(k > 0.5 ? BX + 1 : 0, 0, 0)
    st.key.position.set((k > 0.5 ? BX + 1 : 0) + 7, 15, 11)
    st.light(f, k > 0.5 ? 12 : 9.5, 0.55)
  }

  return {
    scene,
    update,
    look: () => ({ bloom: 0.6, exposure: 1, vignette: 0.5 }),
    dispose() {
      V.hitTest = V.grabAt = V.dragTo = null
      disposeTree(scene)
      st.dispose()
    },
  }
}
export default create
