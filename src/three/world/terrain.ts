import * as THREE from 'three'
import { smooth, TAU } from '@/core/physics'
import { fbm2, noise2, rng, v3, weld, bar } from '../geo'
import { energyMaterial, glowSprite, glowTexture } from '../materials'
import { NOISE_GLSL, SKY_GLSL, type SkyU } from './sky'

/** Height of the land in metres. The turbine stands on the flat pad at 0,0. */
export function groundH(x: number, z: number): number {
  const d = Math.hypot(x, z)
  const calm = 1 - 0.9 * Math.exp(-((x + 8) ** 2 + (z - 92) ** 2) / 1300)
  let h = (fbm2(x * 0.011 + 5, z * 0.011 - 3, 4) - 0.47) * 15 * smooth(12, 90, d) * calm
  h += (noise2(x * 0.06, z * 0.06) - 0.5) * 0.9 * smooth(10, 40, d)
  // A grassy crest in the foreground, a valley behind for the town
  h += 11.6 * smooth(44, 90, z) - 0.5 * smooth(92, 110, z)
  h -= 34 * smooth(45, 265, -z + 0.22 * Math.abs(x))
  const dv = Math.hypot(x + 40, z + 330)
  h += smooth(300, 900, dv) * 58 * (0.3 + fbm2(x * 0.0032, z * 0.0032, 3) * 1.35) * smooth(30, 420, d)
  return h
}

/** Gives a built-in material the same air as the sky, so distance reads correctly. */
export function atmos<T extends THREE.Material>(m: T, u: SkyU, extra?: (s: THREE.WebGLProgramParametersWithUniforms) => void, key = '') {
  m.onBeforeCompile = (s) => {
    for (const [k, v] of Object.entries(u)) if (!(k in s.uniforms)) s.uniforms[k] = v
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAW = (inverse(viewMatrix)*mvPosition).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAW; uniform float uFog; ${SKY_GLSL}`)
      .replace(
        '#include <tonemapping_fragment>',
        `{ vec3 av = vAW-cameraPosition; float ad=length(av); vec3 dd=av/ad;
          float af = 1.0-exp(-ad*uFog*1.15);
          af = clamp(af + (1.0-exp(-ad*uFog*2.0))*exp(-max(vAW.y+34.0,0.0)*0.09)*0.2, 0.0, 0.96);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, skyBase(normalize(vec3(dd.x,max(dd.y,0.012),dd.z)))*0.94, af);
          gl_FragColor.rgb += vec3(0.16,0.2,0.26)*uFlash;
          gl_FragColor.rgb *= 1.0-uIso; }
        #include <tonemapping_fragment>`,
      )
    extra?.(s)
  }
  m.customProgramCacheKey = () => 'atmos' + key
  return m
}

