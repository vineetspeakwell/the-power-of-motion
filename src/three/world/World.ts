import * as THREE from 'three'
import { engine } from '@/core/engine'
import { clamp, ease, homeKW, lerp, REF, smooth, TAU } from '@/core/physics'
import { pointer } from '@/core/pointer'
import { rotor } from '@/core/rotorControl'
import { sim } from '@/core/sim'
import { ui } from '@/core/store'
import { explodeGoal } from '@/core/scroll'
import { views } from '@/core/views'
import { sound } from '@/core/audio'
import { rng, v3 } from '../geo'
import { glowSprite, shared, studioEnv, disposeTree, energyMaterial } from '../materials'
import { fitFov, mixPose, pose, put, Rig, track } from '../rig'
import type { Frame, Pose, StageFactory } from '../stage-types'
import { lightTurbine, Turbine, type PartId } from '../turbine'
import { blendLook, cloneLook, LOOKS, makeMountains, makeSky, skyUniforms, sunDir, type LookId } from './sky'
import { atmos, groundH, makeGrass, makeLine, makeTerrain, makeTown, makeTrees } from './terrain'
import { Lightning, makeDial, makeRain, WindField } from './effects'

const YAW = -0.36
const Y = new THREE.Vector3(0, 1, 0)

/** Head space to world space */
const H = (x: number, y: number, z: number) => v3(x, y, z).applyAxisAngle(Y, YAW).add(v3(0, REF.hubHeight, 0))
const HUB = H(0, 0, 3.55)
const AXIS = v3(0, 0, 1).applyAxisAngle(Y, YAW)
const RIGHT = v3(1, 0, 0).applyAxisAngle(Y, YAW)

/** Places for the rest of the wind farm. The first few fill the simulator. */
const SLOTS: [number, number][] = [
  [-74, -34], [80, -52], [-150, -66], [154, -88], [-46, -112], [70, -138], [-112, -142], [232, -62], [-228, -46], [142, -176],
  [-196, -152], [304, -124], [-300, -112], [216, -198], [-262, -216], [372, -48], [-384, -66], [332, -238], [-352, -252],
]
const HERO_SLOTS = [3, 7, 8, 11, 12, 14, 15, 17]
const FINALE_SLOTS = [0, 1, 2, 3, 7, 8, 9, 11, 12, 13]

/** Where the camera goes when a component is chosen. */
const CLOSE: Record<string, [THREE.Vector3, THREE.Vector3, number]> = {
  blades: [v3(26, 50, 46), v3(-1, 47, 3), 38],
  hub: [H(5.6, 1.9, 9.6), H(0, 0, 3.5), 32],
  pitch: [H(3.6, 2.7, 7.9), H(0, 0.62, 3.55), 30],
  mainshaft: [H(6.4, 2.8, 1.9), H(0, 0.05, 1.45), 30],
  bearings: [H(4.6, 2.6, 0.7), H(0, 0.1, 1.5), 30],
  gearbox: [H(5.0, 2.3, 0.9), H(0, 0.2, -0.35), 30],
  brake: [H(3.3, 2.1, -0.2), H(0, 0.68, -1.5), 28],
  generator: [H(5.4, 2.9, -1.2), H(0, 0.55, -3.3), 30],
  nacelle: [H(13.5, 6.2, -3.6), H(0, 0.3, -1.2), 34],
  yaw: [H(6.6, -2.7, -4.2), H(0, -1.4, 0), 30],
  tower: [v3(36, 13, 54), v3(0, 20, 0), 40],
  cables: [H(-6.4, 2.0, -0.4), H(-0.5, -0.35, -2.1), 32],
  foundation: [v3(17, 4.4, 23), v3(0, -0.6, 0), 34],
}
/** Anatomy entries that are made of more than one assembly */
export const PART_GROUPS: Record<string, PartId[]> = {
  generator: ['genrotor', 'stator'],
  cables: ['electrical'],
  housing: ['nacelle'],
}
const groupOf = (id: string): PartId[] => PART_GROUPS[id] ?? [id as PartId]

