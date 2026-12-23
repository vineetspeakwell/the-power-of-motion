import * as THREE from 'three'
import { clamp, ease, lerp, smooth, TAU } from '@/core/physics'
import { pointer } from '@/core/pointer'
import { sim } from '@/core/sim'
import { ui } from '@/core/store'
import { journeyAt } from '@/core/scroll'
import { views } from '@/core/views'
import { bar, block, noise2, rng, rod, sleeve, tube, v3, weld } from './geo'
import { carGeo, pylon, pylonArms, sag, transformerGeo, treeGeo } from './kit'
import { disposeTree, energyMaterial, glowSprite, mats, studioEnv, xray } from './materials'
import { fitFov, mixPose, pose, put, Rig } from './rig'
import { lightTurbine } from './turbine'
import { LOOKS, makeSky, skyUniforms, sunDir } from './world/sky'
import { atmos, litBuildings, gableHouse } from './world/terrain'
import type { Frame, Pose, StageFactory } from './stage-types'

/** Ten stops, laid out along the X axis. */
export const STOP_X = [0, 13, 24, 72, 122, 148, 160, 168.4, 173, 175]

const create: StageFactory = async (gl, tier, step) => {
  const M = mats()
  const low = tier === 'low'
  const scene = new THREE.Scene()
  const env = studioEnv(gl, 'studio')
  scene.environment = env
  scene.environmentIntensity = 0.32
  const u = skyUniforms()
  const L = LOOKS.night
  u.uZen.value.copy(L.zen)
  u.uMid.value.copy(L.mid)
  u.uHor.value.copy(L.hor)
  u.uGlow.value.copy(L.glow)
  u.uGround.value.copy(L.ground)
  u.uNight.value = 1
  u.uCloud.value = 0.34
  u.uFog.value = 0.0042
  sunDir({ ...L, az: -26, el: 27 }, u.uSun.value)
  scene.add(makeSky(u, low ? 3 : 4))

  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D = scene) => {
    const o = new THREE.Mesh(g, m)
    o.castShadow = o.receiveShadow = true
    p.add(o)
    return o
  }
  const std = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o })

  await step('Laying the ground')
  {
    const g = new THREE.PlaneGeometry(620, 420, 124, 84)
    g.rotateX(-Math.PI / 2)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + 90
      const z = p.getZ(i)
      const away = smooth(9, 46, Math.abs(z)) * (z < 0 ? 1 : 0.4)
      const wild = 1 - smooth(104, 132, x) * (1 - smooth(120, 200, -z))
      p.setX(i, x)
      p.setY(i, -0.04 + (noise2(x * 0.03, z * 0.03) - 0.25) * 11 * away * wild + smooth(90, 210, -z) * 16 * noise2(x * 0.014 + 4, z * 0.014))
    }
    g.computeVertexNormals()
    const o = mesh(g, atmos(std('#1a3a3a', { roughness: 0.96 }), u))
    o.castShadow = false
  }

  /* 1. Turbines */
  await step('Raising the turbines')
  const lt = lightTurbine()
  const wt = atmos(std('#dfe8f1', { roughness: 0.45 }), u)
  const rotors: { o: THREE.Mesh; k: number }[] = []
  for (const [x, z, s] of [[0, 0, 0.3], [-13, -17, 0.3], [17, -26, 0.3], [-30, -7, 0.3], [44, -38, 0.3], [-7, -46, 0.3]] as const) {
    const g = new THREE.Group()
    g.position.set(x, -0.1, z)
    g.scale.setScalar(s)
    g.rotation.y = 0.35
    scene.add(g)
    mesh(lt.body, wt, g)
    const r = mesh(lt.rotor, wt, g)
    r.position.y = 40
    r.rotation.z = x
    rotors.push({ o: r, k: 1 + (x % 7) * 0.02 })
  }

  /* 2. Power electronics, with the wave drawn on its doors */
  const cab = new THREE.Group()
  cab.position.set(13, 0, 0)
  scene.add(cab)
  mesh(weld([block(4.6, 3.1, 1.9, 0.07, 0, 1.7, 0), block(4.9, 0.18, 2.2, 0.03, 0, 0.1, 0), block(4.8, 0.14, 2.1, 0.03, 0, 3.32, 0)]), M.castLight, cab)
  const uWave = { uT: { value: 0 }, uP: { value: 1 } }
  const screen = mesh(
    new THREE.PlaneGeometry(4.0, 1.7),
    new THREE.ShaderMaterial({
      uniforms: uWave,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec2 vUv; uniform float uT,uP;
        float line(float d,float w){ return smoothstep(w,0.0,abs(d)); }
        void main(){ vec2 p=vUv; vec3 c=vec3(0.006,0.016,0.03);
          c+=vec3(0.02,0.05,0.09)*(step(0.96,fract(p.x*16.0))+step(0.93,fract(p.y*8.0)));
          float x=p.x; float s=smoothstep(0.44,0.56,x);
          float raw=sin(x*26.0-uT*5.0+sin(x*9.0+uT*0.9)*2.2)*(0.16+0.12*sin(x*6.0-uT*1.3));
          float ok=sin(x*44.0-uT*8.0)*0.27;
          float d=p.y-0.5-mix(raw,ok,s);
          vec3 k=mix(vec3(1.0,0.86,0.0),vec3(0.0,1.0,0.67),s);
          c+=k*(line(d,0.035)*1.6+line(d,0.16)*0.22);
          c+=vec3(0.5,0.7,0.9)*line(p.x-0.5,0.004)*0.5;
          gl_FragColor=vec4(c,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
    cab,
  )
  screen.position.set(0, 1.95, 0.965)
  screen.castShadow = false
  mesh(weld(Array.from({ length: 9 }, (_, i) => block(3.9, 0.035, 0.03, 0.01, 0, 0.42 + i * 0.07, 0.965))), M.dark, cab)

  /* 3. Step-up transformer. The tank turns to glass as the camera arrives. */
  const trf = new THREE.Group()
  trf.position.set(24, 0, 0)
  scene.add(trf)
  const tg = transformerGeo(1)
  const tank = xray(M.castLight)
  mesh(tg.tank, tank.mat, trf).renderOrder = 3
  const porcelain = std('#a9572f', { roughness: 0.25, metalness: 0.1 })
  mesh(tg.porcelain, porcelain, trf)
  mesh(tg.tips, M.brass, trf)
  const core: THREE.BufferGeometry[] = [block(2.6, 0.34, 0.5, 0.02, 0, 2.55, 0), block(2.6, 0.34, 0.5, 0.02, 0, 0.72, 0)]
  for (const x of [-1.05, 0, 1.05]) core.push(block(0.36, 1.6, 0.5, 0.02, x, 1.64, 0))
  mesh(weld(core), M.lam, trf)
  const lv = M.copper.clone()
  const hv = M.copper.clone()
  const lvG: THREE.BufferGeometry[] = []
  const hvG: THREE.BufferGeometry[] = []
  for (const x of [-1.05, 0, 1.05]) {
    for (let k = 0; k < 6; k++) lvG.push(new THREE.TorusGeometry(0.34, 0.06, 6, 30).rotateX(Math.PI / 2).translate(x, 1.06 + k * 0.23, 0))
    for (let k = 0; k < 24; k++) hvG.push(new THREE.TorusGeometry(0.47, 0.02, 5, 30).rotateX(Math.PI / 2).translate(x, 1.0 + k * 0.056, 0))
  }
  mesh(weld(lvG), lv, trf)
  mesh(weld(hvG), hv, trf)

  /* 4. Transmission line */
  await step('Stringing the transmission line')
  const PX = [38, 55, 72, 89, 106]
  const ph = 14
  const steel = atmos(std('#93a5b8', { metalness: 0.75, roughness: 0.42 }), u)
  const pyl = new THREE.InstancedMesh(pylon(ph), steel, PX.length)
  pyl.castShadow = true
  const o3 = new THREE.Object3D()
  PX.forEach((x, i) => {
    o3.position.set(x, 0, 0)
    o3.updateMatrix()
    pyl.setMatrixAt(i, o3.matrix)
  })
  pyl.frustumCulled = false
  scene.add(pyl)
  const arms = pylonArms(ph)
  const wireM = atmos(std('#27384b', { metalness: 0.6, roughness: 0.5 }), u)
  const wires: THREE.BufferGeometry[] = []
  const gantry = 116
  arms.forEach(([y, z], k) => {
    const pts: THREE.Vector3[] = [v3(25.05, 5.2, [-0.62, 0, 0.62][k % 3]!)]
    for (let i = 0; i < PX.length - 1; i++) pts.push(...sag(v3(PX[i]!, y, z), v3(PX[i + 1]!, y, z), 1.25, 12))
    pts.push(v3(PX[PX.length - 1]!, y, z), v3(gantry, 7.4, z * 0.8))
    wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 260, 0.032, 4))
  })
  const ew: THREE.Vector3[] = []
  for (let i = 0; i < PX.length - 1; i++) ew.push(...sag(v3(PX[i]!, ph, 0), v3(PX[i + 1]!, ph, 0), 0.9, 10))
  wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ew), 160, 0.02, 4))
  mesh(weld(wires), wireM)

  /* 5. Substation */
  await step('Building the substation')
  const sub = new THREE.Group()
  sub.position.set(122, 0, 0)
  scene.add(sub)
  const gate = (x: number, h: number, w: number) => {
    const g: THREE.BufferGeometry[] = []
    for (const z of [-w, w]) for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] as const) g.push(bar(v3(x + a, 0, z + b), v3(x + a * 0.6, h, z + b * 0.6), 0.05, 4))
    for (const z of [-w, w]) for (let k = 0; k < 7; k++) g.push(bar(v3(x - 0.18, (k * h) / 7, z - 0.18), v3(x + 0.18, ((k + 1) * h) / 7, z + 0.18), 0.03, 4))
    for (const [a, b] of [[-0.14, 0], [0.14, 0], [0, 0.26]] as const) g.push(bar(v3(x + a, h + b, -w), v3(x + a, h + b, w), 0.045, 4))
    for (let k = 0; k < 12; k++) {
      const z = -w + ((k + 0.5) * 2 * w) / 12
      g.push(bar(v3(x - 0.14, h, z - 0.2), v3(x, h + 0.26, z + 0.2), 0.025, 4), bar(v3(x + 0.14, h, z - 0.2), v3(x, h + 0.26, z + 0.2), 0.025, 4))
    }
    return g
  }
  mesh(weld([...gate(-6, 7.6, 3.6), ...gate(5.4, 6.0, 3.4)]), steel, sub)
  mesh(block(15, 0.12, 10.5, 0.03, 0, 0.0, 0), std('#4b5b69', { roughness: 0.95 }), sub).castShadow = false
  const st = transformerGeo(1.05)
  for (const z of [0, -3.6]) {
    const g = new THREE.Group()
    g.position.set(0.6, 0.05, z)
    g.rotation.y = Math.PI
    sub.add(g)
    mesh(st.tank, M.castLight, g)
    mesh(st.porcelain, porcelain, g)
    mesh(st.tips, M.brass, g)
  }
  const brk: THREE.BufferGeometry[] = []
  const brs: THREE.BufferGeometry[] = []
  for (const x of [-3.7, 3.3])
    for (const z of [-2.6, -1.7, -0.8, 0.6, 1.5, 2.4]) {
      brs.push(bar(v3(x, 0, z), v3(x, 1.5, z), 0.08, 8))
      for (let k = 0; k < 8; k++) brk.push(new THREE.CylinderGeometry(0.15, 0.19, 0.12, 14).translate(x, 1.6 + k * 0.19, z))
      brs.push(new THREE.SphereGeometry(0.12, 12, 8).translate(x, 3.2, z))
    }
  mesh(weld(brk), porcelain, sub)
  mesh(weld(brs), steel, sub)
  mesh(weld([-2.6, -1.7, -0.8, 0.6, 1.5, 2.4].map((z) => bar(v3(-3.7, 3.25, z), v3(-1.0, 4.9, z > 0 ? 0.1 : -3.5), 0.03, 5))), wireM, sub)
  const fence: THREE.BufferGeometry[] = []
  for (let i = 0; i <= 15; i++) fence.push(bar(v3(-7.5 + i, 0, -5.4), v3(-7.5 + i, 1.7, -5.4), 0.03, 4))
  for (const y of [0.5, 1.1, 1.65]) fence.push(bar(v3(-7.5, y, -5.4), v3(7.5, y, -5.4), 0.015, 4))
  mesh(weld(fence), steel, sub)

  /* 6 and 7. Street poles, the pole transformer, houses */
  await step('Building the street')
  const poleX = [134, 141, 148, 156, 164]
  const wood = std('#5a4636', { roughness: 0.9 })
  mesh(weld(poleX.flatMap((x) => [bar(v3(x, 0, 0), v3(x, 7.6, 0), 0.13, 10), block(0.12, 0.16, 2.6, 0.02, x, 7.0, 0)])), wood)
  mesh(weld(poleX.flatMap((x) => [-1.1, 0, 1.1].map((z) => new THREE.CylinderGeometry(0.06, 0.09, 0.24, 10).translate(x, z ? 7.2 : 7.72, z)))), porcelain)
  const can = new THREE.Group()
  can.position.set(148, 5.3, 0.55)
  scene.add(can)
  mesh(weld([new THREE.CylinderGeometry(0.52, 0.52, 1.5, 32), new THREE.CylinderGeometry(0.4, 0.54, 0.16, 32).translate(0, 0.82, 0), ...Array.from({ length: 12 }, (_, i) => block(0.05, 1.1, 0.16, 0.01).translate(0, 0, 0.56).rotateY((i / 12) * TAU)), block(0.5, 0.12, 0.7, 0.02, 0, 0.3, -0.42), block(0.5, 0.12, 0.7, 0.02, 0, -0.4, -0.42)]), M.castLight, can)
  mesh(weld([-0.2, 0.2].flatMap((x) => Array.from({ length: 4 }, (_, k) => new THREE.CylinderGeometry(0.06, 0.08, 0.08, 10).translate(x, 0.98 + k * 0.1, 0)))), porcelain, can)
  const lines: THREE.BufferGeometry[] = []
  for (const z of [-1.1, 0, 1.1]) {
    const pts: THREE.Vector3[] = [v3(127, 5.6, z * 1.2)]
    for (let i = 0; i < poleX.length - 1; i++) pts.push(...sag(v3(poleX[i]!, z ? 7.32 : 7.84, z), v3(poleX[i + 1]!, z ? 7.32 : 7.84, z), 0.32, 8))
    pts.push(v3(poleX[4]!, z ? 7.32 : 7.84, z))
    lines.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 120, 0.026, 4))
  }
  mesh(weld(lines), wireM)
  // Road and kerbs
  mesh(block(74, 0.05, 4.6, 0.01, 170, 0.0, 5.2), atmos(std('#1c2530', { roughness: 0.92 }), u)).castShadow = false
  mesh(weld(Array.from({ length: 18 }, (_, i) => block(1.6, 0.02, 0.1, 0.004, 136 + i * 4, 0.035, 5.2))), std('#9fb0c2')).castShadow = false

  const uStreet = { value: 0 }
  const r = rng(99)
  const spots: [number, number, number][] = []
  for (const x of [133, 140.5, 148, 155.5, 184, 191.5, 199]) spots.push([x, -7.5 - r() * 1.4, 0])
  for (const x of [136, 143.5, 151, 158.5, 188.5, 196, 203.5]) spots.push([x, 13 + r() * 1.6, Math.PI])
  for (const x of [130, 138, 146, 154, 162, 170, 178, 186, 194, 202]) spots.push([x, -19 - r() * 2, 0])
  const homes = litBuildings(gableHouse(), spots.length, std('#8496a8', { roughness: 0.85, envMapIntensity: 0.4 }), u, uStreet, { cell: [1.5, 1.7], share: 0.62 })
  spots.forEach(([x, z, a], i) => {
    o3.position.set(x, 0, z)
    o3.rotation.y = a + Math.PI / 2
    o3.scale.set(5 + r(), 4.6 + r() * 0.8, 5.4 + r())
    o3.updateMatrix()
    homes.mesh.setMatrixAt(i, o3.matrix)
    homes.mesh.setColorAt(i, new THREE.Color().setHSL(0.57 + r() * 0.05, 0.16, 0.42 + r() * 0.26))
    homes.seeds[i] = 0.08 + r() * 0.5
  })
  homes.mesh.castShadow = true
  scene.add(homes.mesh)

  /* The city behind, dark until power arrives */
  const uCity = { value: 0 }
  const n = low ? 90 : 190
  const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed().translate(0, 0.5, 0)
  const city = litBuildings(box, n, std('#4d6078', { roughness: 0.6, envMapIntensity: 0.4 }), u, uCity, { cell: [1.55, 1.75], share: 0.66 })
  o3.rotation.y = 0
  for (let i = 0; i < n; i++) {
    const x = 118 + r() * 150
    const z = -36 - r() * 74
    const mid = Math.exp(-(((x - 196) / 40) ** 2) - ((z + 68) / 34) ** 2)
    o3.position.set(x, -1, z)
    o3.rotation.y = r() < 0.5 ? 0 : Math.PI / 2
    o3.scale.set(4.4 + r() * 4, 6 + r() * 9 + mid * 38 * (0.35 + r() * 0.75), 4.4 + r() * 4)
    o3.updateMatrix()
    city.mesh.setMatrixAt(i, o3.matrix)
    city.seeds[i] = clamp(0.02 + ((x - 118) / 150) * 0.55 + r() * 0.36, 0.01, 0.97)
    city.mesh.setColorAt(i, new THREE.Color().setHSL(0.6, 0.16, 0.24 + r() * 0.2))
  }
  scene.add(city.mesh)
  const haze = [[196, 12, -80, 190, 60], [160, 8, -60, 120, 34], [232, 8, -66, 120, 34]].map(([x, y, z, w, h]) => {
    const g = glowSprite('#ffb45a', 1, 0)
    g.position.set(x!, y!, z!)
    g.scale.set(w!, h!, 1)
    scene.add(g)
    return g
  })
  // Street lamps
  const lampX = [131, 139, 147, 155, 163, 183, 191, 199]
  mesh(weld(lampX.flatMap((x) => [bar(v3(x, 0, 8.1), v3(x, 4.0, 8.1), 0.055, 8), bar(v3(x, 4.0, 8.1), v3(x, 4.25, 7.2), 0.04, 6), block(0.24, 0.07, 0.46, 0.03, x, 4.25, 7.05)])), M.dark)
  const lampG = lampX.map((x) => {
    const g = glowSprite('#ffd08a', 2.8, 0)
    g.position.set(x, 4.15, 7.05)
    scene.add(g)
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.7, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb867', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, map: (g.material as THREE.SpriteMaterial).map }))
    pool.position.set(x, 0.07, 6.4)
    scene.add(pool)
    return { g, pool }
  })
  // Trees
  const tr = new THREE.InstancedMesh(treeGeo(2), atmos(std('#1f4a41', { roughness: 0.95 }), u), low ? 60 : 130)
  {
    let k = 0
    let guard = 0
    while (k < tr.count && guard++ < 3000) {
      const x = -50 + r() * 250
      const z = (r() < 0.75 ? -1 : 1) * (6 + r() * 46)
      if (x > 112 && x < 131 && Math.abs(z) < 9) continue
      if (x > 126 && (z > 0 ? z < 18 : z > -26) && !(z > 8.6 && z < 10)) continue
      if (z > 0 && z < 30 && x < 126) continue
      const s = 1.6 + r() * 2.2
      o3.position.set(x, -0.1, z)
      o3.rotation.y = r() * TAU
      o3.scale.set(s, s * (0.9 + r() * 0.5), s)
      o3.updateMatrix()
      tr.setMatrixAt(k++, o3.matrix)
    }
    tr.count = k
    tr.castShadow = true
    scene.add(tr)
  }

  /* 8 to 10. The home, open like a doll's house */
  await step('Furnishing the home')
  const H = new THREE.Group()
  H.position.set(173.4, 0, -1.4)
  scene.add(H)
  const wall = std('#c9d3dd', { roughness: 0.9 })
  const inner = std('#5f7690', { roughness: 0.92 })
  mesh(weld([block(10, 0.28, 6.4, 0.03, 0, 0.14, 0), block(10, 3.7, 0.18, 0.02, 0, 2.1, -3.1), block(0.18, 3.7, 6.2, 0.02, -4.9, 2.1, 0), block(0.18, 3.7, 6.2, 0.02, 4.9, 2.1, 0), block(0.14, 3.7, 3.6, 0.02, 0.9, 2.1, -1.2)]), wall, H)
  mesh(weld([block(9.7, 3.6, 0.05, 0.01, 0, 2.1, -2.98), block(0.05, 3.6, 6.0, 0.01, -4.78, 2.1, 0), block(0.05, 3.6, 6.0, 0.01, 4.78, 2.1, 0)]), inner, H)
  mesh(block(9.6, 0.04, 5.9, 0.01, 0, 0.3, 0), std('#8a6a4a', { roughness: 0.6 }), H)
  {
    const s = new THREE.Shape()
    s.moveTo(-5.5, 3.9)
    s.lineTo(0, 6.7)
    s.lineTo(5.5, 3.9)
    s.lineTo(5.1, 3.9)
    s.lineTo(0, 6.45)
    s.lineTo(-5.1, 3.9)
    s.closePath()
    mesh(new THREE.ExtrudeGeometry(s, { depth: 6.9, bevelEnabled: false }).translate(0, 0, -3.5), std('#34465a', { roughness: 0.8 }), H)
    const g = new THREE.Shape()
    g.moveTo(-5.1, 3.9)
    g.lineTo(0, 6.45)
    g.lineTo(5.1, 3.9)
    g.closePath()
    mesh(new THREE.ShapeGeometry(g).translate(0, 0, -3.1), inner, H)
    mesh(block(9.9, 0.12, 6.2, 0.02, 0, 3.96, 0), wall, H)
  }
  // Rooms: lamp, television, sofa, kitchen
  mesh(weld([block(2.7, 0.42, 1.0, 0.12, -2.7, 0.6, -0.5), block(2.7, 0.85, 0.28, 0.1, -2.7, 0.95, -0.95), block(0.3, 0.65, 1.0, 0.1, -4.0, 0.7, -0.5), block(0.3, 0.65, 1.0, 0.1, -1.4, 0.7, -0.5)]), std('#2e6f95', { roughness: 0.95 }), H)
  mesh(block(2.8, 0.03, 1.9, 0.01, -2.7, 0.335, 1.0), std('#b7c7d6', { roughness: 1 }), H)
  mesh(weld([block(1.2, 0.08, 0.7, 0.02, -2.7, 0.72, 1.0), ...[-0.5, 0.5].flatMap((x) => [-0.28, 0.28].map((z) => block(0.06, 0.4, 0.06, 0.01, -2.7 + x, 0.52, 1.0 + z)))]), std('#7a5a3c'), H)
  const tvM = new THREE.MeshBasicMaterial({ color: '#05080d' })
  mesh(block(2.0, 1.15, 0.07, 0.02, -2.7, 2.45, -2.9), M.dark, H)
  mesh(new THREE.PlaneGeometry(1.88, 1.04).translate(-2.7, 2.45, -2.855), tvM, H).castShadow = false
  mesh(weld([bar(v3(-2.7, 3.9, 1.0), v3(-2.7, 3.2, 1.0), 0.02, 6), new THREE.CylinderGeometry(0.12, 0.42, 0.34, 28, 1, true).translate(-2.7, 3.05, 1.0)]), Object.assign(M.dark.clone(), { side: THREE.DoubleSide }), H)
  const pendM = new THREE.MeshBasicMaterial({ color: '#2a2412' })
  mesh(new THREE.SphereGeometry(0.13, 18, 12).translate(-2.7, 2.93, 1.0), pendM, H).castShadow = false
  const kitM = std('#e4ebf2', { roughness: 0.35 })
  mesh(weld([block(1.1, 2.3, 0.9, 0.06, 4.1, 1.45, -2.4), block(2.0, 1.0, 0.85, 0.04, 2.4, 0.8, -2.45), block(2.05, 0.07, 0.92, 0.02, 2.4, 1.33, -2.42)]), kitM, H)
  mesh(weld([block(0.05, 0.7, 0.05, 0.01, 3.66, 1.9, -1.92), block(0.05, 0.5, 0.05, 0.01, 3.66, 1.0, -1.92), block(1.06, 0.02, 0.02, 0.004, 4.1, 1.45, -1.94)]), M.dark, H)
  const fridgeM = new THREE.MeshBasicMaterial({ color: '#0c1a20' })
  mesh(block(0.3, 0.05, 0.02, 0.005, 4.25, 2.35, -1.94), fridgeM, H).castShadow = false
  const drum = new THREE.Group()
  drum.position.set(1.95, 0.8, -2.0)
  H.add(drum)
  mesh(sleeve(0.27, 0.35, -0.02, 0.05, 32), M.polished, drum)
  const wash = new THREE.Group()
  drum.add(wash)
  mesh(weld([0, 1, 2].map((i) => block(0.06, 0.2, 0.05, 0.01, 0, 0.17, 0).rotateZ((i / 3) * TAU))), std('#2aa8e8'), wash)
  mesh(new THREE.CircleGeometry(0.27, 28).translate(1.95, 0.8, -2.015), std('#0c1a29', { roughness: 0.2 }), H).castShadow = false
  const kettle = mesh(weld([new THREE.CylinderGeometry(0.13, 0.17, 0.32, 20).translate(2.9, 1.53, -2.3), new THREE.TorusGeometry(0.1, 0.02, 6, 16, Math.PI).rotateZ(-Math.PI / 2).translate(3.06, 1.55, -2.3)]), M.polished.clone(), H)
  const steam = Array.from({ length: 4 }, () => {
    const g = glowSprite('#ffffff', 0.3, 0)
    H.add(g)
    return g
  })
  mesh(weld([block(0.55, 0.03, 0.36, 0.01, -2.55, 0.78, 1.05)]), M.dark, H)
  const lapM = new THREE.MeshBasicMaterial({ color: '#05080d' })
  mesh(new THREE.PlaneGeometry(0.5, 0.32).rotateX(-0.25).translate(-2.55, 0.96, 0.84), lapM, H).castShadow = false
  const roomL = new THREE.PointLight('#ffd49a', 0, 11, 1.8)
  roomL.position.set(-2.5, 2.7, 1.3)
  H.add(roomL)
  const kitL = new THREE.PointLight('#ffe3bd', 0, 10, 1.8)
  kitL.position.set(3.0, 3.3, 0.6)
  H.add(kitL)
  mesh(rod(0.22, 0, 0.05, 24, 0.01).rotateX(Math.PI / 2).translate(3.0, 3.86, 0.4), pendM, H).castShadow = false
  // Meter and service mast on the outside wall, breaker panel inside
  const met = new THREE.Group()
  met.position.set(168.38, 2.0, 0.9)
  scene.add(met)
  mesh(weld([block(0.22, 0.78, 0.56, 0.04)]), M.castLight, met)
  mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.14, 32).rotateZ(Math.PI / 2).translate(-0.16, 0.08, 0), M.glass, met)
  mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 32).rotateZ(Math.PI / 2).translate(-0.12, 0.08, 0), std('#f2f6fa', { roughness: 0.6 }), met)
  const disc = mesh(weld([block(0.012, 0.014, 0.3, 0.002, -0.17, 0, 0), block(0.02, 0.024, 0.05, 0.004, -0.175, 0, 0.1)]), M.steel, met)
  const lcdC = document.createElement('canvas')
  lcdC.width = 256
  lcdC.height = 96
  const lcdT = new THREE.CanvasTexture(lcdC)
  lcdT.colorSpace = THREE.SRGBColorSpace
  const lcd = mesh(new THREE.PlaneGeometry(0.3, 0.1125).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: lcdT }), met)
  lcd.position.set(-0.146, 0.13, 0)
  lcd.castShadow = false
  let kwh = 4217.3
  let shown = ''
  const drawMeter = () => {
    const txt = kwh.toFixed(2).padStart(8, '0')
    if (txt === shown) return
    shown = txt
    const g = lcdC.getContext('2d')!
    g.fillStyle = '#06251c'
    g.fillRect(0, 0, 256, 96)
    g.fillStyle = '#5dffc9'
    g.font = '600 46px "JetBrains Mono", monospace'
    g.textAlign = 'center'
    g.fillText(txt, 128, 52)
    g.font = '500 22px "JetBrains Mono", monospace'
    g.fillText('kWh', 128, 82)
    lcdT.needsUpdate = true
  }
  drawMeter()
  mesh(weld([bar(v3(168.42, 2.4, 0.9), v3(168.42, 5.6, 0.9), 0.05, 8), new THREE.SphereGeometry(0.1, 12, 8).translate(168.42, 5.65, 0.9)]), M.steel)
  mesh(weld([block(0.12, 0.9, 0.6, 0.03, -4.72, 2.0, 2.0)]), M.castLight, H)
  // An electric car on the drive
  const car = new THREE.Group()
  car.position.set(163.2, 0, 1.6)
  car.scale.setScalar(2.9)
  scene.add(car)
  mesh(carGeo(), std('#1a72b8', { metalness: 0.55, roughness: 0.28 }), car)
  mesh(weld([-0.3, 0.3].flatMap((x) => [-0.2, 0.2].map((z) => rod(0.1, z - 0.04, z + 0.04, 18, 0.01).translate(x, 0.1, 0)))), M.rubber, car)
  const plug = energyMaterial('#00ffab', 4, 0.1)
  scene.add(new THREE.Mesh(tube([v3(164.7, 0.75, 1.6), v3(166.0, 0.35, 1.6), v3(167.4, 0.5, 1.4), v3(168.25, 1.4, 1.2)], 0.045, 30, 6), plug.mat))

  /* ---------- One continuous path of light through all of it ---------- */
  const A0 = arms[4]!
  const path: THREE.Vector3[] = [v3(0.5, 12.05, 1.2), v3(0.1, 11.7, 0.1), v3(0.3, 6, 0.42), v3(0.4, 0.5, 0.5), v3(2.5, 0.16, 0.6), v3(9.5, 0.16, 0.5), v3(10.9, 1.2, 1.02), v3(13, 1.95, 1.02), v3(15.1, 1.2, 1.02), v3(16.6, 0.16, 0.5), v3(20.4, 0.2, 0.2), v3(21.9, 2.4, 0.05), v3(22.85, 3.8, 0), v3(23.2, 2.2, 0.5), v3(24, 1.6, 0.55), v3(24.8, 2.2, 0.5), v3(25.05, 5.2, 0), v3(29, 7.6, 1.0)]
  const at: number[] = [0, 7, 14]
  for (let i = 0; i < PX.length - 1; i++) {
    if (i === 2) at.push(path.length)
    path.push(...sag(v3(PX[i]!, A0[0], A0[1]), v3(PX[i + 1]!, A0[0], A0[1]), 1.25, 9))
  }
  path.push(v3(106, A0[0], A0[1]), v3(gantry, 7.4, A0[1] * 0.8), v3(118.3, 3.3, 1.5), v3(121, 4.9, 0.4))
  at.push(path.length)
  path.push(v3(122.4, 2.4, 0.2), v3(124.2, 3.6, 0), v3(127, 5.6, 0), v3(130.5, 6.8, 0))
  for (let i = 0; i < 2; i++) path.push(...sag(v3(poleX[i]!, 7.84, 0), v3(poleX[i + 1]!, 7.84, 0), 0.32, 6))
  path.push(v3(147.9, 7.6, 0.1), v3(148, 6.5, 0.5))
  at.push(path.length)
  path.push(v3(148.1, 5.4, 1.1), v3(148.4, 6.6, 0.9), v3(149, 7.2, 1.05))
  path.push(...sag(v3(149.6, 7.3, 1.1), v3(156, 7.32, 1.1), 0.3, 6))
  at.push(path.length)
  path.push(...sag(v3(156, 7.32, 1.1), v3(164, 7.32, 1.1), 0.32, 6), v3(164, 7.32, 1.1), v3(166.4, 6.3, 1.0), v3(168.4, 5.65, 0.9), v3(168.42, 3.4, 0.9))
  at.push(path.length)
  path.push(v3(168.44, 2.35, 0.9), v3(168.62, 2.0, 0.8), v3(168.8, 3.2, 0.6), v3(169.6, 3.84, 0.3))
  at.push(path.length)
  path.push(v3(170.7, 3.86, -0.35), v3(173.4, 3.86, -0.6))
  at.push(path.length)
  path.push(v3(176.4, 3.86, -1.0), v3(177.4, 2.9, -3.0), v3(177.5, 1.6, -3.2))
  const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal')
  const lens = curve.getLengths(path.length * 24)
  const total = lens[lens.length - 1]!
  // Fraction of the path, by length, at each stop
  const reach = at.map((i) => lens[Math.min(lens.length - 1, Math.round((i / (path.length - 1)) * (path.length * 24)))]! / total)
  const flow = energyMaterial('#ffe600', 62, 0.12)
  const trail = new THREE.Mesh(new THREE.TubeGeometry(curve, low ? 700 : 1500, 0.075, 6), flow.mat)
  trail.frustumCulled = false
  trail.renderOrder = 6
  scene.add(trail)
  const spark = glowSprite('#fff3a0', 1.7, 1)
  const halo = glowSprite('#ffd23f', 5.5, 0.55)
  scene.add(spark, halo)
  const sparkL = new THREE.PointLight('#ffe07a', 30, 14, 1.8)
  scene.add(sparkL)

  /* ---------- Light ---------- */
  const moon = new THREE.DirectionalLight('#9cc6ff', 1.25)
  moon.castShadow = !low
  moon.shadow.mapSize.setScalar(tier === 'high' ? 2048 : 1024)
  moon.shadow.bias = -0.0005
  moon.shadow.normalBias = 0.04
  Object.assign(moon.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 120 })
  scene.add(moon, moon.target)
  scene.add(new THREE.HemisphereLight('#3f74ad', '#0a1a20', 0.5))
  const fill = new THREE.PointLight('#cfe6ff', 0, 46, 2)
  scene.add(fill)

  const poses: Pose[] = [
    pose(v3(11, 9.4, 23), v3(1, 9.6, 0), 40),
    pose(v3(16.4, 3.3, 9.4), v3(13, 1.75, 0), 38),
    pose(v3(27.8, 4.6, 11.8), v3(24, 2.9, 0), 38),
    pose(v3(57, 15.5, 25), v3(74, 7.6, 0), 42),
    pose(v3(128.6, 8.2, 18.5), v3(121.6, 3.2, -0.6), 40),
    pose(v3(152.2, 7.8, 9.0), v3(148.1, 6.0, 0.2), 36),
    pose(v3(143.4, 7.4, 9.8), v3(157.5, 4.7, -0.6), 44),
    pose(v3(166.0, 2.55, 3.3), v3(168.3, 2.2, 0.85), 32),
    pose(v3(170.4, 5.2, 19.8), v3(172.9, 3.0, 0), 38),
    pose(v3(174.4, 3.0, 12.2), v3(173.6, 2.0, -1.5), 37),
  ]
  /** Where the markers sit */
  const anchors: [string, THREE.Vector3][] = [
    ['stop:0', v3(0.35, 12.1, 0.9)],
    ['stop:1', v3(13, 3.35, 0.9)],
    ['stop:2', v3(24, 3.0, 1.1)],
    ['stop:3', v3(72, 14, 0)],
    ['stop:4', v3(122.6, 3.3, 0)],
    ['stop:5', v3(148, 6.2, 0.9)],
    ['stop:6', v3(156, 7.4, 1.1)],
    ['stop:7', v3(168.2, 2.4, 0.9)],
    ['stop:8', v3(173.4, 5.2, 1.8)],
    ['use:lamp', v3(170.7, 3.5, -0.4)],
    ['use:tv', v3(170.7, 1.95, -4.2)],
    ['use:laptop', v3(170.85, 0.72, 0.3)],
    ['use:fridge', v3(177.5, 2.65, -3.3)],
    ['use:washer', v3(175.35, 0.66, -3.2)],
    ['use:kettle', v3(176.3, 2.0, -3.7)],
  ]
  const lit: Record<string, number> = {}
  const last = pose(v3(158, 27, 62), v3(182, 9, -26), 44)
  const rig = new Rig()
  let phase = 0
  let head = 0

  const update = (f: Frame) => {
    const { dt, t } = f
    const J = views.journey
    const paused = ui().paused
    const { q, k, end } = journeyAt()
    const j = clamp(Math.floor(k), 0, 8)
    let P = mixPose(poses[j]!, poses[j + 1]!, k - j)
    // Climb between far-apart stops instead of cutting through the scenery
    const far = Math.abs(STOP_X[j + 1]! - STOP_X[j]!)
    if (far > 30) {
      const arc = Math.sin((k - j) * Math.PI)
      P.p.y += arc * 3.2
      P.p.z += arc * 3
    }
    P = mixPose(P, last, end)
    const intro = 1 - smooth(-0.75, 0.05, q)
    if (intro > 0) P = mixPose(P, pose(v3(-12, 6.6, 33), v3(15, 9.6, -6), 44), intro)
    const wide = f.w >= 1024
    P.p.x += pointer.sx * 0.9 * (P.p.distanceTo(P.t) / 16)
    P.p.y += pointer.sy * 0.35
    P.fov = fitFov(P.fov, f.aspect, k > 6.4 && k < 7.6 ? 24 : lerp(34, 45, smooth(7.6, 8.4, k) * (1 - end)))
    P.sx = wide ? lerp(lerp(0.665, 0.5, end), 0.6, intro) : 0.5
    P.sy = wide ? 0.47 : lerp(0.3, 0.42, end)
    rig.apply(f.camera, P, dt, f.w, f.h, ui().reduced ? 0.03 : 0.17, 0.12, 900)

    // The light runs just ahead of the camera
    const goal = q < -0.2 ? 0.012 : lerp(reach[j]!, reach[j + 1]!, k - j) + 0.006
    head += (Math.max(goal, end * 1.02) - head) * ease(dt, 0.2)
    flow.u.uReach.value = clamp(head, 0, 1.02)
    if (!paused) phase += dt * 0.95
    flow.u.uPhase.value = phase
    flow.u.uPower.value = 0.85
    const hp = curve.getPointAt(clamp(head, 0, 1))
    spark.position.copy(hp)
    halo.position.copy(hp)
    sparkL.position.copy(hp).add(v3(0, 0.3, 0.8))
    const pulse = 0.8 + 0.2 * Math.sin(t * 17)
    const show = 1 - end
    ;(spark.material as THREE.SpriteMaterial).opacity = show * pulse
    ;(halo.material as THREE.SpriteMaterial).opacity = 0.42 * show * pulse
    sparkL.intensity = 26 * show * pulse

    rotors.forEach((w) => {
      if (!paused) w.o.rotation.z -= dt * (1.1 + Math.min(1.6, Math.abs(sim.omega) * 0.3)) * w.k
    })
    uWave.uT.value = t
    tank.u.uSolid.value = 1 - 0.95 * smooth(1.25, 1.85, k) * (1 - smooth(2.4, 2.9, k))
    const ac = Math.sin(t * 5)
    lv.emissive.setRGB(1, 0.8, 0).multiplyScalar(0.22 + 0.2 * ac * ac)
    hv.emissive.setRGB(0, 0.8, 1).multiplyScalar(0.16 + 0.2 * ac * ac)

    // Arrival: street first, then rooms, then the skyline
    const street = smooth(5.6, 6.8, k)
    uStreet.value += (street * 0.75 - uStreet.value) * ease(dt, 0.3)
    lampG.forEach(({ g, pool }, n2) => {
      const on = smooth(0, 1, clamp(street * (lampG.length + 1) - n2, 0, 1))
      ;(g.material as THREE.SpriteMaterial).opacity = on * 0.75
      ;(pool.material as THREE.MeshBasicMaterial).opacity = on * 0.2
    })
    uCity.value += (smooth(5.4, 9.2, k) * 0.45 + end * 0.55 - uCity.value) * ease(dt, 0.35)
    haze.forEach((h) => ((h.material as THREE.SpriteMaterial).opacity = uCity.value * 0.2))
    const inHome = smooth(7.55, 8.3, k)
    const arrive = smooth(8.4, 9.0, k)
    // Each appliance follows its own switch once the light has arrived
    for (const id in J.on) lit[id] = (lit[id] ?? 0) + ((J.on[id] ? arrive : 0) - (lit[id] ?? 0)) * ease(dt, 0.12)
    const lamp = inHome * lerp(1, lit.lamp ?? 1, arrive)
    roomL.intensity = 3 * inHome + lamp * 24
    kitL.intensity = inHome * 17
    pendM.color.setRGB(0.12 + lamp * 7, 0.1 + lamp * 5.2, 0.05 + lamp * 2.6)
    const flick = 0.75 + 0.25 * Math.sin(t * 2.3) * Math.sin(t * 5.1)
    const tv = lit.tv ?? 0
    tvM.color.setRGB(0.02 + tv * 0.35 * flick, 0.03 + tv * 0.95 * flick, 0.05 + tv * 1.7)
    const lap = lit.laptop ?? 0
    lapM.color.setRGB(0.02 + lap * 0.9, 0.03 + lap * 1.1, 0.05 + lap * 1.3)
    if (!paused) wash.rotation.z += dt * (lit.washer ?? 0) * 6
    const app = lit.kettle ?? 0
    ;(kettle.material as THREE.MeshStandardMaterial).emissive.setRGB(app * 0.5, app * 0.1, 0)
    fridgeM.color.setRGB(0.05 + (lit.fridge ?? 0) * 0.1, 0.1 + (lit.fridge ?? 0) * 2.2, 0.12 + (lit.fridge ?? 0) * 1.5)
    steam.forEach((s, n2) => {
      const c = (t * 0.5 + n2 / 4) % 1
      s.position.set(2.86 + Math.sin(t + n2) * 0.05, 1.75 + c * 0.9, -2.3)
      s.scale.setScalar(0.18 + c * 0.42)
      ;(s.material as THREE.SpriteMaterial).opacity = app * 0.4 * (1 - c) * smooth(0, 0.2, c)
    })
    disc.position.z = Math.sin(t * 3) * 0.05
    if (k > 6.3 && k < 7.8) {
      if (!paused) kwh += dt * 0.021
      drawMeter()
    }
    plug.u.uPhase.value = phase
    plug.u.uPower.value = smooth(6.8, 7.4, k) * 0.9

    for (const [key, at3] of anchors) put(key, at3, f.camera, f.w, f.h)

    const fx = f.camera.position
    moon.target.position.set(P.t.x, 0, P.t.z)
    moon.position.copy(moon.target.position).add(v3(-15, 26, 18))
    fill.position.copy(fx).lerp(P.t, 0.25).add(v3(-2, 3.5, 0))
    fill.intensity = 85 * (1 - end) * (1 - 0.7 * inHome)
    fill.distance = 60
  }

  return {
    scene,
    update,
    look: () => ({ bloom: 0.72, exposure: 1, vignette: 0.5 }),
    dispose() {
      disposeTree(scene)
      env.dispose()
    },
  }
}
export default create