export function makeTerrain(u: SkyU, fine: boolean) {
  const rings = fine ? 104 : 64
  const seg = fine ? 160 : 96
  const pos: number[] = []
  const idx: number[] = []
  for (let j = 0; j <= rings; j++) {
    const r = 1180 * (j / rings) ** 2.1
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      pos.push(x, groundH(x, z), z)
    }
  }
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i
      idx.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const grass = { value: new THREE.Color() }
  const m = atmos(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.96, side: THREE.DoubleSide, envMapIntensity: 0.35 }),
    u,
    (s) => {
      s.uniforms.uGrass = grass
      s.uniforms.uNoise ??= u.uNoise
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uGrass,uGround; ${NOISE_GLSL}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float gn = fbm(vAW.xz*0.035,4);
          float gd = fbm(vAW.xz*0.6,3);
          float field = n2(floor(vAW.xz/vec2(58.0,41.0)+n2(vAW.xz*0.01)*1.5)*3.7);
          vec3 gc = mix(uGround*0.75, uGrass*0.72, smoothstep(0.28,0.68,gn));
          gc *= 0.78+0.44*gd;
          float far = smoothstep(90.0,240.0,length(vAW.xz));
          gc = mix(gc, mix(uGround*0.8,uGrass*0.85,field), far*0.55);
          // Bare gravel around the tower and the track that leads to it
          float pad = 1.0-smoothstep(5.5,9.5+gd*3.0,length(vAW.xz));
          float trail = (1.0-smoothstep(1.4,2.4+gd,abs(vAW.x-14.0*sin(vAW.z*0.03)-3.0)))*step(0.0,vAW.z);
          gc = mix(gc, vec3(0.32,0.34,0.35)*(0.6+0.5*gd), max(pad,trail*0.7));
          diffuseColor.rgb = gc;`,
        )
    },
    'terrain',
  )
  const mesh = new THREE.Mesh(g, m)
  mesh.receiveShadow = true
  return { mesh, grass }
}

/** Waving foreground grass. One draw call, all motion in the vertex shader. */
export function makeGrass(u: SkyU, count: number) {
  const segs = 4
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    if (i < segs) pos.push(-0.5, t, 0, 0.5, t, 0)
    else pos.push(0, 1, 0)
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2
    if (i < segs - 1) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    else idx.push(a, a + 1, a + 2)
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  const r = rng(77)
  const at = new Float32Array(count * 3)
  const rn = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    // Dense at the crest in front of the camera, thinning with distance
    const near = r() < 0.72
    const d = near ? 2.2 + 26 * r() ** 1.5 : 26 + 70 * r()
    const x = -8 + (r() * 2 - 1) * (d * 1.05 + 5)
    const z = 101 - d
    at.set([x, groundH(x, z) - 0.04, z], i * 3)
    rn.set([r(), r(), r(), r()], i * 4)
  }
  g.setAttribute('aPos', new THREE.InstancedBufferAttribute(at, 3))
  g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rn, 4))
  g.instanceCount = count
  const uniforms = {
    ...u,
    uGrass: { value: new THREE.Color() },
    uPhase: { value: 0 },
    uBend: { value: 0.3 },
    uDir: { value: new THREE.Vector2(0.36, -0.93) },
    uSunC: { value: new THREE.Color() },
    uPoint: { value: new THREE.Vector3(0, -99, 0) },
    uPush: { value: new THREE.Vector2() },
  }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 aPos; attribute vec4 aRnd; varying float vT; varying vec3 vW; varying float vR;
      uniform float uPhase,uBend; uniform vec2 uDir,uPush; uniform vec3 uPoint;
      ${NOISE_GLSL}
      void main(){
        float t = position.y; vT=t; vR=aRnd.z;
        float dist = distance(aPos, cameraPosition);
        float h = (0.34+aRnd.x*0.52)*(0.75+0.7*n2(aPos.xz*0.35));
        float w = (0.018+0.016*aRnd.z)*(1.0+dist*0.028)*(1.0-t*0.86);
        float a = aRnd.y*6.283;
        // Gusts travel across the meadow as visible waves
        float g = n2(aPos.xz*0.085 - uDir*uPhase*0.42);
        float bend = uBend*(0.25+1.25*g) + sin(uPhase*2.6+aRnd.w*6.283+aPos.x*0.6)*0.07*(0.4+uBend*1.6);
        vec2 lean = uDir*bend + vec2(cos(a),sin(a))*(0.16+0.2*aRnd.w);
        float m = exp(-dot(aPos-uPoint,aPos-uPoint)*0.05); lean += uPush*m;
        float l = min(length(lean),1.25);
        vec3 p = aPos;
        p.xz += vec2(cos(a),sin(a))*position.x*w;
        p.xz += lean*t*t*h;
        p.y += t*h*(1.0-0.34*l*t);
        vW=p;
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vT,vR; varying vec3 vW; uniform vec3 uGrass,uGround,uSunC; uniform float uFog;
      ${SKY_GLSL}
      void main(){
        vec3 v = vW-cameraPosition; float d=length(v); v/=d;
        vec3 c = mix(uGround*0.32, uGrass*(0.78+0.5*vR), vT);
        // Light shines through blades between the eye and the sun
        float back = pow(max(dot(v,uSun)*0.5+0.5,0.0),3.0);
        c += uGrass*uSunC*back*vT*vT*0.9*(1.0-uNight*0.8);
        c += uHor*0.10*vT;
        float f = 1.0-exp(-d*uFog*1.3);
        c = mix(c, skyBase(normalize(vec3(v.x,max(v.y,0.012),v.z))), f);
        c += vec3(0.1,0.13,0.17)*uFlash*vT;
        gl_FragColor = vec4(c*(1.0-uIso),1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(g, mat)
  mesh.frustumCulled = false
  return { mesh, u: uniforms }
}

export function makeTrees(u: SkyU, count: number) {
  // Ragged tiers of drooping branches read as a real conifer, even at close range
  const jag = rng(4)
  const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.02, 0.035, 0.3, 5).translate(0, 0.12, 0)]
  const tiers = 9
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1)
    const g = new THREE.ConeGeometry(0.235 * (1 - f) ** 0.85 + 0.028, 0.2 - 0.05 * f, 11, 1, true)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let k = 0; k < p.count; k++) {
      if (p.getY(k) > 0) continue
      const m = 0.62 + 0.55 * (k % 2) + jag() * 0.24
      p.setXYZ(k, p.getX(k) * m, p.getY(k) - 0.02 * (k % 2) - jag() * 0.02, p.getZ(k) * m)
    }
    g.rotateY(i * 1.3)
    g.translate(0, 0.2 + f * 0.74, 0)
    g.computeVertexNormals()
    parts.push(g)
  }
  const geo = weld(parts)
  const mat = atmos(new THREE.MeshStandardMaterial({ color: '#1c3f3b', roughness: 0.95, envMapIntensity: 0.25, side: THREE.DoubleSide }), u)
  const mesh = new THREE.InstancedMesh(geo, mat, count)
  const r = rng(5)
  const o = new THREE.Object3D()
  let n = 0
  let guard = 0
  while (n < count && guard++ < count * 30) {
    const a = r() * TAU
    const d = 60 + 720 * r() ** 1.25
    const x = Math.cos(a) * d
    const z = Math.sin(a) * d
    // Trees grow in groups, away from the camera path, the power line and the town
    if (noise2(x * 0.014 + 3, z * 0.014) < 0.5) continue
    if (z > -34) continue // keep the foreground open
    if (Math.hypot((x + 24) / 190, (z + 335) / 105) < 1) continue
    if (z < -20 && z > -260 && Math.abs(x + 12) < 26) continue
    const s = 6 + 8 * r()
    o.position.set(x, groundH(x, z) - 0.3, z)
    o.scale.set(s * (0.8 + 0.4 * r()), s, s * (0.8 + 0.4 * r()))
    o.rotation.y = r() * TAU
    o.updateMatrix()
    mesh.setMatrixAt(n, o.matrix)
    mesh.setColorAt(n, new THREE.Color().setScalar(0.65 + 0.6 * r()))
    n++
  }
  mesh.count = n
  mesh.frustumCulled = false
  return mesh
}

/** Windows drawn in the shader. A building is lit when its seed is below uLit. */
export const WINDOW_GLSL = /* glsl */ `
  varying vec3 vBP; varying vec3 vBN; varying float vSeed; varying float vPow;
  float wh(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453); }
  vec2 windowMask(vec2 cell, vec2 uvw){
    vec2 f = fract(uvw); vec2 aa = fwidth(uvw)*0.9;
    vec2 a = smoothstep(vec2(0.24,0.28)-aa,vec2(0.24,0.28)+aa,f)*(1.0-smoothstep(vec2(0.76,0.74)-aa,vec2(0.76,0.74)+aa,f));
    float m = a.x*a.y; float fade = 1.0-smoothstep(0.35,0.95,max(aa.x,aa.y));
    return vec2(mix(0.24,m,fade), wh(cell));
  }`

export function litBuildings(
  geo: THREE.BufferGeometry,
  count: number,
  mat: THREE.MeshStandardMaterial,
  u: SkyU,
  uLit: { value: number },
  opts: { cell?: [number, number]; share?: number; warm?: string } = {},
) {
  const [cw, ch] = opts.cell ?? [2.5, 2.9]
  const seeds = new Float32Array(count)
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1))
  atmos(
    mat,
    u,
    (s) => {
      s.uniforms.uLit = uLit
      s.uniforms.uWarm = { value: new THREE.Color(opts.warm ?? '#ffcf7a') }
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aSeed; varying vec3 vBP; varying vec3 vBN; varying float vSeed; varying float vPow; uniform float uLit;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 bs = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
          vBP = position*bs; vBN = normal; vSeed = aSeed; vPow = smoothstep(aSeed-0.012,aSeed+0.012,uLit)*step(0.004,uLit);`,
        )
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uWarm; ${WINDOW_GLSL}`)
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          if(abs(vBN.y)<0.3){
            float along = abs(vBN.x)>abs(vBN.z) ? vBP.z : vBP.x;
            vec2 uvw = vec2(along/${cw.toFixed(2)}+0.5, vBP.y/${ch.toFixed(2)}+0.08);
            vec2 w = windowMask(floor(uvw)+floor(vSeed*917.0), uvw);
            float on = step(w.y, ${(opts.share ?? 0.72).toFixed(2)})*vPow;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02,0.035,0.06), w.x*0.8);
            float tone = wh(floor(uvw)*2.9+vSeed*31.0);
            totalEmissiveRadiance += mix(uWarm, vec3(0.86,0.93,1.0), step(0.8,tone)*0.8)*w.x*on*(0.7+1.7*wh(floor(uvw)*1.7+vSeed*77.0));
          }`,
        )
    },
    'lit' + cw + ch + (opts.share ?? ''),
  )
  const mesh = new THREE.InstancedMesh(geo, mat, count)
  mesh.frustumCulled = false
  return { mesh, seeds }
}