const create: StageFactory = async (gl, tier, step) => {
  const high = tier === 'high'
  const low = tier === 'low'
  const scene = new THREE.Scene()
  const envSky = studioEnv(gl, 'sky')
  const envStudio = studioEnv(gl, 'studio')
  scene.environment = envSky

  const u = skyUniforms()
  const look = cloneLook(LOOKS.dawn)
  const sun = v3()

  await step('Painting the sky')
  const land = new THREE.Group()
  scene.add(land)
  const sky = makeSky(u, high ? 5 : low ? 3 : 4)
  scene.add(sky)
  land.add(makeMountains(u, high))

  await step('Raising the landscape')
  const terrain = makeTerrain(u, !low)
  land.add(terrain.mesh)
  const grass = makeGrass(u, high ? 42000 : low ? 7000 : 20000)
  land.add(grass.mesh)
  land.add(makeTrees(u, low ? 220 : 520))
  const town = makeTown(u, low ? 170 : 300)
  land.add(town.group)
  const line = makeLine(u)
  land.add(line.group)

  await step('Shaping the blades')
  const turbine = new Turbine(low ? 'light' : 'full')
  turbine.head.rotation.y = YAW
  scene.add(turbine.root)

  // A thread of light on the face of the tower that turns to the viewer
  const riser = new THREE.Group()
  const riserE = energyMaterial('#ffe600', 7, 0.0)
  {
    const top = REF.hubHeight - 1.62
    const pts = Array.from({ length: 24 }, (_, i) => {
      const y = lerp(top, 0.3, i / 23)
      return v3(0, y, lerp(1.62, 1.04, y / top) + 0.05)
    })
    riser.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.1, 6), riserE.mat))
  }
  scene.add(riser)

  await step('Placing the wind farm')
  const lt = lightTurbine()
  const farmMat = atmos(new THREE.MeshStandardMaterial({ color: '#dfe7ef', roughness: 0.5, envMapIntensity: 0.7 }), u)
  const farmBody = new THREE.InstancedMesh(lt.body, farmMat, SLOTS.length)
  const farmRotor = new THREE.InstancedMesh(lt.rotor, farmMat, SLOTS.length)
  farmBody.frustumCulled = farmRotor.frustumCulled = false
  land.add(farmBody, farmRotor)
  const farm = SLOTS.map(([x, z], i) => ({ x, z, y: groundH(x, z) - 0.6, s: 0, a: i * 1.7, k: 0.9 + ((i * 7) % 5) * 0.045 }))
  // Paths of light from every turbine to the town, drawn only in the final scene
  const pathE = energyMaterial('#00ffab', 9, 0.07)
  const paths = new THREE.Group()
  for (const i of FINALE_SLOTS) {
    const f = farm[i]!
    const pts = Array.from({ length: 22 }, (_, k) => {
      const t = k / 21
      const x = lerp(f.x, -24 + (i % 5) * 16 - 32, t) + Math.sin(t * Math.PI) * (i % 2 ? 16 : -16)
      const z = lerp(f.z, -300, t)
      return v3(x, groundH(x, z) + 1.1, z)
    })
    paths.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.42, 5), pathE.mat))
  }
  land.add(paths)

  const wind = new WindField(high ? 1100 : low ? 320 : 700)
  scene.add(wind.mesh)
  const rain = makeRain(low ? 500 : 1500)
  scene.add(rain.mesh)
  const bolt = new Lightning()
  bolt.onStrike = () => sound.spark()
  land.add(bolt.group)

  const dial = makeDial(REF.radius)
  dial.group.position.set(0, 0, 3.9)
  turbine.head.add(dial.group)
  dial.write(
    matchMedia('(pointer: coarse)').matches
      ? 'Circle the hub with your finger to generate electricity'
      : 'Move your mouse in a circle to generate electricity',
  )
  const grip = glowSprite('#00e5ff', 5, 0)
  grip.renderOrder = 9
  turbine.head.add(grip)

  // Low mist lying in the valley
  const mist: THREE.Sprite[] = []
  if (!low) {
    const r = rng(12)
    for (let i = 0; i < 12; i++) {
      const s = glowSprite('#9fc7e0', 1, 0.05)
      ;(s.material as THREE.SpriteMaterial).blending = THREE.NormalBlending
      const x = -260 + 520 * r()
      const z = -90 - 420 * r()
      s.position.set(x, groundH(x, z) + 7, z)
      s.scale.set(190 + r() * 160, 26 + r() * 16, 1)
      s.userData.x = x
      land.add(s)
      mist.push(s)
    }
  }

  /* ---------- Lights ---------- */
  const key = new THREE.DirectionalLight('#ffffff', 3)
  key.castShadow = !low
  key.shadow.mapSize.setScalar(high ? 2048 : 1024)
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.03
  scene.add(key, key.target)
  const rim = new THREE.DirectionalLight('#39a9ff', 0)
  scene.add(rim, rim.target)
  const hemi = new THREE.HemisphereLight('#7fc4ff', '#13242a', 0.8)
  scene.add(hemi)
  const lamp = new THREE.PointLight('#eaf6ff', 0, 60, 2)
  scene.add(lamp)

  const beacon = glowSprite('#ff5a4a', 2.4, 0)
  beacon.position.set(0, 2.05, -4)
  turbine.head.add(beacon)

  /* ---------- Per-frame state ---------- */
  const rig = new Rig()
  const ray = new THREE.Raycaster()
  const plane = new THREE.Plane()
  const hit = v3()
  const ndc = new THREE.Vector2()
  const push = v3()
  const camR = v3()
  const camU = v3()
  const dir = v3()
  const obj = new THREE.Object3D()
  const mat4 = new THREE.Matrix4()
  let cam: THREE.PerspectiveCamera | null = null
  let ctx = ''
  let iso = 0
  let extra = 0
  let guide = 1
  let lit = 0
  let partW = 0
  let phase = 0
  let gphase = 0
  let sim01 = 0
  let lookId: LookId = 'dawn'

  const probe = (x: number, y: number) => {
    if (!cam) return null
    ndc.set((x / engine.vw) * 2 - 1, 1 - (y / engine.vh) * 2)
    ray.setFromCamera(ndc, cam)
    plane.setFromNormalAndCoplanarPoint(AXIS, HUB)
    if (!ray.ray.intersectPlane(plane, hit)) return null
    hit.sub(HUB)
    const lx = hit.dot(RIGHT)
    return { a: Math.atan2(lx, hit.y), r: Math.hypot(lx, hit.y) / REF.radius }
  }

  views.exploded.pick = (x, y) => {
    if (!cam) return null
    ndc.set((x / engine.vw) * 2 - 1, 1 - (y / engine.vh) * 2)
    ray.setFromCamera(ndc, cam)
    let best: { id: PartId; d: number } | null = null
    for (const p of Object.values(turbine.parts)) {
      if (!p.group.visible || p.id === 'frame' || p.id === 'tower' || p.id === 'foundation') continue
      // A housing that has been faded out should not block what is behind it.
      if (p.id === 'nacelle' && views.exploded.solid < 0.5) continue
      const h = ray.intersectObject(p.group, true)[0]
      if (h && (!best || h.distance < best.d)) best = { id: p.id, d: h.distance }
    }
    const id = best?.id
    return id === 'pitch' ? 'hub' : id === 'brake' ? 'highshaft' : (id ?? null)
  }

  const coverPose = (f: Frame): Pose => {
    const gx = -8
    const gz = 98
    const p = v3(gx + pointer.sx * 2.2, groundH(gx, gz) + 1.12 + pointer.sy * 0.35, gz)
    return f.portrait
      ? pose(p, HUB.clone(), fitFov(38, f.aspect, 25.5), 0.5, 0.3)
      : pose(p, HUB.clone(), fitFov(38, f.aspect, 40), f.aspect < 1.25 ? 0.6 : 0.672, 0.4)
  }
  const controlPose = (f: Frame): Pose =>
    pose(
      v3(9 + pointer.sx * 2.6, 51 + pointer.sy * 1.6, 93),
      HUB.clone(),
      fitFov(33.5, f.aspect, 31),
      f.portrait ? 0.5 : 0.53,
      f.portrait ? 0.34 : 0.475,
    )

  const chain = (f: Frame): Pose => {
    const hero = engine.track('hero')
    const ana = engine.track('anatomy')
    const ex = engine.track('exploded')
    const px = pointer.sx
    const py = pointer.sy
    let q = mixPose(coverPose(f), controlPose(f), smooth(0, 1, views.hero.focus))
    const near = pose(H(15 + px, 3.4 + py * 0.6, 46), H(0, 0.8, 2.2), fitFov(32, f.aspect, 30), f.portrait ? 0.5 : 0.74, f.portrait ? 0.36 : 0.52)
    q = mixPose(q, near, smooth(0.05, 1, hero.p) * (1 - 0) * smooth(0, 1, hero.p))
    if (ana.enter > 0) {
      // Leave room for the panel: beside the machine on wide screens, below it on narrow ones
      const wide = f.w >= 1024
      const sx = wide ? 0.355 : 0.5
      const sy = wide ? 0.5 : f.portrait ? 0.27 : 0.33
      const a = track(
        [
          [0, near],
          [0.17, pose(H(17 + px, 2.6 + py, 27), H(0, 0.4, 1.4), fitFov(32, f.aspect, 34), wide ? 0.6 : 0.5, wide ? 0.54 : 0.42)],
          [0.32, pose(v3(50 + px * 3, 22 + py * 2, 84), v3(0, 28.5, 0), fitFov(41, f.aspect, 28), sx, wide ? 0.5 : 0.31)],
          [0.48, pose(v3(47 + px * 3, 22 + py * 2, 84), v3(0, 28.5, 0), fitFov(41, f.aspect, 28), sx, wide ? 0.5 : 0.31)],
          [0.64, pose(H(wide ? 18.2 + px : 14.5, 6.0 + py * 0.8, -1.2), H(0, 0.0, -0.1), fitFov(33, f.aspect, 45), sx, sy)],
          [1, pose(H(wide ? 18 + px : 14.5, 5.8 + py * 0.8, -3.4), H(0, 0.0, -0.1), fitFov(33, f.aspect, 45), sx, sy)],
        ],
        ana.p,
      )
      q = mixPose(q, a, smooth(0, 1, ana.enter))
      const id = views.anatomy.part
      if (id && CLOSE[id] && ex.enter < 0.4) {
        const [p, t, fov] = CLOSE[id]!
        const w = p.clone().add(v3(px * 0.3, py * 0.2, 0))
        q = mixPose(q, pose(w, t.clone(), fitFov(fov, f.aspect, 24), sx, sy), partW)
      }
    }
    if (ex.enter > 0) {
      const X = views.exploded
      const yaw = X.yaw + px * 0.05
      const pitch = clamp(0.24 + X.pitch + py * 0.03, -0.5, 1.25)
      const d = 31 / X.zoom
      const t = H(0, 0.45, 1.15)
      const off = v3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(d)
      let e = pose(t.clone().add(off.applyAxisAngle(Y, YAW)), t, fitFov(35, f.aspect, 50), 0.5, f.portrait ? 0.4 : 0.48)
      if (X.part) {
        const p = turbine.parts[groupOf(X.part)[0]!]
        if (p) {
          const c = p.anchor.clone().multiplyScalar(0.55)
          c.z = p.anchor.z
          c.add(p.group.position)
          const w = H(c.x, c.y, c.z)
          const o = v3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch) + 0.1, Math.cos(pitch) * Math.sin(yaw) + 0.22).multiplyScalar((X.part === 'blades' ? 17 : 7.4) / X.zoom)
          e = pose(w.clone().add(o.applyAxisAngle(Y, YAW)), w, fitFov(33, f.aspect, 28), f.portrait ? 0.5 : 0.42, f.portrait ? 0.34 : 0.5)
        }
      }
      q = mixPose(q, e, smooth(0, 1, ex.enter))
    }
    return q
  }

  const simPose = (f: Frame): Pose => {
    const k = smooth(0, 1, (sim.count - 1) / 19)
    const px = pointer.sx
    // As the console slides up, the turbine moves into the space above it
    const up = smooth(0.0, 0.6, engine.track('simulator').p)
    return pose(
      v3(lerp(16, 46, k) + px * 5, lerp(17, 78, k) + pointer.sy * 2, lerp(112, 214, k)),
      v3(lerp(0, 8, k), lerp(32, 6, k), lerp(0, -30, k)),
      fitFov(lerp(38, 44, up), f.aspect, 34),
      f.portrait ? 0.5 : lerp(0.76, 0.5, up),
      lerp(f.portrait ? 0.52 : 0.47, 0.36, up),
    )
  }
  const finPose = (f: Frame, p: number): Pose => {
    const px = pointer.sx
    const base = groundH(-60, -470)
    return track(
      [
        [0, pose(v3(-66 + px * 6, base + 21, -478), v3(-20, 6, -120), fitFov(40, f.aspect, 34), 0.5, 0.56)],
        [1, pose(v3(-46 + px * 6, base + 66 + pointer.sy * 3, -440), v3(-8, 14, -60), fitFov(42, f.aspect, 34), 0.5, 0.52)],
      ],
      p,
    )
  }

  const update = (f: Frame) => {
    const { dt, t } = f
    cam = f.camera
    rotor.probe = probe
    const id = engine.stage?.id ?? 'hero'
    const flying = views.hero.fly > 0
    const here = flying || id === 'finale' ? 'finale' : id === 'simulator' ? 'sim' : 'chain'
    if (here !== ctx) {
      rig.cut = true
      ctx = here
    }
    const cut = rig.cut
    const S = ui()
    const hero = engine.track('hero')
    const ana = engine.track('anatomy')
    const exT = engine.track('exploded')
    // Outside the anatomy story the machine is always whole again
    const ex = ctx === 'chain' ? { enter: exT.enter, p: exT.p } : { enter: 0, p: 0 }
    const fin = engine.track('finale')

    /* Isolation: the landscape goes dark and only the machine stays lit */
    const wantIso = ctx === 'chain' ? Math.max(smooth(0.35, 1, ana.enter) * smooth(0.02, 0.15, ana.p), ex.enter) : 0
    iso = cut ? wantIso : iso + (wantIso - iso) * ease(dt, 0.18)
    u.uIso.value = iso
    land.visible = iso < 0.985
    wind.mesh.visible = iso < 0.9 && !low ? true : iso < 0.9
    turbine.parts.foundation.group.visible = true

    /* Weather */
    if (ctx === 'finale') lookId = flying && views.hero.fly > 0.35 ? 'dawn' : 'night'
    else if (ctx === 'sim') {
      const w = sim.windSet
      lookId = w < REF.cutIn ? 'calm' : w < 8.2 ? 'breeze' : w < 11.6 ? 'strong' : w <= REF.cutOut ? 'rated' : 'storm'
    } else lookId = views.hero.focus > 0.4 ? 'dusk' : 'dawn'
    blendLook(look, LOOKS[lookId], cut && !flying ? 1 : ease(dt, 0.75))
    sunDir(look, sun)
    u.uZen.value.copy(look.zen)
    u.uMid.value.copy(look.mid)
    u.uHor.value.copy(look.hor)
    u.uGlow.value.copy(look.glow)
    u.uGround.value.copy(look.ground)
    u.uSun.value.copy(sun)
    u.uNight.value = look.night
    u.uCloud.value = look.cloud
    u.uStorm.value = look.storm
    u.uFog.value = look.fog
    const drift = dt * (0.004 + sim.wind * 0.0011)
    u.uDrift.value.x += drift * 0.45
    u.uDrift.value.y -= drift
    terrain.grass.value.copy(look.grass)
    grass.u.uGrass.value.copy(look.grass)
    grass.u.uSunC.value.copy(look.sunC).multiplyScalar(look.sunI * 0.3)
    grass.mesh.visible = ctx === 'chain' && ana.enter < 0.9

    /* Camera */
    partW += ((views.anatomy.part ? 1 : 0) - partW) * ease(dt, 0.22)
    views.hero.focus += ((S.focus ? 1 : 0) - views.hero.focus) * ease(dt, S.reduced ? 0.05 : 0.55)
    let want: Pose
    if (ctx === 'finale')
      want = flying
        ? track([[0, finPose(f, 1)], [0.52, pose(v3(96, 74, -30), v3(0, 34, 0), 40)], [1, coverPose(f)]], views.hero.fly)
        : finPose(f, fin.p)
    else want = ctx === 'sim' ? simPose(f) : chain(f)
    rig.apply(f.camera, want, dt, f.w, f.h, S.reduced ? 0.03 : 0.14, undefined, iso > 0.98 ? 900 : 9000)

    /* Turbine */
    const slow = iso > 0.05
    if (slow) {
      // In the studio the rotor keeps a calm, even pace whatever the wind is doing.
      const paused = ex.enter > 0.5 && views.exploded.paused
      extra += (paused ? -sim.omega : lerp(0, 0.42 - sim.omega, iso)) * dt
    } else if (Math.abs(extra) > 1e-4) {
      // Come back into step with the simulation by the nearest third of a turn.
      const third = TAU / 3
      const rest = Math.round(extra / third) * third
      extra += (rest - extra) * ease(dt, 0.4)
      if (Math.abs(extra - rest) < 0.002) extra = 0
    }
    const paused = S.paused || (ex.enter > 0.5 && views.exploded.paused)
    const omega = slow ? lerp(sim.omega, 0.42, iso) : sim.omega
    const pitch = views.anatomy.part === 'pitch' && iso > 0.5 ? 24 + 22 * Math.sin(t * 0.9) : lerp(sim.pitch, 0, iso)
    turbine.spin(sim.angle + extra, paused ? 0 : omega, paused ? 0 : dt, pitch)
    const yawShow = views.anatomy.part === 'yaw' && iso > 0.5 ? Math.sin(t * 0.55) * 0.22 : 0
    turbine.head.rotation.y += (YAW + yawShow - turbine.head.rotation.y) * ease(dt, 0.4)

    const goE = ex.enter > 0.3 ? explodeGoal() : 0
    views.exploded.value = cut ? goE : views.exploded.value + (goE - views.exploded.value) * ease(dt, 0.28)
    turbine.explode(views.exploded.value)

    const part = ex.enter > 0.5 ? views.exploded.part : iso > 0.4 ? views.anatomy.part : null
    turbine.focus(part ? groupOf(part) : null, dt)
    const inside = ctx === 'chain' ? smooth(0.52, 0.64, ana.p) : 0
    const outside = part === 'nacelle' || part === 'blades'
    const solid = ctx !== 'chain' ? 1 : ex.enter > 0.3 ? views.exploded.solid : outside ? 1 : 1 - inside * 0.96
    const g = ease(dt, 0.25)
    const to = (o: { value: number }, x: number) => (o.value = cut ? x : o.value + (x - o.value) * g)
    to(turbine.shell.u.uSolid, solid)
    to(turbine.spinnerShell.u.uSolid, part === 'hub' || part === 'pitch' ? 0.02 : solid)
    to(turbine.gearCase.u.uSolid, part === 'gearbox' ? 0.03 : ex.enter > 0.3 ? Math.min(0.5, solid + 0.25) : 0.34)
    to(turbine.statorShell.u.uSolid, part === 'generator' || part === 'genrotor' || part === 'stator' ? 0.12 : 0.9)
    to(turbine.towerShell.u.uSolid, part === 'cables' || part === 'tower' ? 0.1 : 1)
    const lensOn = !pointer.touch && ctx === 'chain' && ex.enter < 0.4 && !part ? smooth(0.25, 0.9, iso) * (1 - inside) : 0
    to(turbine.shell.u.uLensOn, lensOn)
    turbine.spinnerShell.u.uLensOn.value = turbine.shell.u.uLensOn.value
    const dpr = gl.getPixelRatio()
    shared.uLens.value.set(pointer.x * dpr, (engine.vh - pointer.y) * dpr)
    shared.uLensR.value = clamp(engine.vh * 0.17, 90, 190) * dpr
    turbine.inner.visible = iso > 0.03
    for (const p of [turbine.parts.tower, turbine.parts.foundation]) p.group.visible = ex.enter < 0.6
    turbine.cableMesh.visible = iso > 0.2 && ex.enter < 0.2
    const size = ctx === 'sim' ? clamp(sim.cfg.radius / REF.radius, 0.5, 4) ** 0.62 : 1
    turbine.root.scale.setScalar(cut ? size : lerp(turbine.root.scale.x, size, ease(dt, 0.4)))

    /* Light from the generator, down the tower and out to the town */
    phase += dt * (0.12 + sim.level * 1.1)
    turbine.cable.u.uPhase.value = phase * 3
    turbine.cable.u.uPower.value = lerp(sim.level, 0.75, iso)
    riserE.u.uPhase.value = phase
    riserE.u.uPower.value = sim.level * (1 - iso)
    riser.visible = iso < 0.5 && ctx !== 'sim'
    riser.rotation.y = Math.atan2(f.camera.position.x, f.camera.position.z)
    line.energy.u.uPhase.value = phase * 3.2
    line.energy.u.uPower.value = ctx === 'finale' ? Math.max(0.6, sim.level) : sim.level
    pathE.u.uPhase.value = phase * 0.9 + t * 0.22
    const showPaths = ctx === 'finale' ? smooth(0.0, 0.5, flying ? 1 - views.hero.fly * 2 : fin.p + 0.12 + fin.enter * 0.2) : 0
    paths.visible = showPaths > 0.01
    pathE.u.uPower.value = showPaths
    pathE.u.uReach.value = showPaths * 1.02

    const supply = ctx === 'sim' ? sim.elec * sim.count : sim.elec
    const share = clamp(supply / (homeKW('us') * 410), 0, 1)
    const wantLit = ctx === 'finale' ? smooth(0, 0.42, fin.p + 0.05) * (flying ? 1 - smooth(0.4, 0.9, views.hero.fly) : 1) : share
    lit += (wantLit - lit) * ease(dt, 0.5)
    town.uLit.value = lit
    town.uPx.value = (f.h * gl.getPixelRatio()) / 900
    for (const h of town.haze) (h.material as THREE.SpriteMaterial).opacity = lit * lerp(0.1, 0.26, look.night) * (1 - look.storm * 0.5)

    /* Rest of the farm */
    sim01 = ctx === 'sim' ? 1 : 0
    const rt = sim.op.state === 'storm' || sim.tripped
    farm.forEach((q, i) => {
      const on = ctx === 'sim' ? i < sim.count - 1 : ctx === 'finale' ? FINALE_SLOTS.includes(i) : HERO_SLOTS.includes(i)
      const goal = on ? (sim01 ? size : 1) : 0
      q.s = cut ? goal : q.s + (goal - q.s) * ease(dt, 0.35)
      if (!S.paused) q.a += dt * (rt && ctx !== 'finale' ? 0.02 : (ctx === 'finale' ? 2.4 : Math.abs(sim.manual ? 1.3 : sim.omega)) * q.k)
      obj.position.set(q.x, q.y, q.z)
      obj.rotation.set(0, YAW, 0)
      obj.scale.setScalar(Math.max(q.s, 0.0001))
      obj.updateMatrix()
      farmBody.setMatrixAt(i, obj.matrix)
      mat4.makeTranslation(0, REF.hubHeight, 0)
      obj.matrix.multiply(mat4)
      mat4.makeRotationZ(-q.a)
      obj.matrix.multiply(mat4)
      farmRotor.setMatrixAt(i, obj.matrix)
    })
    farmBody.instanceMatrix.needsUpdate = farmRotor.instanceMatrix.needsUpdate = true

    /* Lights */
    const k = 1 - iso
    sunDir({ ...look, az: look.az + look.kick, el: look.el + 6 }, dir)
    dir.lerp(v3(9, 11, 9).applyAxisAngle(Y, YAW).normalize(), iso).normalize()
    if (dir.y < 0.05) dir.y = 0.05
    const focusY = lerp(30, 40, iso)
    key.target.position.set(0, focusY, 0)
    key.position.copy(key.target.position).addScaledVector(dir, 150)
    key.color.copy(look.sunC).lerp(new THREE.Color('#ffffff'), iso)
    key.intensity = lerp(look.sunI, 1.75, iso)
    if (key.castShadow) {
      const whole = iso < 0.5 || (ana.p < 0.55 && ex.enter < 0.1)
      const b = whole ? 44 : ex.enter > 0.2 ? 15 : 7.5
      const sc = key.shadow.camera
      if (sc.right !== b) {
        sc.left = sc.bottom = -b
        sc.right = sc.top = b
        sc.near = 40
        sc.far = 280
        sc.updateProjectionMatrix()
      }
    }
    rim.target.position.set(0, 40, 0)
    rim.position.copy(rim.target.position).add(v3(-9, 5, -12).applyAxisAngle(Y, YAW))
    rim.intensity = iso * 3.2
    hemi.intensity = lerp(look.hemi, 0.18, iso)
    hemi.color.copy(look.mid).lerp(look.hor, 0.55)
    hemi.groundColor.copy(look.ground)
    const env = iso > 0.5 ? envStudio : envSky
    if (scene.environment !== env) scene.environment = env
    scene.environmentIntensity = iso > 0.5 ? smooth(0.5, 1, iso) * 0.78 : look.env * (1 - smooth(0, 0.5, iso))

    /* Pointer: inspection light, stirred air, pushed grass */
    ndc.set(pointer.nx, pointer.ny)
    ray.setFromCamera(ndc, f.camera)
    const dT = f.camera.position.distanceTo(want.t)
    lamp.position.copy(ray.ray.origin).addScaledVector(ray.ray.direction, dT * lerp(0.86, 0.6, iso))
    lamp.intensity = pointer.touch ? iso * 6 : lerp(ctx === 'chain' ? 130 : 0, clamp(dT * dT * 0.11, 3, 260), iso)
    lamp.distance = lerp(46, dT * 1.4, iso)
    f.camera.matrixWorld.extractBasis(camR, camU, dir)
    const perPx = (2 * Math.tan((f.camera.fov * Math.PI) / 360)) / f.h
    const boost = sim.mode === 'wind' ? 1.5 : 0.75
    push.set(0, 0, 0)
    if (!pointer.touch || pointer.down)
      push.addScaledVector(camR, pointer.vx * perPx * boost).addScaledVector(camU, -pointer.vy * perPx * boost)
    if (push.length() > 0.9) push.setLength(0.9)

    dir.set(0, 0, -1).applyAxisAngle(Y, YAW)
    if (sim.mode === 'wind' && ctx === 'chain') {
      // Hand-made wind leans the way the hand moved
      dir.addScaledVector(camR, sim.handDirX * 0.9).addScaledVector(camU, -sim.handDirY * 0.35).normalize()
    }
    if (wind.mesh.visible) {
      wind.center.set(ctx === 'sim' ? 4 : -4, 38, ctx === 'sim' ? 24 : 14)
      wind.u.uAspect.value = f.aspect
      wind.u.uPx.value = 1.05 / f.h
      wind.u.uGain.value = lerp(0.62, 0.5, look.night) * (1 - iso)
      wind.update(S.paused ? 0 : dt, {
        t,
        wind: ctx === 'finale' ? 7 : Math.max(sim.wind, sim.manual ? 2.2 : 0),
        dir,
        hub: HUB,
        axis: AXIS,
        radius: REF.radius * size,
        omega: sim.omega,
        ray: ray.ray,
        push,
        gain: S.reduced ? 0.5 : 1,
      })
    }
    gphase += dt * (0.5 + sim.wind * 0.42)
    grass.u.uPhase.value = gphase
    grass.u.uBend.value = clamp(0.1 + sim.wind * 0.05, 0.1, 1.15)
    grass.u.uDir.value.set(dir.x, dir.z).normalize()
    plane.setFromNormalAndCoplanarPoint(Y, v3(0, groundH(-8, 90) + 0.4, 0))
    if (ray.ray.intersectPlane(plane, hit) && hit.z > 40) grass.u.uPoint.value.copy(hit)
    else grass.u.uPoint.value.set(0, -99, 0)
    grass.u.uPush.value.set(clamp(push.x * 2.6, -0.9, 0.9), clamp(push.z * 2.6, -0.9, 0.9))

    /* Storm */
    rain.mesh.visible = look.rain > 0.03 && iso < 0.5
    rain.u.uT.value += dt
    rain.u.uAmt.value = look.rain
    u.uFlash.value = bolt.update(dt, ctx === 'sim' ? look.storm : 0, S.reduced)
    mist.forEach((m, i) => {
      m.position.x = (m.userData.x as number) + Math.sin(t * 0.03 + i) * 30
      const mm = m.material as THREE.SpriteMaterial
      mm.color.copy(look.hor).multiplyScalar(0.9)
      mm.opacity = 0.16 * (1 - look.storm * 0.5) * (1 - look.night * 0.65)
    })
    ;(beacon.material as THREE.SpriteMaterial).opacity = look.night * (Math.sin(t * 2.4) > 0.55 ? 0.9 : 0.05) * k

    /* The dial, and the handle glow when a blade is held */
    const atHero = ctx === 'chain' && hero.cover > 0.35 && ana.enter < 0.5
    rotor.enabled = atHero && !S.guideOpen && S.ready
    if (rotor.turns > 1.25 || sim.mode === 'wind') guide += (0 - guide) * ease(dt, 0.5)
    else if (sim.mode !== 'auto' || !rotor.explicit) guide += (1 - guide) * ease(dt, 0.6)
    else guide += (0 - guide) * ease(dt, 0.4)
    const showDial = atHero && S.ready ? (1 - smooth(0.02, 0.2, hero.p)) * (rotor.explicit && sim.mode === 'auto' ? 0.35 : 1) : 0
    dial.u.uShow.value += (showDial - dial.u.uShow.value) * ease(dt, 0.3)
    dial.u.uT.value = t
    dial.u.uGuide.value = guide
    dial.u.uLevel.value = sim.level
    dial.u.uPointer.value = rotor.at.a
    dial.u.uPointerOn.value += ((sim.manual && rotor.at.r < 2 ? 1 : 0) - dial.u.uPointerOn.value) * ease(dt, 0.15)
    dial.tm.opacity = dial.u.uShow.value * guide * (f.portrait ? 0.85 : 0.72)
    dial.text.rotation.z = -t * 0.05
    dial.group.visible = dial.u.uShow.value > 0.01
    const held = rotor.dragging
    const gm = grip.material as THREE.SpriteMaterial
    gm.opacity += ((held ? 0.85 : atHero && !pointer.touch && rotor.bladeUnder() ? 0.35 : 0) - gm.opacity) * ease(dt, 0.1)
    grip.position.set(Math.sin(rotor.at.a) * rotor.at.r * REF.radius, Math.cos(rotor.at.a) * rotor.at.r * REF.radius, 4.4)
    grip.visible = gm.opacity > 0.01

    /* Screen positions for labels */
    if (iso > 0.3) {
      const y = turbine.head.rotation.y
      for (const p of Object.values(turbine.parts)) {
        const inWorld = p.id === 'tower' || p.id === 'foundation'
        hit.copy(p.anchor)
        if (!inWorld) {
          hit.add(p.group.position)
          if (p.id === 'nacelle') hit.y += 3.3 * THREE.MathUtils.smoothstep(views.exploded.value, 0, 0.3)
          hit.applyAxisAngle(Y, y)
          hit.y += REF.hubHeight
        }
        put('part:' + p.id, hit, f.camera, f.w, f.h)
      }
      hit.set(0.3, 1.32, -3.1).applyAxisAngle(Y, y)
      hit.y += REF.hubHeight
      put('part:generator', hit, f.camera, f.w, f.h)
      hit.copy(turbine.parts.electrical.anchor).add(turbine.parts.electrical.group.position).applyAxisAngle(Y, y)
      hit.y += REF.hubHeight
      put('part:cables', ana.p < 0.55 ? hit.set(1.2, 7, 1.1) : hit, f.camera, f.w, f.h)
    }
    hit.copy(HUB)
    put('hub', hit, f.camera, f.w, f.h)
    hit.copy(HUB).addScaledVector(Y, REF.radius)
    put('tip', hit, f.camera, f.w, f.h)
  }

  return {
    scene,
    update,
    look: () => ({ bloom: lerp(0.5 + sim.level * 0.25, 0.26, iso) + look.night * 0.25, exposure: 1, vignette: lerp(0.42, 0.55, iso) }),
    dispose: () => {
      rotor.probe = null
      views.exploded.pick = null
      disposeTree(scene)
      envSky.dispose()
      envStudio.dispose()
    },
  }
}

export default create
