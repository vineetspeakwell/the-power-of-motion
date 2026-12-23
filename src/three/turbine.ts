import * as THREE from 'three'
import { REF, TAU, lerp } from '@/core/physics'
import {
  bar,
  bladeGeometry,
  block,
  bolts,
  gear,
  loft,
  ringGear,
  rod,
  sector,
  sleeve,
  superEllipse,
  tube,
  turned,
  v3,
  weld,
} from './geo'
import { energyMaterial, mats, xray } from './materials'

/** Physical assemblies. Anatomy and exploded view both point at these. */
export type PartId =
  | 'blades'
  | 'hub'
  | 'pitch'
  | 'mainshaft'
  | 'bearings'
  | 'gearbox'
  | 'brake'
  | 'highshaft'
  | 'genrotor'
  | 'stator'
  | 'cooling'
  | 'electrical'
  | 'yaw'
  | 'nacelle'
  | 'frame'
  | 'tower'
  | 'foundation'

export interface Part {
  id: PartId
  group: THREE.Group
  mats: { m: THREE.MeshStandardMaterial; color: THREE.Color; env: number }[]
  /** Where a label or camera should look, in head space */
  anchor: THREE.Vector3
  /** Displacement when fully exploded, and when in the sequence it moves */
  out: THREE.Vector3
  when: [number, number]
  hl: number
  dim: number
}

/** Shaft offset between the rotor axis and the generator axis, metres. */
const LIFT = 0.6

export class Turbine {
  root = new THREE.Group()
  /** Everything that turns to face the wind */
  head = new THREE.Group()
  inner = new THREE.Group()
  parts = {} as Record<PartId, Part>
  shell = xray(mats().paint)
  spinnerShell = xray(mats().paint)
  towerShell = xray(mats().paint)
  statorShell = xray(mats().castLight as THREE.MeshStandardMaterial)
  bladeGroups: THREE.Group[] = []
  private lowSpin: THREE.Object3D[] = []
  private highSpin: THREE.Object3D[] = []
  private planets: THREE.Object3D[] = []
  private sun!: THREE.Object3D
  private fans: THREE.Object3D[] = []
  private rollers: THREE.Object3D[] = []
  private yawPinions: THREE.Object3D[] = []
  private upper = new THREE.Group()
  private lower = new THREE.Group()
  private spinner = new THREE.Group()
  private housing = new THREE.Group()
  cable = energyMaterial('#ffe600', 26, 0.1)
  swept: THREE.Mesh
  high = 0

  constructor(detail: 'full' | 'light' = 'full') {
    const M = mats()
    this.head.position.y = REF.hubHeight
    this.root.add(this.head)
    this.head.add(this.inner)

    const part = (
      id: PartId,
      parent: THREE.Object3D,
      anchor: THREE.Vector3,
      out: THREE.Vector3,
      when: [number, number],
    ): Part => {
      const group = new THREE.Group()
      parent.add(group)
      return (this.parts[id] = { id, group, mats: [], anchor, out, when, hl: 0, dim: 0 })
    }
    const own = (p: Part, m: THREE.Material) => {
      const found = p.mats.find((x) => x.m.userData.src === m)
      if (found) return found.m
      const c = m.clone() as THREE.MeshStandardMaterial
      c.userData.src = m
      p.mats.push({ m: c, color: c.color.clone(), env: 1 })
      return c
    }
    const add = (p: Part, g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = p.group) => {
      const mesh = new THREE.Mesh(g, own(p, m))
      mesh.castShadow = true
      mesh.receiveShadow = true
      to.add(mesh)
      return mesh
    }
    const track = (p: Part, x: { mat: THREE.Material }) => {
      const m = x.mat as THREE.MeshStandardMaterial
      p.mats.push({ m, color: m.color.clone(), env: 1 })
      return m
    }
    const sub = (p: Part, list?: THREE.Object3D[]) => {
      const g = new THREE.Group()
      p.group.add(g)
      list?.push(g)
      return g
    }

    /* ---------- Rotor ---------- */
    const hubZ = 3.55
    const blades = part('blades', this.head, v3(0, 9, hubZ), v3(0, 0, 9.4), [0.1, 0.45])
    this.lowSpin.push(blades.group)
    const bg = detail === 'full' ? bladeGeometry(46, 32) : bladeGeometry(22, 18)
    // Lightning receptor and a leading-edge strip give the blade some scale.
    const tipBand = tube([v3(0.02, 18.6, 0.66), v3(0, 19.3, 0.7), v3(-0.05, 19.85, 0.74)], 0.035, 10, 6)
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Group()
      arm.rotation.z = (-i * TAU) / 3
      arm.position.z = hubZ
      const pitcher = new THREE.Group()
      arm.add(pitcher)
      blades.group.add(arm)
      add(blades, bg, M.paint, pitcher)
      add(blades, tipBand, M.steel, pitcher)
      const root = new THREE.CylinderGeometry(0.455, 0.455, 0.14, 40, 1, true)
      root.translate(0, 1.0, 0)
      add(blades, root, M.dark, pitcher)
      this.bladeGroups.push(pitcher)
    }