export function gableHouse(): THREE.BufferGeometry {
  // Unit footprint, walls 0..0.62, ridge at 1
  const s = new THREE.Shape()
  s.moveTo(-0.5, 0)
  s.lineTo(0.5, 0)
  s.lineTo(0.5, 0.6)
  s.lineTo(0, 1)
  s.lineTo(-0.5, 0.6)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false })
  g.translate(0, 0, -0.5)
  return g.toNonIndexed()
}

/** The town in the valley that the visitor lights up. */
export function makeTown(u: SkyU, count: number) {
  const group = new THREE.Group()
  const uLit = { value: 0 }
  const r = rng(21)
  const cx = -24
  const cz = -335
  const spots: { x: number; z: number; d: number; ang: number }[] = []
  let guard = 0
  while (spots.length < count && guard++ < count * 60) {
    const a = r() * TAU
    const q = Math.sqrt(r())
    const x = cx + Math.cos(a) * q * 172 + (r() - 0.5) * 8
    const z = cz + Math.sin(a) * q * 84
    if (spots.some((s) => Math.abs(s.x - x) < 11.5 && Math.abs(s.z - z) < 11.5)) continue
    // Leave streets open
    if (Math.abs((x - cx + z * 0.12) % 46) < 4 || Math.abs((z - cz - x * 0.06) % 38) < 4) continue
    spots.push({ x, z, d: q, ang: 0.1 + (r() < 0.5 ? 0 : Math.PI / 2) })
  }
  spots.sort((a, b) => a.d - b.d)
  const o = new THREE.Object3D()
  const homes = spots.slice(26)
  const blocks = spots.slice(0, 26)
  const wall = litBuildings(gableHouse(), homes.length, new THREE.MeshStandardMaterial({ color: '#93a6b8', roughness: 0.85, envMapIntensity: 0.4 }), u, uLit, { cell: [2.4, 2.7] })
  homes.forEach((s, i) => {
    o.position.set(s.x, groundH(s.x, s.z) - 0.4, s.z)
    o.rotation.y = s.ang
    o.scale.set(7 + r() * 3, 6.4 + r() * 2.2, 8.5 + r() * 4)
    o.updateMatrix()
    wall.mesh.setMatrixAt(i, o.matrix)
    // Lights spread outward from the centre as more power arrives
    wall.seeds[i] = THREE.MathUtils.clamp(0.06 + s.d * 0.72 + r() * 0.2, 0.03, 0.97)
    wall.mesh.setColorAt(i, new THREE.Color().setHSL(0.56 + r() * 0.06, 0.1 + r() * 0.12, 0.5 + r() * 0.34))
  })
  const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed()
  box.translate(0, 0.5, 0)
  const tall = litBuildings(box, blocks.length, new THREE.MeshStandardMaterial({ color: '#6f8499', roughness: 0.7, envMapIntensity: 0.5 }), u, uLit, { cell: [2.3, 3.1], share: 0.78 })
  blocks.forEach((s, i) => {
    o.position.set(s.x, groundH(s.x, s.z) - 0.6, s.z)
    o.rotation.y = s.ang
    o.scale.set(11 + r() * 5, 13 + r() * 21 * (1 - s.d), 11 + r() * 5)
    o.updateMatrix()
    tall.mesh.setMatrixAt(i, o.matrix)
    tall.seeds[i] = THREE.MathUtils.clamp(0.03 + s.d * 0.5 + r() * 0.12, 0.02, 0.9)
  })
  group.add(wall.mesh, tall.mesh)

  // Street lamps as soft points
  const lamps = Math.round(count * 0.9)
  const p = new Float32Array(lamps * 3)
  const s = new Float32Array(lamps)
  for (let i = 0; i < lamps; i++) {
    const a = r() * TAU
    const q = Math.sqrt(r())
    const x = cx + Math.cos(a) * q * 176
    const z = cz + Math.sin(a) * q * 88
    p.set([x, groundH(x, z) + 5.2, z], i * 3)
    s[i] = 0.02 + q * 0.6
  }
  const pg = new THREE.BufferGeometry()
  pg.setAttribute('position', new THREE.BufferAttribute(p, 3))
  pg.setAttribute('aSeed', new THREE.BufferAttribute(s, 1))
  const uPx = { value: 1 }
  const pm = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: glowTexture() }, uLit, uPx, uIso: u.uIso },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSeed; varying float vOn; uniform float uLit,uPx; void main(){ vOn = smoothstep(aSeed-0.02,aSeed+0.02,uLit)*step(0.004,uLit);
      vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = min(uPx*2600.0/-mv.z, 90.0); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uIso; varying float vOn; void main(){ float a = texture2D(uMap,gl_PointCoord).r; gl_FragColor = vec4(vec3(1.0,0.76,0.4)*1.5, a*vOn*(1.0-uIso)); }`,
  })
  const pts = new THREE.Points(pg, pm)
  pts.frustumCulled = false
  group.add(pts)

  const haze = [
    [cx, 3, cz, 330],
    [cx - 70, 0, cz + 14, 210],
    [cx + 78, 0, cz - 6, 210],
  ].map(([x, y, z, sz]) => {
    const g = glowSprite('#ffb85c', 1, 0)
    g.position.set(x!, groundH(x!, z!) + y! + 8, z!)
    g.scale.set(sz!, sz! * 0.3, 1)
    group.add(g)
    return g
  })
  return { group, uLit, uPx, haze, count: homes.length + blocks.length }
}

/** Poles and wires from the turbine to the town, with light running along them. */
export function makeLine(u: SkyU) {
  const group = new THREE.Group()
  const path: THREE.Vector3[] = [
    [5, -7], [2, -46], [-7, -92], [-14, -138], [-17, -184], [-20, -228], [-22, -268],
  ].map(([x, z]) => v3(x!, groundH(x!, z!), z!))
  const pole = weld([
    bar(v3(0, -1, 0), v3(0, 9.6, 0), 0.15, 8),
    bar(v3(-1.5, 9, 0), v3(1.5, 9, 0), 0.075, 6),
    bar(v3(-1.35, 9, 0), v3(-1.35, 9.45, 0), 0.06, 6),
    bar(v3(1.35, 9, 0), v3(1.35, 9.45, 0), 0.06, 6),
    bar(v3(0, 9.5, 0), v3(0, 10.05, 0), 0.06, 6),
  ])
  const poles = new THREE.InstancedMesh(pole, atmos(new THREE.MeshStandardMaterial({ color: '#5c6b7c', roughness: 0.7, metalness: 0.3 }), u), path.length)
  const o = new THREE.Object3D()
  path.forEach((p, i) => {
    const n = path[Math.min(i + 1, path.length - 1)]!
    const b = path[Math.max(i - 1, 0)]!
    o.position.copy(p)
    o.rotation.y = Math.atan2(n.x - b.x, n.z - b.z)
    o.updateMatrix()
    poles.setMatrixAt(i, o.matrix)
  })
  poles.frustumCulled = false
  group.add(poles)
  const energy = energyMaterial('#ffe600', 26, 0.05)
  const wires: THREE.BufferGeometry[] = []
  for (const off of [-1.35, 0, 1.35]) {
    const pts: THREE.Vector3[] = []
    path.forEach((p, i) => {
      if (i === path.length - 1) return
      const q = path[i + 1]!
      const dir = q.clone().sub(p).setY(0).normalize()
      const side = v3(dir.z, 0, -dir.x).multiplyScalar(-off)
      for (let k = 0; k < 10; k++) {
        const t = k / 10
        const w = p.clone().lerp(q, t).add(side)
        w.y += (off ? 9.45 : 10.05) - Math.sin(t * Math.PI) * 1.7
        pts.push(w)
      }
    })
    wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 0.085, 5))
  }
  const geo = weld(wires)
  group.add(new THREE.Mesh(geo, atmos(new THREE.MeshStandardMaterial({ color: '#1a2531', roughness: 0.6 }), u)))
  const live = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map((p) => p.clone().setY(p.y + 10.05))), 200, 0.24, 6), energy.mat)
  live.frustumCulled = false
  // Follow the sagging middle wire exactly
  live.geometry.dispose()
  live.geometry = (() => {
    const pts: THREE.Vector3[] = [v3(0.8, 0.4, -2), v3(4.6, 2, -5.4)]
    path.forEach((p, i) => {
      if (i === path.length - 1) return
      const q = path[i + 1]!
      for (let k = 0; k < 10; k++) {
        const t = k / 10
        const w = p.clone().lerp(q, t)
        w.y += 10.05 - Math.sin(t * Math.PI) * 1.7
        pts.push(w)
      }
    })
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 320, 0.2, 6)
  })()
  group.add(live)
  // Transformer kiosk at the foot of the tower
  const kiosk = new THREE.Mesh(
    weld([new THREE.BoxGeometry(2.6, 2.3, 2.1).translate(4.8, 1.15, -4.6), new THREE.BoxGeometry(2.9, 0.18, 2.4).translate(4.8, 2.38, -4.6)]),
    new THREE.MeshStandardMaterial({ color: '#5a7f78', roughness: 0.6 }),
  )
  kiosk.castShadow = kiosk.receiveShadow = true
  group.add(kiosk)
  return { group, energy, path }
}
