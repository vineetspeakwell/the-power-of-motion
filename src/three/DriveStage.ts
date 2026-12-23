import * as THREE from 'three'
import { driveNow, stageRatio, TEETH } from '@/core/drive'
import { engine } from '@/core/engine'
import { clamp, ease, smooth, TAU } from '@/core/physics'
import { pointer } from '@/core/pointer'
import { rotor } from '@/core/rotorControl'
import { sim } from '@/core/sim'
import { ui } from '@/core/store'
import { views } from '@/core/views'
import { bladeGeometry, block, bolts, gear, loft, rod, sector, sleeve, superEllipse, tube, turned, v3, weld } from './geo'
import { disposeTree, energyMaterial, mats, xray } from './materials'
import { fitFov, mixPose, pose, put, Rig } from './rig'
import { makeStudio } from './studio'
import type { StageFactory } from './stage-types'

/** Distance between the two shaft lines */
const C = 1.75
const ROTOR_Z = 8.1
const R = 3.3

/**
 * "Follow the Force": a see-through drivetrain laid out in a line, rotor on the
 * left, generator on the right, with a gear train that is really cut to ratio.
 */
const create: StageFactory = async (gl, tier, step) => {
  const M = mats()
  const st = makeStudio(gl, tier, { floor: -4.15, size: 12, glow: '#0a4a7d' })
  const { scene } = st
  await step('Machining the gears')

  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = scene) => {
    const o = new THREE.Mesh(g, m)
    o.castShadow = o.receiveShadow = true
    parent.add(o)
    return o
  }
  const low = new THREE.Group() // rotor, main shaft, first wheel
  const mid = new THREE.Group() // lay shaft
  const high = new THREE.Group() // output shaft and generator rotor
  mid.position.y = -C
  scene.add(low, mid, high)

  /* Rotor, scaled to fit beside the machinery */
  const s = R / 20
  const bg = bladeGeometry(34, 24)
  for (let i = 0; i < 3; i++) {
    const b = mesh(bg, M.paint, low)
    b.scale.set(s * 1.55, s, s * 1.55)
    b.rotation.z = (-i * TAU) / 3
    b.position.z = ROTOR_Z
  }
  mesh(turned([[0.4, 7.45], [0.46, 7.5], [0.46, 8.2], [0.4, 8.5], [0.25, 8.78], [0.0, 8.9]], 40), M.paint, low)

  /* Shafts, with a painted key so rotation can be seen */
  mesh(weld([rod(0.32, 1.25, 7.55, 40, 0.03), rod(0.56, 7.2, 7.42, 40, 0.03), rod(0.42, 1.95, 2.25, 40, 0.03)]), M.polished, low)
  mesh(weld([0, 1, 2].map((i) => block(0.07, 0.05, 1.05, 0.02).translate(0, 0.325, 2.95 + i * 1.75))), M.yellow, low)
  mesh(rod(0.2, -0.75, 2.35, 28, 0.02), M.polished, mid)
  mesh(weld([block(0.06, 0.04, 0.42, 0.015, 0, 0.205, 0.95)]), M.yellow, mid)
  mesh(weld([rod(0.13, -6.9, 0.55, 28, 0.02), rod(0.3, -1.95, -1.82, 32), rod(0.3, -2.45, -2.32, 32), bolts(8, 0.24, -1.79, 0.028)]), M.polished, high)
  mesh(sleeve(0.15, 0.24, -2.34, -1.92, 32), M.yellow, high)
  mesh(weld([block(0.05, 0.035, 0.9, 0.012, 0, 0.133, -1.15)]), M.yellow, high)

  /* Bearings on pedestals */
  const ped = (z: number, y: number, r: number, h: number) => {
    const y0 = y - h
    return weld([
      sector(r + 0.02, r + 0.2, 1.15, TAU - 0.02, z - 0.15, z + 0.15, 32),
      sleeve(r, r + 0.055, z - 0.13, z + 0.13, 36, 0.01),
      block(0.36, h - r - 0.05, 0.24, 0.03, 0, y0 + (h - r - 0.05) / 2, z),
      block(1.0, 0.12, 0.42, 0.03, 0, y0 + 0.06, z),
    ])
  }
  const floorY = -4.15
  mesh(weld([ped(6.55, 0, 0.33, 0 - floorY), ped(3.6, 0, 0.33, 0 - floorY), ped(-0.6, -C, 0.2, -C - floorY), ped(2.3, -C, 0.2, -C - floorY), ped(-1.35, 0, 0.14, 0 - floorY)]), M.cast)
  for (const [z, y, r] of [[6.55, 0, 0.33], [3.6, 0, 0.33]] as const) {
    const n = 14
    mesh(weld(Array.from({ length: n }, (_, i) => rod(0.045, z - 0.12, z + 0.12, 10, 0.01).translate(Math.cos((i / n) * TAU) * (r + 0.105), Math.sin((i / n) * TAU) * (r + 0.105) + y, 0))), M.polished)
  }

  /* Gears, rebuilt whenever the ratio changes */
  const g1 = mesh(new THREE.BufferGeometry(), M.steel, low)
  const p1 = mesh(new THREE.BufferGeometry(), M.brass, mid)
  const g2 = mesh(new THREE.BufferGeometry(), M.steel, mid)
  const p2 = mesh(new THREE.BufferGeometry(), M.brass, high)
  g1.position.z = p1.position.z = 1.6
  g2.position.z = p2.position.z = 0.1
  let cut = 0
  const build = (pinion: number) => {
    cut = pinion
    const nw = TEETH - pinion
    const rw = (C * nw) / TEETH
    const rp = (C * pinion) / TEETH
    for (const [m, n, r, w, b] of [[g1, nw, rw, 0.44, 0.33], [p1, pinion, rp, 0.52, 0.03], [g2, nw, rw, 0.38, 0.2], [p2, pinion, rp, 0.46, 0.03]] as const) {
      m.geometry.dispose()
      m.geometry = gear(n, r, w, Math.min(b, r * 0.6), r > 0.9)
    }
  }
  build(views.drive.pinion)

  await step('Winding the generator')
  /* Generator, cut open toward the viewer */
  const gz0 = -6.2
  const gz1 = -3.35
  const o0 = -0.55
  const a0 = 1.35
  const a1 = TAU + o0
  mesh(sector(0.95, 1.32, a0, a1, gz0 + 0.35, gz1 - 0.35, 56), M.lam)
  const jacket = xray(M.castLight)
  jacket.u.uSolid.value = 0.85
  mesh(weld([sector(1.36, 1.46, a0, a1, gz0, gz1, 56), sector(0.2, 1.46, a0, a1, gz0 - 0.08, gz0, 48), ...Array.from({ length: 22 }, (_, i) => {
    const a = a0 + 0.08 + ((a1 - a0 - 0.16) * i) / 21
    return block(0.04, 0.14, gz1 - gz0 - 0.2, 0.012).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * 1.52, Math.sin(a) * 1.52, (gz0 + gz1) / 2)
  })]), jacket.mat)
  const coilMat = M.copper.clone()
  const coils: THREE.BufferGeometry[] = []
  const P = (a: number, r: number, z: number) => v3(Math.cos(a) * r, Math.sin(a) * r, z)
  for (let i = 0; i < 24; i++) {
    const a = a0 + 0.08 + ((a1 - a0 - 0.5) * i) / 23
    const b = a + 0.34
    for (const [z, q] of [[gz1 - 0.35, 1], [gz0 + 0.35, -1]] as const)
      coils.push(tube([P(a, 1.06, z), P(a, 1.1, z + 0.2 * q), P((a + b) / 2, 1.18, z + 0.34 * q), P(b, 1.24, z + 0.2 * q), P(b, 1.2, z)], 0.045, 16, 6))
  }
  mesh(weld(coils), coilMat)
  mesh(weld([block(0.5, 1.6, 2.3, 0.05, 0.8, -2.25, (gz0 + gz1) / 2), block(0.5, 1.6, 2.3, 0.05, -0.8, -2.25, (gz0 + gz1) / 2), block(2.5, 0.16, 2.8, 0.04, 0, floorY + 0.08, (gz0 + gz1) / 2), block(0.5, 1.0, 0.36, 0.05, 0.8, -3.5, -5.6), block(0.5, 1.0, 0.36, 0.05, -0.8, -3.5, -5.6), block(0.5, 1.0, 0.36, 0.05, 0.8, -3.5, -3.95), block(0.5, 1.0, 0.36, 0.05, -0.8, -3.5, -3.95)]), M.cast)
  mesh(rod(0.62, gz0 + 0.38, gz1 - 0.38, 48, 0.03), M.dark, high)
  for (let i = 0; i < 4; i++) {
    const c = (i * TAU) / 4
    mesh(sector(0.62, 0.88, c - 0.58, c + 0.58, gz0 + 0.42, gz1 - 0.42, 14), i % 2 ? M.magS : M.magN, high)
  }

  /* Output shown as a stack of glass discs that fill with light */
  const lamps: THREE.MeshStandardMaterial[] = []
  const zL = -8.15
  mesh(weld([rod(0.62, 0, 0.18, 40, 0.03).rotateX(-Math.PI / 2).translate(0, floorY, zL), rod(0.07, 0, 5.6, 16).rotateX(-Math.PI / 2).translate(0, floorY, zL)]), M.dark)
  for (let i = 0; i < 10; i++) {
    const m = new THREE.MeshStandardMaterial({ color: '#17304d', roughness: 0.15, metalness: 0.1, emissive: '#FFE600', emissiveIntensity: 0, transparent: true, opacity: 0.92 })
    lamps.push(m)
    mesh(rod(0.42, 0, 0.32, 40, 0.07).rotateX(-Math.PI / 2).translate(0, floorY + 0.5 + i * 0.47, zL), m)
  }
  const wire = energyMaterial('#ffe600', 5, 0.1)
  const path = [v3(0, -1.3, gz0 + 0.5), v3(0.1, -2.6, gz0 - 0.1), v3(0.2, floorY + 0.25, gz0 - 0.7), v3(0, floorY + 0.16, zL + 0.3)]
  mesh(tube(path, 0.055, 40, 8), M.rubber)
  const glow = new THREE.Mesh(tube(path, 0.085, 60, 8), wire.mat)
  scene.add(glow)

  /* Glass housing over the drivetrain */
  const shell = xray(M.paint)
  shell.u.uSolid.value = 0
  const rings = ([[6.9, 0.9, 0.95, 0, 2.4], [6.5, 1.9, 1.75, -0.35, 2.8], [5.2, 2.45, 2.75, -0.95, 3.6], [2.8, 2.5, 2.95, -1.0, 4], [-6.0, 2.5, 2.95, -1.0, 4], [-6.9, 2.2, 2.6, -0.95, 3.6], [-7.1, 1.7, 2.1, -0.9, 3]] as const).map(([z, w, h, y, e]) => superEllipse(w, h, z, y, e, 56))
  const hull = new THREE.Mesh(loft(rings, false, true), shell.mat)
  hull.renderOrder = 4
  scene.add(hull)

  const rig = new Rig()
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -ROTOR_Z)
  const hit = v3()
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  let cam: THREE.PerspectiveCamera | null = null
  let a = 0
  let ts = 1
  let phase = 0
  let built = 0

  const probe = (x: number, y: number) => {
    if (!cam) return null
    ndc.set((x / engine.vw) * 2 - 1, 1 - (y / engine.vh) * 2)
    ray.setFromCamera(ndc, cam)
    if (!ray.ray.intersectPlane(plane, hit)) return null
    return { a: Math.atan2(hit.x, hit.y), r: Math.hypot(hit.x, hit.y) / R }
  }

  return {
    scene,
    update(f) {
      const { dt } = f
      cam = f.camera
      const t = engine.track('drive')
      const D = views.drive
      rotor.probe = probe
      rotor.enabled = t.cover > 0.5 && !ui().guideOpen
      if (D.pinion !== cut && f.t - built > 0.05) {
        built = f.t
        build(D.pinion)
      }

      // Wind-driven motion is shown slowed so the fast side can be followed.
      // Hand-driven motion is shown as it is.
      const hand = sim.manual
      const want = hand || !D.slow ? 1 : 1 / 15
      ts += (want - ts) * ease(dt, 0.3)
      if (!ui().paused) {
        if (hand) a = sim.angle
        else a += sim.omega * dt * ts
      }
      const k = stageRatio(cut)
      low.rotation.z = -a
      // Meshing gears turn opposite ways. The half-tooth offset keeps teeth between teeth.
      const lay = a * k
      mid.rotation.z = lay
      p1.rotation.z = Math.PI / 2 + Math.PI / cut
      g1.rotation.z = -Math.PI / 2
      const out = lay * k
      high.rotation.z = -out
      g2.rotation.z = Math.PI / 2
      p2.rotation.z = -Math.PI / 2 + Math.PI / cut

      const d = driveNow()
      const e = clamp(d.pOut / 500, 0, 1)
      lamps.forEach((m, i) => {
        const on = smooth(i / 10, (i + 1) / 10, e + 0.001) * (e > 0.004 ? 1 : 0)
        m.emissiveIntensity += (on * 2.6 - m.emissiveIntensity) * ease(dt, 0.15)
      })
      coilMat.emissive.setRGB(0.9, 0.42, 0.05).multiplyScalar(e * 0.55)
      phase += dt * (0.2 + e * 1.6)
      wire.u.uPhase.value = phase
      wire.u.uPower.value = e

      const intro = 1 - smooth(0.02, 0.42, t.p)
      const yaw = 0.2 + D.yaw + pointer.sx * 0.06 + intro * 0.34
      const pit = 0.13 + pointer.sy * 0.03
      const dist = 23.5
      const tgt = v3(0, -0.9, 0.15)
      const wide = pose(tgt.clone().add(v3(Math.cos(yaw) * Math.cos(pit), Math.sin(pit), Math.sin(yaw) * Math.cos(pit)).multiplyScalar(dist)), tgt, fitFov(34, f.aspect, 43), 0.5, f.portrait ? 0.37 : 0.41 + intro * 0.17)
      rig.apply(f.camera, mixPose(wide, wide, 0), dt, f.w, f.h, 0.16, 0.5, 400)
      st.light(f, dist, 0.6)

      put('drive:in', v3(0, 0, 5.1), f.camera, f.w, f.h)
      put('drive:gear', v3(0, 0, 0.9), f.camera, f.w, f.h)
      put('drive:out', v3(0, 0, -2.1), f.camera, f.w, f.h)
      put('drive:gen', v3(0, 0, -4.8), f.camera, f.w, f.h)
      put('drive:hub', v3(0, 0, ROTOR_Z), f.camera, f.w, f.h)
      put('drive:tip', v3(0, R, ROTOR_Z), f.camera, f.w, f.h)
      put('drive:base', v3(0, floorY, 0), f.camera, f.w, f.h)
    },
    look: () => ({ bloom: 0.42, exposure: 1, vignette: 0.5 }),
    dispose() {
      disposeTree(scene)
      st.dispose()
    },
  }
}
export default create