    const hub = part('hub', this.head, v3(0, 0.2, hubZ + 0.9), v3(0, 0, 6.1), [0.14, 0.5])
    this.lowSpin.push(hub.group)
    const sphere = new THREE.SphereGeometry(0.86, 40, 28)
    sphere.translate(0, 0, hubZ)
    const ports = [0, 1, 2].map((i) => {
      const g = new THREE.CylinderGeometry(0.53, 0.6, 0.55, 36, 1)
      g.translate(0, 0.72, 0)
      g.rotateZ((-i * TAU) / 3)
      g.translate(0, 0, hubZ)
      return g
    })
    add(hub, weld([sphere, ...ports, rod(0.62, hubZ - 0.95, hubZ - 0.4, 40, 0.04)]), M.castLight)
    add(hub, bolts(20, 0.52, hubZ - 0.97, 0.04), M.polished)
    hub.group.add(this.spinner)
    const nose = turned(
      [
        [1.2, 2.82],
        [1.24, 2.95],
        [1.24, 3.75],
        [1.19, 4.15],
        [1.04, 4.52],
        [0.78, 4.84],
        [0.45, 5.05],
        [0.16, 5.13],
        [0.0, 5.14],
      ],
      64,
    )
    const noseMesh = new THREE.Mesh(nose, track(hub, this.spinnerShell))
    noseMesh.castShadow = true
    this.spinner.add(noseMesh)

    const pitch = part('pitch', this.head, v3(0, 0.98, hubZ), v3(0, 0, 6.1), [0.14, 0.5])
    this.lowSpin.push(pitch.group)
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Group()
      arm.rotation.z = (-i * TAU) / 3
      arm.position.z = hubZ
      pitch.group.add(arm)
      const ring = gear(64, 0.5, 0.1, 0.4, false)
      ring.rotateX(Math.PI / 2)
      ring.translate(0, 0.93, 0)
      add(pitch, ring, M.brass, arm)
      const motor = weld([
        (() => {
          const g = new THREE.CylinderGeometry(0.11, 0.11, 0.42, 20)
          g.translate(0.32, 0.6, 0.3)
          return g
        })(),
        (() => {
          const g = new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12)
          g.translate(0.32, 0.88, 0.3)
          return g
        })(),
      ])
      add(pitch, motor, M.yellow, arm)
    }

    /* ---------- Low-speed side ---------- */
    const main = part('mainshaft', this.inner, v3(0, 0.2, 1.55), v3(0, 0, 3.3), [0.22, 0.58])
    this.lowSpin.push(main.group)
    add(
      main,
      turned([
        [0, 2.78],
        [0.76, 2.78],
        [0.78, 2.76],
        [0.78, 2.62],
        [0.74, 2.58],
        [0.5, 2.5],
        [0.44, 2.36],
        [0.42, 1.75],
        [0.36, 1.68],
        [0.34, 0.72],
        [0.3, 0.68],
        [0.3, 0.3],
        [0, 0.3],
      ].map(([r, z]) => [r, z] as [number, number]).reverse(), 56),
      M.polished,
    )
    add(main, bolts(18, 0.64, 2.8, 0.045), M.dark)
    // A painted key makes the slow rotation visible.
    add(main, block(0.09, 0.05, 0.62, 0.02, 0, 0.35, 1.2), M.yellow)

    const bear = part('bearings', this.inner, v3(0, 0.72, 2.05), v3(0, 0, 1.7), [0.28, 0.62])
    ;(
      [
        [2.05, 0.43, 0.8, 0.42],
        [0.98, 0.35, 0.62, 0.34],
      ] as const
    ).forEach(([z, ri, ro, w], k) => {
      const g = new THREE.Group()
      g.position.z = k === 0 ? 0.55 : -0.35
      bear.group.add(g)
      g.userData.base = g.position.z
      g.position.z = 0
      // Housing cut open toward the viewer so the rollers can be seen.
      add(bear, sector(ro - 0.13, ro, 1.25, TAU + 0.0, z - w / 2, z + w / 2, 40), M.cast, g)
      add(bear, sleeve(ri, ri + 0.055, z - w / 2 + 0.03, z + w / 2 - 0.03, 48, 0.01), M.polished, g)
      add(bear, sector(ro - 0.19, ro - 0.13, 1.25, TAU, z - w / 2 + 0.03, z + w / 2 - 0.03, 40), M.polished, g)
      const rr = (ro - 0.19 - ri - 0.055) / 2
      const rc = ri + 0.055 + rr
      const n = Math.floor((TAU * rc) / (rr * 2.35))
      const cage = new THREE.Group()
      g.add(cage)
      this.rollers.push(cage)
      cage.userData.ratio = ri / (ri + ro - 0.19)
      add(
        bear,
        weld(
          Array.from({ length: n }, (_, i) => {
            const r = rod(rr * 0.96, z - w / 2 + 0.06, z + w / 2 - 0.06, 14, 0.015)
            r.translate(Math.cos((i / n) * TAU) * rc, Math.sin((i / n) * TAU) * rc, 0)
            return r
          }),
        ),
        M.steel,
        cage,
      )
      add(
        bear,
        weld([
          block(0.42, 0.5, w, 0.05, 0.62 * (ro / 0.8), -0.72 * (ro / 0.8) - 0.12, z),
          block(0.42, 0.5, w, 0.05, -0.62 * (ro / 0.8), -0.72 * (ro / 0.8) - 0.12, z),
        ]),
        M.cast,
        g,
      )
    })

    /* ---------- Gearbox: planetary stage plus one parallel stage, 43 : 1 ---------- */
    const gb = part('gearbox', this.inner, v3(0, 0.55, -0.4), v3(0, 0, 0), [0.3, 0.6])
    gb.group.add(this.housing)
    const teethRing = 72
    const teethSun = 18
    const teethPlanet = 27
    const mod = 0.68 / teethRing
    add(gb, ringGear(teethRing, 0.68, 0.84, 0.42).translate(0, 0, 0.1), M.steel)
    const carrier = sub(gb, this.lowSpin)
    add(gb, weld([rod(0.3, 0.42, 0.32, 40), sleeve(0.12, 0.56, 0.36, 0.42, 48)]), M.dark, carrier)
    const orbit = (teethSun + teethPlanet) * mod
    const pg = gear(teethPlanet, teethPlanet * mod, 0.34, 0.07, false)
    for (let i = 0; i < 3; i++) {
      const holder = new THREE.Group()
      holder.rotation.z = (i * TAU) / 3
      carrier.add(holder)
      const pivot = new THREE.Group()
      pivot.position.set(orbit, 0, 0.1)
      holder.add(pivot)
      add(gb, pg, M.brass, pivot)
      add(gb, rod(0.07, -0.12, 0.4, 16).translate(orbit, 0, 0), M.polished, holder)
      this.planets.push(pivot)
    }
    this.sun = sub(gb)
    const pinR = (LIFT * 10) / 96
    const bullR = LIFT - pinR
    add(gb, weld([gear(teethSun, teethSun * mod, 0.36, 0.04, false).translate(0, 0, 0.1), rod(0.085, -0.95, 0.2, 24)]), M.polished, this.sun)
    add(gb, gear(86, bullR, 0.26, 0.09).translate(0, 0, -0.72), M.steel, this.sun)
    const pinion = sub(gb, this.highSpin)
    pinion.position.y = LIFT
    add(gb, weld([gear(10, pinR, 0.3, 0.02, false).translate(0, 0, -0.72), rod(0.045, -1.24, -0.5, 18)]), M.polished, pinion)
    const caseMat = track(gb, (this.gearCase = xray(M.cast)))
    const casing = (g: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(g, caseMat)
      m.castShadow = true
      this.housing.add(m)
    }
    casing(
      turned(
        [
          [0.34, 0.62],
          [0.5, 0.6],
          [0.9, 0.42],
          [0.98, 0.38],
          [0.98, -0.2],
          [0.88, -0.26],
          [0.78, -0.34],
        ].reverse() as [number, number][],
        56,
      ),
    )
    casing(
      loft(
        [
          superEllipse(0.78, 0.78, -0.3, 0, 2.2),
          superEllipse(0.76, 0.98, -0.44, 0.18, 3.2),
          superEllipse(0.76, 0.98, -1.12, 0.18, 3.2),
          superEllipse(0.66, 0.86, -1.24, 0.2, 3.2),
        ],
        false,
        true,
      ),
    )
    add(gb, bolts(24, 0.94, 0.44, 0.032), M.polished, this.housing)
    add(gb, weld([block(0.3, 0.34, 0.5, 0.05, 0.98, -0.42, 0.08), block(0.3, 0.34, 0.5, 0.05, -0.98, -0.42, 0.08)]), M.cast, this.housing)

    /* ---------- High-speed side ---------- */
    const brake = part('brake', this.inner, v3(0, LIFT + 0.36, -1.5), v3(0, 0, -1.15), [0.36, 0.66])
    const disc = sub(brake, this.highSpin)
    disc.position.y = LIFT
    const discShape = new THREE.Shape()
    discShape.absarc(0, 0, 0.4, 0, TAU, false)
    const dh = new THREE.Path()
    dh.absarc(0, 0, 0.06, 0, TAU, true)
    discShape.holes.push(dh)
    for (let k = 0; k < 24; k++) {
      const h = new THREE.Path()
      const r = k % 2 ? 0.33 : 0.27
      h.absarc(Math.cos((k / 24) * TAU) * r, Math.sin((k / 24) * TAU) * r, 0.018, 0, TAU, true)
      discShape.holes.push(h)
    }
    add(brake, new THREE.ExtrudeGeometry(discShape, { depth: 0.05, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, -1.53), M.polished, disc)
    add(brake, rod(0.12, -1.6, -1.44, 24), M.dark, disc)
    add(
      brake,
      weld([
        block(0.26, 0.24, 0.11, 0.03, 0.02, LIFT + 0.36, -1.42),
        block(0.26, 0.24, 0.11, 0.03, 0.02, LIFT + 0.36, -1.6),
        block(0.3, 0.1, 0.3, 0.03, 0.02, LIFT + 0.47, -1.51),
      ]),
      M.yellow,
    )

    const hs = part('highshaft', this.inner, v3(0, LIFT + 0.12, -1.95), v3(0, 0, -2.2), [0.4, 0.7])
    const hsg = sub(hs, this.highSpin)
    hsg.position.y = LIFT
    add(hs, weld([rod(0.075, -2.35, -1.25, 24), rod(0.19, -1.78, -1.7, 32), rod(0.19, -2.16, -2.08, 32), bolts(8, 0.15, -1.69, 0.02)]), M.polished, hsg)
    add(hs, sleeve(0.1, 0.15, -2.1, -1.76, 32), M.yellow, hsg)

    const stator = part('stator', this.inner, v3(0, LIFT + 0.72, -3.2), v3(0, 0, -3.7), [0.44, 0.74])
    const sg = sub(stator)
    sg.position.y = LIFT
    const open0 = -0.55
    const open1 = 1.35
    const a0 = open1
    const a1 = TAU + open0
    add(stator, sector(0.47, 0.66, a0, a1, -4.0, -2.75, 48), M.lam, sg)
    // Copper end windings, both sides, following the same cutaway.
    const coils: THREE.BufferGeometry[] = []
    const nCoil = 26
    for (let i = 0; i < nCoil; i++) {
      const a = a0 + 0.06 + ((a1 - a0 - 0.12) * i) / (nCoil - 1)
      const b = a + 0.32
      const p = (ang: number, r: number, z: number) => v3(Math.cos(ang) * r, Math.sin(ang) * r, z)
      if (b < a1) {
        coils.push(tube([p(a, 0.53, -2.76), p(a, 0.55, -2.6), p((a + b) / 2, 0.6, -2.5), p(b, 0.62, -2.6), p(b, 0.6, -2.76)], 0.028, 16, 6))
        coils.push(tube([p(a, 0.53, -3.99), p(a, 0.55, -4.12), p((a + b) / 2, 0.6, -4.22), p(b, 0.62, -4.12), p(b, 0.6, -3.99)], 0.028, 16, 6))
      }
    }
    add(stator, weld(coils), M.copper, sg)
    const slots = Array.from({ length: 20 }, (_, i) => {
      const a = a0 + 0.12 + ((a1 - a0 - 0.24) * i) / 19
      return block(0.03, 0.05, 1.3, 0.01, 0, 0, 0).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * 0.475, Math.sin(a) * 0.475, -3.375)
    })
    add(stator, weld(slots), M.copper, sg)
    const jacket = track(stator, this.statorShell)
    const fins: THREE.BufferGeometry[] = [sector(0.68, 0.74, a0, a1, -4.3, -2.42, 48)]
    for (let i = 0; i < 26; i++) {
      const a = a0 + 0.05 + ((a1 - a0 - 0.1) * i) / 25
      fins.push(block(0.02, 0.09, 1.7, 0.008).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * 0.775, Math.sin(a) * 0.775, -3.36))
    }
    fins.push(sector(0.12, 0.74, a0, a1, -4.36, -4.3, 48))
    const jm = new THREE.Mesh(weld(fins), jacket)
    jm.castShadow = true
    sg.add(jm)
    add(stator, weld([block(0.34, 0.3, 1.3, 0.04, 0.5, -0.86, -3.36), block(0.34, 0.3, 1.3, 0.04, -0.5, -0.86, -3.36)]), M.cast, sg)

    const gr = part('genrotor', this.inner, v3(0, LIFT + 0.2, -3.4), v3(0, 0, -7.3), [0.5, 0.8])
    const grg = sub(gr, this.highSpin)
    grg.position.y = LIFT
    add(gr, weld([rod(0.075, -4.55, -2.3, 24), rod(0.32, -3.98, -2.78, 48, 0.03)]), M.steel, grg)
    for (let i = 0; i < 4; i++) {
      const c = (i * TAU) / 4
      add(gr, sector(0.32, 0.435, c - 0.6, c + 0.6, -3.95, -2.8, 14), i % 2 ? M.magS : M.magN, grg)
    }
    add(gr, weld([sleeve(0.075, 0.14, -4.44, -4.34, 24), sleeve(0.075, 0.14, -2.52, -2.42, 24)]), M.brass, grg)

    /* ---------- Services ---------- */
    const cool = part('cooling', this.inner, v3(0, 1.15, -4.55), v3(0, 0.6, -4.4), [0.5, 0.78])
    const rad: THREE.BufferGeometry[] = [block(1.7, 0.08, 0.34, 0.02, 0, 0.72, -4.68), block(1.7, 0.08, 0.34, 0.02, 0, 1.52, -4.68)]
    for (let i = 0; i < 30; i++) rad.push(block(0.012, 0.76, 0.28, 0.004, -0.82 + (i * 1.64) / 29, 1.12, -4.68))
    add(cool, weld(rad), M.steel)
    for (const x of [-0.42, 0.42]) {
      const ring = sleeve(0.33, 0.37, -4.96, -4.86, 40, 0.01)
      ring.translate(x, 1.12, 0)
      add(cool, ring, M.dark)
      const f = new THREE.Group()
      f.position.set(x, 1.12, -4.91)
      cool.group.add(f)
      this.fans.push(f)
      add(
        cool,
        weld([
          rod(0.07, -0.05, 0.05, 18, 0.01),
          ...Array.from({ length: 7 }, (_, i) =>
            block(0.11, 0.26, 0.012, 0.004).rotateY(0.5).translate(0, 0.18, 0).rotateZ((i / 7) * TAU),
          ),
        ]),
        M.castLight,
        f,
      )
    }
    add(cool, tube([v3(0.55, 0.8, -4.55), v3(0.72, 0.4, -4.3), v3(0.72, -0.1, -3.4), v3(0.6, -0.35, -2.4), v3(0.7, -0.4, -1.0)], 0.045, 40, 8), M.castLight)

    const el = part('electrical', this.inner, v3(-0.9, 0.35, -2.1), v3(0, -2.5, -1.9), [0.54, 0.82])
    add(el, weld([block(0.42, 1.3, 1.5, 0.03, -1.12, 0.1, -2.35), block(0.05, 1.1, 0.02, 0.005, -0.9, 0.1, -2.35)]), M.castLight)
    add(el, weld([block(0.015, 1.12, 0.68, 0.01, -0.9, 0.1, -2.72), block(0.015, 1.12, 0.68, 0.01, -0.9, 0.1, -1.98)]), M.dark)
    ;[-0.07, 0, 0.07].forEach((o, i) =>
      add(
        el,
        tube([v3(-0.35 + o, 0.3, -4.1), v3(-0.6 + o, -0.35, -3.6), v3(-0.75 + o, -0.62, -2.6), v3(-0.5 + o, -0.78, -1.0), v3(-0.1 + o, -0.95, -0.12), v3(o, -1.6, 0)], 0.032, 46, 8),
        i === 0 ? M.rubber : i === 1 ? M.yellow : M.dark,
      ),
    )
    const glow = new THREE.Mesh(
      tube([v3(-0.35, 0.36, -4.1), v3(-0.6, -0.29, -3.6), v3(-0.75, -0.56, -2.6), v3(-0.5, -0.72, -1.0), v3(-0.1, -0.89, -0.12), v3(0, -1.6, 0), v3(0, -20, 0), v3(0, -REF.hubHeight - 0.5, 0)], 0.06, 160, 6),
      this.cable.mat,
    )
    glow.renderOrder = 5
    this.head.add(glow)
    this.cableMesh = glow

    /* ---------- Structure ---------- */
    const frame = part('frame', this.inner, v3(0, -1, 0), v3(0, -1.9, 0), [0.18, 0.5])
    add(
      frame,
      weld([
        block(0.34, 0.42, 6.6, 0.05, 0.82, -1.12, -1.0),
        block(0.34, 0.42, 6.6, 0.05, -0.82, -1.12, -1.0),
        block(1.7, 0.36, 0.4, 0.05, 0, -1.12, 2.1),
        block(1.7, 0.36, 0.34, 0.05, 0, -1.12, -1.7),
        block(1.7, 0.36, 0.34, 0.05, 0, -1.12, -4.1),
      ]),
      M.cast,
    )

    const yaw = part('yaw', this.inner, v3(0.9, -1.45, 0.75), v3(0, -3.0, 0), [0.2, 0.5])
    const yr = gear(110, 1.02, 0.16, 0.82, false)
    yr.rotateX(Math.PI / 2)
    yr.translate(0, -1.62, 0)
    add(yaw, yr, M.steel)
    for (const [x, z] of [
      [0.92, 0.72],
      [-0.92, 0.72],
      [0.92, -0.72],
      [-0.92, -0.72],
    ] as const) {
      const p = new THREE.Group()
      p.position.set(x, 0, z)
      yaw.group.add(p)
      const pin = gear(14, 0.13, 0.18, 0.03, false)
      pin.rotateX(Math.PI / 2)
      pin.translate(0, -1.62, 0)
      add(yaw, pin, M.brass, p)
      this.yawPinions.push(p)
      const mot = new THREE.CylinderGeometry(0.15, 0.15, 0.55, 22)
      mot.translate(x, -1.18, z)
      add(yaw, mot, M.yellow)
    }

    const nac = part('nacelle', this.head, v3(0.4, 1.5, -2.2), v3(0, 0, 0), [0, 0.3])
    nac.group.add(this.upper, this.lower)
    const prof: [number, number, number, number, number][] = [
      // z, half width, half height, y, exponent
      [2.76, 1.2, 1.2, 0, 2.1],
      [2.5, 1.36, 1.38, 0.02, 2.5],
      [1.9, 1.52, 1.58, 0.06, 3.4],
      [0.8, 1.58, 1.68, 0.1, 4.4],
      [-3.2, 1.58, 1.7, 0.14, 4.6],
      [-4.6, 1.52, 1.62, 0.18, 4.4],
      [-5.15, 1.42, 1.46, 0.22, 4],
      [-5.3, 1.28, 1.3, 0.24, 3.6],
    ]
    const half = (top: boolean) => {
      // Same outline for both halves, split along a horizontal joint.
      const rings = prof.map(([z, hw, hh, y, e]) => {
        const full = superEllipse(hw, hh, z, y, e, 96)
        const cut = full.slice(0, 49) // 0..pi, upper half
        const ring = top ? cut : full.slice(48).concat(full[0]!)
        return ring
      })
      return openLoft(rings.reverse())
    }
    const shellMat = track(nac, this.shell)
    for (const [g, t] of [
      [this.upper, true],
      [this.lower, false],
    ] as const) {
      const m = new THREE.Mesh(half(t), shellMat)
      m.castShadow = true
      m.receiveShadow = true
      m.renderOrder = 3
      g.add(m)
    }
    const capG = loft([superEllipse(1.28, 1.3, -5.3, 0.24, 3.6, 48), superEllipse(1.2, 1.22, -5.34, 0.24, 3.6, 48)], false, true)
    const cap = new THREE.Mesh(capG, shellMat)
    cap.renderOrder = 3
    this.upper.add(cap)
    add(
      nac,
      weld([
        block(1.05, 0.06, 1.3, 0.02, 0, 1.86, -1.5),
        bar(v3(0, 1.8, -4.5), v3(0, 2.7, -4.5), 0.03, 10),
        bar(v3(-0.42, 2.62, -4.5), v3(0.42, 2.62, -4.5), 0.022, 8),
        bar(v3(0.42, 2.62, -4.5), v3(0.42, 2.86, -4.5), 0.018, 8),
        bar(v3(-0.42, 2.62, -4.5), v3(-0.42, 2.84, -4.5), 0.018, 8),
        block(0.02, 0.16, 0.36, 0.005, -0.42, 2.9, -4.62),
        ...[0, 1, 2].map((i) => new THREE.SphereGeometry(0.05, 10, 8).translate(0.42 + Math.cos((i * TAU) / 3) * 0.13, 2.88, -4.5 + Math.sin((i * TAU) / 3) * 0.13)),
      ]),
      M.dark,
      this.upper,
    )
    // Louvres on the flanks
    add(
      nac,
      weld(
        [1, -1].flatMap((sx) =>
          Array.from({ length: 6 }, (_, i) => block(0.03, 0.045, 1.1, 0.01, sx * 1.585, 0.75 - i * 0.12, -3.5)),
        ),
      ),
      M.dark,
      this.upper,
    )

    const tower = part('tower', this.root, v3(1.3, 20, 0), v3(0, 0, 0), [0, 0.1])
    const top = REF.hubHeight - 1.62
    const tr = (y: number) => lerp(1.62, 1.04, y / top)
    const tg = new THREE.CylinderGeometry(tr(top), tr(0), top, 64, 24, true)
    tg.translate(0, top / 2, 0)
    const tm = new THREE.Mesh(tg, track(tower, this.towerShell))
    tm.castShadow = true
    tm.receiveShadow = true
    tower.group.add(tm)
    const flanges = [0.2, top / 3, (top * 2) / 3, top - 0.1].map((y) => {
      const g = new THREE.TorusGeometry(tr(y) + 0.015, 0.045, 8, 64)
      g.rotateX(Math.PI / 2)
      g.translate(0, y, 0)
      return g
    })
    add(tower, weld(flanges), M.steel)
    add(
      tower,
      weld([
        block(0.95, 2.1, 0.16, 0.12, 0, 2.2, tr(2) - 0.02),
        block(1.3, 0.1, 1.2, 0.02, 0, 1.05, tr(2) + 0.5),
        ...[0, 1, 2, 3].map((i) => block(1.0, 0.06, 0.26, 0.01, 0, 0.84 - i * 0.21, tr(2) + 1.18 + i * 0.26)),
      ]),
      M.dark,
    )

    const found = part('foundation', this.root, v3(4.5, -1.2, 0), v3(0, 0, 0), [0, 0.1])
    const ped = new THREE.CylinderGeometry(2.4, 2.6, 0.9, 48)
    ped.translate(0, -0.18, 0)
    const cone = new THREE.CylinderGeometry(2.9, 6.6, 1.5, 48)
    cone.translate(0, -1.35, 0)
    const slab = new THREE.CylinderGeometry(6.8, 6.8, 0.7, 48)
    slab.translate(0, -2.4, 0)
    add(found, weld([ped, cone, slab]), M.concrete)
    const cage: THREE.BufferGeometry[] = []
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU
      cage.push(bar(v3(Math.cos(a) * 1.85, 0.42, Math.sin(a) * 1.85), v3(Math.cos(a) * 1.85, 0.12, Math.sin(a) * 1.85), 0.05, 6))
    }
    add(found, weld(cage), M.steel)

    /* A faint disc that appears as the blades speed up */
    this.swept = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 19.9, 96, 1),
      new THREE.MeshBasicMaterial({ color: '#cfe6ff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    )
    this.swept.position.z = hubZ + 0.25
    this.head.add(this.swept)
  }

  gearCase!: ReturnType<typeof xray>
  cableMesh!: THREE.Mesh

  /** Place every part for an explosion factor of 0 to 1. */
  explode(e: number) {
    for (const p of Object.values(this.parts)) {
      const t = THREE.MathUtils.smoothstep(e, p.when[0], p.when[1])
      if (p.id === 'nacelle') {
        this.upper.position.set(0, 3.3 * t, 0)
        this.lower.position.set(0, -3.1 * t, 0)
        continue
      }
      if (p.id === 'tower' || p.id === 'foundation') continue
      p.group.position.set(p.out.x * t, p.out.y * t, p.out.z * t)
      if (p.id === 'blades') this.bladeGroups.forEach((b) => (b.position.y = 1.3 * t))
      if (p.id === 'hub') this.spinner.position.z = 1.9 * THREE.MathUtils.smoothstep(e, 0.05, 0.3)
      if (p.id === 'bearings') p.group.children.forEach((g) => (g.position.z = (g.userData.base ?? 0) * t))
      if (p.id === 'gearbox') this.housing.position.y = 0
    }
  }

  /** Turn everything. `angle` is the rotor angle, `dt` advances the fast shafts. */
  spin(angle: number, omega: number, dt: number, pitchDeg: number) {
    for (const o of this.lowSpin) o.rotation.z = -angle
    // The fast shaft really turns 43 times per rotor turn. Drawn at that speed it
    // would strobe, so its visible speed is capped.
    const cap = 11
    this.high += THREE.MathUtils.clamp(omega * REF.gear, -cap, cap) * dt
    for (const o of this.highSpin) o.rotation.z = -this.high
    this.sun.rotation.z = -angle * 5
    for (const p of this.planets) p.rotation.z = angle * (72 / 27)
    for (const r of this.rollers) r.rotation.z = -angle * (r.userData.ratio as number)
    for (const f of this.fans) f.rotation.z += dt * 9
    const pr = (pitchDeg * Math.PI) / 180
    for (const b of this.bladeGroups) b.rotation.y = -pr
    ;(this.swept.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp((Math.abs(omega) - 1.2) / 4, 0, 1) * 0.05
  }

  /** Brighten one part and quieten the rest. */
  focus(ids: PartId[] | null, dt: number) {
    const k = 1 - Math.exp(-dt / 0.18)
    for (const p of Object.values(this.parts)) {
      const on = ids?.includes(p.id) ?? false
      const hl = on ? 1 : 0
      const dim = ids && !on ? 1 : 0
      if (Math.abs(p.hl - hl) + Math.abs(p.dim - dim) < 0.002) continue
      p.hl += (hl - p.hl) * k
      p.dim += (dim - p.dim) * k
      for (const { m, color } of p.mats) {
        m.color.copy(color).multiplyScalar(1 - 0.72 * p.dim)
        m.envMapIntensity = 1 - 0.62 * p.dim
        m.emissive.setRGB(0, 0.55 * p.hl * 0.085, 0.8 * p.hl * 0.085)
      }
    }
  }
}

/** Loft for open strips (the two halves of the nacelle). */
function openLoft(rings: THREE.Vector3[][]): THREE.BufferGeometry {
  const n = rings[0]!.length
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  rings.forEach((r, j) =>
    r.forEach((p, i) => {
      pos.push(p.x, p.y, p.z)
      uv.push(i / (n - 1), j / (rings.length - 1))
    }),
  )
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i
      idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** One low-detail turbine as two geometries: standing part and rotor. */
export function lightTurbine() {
  const top = REF.hubHeight
  const tower = new THREE.CylinderGeometry(1.0, 1.6, top - 1.4, 18, 1)
  tower.translate(0, (top - 1.4) / 2, 0)
  const nac = loft(
    [superEllipse(1.2, 1.2, 2.7, 0, 2.4, 16), superEllipse(1.55, 1.6, 1.6, 0.05, 4, 16), superEllipse(1.55, 1.65, -4.4, 0.15, 4, 16), superEllipse(1.2, 1.25, -5.2, 0.2, 3.5, 16)],
    true,
    true,
  )
  nac.translate(0, top, 0)
  const body = weld([tower, nac])
  const b = bladeGeometry(12, 10)
  const cone = turned(
    [
      [0, 5.1],
      [0.8, 4.8],
      [1.2, 4.1],
      [1.22, 2.9],
      [0, 2.9],
    ].reverse() as [number, number][],
    18,
  )
  const rotor = weld([
    cone,
    ...[0, 1, 2].map((i) => b.clone().rotateZ((-i * TAU) / 3).translate(0, 0, 3.55)),
  ])
  return { body, rotor }
}
