import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BUILDINGS, cellX, cellZ, city, COLS, loads, MAX_BATTERY, MAX_TURBINES, PITCH, PLAN, stepCity, type Load } from '@/core/city'
import { engine } from '@/core/engine'
import { ease, lerp, operate, refConfig, smooth, TAU } from '@/core/physics'
import { pointer } from '@/core/pointer'
import { ui } from '@/core/store'
import { views } from '@/core/views'
import { bar, block, fbm2, rng, tube, v3, weld } from './geo'
import { carGeo, transformerGeo, treeGeo } from './kit'
import { disposeTree, energyMaterial, glowTexture, mats, studioEnv } from './materials'
import { pose, put, Rig } from './rig'
import { lightTurbine } from './turbine'
import { blendLook, cloneLook, LOOKS, makeSky, NOISE_GLSL, SKY_GLSL, skyUniforms, type Look, type LookId } from './world/sky'
import { atmos, gableHouse, WINDOW_GLSL } from './world/terrain'
import type { Frame, StageFactory } from './stage-types'

const HOURS: [number, LookId][] = [[0, 'night'], [5.2, 'night'], [6.6, 'dawn'], [8.4, 'breeze'], [15.8, 'breeze'], [18, 'dusk'], [19.6, 'night'], [24, 'night']]
const SEA = -0.9
const A = 41
const B = 23

/** Distance from the middle of the island, 1 at the shore */
const shore = (x: number, z: number) => {
  const a = Math.atan2(z / B, x / A)
  return (Math.abs(x / A) ** 3.2 + Math.abs(z / B) ** 3.2) ** (1 / 3.2) + (fbm2(Math.cos(a) * 1.7 + 3, Math.sin(a) * 1.7 + 7, 3) - 0.46) * 0.2
}
const cell = (c: number, r: number) => PLAN[r]?.[c] ?? '.'

const tinted = (parts: [THREE.BufferGeometry, string][]) => {
  const c = new THREE.Color()
  return mergeGeometries(
    parts.map(([g, hex]) => {
      const q = g.index ? g.toNonIndexed() : g.clone()
      for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k)
      c.set(hex)
      const n = q.attributes.position!.count
      const a = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
      q.setAttribute('color', new THREE.BufferAttribute(a, 3))
      return q
    }),
  )!
}

const create: StageFactory = async (gl, tier, step) => {
  const M = mats()
  const low = tier === 'low'
  const scene = new THREE.Scene()
  const env = studioEnv(gl, 'sky')
  scene.environment = env
  const u = skyUniforms()
  scene.add(makeSky(u, low ? 3 : 4))
  const look: Look = cloneLook(LOOKS.night)
  const uN = { value: 1 }
  const uWinR = { value: -50 }
  const uWinK = { value: 0 }
  const uLamp = { value: 0 }

  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D = scene) => {
    const o = new THREE.Mesh(g, m)
    o.castShadow = o.receiveShadow = true
    p.add(o)
    return o
  }
  const o3 = new THREE.Object3D()

  /* ---------- Sea and island ---------- */
  await step('Raising an island')
  const uTown = { value: 0 }
  const uSunC = { value: new THREE.Color('#ffffff') }
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(2600, 2600, 1, 1).rotateX(-Math.PI / 2).translate(0, SEA, 0),
    new THREE.ShaderMaterial({
      uniforms: { ...u, uTown, uSunC },
      vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW; uniform float uTime,uTown,uFog; uniform vec3 uSunC,uGround;
        ${NOISE_GLSL} ${SKY_GLSL}
        float H(vec2 p){ return n2(p*0.24+uTime*vec2(0.10,0.06))*1.5 + n2(p*0.8+uTime*vec2(-0.25,0.3))*0.5 + n2(p*2.1+uTime*vec2(0.6,0.2))*0.16; }
        void main(){
          vec3 v=vW-cameraPosition; float d=length(v); v/=d;
          vec2 p=vW.xz; float calm=1.0/(1.0+d*0.006);
          vec2 e=vec2(0.22,0.0);
          vec3 n=normalize(vec3((H(p-e.xy)-H(p+e.xy))*calm, 1.5, (H(p-e.yx)-H(p+e.yx))*calm));
          vec3 r=reflect(v,n); r.y=abs(r.y)+0.015; r=normalize(r);
          float f=0.03+0.97*pow(clamp(1.0-max(dot(-v,n),0.0),0.0,1.0),5.0);
          vec3 deep=mix(vec3(0.004,0.05,0.085),vec3(0.002,0.011,0.026),uNight);
          vec3 c=mix(deep,skyBase(r),clamp(f*0.9+0.06,0.0,1.0));
          c+=uSunC*(pow(max(dot(r,uSun),0.0),260.0)*3.0+pow(max(dot(r,uSun),0.0),24.0)*0.10)*mix(1.0,0.5,uNight);
          // Shallow water, surf and the light of the town
          float q=pow(pow(abs(p.x/${A.toFixed(1)}),3.2)+pow(abs(p.y/${B.toFixed(1)}),3.2),1.0/3.2);
          float ds=(q-1.0)*26.0;
          float near=exp(-max(ds,0.0)*0.2);
          c+=mix(vec3(0.0,0.10,0.11),vec3(0.0,0.012,0.02),uNight)*near;
          float surf=n2(p*1.3+uTime*0.25)*2.4;
          float w=smoothstep(0.0,0.5,1.2+surf-ds)*smoothstep(-2.6,0.2,ds);
          c+=vec3(0.75,0.88,0.95)*w*0.10*mix(1.0,0.16,uNight);
          float st=n2(vec2(p.x*1.1,p.y*0.22+uTime*0.5));
          c+=vec3(1.0,0.62,0.25)*uTown*exp(-max(ds,0.0)*0.11)*(0.05+0.55*st*st*st);
          c=mix(c,skyBase(normalize(vec3(v.x,0.012,v.z))),1.0-exp(-d*uFog*1.2));
          gl_FragColor=vec4(c,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  )
  scene.add(sea)
  {
    const g = new THREE.PlaneGeometry(108, 68, low ? 90 : 180, low ? 56 : 112).rotateX(-Math.PI / 2)
    const p = g.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(p.count * 3)
    const c = new THREE.Color()
    const grass = new THREE.Color('#3f7a58')
    const grass2 = new THREE.Color('#64995c')
    const sand = new THREE.Color('#cdbb93')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      const e = shore(x, z)
      const wild = smooth(0.9, 1, Math.max(Math.abs(x) / 36, Math.abs(z) / 19))
      const y = -0.012 + wild * fbm2(x * 0.2, z * 0.2, 3) * 0.9 * (1 - smooth(0.82, 0.98, e)) - smooth(0.9, 1.02, e) * 1.15 - smooth(1.0, 1.35, e) * 4
      p.setY(i, y)
      c.copy(grass).lerp(grass2, fbm2(x * 0.35 + 7, z * 0.35, 3)).lerp(sand, smooth(0.9, 0.955, e))
      col.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.computeVertexNormals()
    mesh(g, atmos(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.5 }), u)).castShadow = false
  }

  /* ---------- Streets, drawn once to a texture ---------- */
  await step('Drawing the streets')
  const GW = 74
  const GD = 38
  const px = low ? 13 : 25
  const lamps: [number, number][] = []
  const seen = new Set<string>()
  const roads: { a: THREE.Vector3; b: THREE.Vector3 }[] = []
  const paint = document.createElement('canvas')
  paint.width = GW * px
  paint.height = GD * px
  {
    const g = paint.getContext('2d')!
    g.scale(px, px)
    g.translate(GW / 2, GD / 2)
    const h = PITCH / 2
    const each = (f: (ch: string, x: number, z: number, c: number, r: number) => void) => PLAN.forEach((row, r) => [...row].forEach((ch, c) => ch !== '.' && f(ch, cellX(c), cellZ(r), c, r)))
    g.fillStyle = '#2a3440'
    each((_c, x, z) => {
      g.beginPath()
      g.roundRect(x - h - 0.52, z - h - 0.52, PITCH + 1.04, PITCH + 1.04, 0.7)
      g.fill()
    })
    const fills: Record<string, string> = { h: '#3d7450', a: '#48785a', o: '#7d8a98', H: '#94a2ae', S: '#8c8a7c', M: '#7f8c99', F: '#6d7781', T: '#7a7f86', C: '#36414d', p: '#4a8a57', u: '#808a92', b: '#808a92' }
    each((ch, x, z, c, r) => {
      const wide = 'HSMFTCb'.includes(ch) && cell(c + 1, r) === ch
      g.fillStyle = '#9aa7b3'
      g.beginPath()
      g.roundRect(x - h + 0.46, z - h + 0.46, PITCH - 0.92 + (wide ? 1 : 0), PITCH - 0.92, wide ? 0.05 : 0.42)
      g.fill()
      g.fillStyle = fills[ch]!
      g.beginPath()
      g.roundRect(x - h + 0.66, z - h + 0.66, PITCH - 1.32 + (wide ? 1.4 : 0), PITCH - 1.32, wide ? 0.02 : 0.3)
      g.fill()
      if (ch === 'p') {
        g.strokeStyle = '#c3b68f'
        g.lineWidth = 0.22
        g.beginPath()
        g.moveTo(x - 2, z - 1.8)
        g.bezierCurveTo(x - 0.4, z - 0.4, x + 0.8, z + 0.2, x + 2, z + 1.9)
        g.moveTo(x + 2, z - 1.7)
        g.quadraticCurveTo(x, z, x - 2, z + 1.4)
        g.stroke()
        g.fillStyle = '#3f8fb5'
        g.beginPath()
        g.ellipse(x - 0.7, z + 0.9, 0.8, 0.5, 0.4, 0, TAU)
        g.fill()
      }
      if (ch === 'h') {
        g.fillStyle = '#a7a99d'
        for (const [dx, dz] of [[-1.35, -1.9], [0, -1.95], [1.35, -1.9], [-0.8, 1.9], [0.85, 1.9]] as const) g.fillRect(x + dx - 0.1, z + dz - 0.3, 0.2, 0.7)
      }
      if (ch === 'S' && cell(c - 1, r) === 'S') {
        g.strokeStyle = '#b0623f'
        g.lineWidth = 0.34
        g.beginPath()
        g.roundRect(x - 0.9, z + 0.1, 2.6, 1.6, 0.8)
        g.stroke()
      }
      if (ch === 'C') {
        g.strokeStyle = '#d5dde5'
        g.lineWidth = 0.06
        for (let i = 0; i < 6; i++) {
          g.beginPath()
          g.moveTo(x - 2.2 + i * 0.85, z - 0.9)
          g.lineTo(x - 2.2 + i * 0.85, z + 0.6)
          g.stroke()
        }
      }
    })
    // Lane markings and lamps along every street
    g.strokeStyle = 'rgba(225,232,240,.75)'
    g.lineWidth = 0.055
    g.setLineDash([0.42, 0.42])
    const lamp = (x: number, z: number) => {
      const k = `${x.toFixed(1)},${z.toFixed(1)}`
      if (seen.has(k)) return
      seen.add(k)
      lamps.push([x, z])
    }
    for (let r = 0; r <= PLAN.length; r++) {
      let from: number | null = null
      for (let c = 0; c <= COLS; c++) {
        const on = c < COLS && (cell(c, r) !== '.' || cell(c, r - 1) !== '.')
        const inner = on && !(cell(c, r) === '.' && cell(c, r - 1) === '.')
        if (inner && from === null) from = c
        if (!inner && from !== null) {
          const z = cellZ(r) - h
          const x0 = cellX(from) - h
          const x1 = cellX(c) - h
          g.beginPath()
          g.moveTo(x0, z)
          g.lineTo(x1, z)
          g.stroke()
          roads.push({ a: v3(x0, 0, z), b: v3(x1, 0, z) })
          for (let x = x0 + 1.35; x < x1; x += 2.7) lamp(x, z + (Math.round(x / 2.7) % 2 ? 0.62 : -0.62))
          from = null
        }
      }
    }
    for (let c = 0; c <= COLS; c++) {
      let from: number | null = null
      for (let r = 0; r <= PLAN.length; r++) {
        const l = cell(c - 1, r)
        const q = cell(c, r)
        const on = r < PLAN.length && (l !== '.' || q !== '.') && !(l === q && 'HSMFTC'.includes(q))
        if (on && from === null) from = r
        if (!on && from !== null) {
          const x = cellX(c) - h
          const z0 = cellZ(from) - h
          const z1 = cellZ(r) - h
          g.beginPath()
          g.moveTo(x, z0)
          g.lineTo(x, z1)
          g.stroke()
          roads.push({ a: v3(x, 0, z0), b: v3(x, 0, z1) })
          for (let z = z0 + 2.7; z < z1; z += 5.4) lamp(x + 0.62, z)
          from = null
        }
      }
    }
    g.setLineDash([])
    // Railway along the south shore
    g.fillStyle = '#5f6163'
    g.fillRect(-36, 17.0, 72, 1.0)
    g.fillStyle = '#3f3430'
    for (let x = -36; x < 36; x += 0.36) g.fillRect(x, 17.14, 0.14, 0.72)
    g.fillStyle = '#c2ccd6'
    g.fillRect(-36, 17.27, 72, 0.06)
    g.fillRect(-36, 17.67, 72, 0.06)
  }
  const streets = new THREE.CanvasTexture(paint)
  streets.colorSpace = THREE.SRGBColorSpace
  streets.anisotropy = 8
  const plan = mesh(new THREE.PlaneGeometry(GW, GD).rotateX(-Math.PI / 2).translate(0, 0.012, 0), atmos(new THREE.MeshStandardMaterial({ map: streets, transparent: true, roughness: 0.9, envMapIntensity: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }), u))
  plan.castShadow = false
  plan.renderOrder = 1
  // Pools of lamplight, as one additive layer
  {
    const c = document.createElement('canvas')
    const s = low ? 8 : 14
    c.width = GW * s
    c.height = GD * s
    const g = c.getContext('2d')!
    g.globalCompositeOperation = 'lighter'
    for (const [x, z] of lamps) {
      const cx = (x + GW / 2) * s
      const cz = (z + GD / 2) * s
      const q = g.createRadialGradient(cx, cz, 0, cx, cz, 1.7 * s)
      q.addColorStop(0, 'rgba(255,190,110,.5)')
      q.addColorStop(0.4, 'rgba(255,160,80,.18)')
      q.addColorStop(1, 'rgba(255,140,60,0)')
      g.fillStyle = q
      g.fillRect(cx - 2 * s, cz - 2 * s, 4 * s, 4 * s)
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(GW, GD).rotateX(-Math.PI / 2).translate(0, 0.03, 0),
      new THREE.ShaderMaterial({
        uniforms: { uMap: { value: t }, uLamp },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `uniform sampler2D uMap; uniform float uLamp; varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(uMap,vUv).rgb*uLamp*0.85,1.0); }`,
      }),
    )
    pool.renderOrder = 2
    scene.add(pool)
  }
  {
    const post: THREE.BufferGeometry[] = lamps.map(([x, z]) => new THREE.CylinderGeometry(0.018, 0.026, 0.62, 5).translate(x, 0.31, z))
    mesh(weld(post), M.dark).castShadow = false
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap(([x, z]) => [x, 0.66, z]), 3))
    const pts = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uMap: { value: glowTexture() }, uLamp, uPx: { value: 1 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `uniform float uPx; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(uPx*1.5/-mv.z,90.0); gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `uniform sampler2D uMap; uniform float uLamp; void main(){ float a=texture2D(uMap,gl_PointCoord).a; gl_FragColor=vec4(vec3(1.0,0.70,0.36)*2.4,a*uLamp); }`,
      }),
    )
    pts.frustumCulled = false
    pts.renderOrder = 7
    scene.add(pts)
    ;(scene.userData as { lampPx?: { value: number } }).lampPx = (pts.material as THREE.ShaderMaterial).uniforms.uPx as { value: number }
  }

  /* ---------- Buildings ---------- */
  await step('Building the city')
  const groups: { pow: THREE.InstancedBufferAttribute; list: Load[] }[] = []
  const lit = (geo: THREE.BufferGeometry, list: Load[], o: { cell: [number, number]; share?: number; roof?: string; rough?: number; metal?: number; unit?: boolean; tone: (l: Load, c: THREE.Color) => void }) => {
    const g = geo.index ? geo.toNonIndexed() : geo
    const seed = new THREE.InstancedBufferAttribute(Float32Array.from(list, (l) => ((l.id * 0.618) % 1) * 0.9 + 0.05), 1)
    const pow = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1)
    pow.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('aSeed', seed)
    g.setAttribute('aPow', pow)
    const [cw, ch] = o.cell
    const uRoof = { value: new THREE.Color(o.roof ?? '#7a8797') }
    const m = atmos(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: o.rough ?? 0.8, metalness: o.metal ?? 0, envMapIntensity: 0.7 }),
      u,
      (s) => {
        Object.assign(s.uniforms, { uWarm: { value: new THREE.Color('#ffc566') }, uRoof, uN, uWinR, uWinK })
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float aSeed,aPow; varying vec3 vBP; varying vec3 vBN; varying float vSeed; varying float vPow;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vec3 bs = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
            vBP = position*bs; vBN = normal; vSeed = aSeed; vPow = aPow;`,
          )
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', `#include <common>\nuniform vec3 uWarm,uRoof; uniform float uN,uWinR,uWinK; ${WINDOW_GLSL}`)
          .replace('#include <color_fragment>', '#include <color_fragment>\nif(vBN.y>0.3) diffuseColor.rgb = uRoof;')
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            if(abs(vBN.y)<0.3){
              float along = abs(vBN.x)>abs(vBN.z) ? vBP.z : vBP.x;
              vec2 uvw = vec2(along/${cw.toFixed(3)}+0.5, vBP.y/${ch.toFixed(3)}+0.02);
              vec2 w = windowMask(floor(uvw)+floor(vSeed*917.0), uvw);
              float on = step(w.y, ${(o.share ?? 0.74).toFixed(2)})*vPow;
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05,0.10,0.16), w.x*0.8);
              float tone = wh(floor(uvw)*2.9+vSeed*31.0);
              totalEmissiveRadiance += mix(uWarm, vec3(0.8,0.92,1.0), step(0.82,tone)*0.8)*w.x*on*(0.7+1.5*wh(floor(uvw)*1.7+vSeed*77.0))*mix(0.42,1.15,uN);
              // Light from the street and from inside spills down the walls
              totalEmissiveRadiance += uWarm*vPow*uN*0.055*exp(-vBP.y*0.9);
            }
            float wr = length(vAW.xz)-uWinR;
            totalEmissiveRadiance += vec3(0.0,1.0,0.67)*uWinK*exp(-wr*wr*0.12)*0.9;`,
          )
      },
      'city' + cw + ch + (o.share ?? ''),
    )
    const im = new THREE.InstancedMesh(g, m, list.length)
    im.castShadow = im.receiveShadow = true
    im.frustumCulled = false
    const c = new THREE.Color()
    list.forEach((l, i) => {
      o3.position.set(l.x, 0, l.z)
      o3.rotation.set(0, l.rot, 0)
      o3.scale.set(o.unit === false ? 1 : l.w, o.unit === false ? 1 : l.h, o.unit === false ? 1 : l.d)
      o3.updateMatrix()
      im.setMatrixAt(i, o3.matrix)
      o.tone(l, c)
      im.setColorAt(i, c)
    })
    scene.add(im)
    groups.push({ pow, list })
    return im
  }
  const of = (k: Load['kind']) => loads.filter((l) => l.kind === k)
  const h01 = (l: Load, s = 1) => (Math.sin(l.id * 12.9898 * s) * 43758.5453) % 1
  const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)

  lit(gableHouse(), of('home'), { cell: [0.36, 0.42], share: 0.85, roof: '#4e6178', tone: (l, c) => c.setHSL(0.08 + Math.abs(h01(l)) * 0.06, 0.14 + Math.abs(h01(l, 2)) * 0.12, 0.62 + Math.abs(h01(l, 3)) * 0.16) })
  lit(weld([box(1, 1, 1), box(0.5, 0.05, 0.22, 0.08, 1, 0.1), box(0.18, 0.09, 0.12, -0.25, 1, -0.2)]), of('flats'), { cell: [0.4, 0.42], share: 0.78, tone: (l, c) => c.setHSL(0.05 + Math.abs(h01(l)) * 0.05, 0.16, 0.56 + Math.abs(h01(l, 2)) * 0.1) })
  lit(weld([box(1, 0.56, 1), box(0.8, 0.3, 0.8, 0, 0.56), box(0.52, 0.11, 0.52, 0, 0.86), box(0.03, 0.12, 0.03, 0, 0.97)]), of('office'), { cell: [0.31, 0.36], share: 0.8, rough: 0.35, metal: 0.35, roof: '#5f7186', tone: (l, c) => c.setHSL(0.57 + Math.abs(h01(l)) * 0.03, 0.26, 0.42 + Math.abs(h01(l, 2)) * 0.14) })
  lit(weld([box(4.8, 1.9, 3.2, -1.7), box(3.0, 3.6, 2.3, 2.5), box(1.2, 1.2, 3.4, 0.5)]), of('hospital'), { cell: [0.42, 0.46], share: 0.9, unit: false, roof: '#a9b5c1', tone: (_l, c) => c.set('#e9eff5') })
  lit(weld([box(5.6, 1.4, 1.4, -0.8, 0, -0.75), box(1.5, 1.4, 2.9, -3.1, 0, 0.1), box(0.86, 2.5, 0.86, 0.2, 0, -0.55)]), of('school'), { cell: [0.42, 0.48], share: 0.85, unit: false, roof: '#6a4a3c', tone: (_l, c) => c.set('#c98d66') })
  lit(weld([box(8.2, 1.2, 3.0, 0, 0, -0.2), box(2.2, 1.65, 3.4, 0, 0, 0)]), of('mall'), { cell: [0.55, 0.5], share: 0.95, unit: false, roof: '#93a2b1', tone: (_l, c) => c.set('#c9d6e2') })
  {
    const saw = new THREE.Shape()
    saw.moveTo(-3.6, 0)
    saw.lineTo(-3.6, 1.2)
    for (let i = 0; i < 4; i++) {
      saw.lineTo(-3.6 + i * 1.5, 1.9)
      saw.lineTo(-3.6 + (i + 1) * 1.5, 1.2)
    }
    saw.lineTo(2.4, 0)
    saw.closePath()
    const f = new THREE.ExtrudeGeometry(saw, { depth: 3, bevelEnabled: false }).translate(0, 0, -1.5)
    lit(weld([f, box(1.4, 1.5, 2.4, 3.1, 0, 0)]), of('factory'), { cell: [0.5, 0.6], share: 0.9, unit: false, roof: '#5b6b7b', tone: (_l, c) => c.set('#8b9bab') })
  }
  lit(weld([box(4.4, 1.5, 1.3, 0, 0, -1.0), box(0.8, 2.1, 0.8, 0, 0, -1.0)]), of('station'), { cell: [0.4, 0.5], share: 0.95, unit: false, roof: '#5a3f35', tone: (_l, c) => c.set('#b9806b') })

  /* Details that are not windows */
  const hosp = of('hospital')[0]!
  const school = of('school')[0]!
  const mall = of('mall')[0]!
  const stat = of('station')[0]!
  const evs = of('cars')[0]!
  const facs = of('factory')
  const parts: [THREE.BufferGeometry, string][] = []
  const put3 = (g: THREE.BufferGeometry, l: { x: number; z: number }, hex: string) => parts.push([g.translate(l.x, 0, l.z), hex])
  put3(new THREE.CylinderGeometry(0.8, 0.8, 0.05, 32).translate(-2.4, 1.94, 0), hosp, '#3b4a5a')
  put3(new THREE.TorusGeometry(0.66, 0.035, 6, 32).rotateX(Math.PI / 2).translate(-2.4, 1.98, 0), hosp, '#ffffff')
  put3(weld([box(0.09, 0.02, 0.6, -2.6, 1.97), box(0.09, 0.02, 0.6, -2.2, 1.97), box(0.4, 0.02, 0.09, -2.4, 1.97)]), hosp, '#ffffff')
  put3(new THREE.ConeGeometry(0.7, 0.62, 4).rotateY(Math.PI / 4).translate(0.2, 2.8, -0.55), school, '#5c4036')
  put3(weld([bar(v3(-3.1, 1.4, 0.1), v3(-3.1, 2.7, 0.1), 0.02, 5)]), school, '#d9e2ea')
  put3(box(0.5, 0.26, 0.02, -2.84, 2.42, 0.1), school, '#ffb84d')
  put3(new THREE.CylinderGeometry(1.7, 1.7, 2.2, 32, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.42, 1).translate(0, 1.6, 0), mall, '#7fb0d6')
  for (const f of facs) {
    for (const [x, hgt] of [[2.8, 3.9], [3.5, 3.4]] as const) {
      put3(new THREE.CylinderGeometry(0.17, 0.23, hgt, 18).translate(x, hgt / 2, -0.6), f, '#c3ccd5')
      put3(new THREE.CylinderGeometry(0.176, 0.182, 0.3, 18).translate(x, hgt - 0.5, -0.6), f, '#d1603d')
    }
    put3(weld([new THREE.CylinderGeometry(0.5, 0.5, 1.1, 24).translate(-3.2, 0.55, 2.0), new THREE.CylinderGeometry(0.5, 0.5, 1.1, 24).translate(-2.0, 0.55, 2.0)]), f, '#b9c4cf')
  }
  // Station roof: a glass barrel on ribs
  put3(weld(Array.from({ length: 9 }, (_, i) => new THREE.TorusGeometry(1.45, 0.045, 5, 20, Math.PI).rotateY(Math.PI / 2).translate(-6 + i * 1.5, 0.35, 1.55))), stat, '#d2dbe4')
  put3(weld([box(12.6, 0.28, 0.9, 0, 0, 0.55), box(12.6, 0.28, 0.5, 0, 0, 2.5)]), stat, '#a9b3bd')
  // Charging canopies
  for (const x of [-2.2, 2.2]) {
    put3(box(3.7, 0.07, 1.7, x, 1.0, -0.15), evs, '#dbe4ec')
    put3(weld([-1.5, 0, 1.5].map((d) => box(0.07, 1.0, 0.07, x + d, 0, -0.85))), evs, '#6c7b8a')
  }
  mesh(tinted(parts), atmos(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.7 }), u))
  const barrel = mesh(new THREE.CylinderGeometry(1.45, 1.45, 12.2, 32, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(stat.x, 0.35, stat.z + 1.55), M.glass)
  barrel.castShadow = false
  barrel.renderOrder = 5

  // Signs, clocks and chargers light up with their own building
  const signs: { m: THREE.MeshBasicMaterial; l: Load; c: THREE.Color; k: number }[] = []
  const sign = (g: THREE.BufferGeometry, l: Load, hex: string, k = 2.2) => {
    const m = new THREE.MeshBasicMaterial({ color: '#223' })
    const o = mesh(g.translate(l.x, 0, l.z), m)
    o.castShadow = o.receiveShadow = false
    signs.push({ m, l, c: new THREE.Color(hex), k })
  }
  const cross = (x: number, y: number, z: number) => weld([box(0.22, 0.72, 0.05, x, y - 0.36, z), box(0.72, 0.22, 0.05, x, y - 0.11, z)])
  sign(weld([cross(2.5, 3.0, 1.18), cross(2.5, 3.0, -1.18)]), hosp, '#29ffb4', 2.6)
  sign(weld([new THREE.CylinderGeometry(0.26, 0.26, 0.04, 24).rotateX(Math.PI / 2).translate(0.2, 2.1, -0.1), new THREE.CylinderGeometry(0.26, 0.26, 0.04, 24).rotateZ(Math.PI / 2).translate(0.65, 2.1, -0.55)]), school, '#ffe9b0', 1.8)
  sign(weld([box(2.0, 0.2, 0.05, 0, 1.32, 1.72), box(1.5, 0.16, 0.05, -2.9, 0.95, 1.33), box(1.5, 0.16, 0.05, 2.9, 0.95, 1.33)]), mall, '#ff8ad0', 2.0)
  sign(weld([new THREE.CylinderGeometry(0.25, 0.25, 0.04, 24).rotateX(Math.PI / 2).translate(0, 1.72, -0.58), ...Array.from({ length: 6 }, (_, i) => box(1.1, 0.03, 0.05, -5 + i * 2, 1.35, 1.55))]), stat, '#ffe2a0', 2)
  sign(weld([-3.7, -2.95, -2.2, -1.45, -0.7, 0.7, 1.45, 2.2, 2.95, 3.7].map((x) => box(0.09, 0.34, 0.09, x, 0, -0.95))), evs, '#00ffab', 2.4)

  // State of each building at its feet: green has power, orange has lost it
  const homes = loads.filter((l) => l.w > 0)
  const pads = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.05, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), homes.length)
  pads.frustumCulled = false
  homes.forEach((l, i) => {
    o3.position.set(l.x, 0.03, l.z + (l.kind === 'station' ? 0.4 : 0))
    o3.rotation.set(0, l.rot, 0)
    o3.scale.set(l.w + 0.26, 1, l.d + 0.26)
    o3.updateMatrix()
    pads.setMatrixAt(i, o3.matrix)
    pads.setColorAt(i, new THREE.Color('#1c2937'))
  })
  scene.add(pads)
  const padOn = new THREE.Color('#00c98a')
  const padLost = new THREE.Color('#ff7a1a')
  const padOff = new THREE.Color('#2b3a4a')

  // Cars: parked at the chargers, and driving
  const paintJobs = ['#d6e0ea', '#1a72b8', '#b9412f', '#e0b13c', '#34495e', '#8fa3b5']
  const drive = low ? 18 : 42
  const cars = new THREE.InstancedMesh(carGeo(), atmos(new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.35, metalness: 0.4 }), u), drive + 8)
  cars.frustumCulled = false
  cars.castShadow = true
  const rc = rng(7)
  const trips = Array.from({ length: drive }, () => {
    const q = roads[Math.floor(rc() * roads.length)]!
    return { q, len: q.a.distanceTo(q.b), at: rc() * 60, v: 1.6 + rc() * 1.6, dir: rc() < 0.5 ? 1 : -1 }
  })
  for (let i = 0; i < drive + 8; i++) cars.setColorAt(i, new THREE.Color(paintJobs[Math.floor(rc() * paintJobs.length)]!))
  for (let i = 0; i < 8; i++) {
    o3.position.set(evs.x + [-3.3, -2.6, -1.8, -1.05, 1.05, 1.8, 2.6, 3.3][i]!, 0.02, evs.z - 0.15)
    o3.rotation.set(0, Math.PI / 2, 0)
    o3.scale.setScalar(0.92)
    o3.updateMatrix()
    cars.setMatrixAt(drive + i, o3.matrix)
  }
  scene.add(cars)
  const beamsG = new THREE.BufferGeometry()
  const beamP = new THREE.BufferAttribute(new Float32Array(drive * 6), 3)
  beamP.setUsage(THREE.DynamicDrawUsage)
  beamsG.setAttribute('position', beamP)
  beamsG.setAttribute('aC', new THREE.Float32BufferAttribute(trips.flatMap(() => [1, 0.95, 0.85, 1, 0.1, 0.05]), 3))
  const uBeam = { value: 0 }
  const uBeamPx = { value: 1 }
  const beams = new THREE.Points(
    beamsG,
    new THREE.ShaderMaterial({
      uniforms: { uMap: { value: glowTexture() }, uK: uBeam, uPx: uBeamPx },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aC; varying vec3 vC; uniform float uPx; void main(){ vC=aC; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(uPx*0.9/-mv.z,60.0); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uK; varying vec3 vC; void main(){ gl_FragColor=vec4(vC*3.0,texture2D(uMap,gl_PointCoord).a*uK); }`,
    }),
  )
  beams.frustumCulled = false
  scene.add(beams)

  // Electric train
  const train = new THREE.Group()
  scene.add(train)
  const trainW = new THREE.MeshBasicMaterial({ color: '#223' })
  for (let i = 0; i < 4; i++) {
    const c = mesh(block(2.7, 0.62, 0.62, 0.12, (i - 1.5) * 2.85, 0.45, 17.5), atmos(new THREE.MeshStandardMaterial({ color: '#dfe7ef', roughness: 0.3, metalness: 0.4 }), u), train)
    c.castShadow = true
    mesh(block(2.72, 0.12, 0.64, 0.03, (i - 1.5) * 2.85, 0.3, 17.5), M.magS, train)
    const w = mesh(weld([block(2.3, 0.18, 0.66, 0.02, (i - 1.5) * 2.85, 0.56, 17.5)]), trainW, train)
    w.castShadow = false
  }
  let ride = 0

  // Trees
  {
    const spots: [number, number, number][] = []
    const r = rng(12)
    PLAN.forEach((row, rr) =>
      [...row].forEach((ch, c) => {
        const x = cellX(c)
        const z = cellZ(rr)
        if (ch === 'p') for (let i = 0; i < 11; i++) spots.push([x + (r() - 0.5) * 3.9, z + (r() - 0.5) * 3.9, 0.7 + r() * 0.5])
        if (ch === 'h') for (const [dx, dz] of [[-0.68, -1.75], [0.7, -1.7], [1.75, 0], [-1.8, 0.1], [0.05, 0.1]] as const) if (r() < 0.8) spots.push([x + dx, z + dz, 0.45 + r() * 0.35])
        if (ch === 'a' || ch === 'o') for (const [dx, dz] of [[-1.85, 1.8], [1.85, -1.8]] as const) spots.push([x + dx, z + dz, 0.5 + r() * 0.25])
      }),
    )
    let guard = 0
    const wild = low ? 90 : 230
    let n = 0
    while (n < wild && guard++ < 8000) {
      const x = (r() - 0.5) * 2 * A
      const z = (r() - 0.5) * 2 * B
      if (shore(x, z) > 0.88) continue
      const c = Math.round(x / PITCH + (COLS - 1) / 2)
      const rr = Math.round(z / PITCH + (PLAN.length - 1) / 2)
      if (cell(c, rr) !== '.' || (z > 15.8 && z < 19) || (Math.abs(x) < 34 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => cell(Math.round((x + a! * 0.9) / PITCH + 6), Math.round((z + b! * 0.9) / PITCH + 2.5)) !== '.'))) continue
      spots.push([x, z, 0.7 + r() * 1.1])
      n++
    }
    const tr = new THREE.InstancedMesh(treeGeo(3), atmos(new THREE.MeshStandardMaterial({ color: '#2f6b4f', roughness: 0.95, envMapIntensity: 0.4 }), u), spots.length)
    spots.forEach(([x, z, s], i) => {
      o3.position.set(x, 0, z)
      o3.rotation.set(0, r() * TAU, 0)
      o3.scale.set(s, s * (0.9 + r() * 0.5), s)
      o3.updateMatrix()
      tr.setMatrixAt(i, o3.matrix)
      tr.setColorAt(i, new THREE.Color().setHSL(0.34 + r() * 0.08, 0.25, 0.6 + r() * 0.35))
    })
    tr.castShadow = !low
    tr.frustumCulled = false
    scene.add(tr)
  }

  /* ---------- Turbines at sea, cables, substation, battery ---------- */
  await step('Planting turbines at sea')
  const lt = lightTurbine()
  const wt = atmos(new THREE.MeshStandardMaterial({ color: '#e6eef6', roughness: 0.4 }), u)
  const S = 0.31
  const SUB = v3(cellX(10), 0, cellZ(1))
  const slots = Array.from({ length: MAX_TURBINES }, (_, i) => {
    const a = ((4 + (172 * i) / (MAX_TURBINES - 1)) * Math.PI) / 180
    return v3(Math.cos(a) * 55, SEA, -Math.sin(a) * 33 - 2)
  })
  const seq = [6, 5, 7, 4, 8, 3, 9, 2, 10, 1, 11, 0]
  const feed = energyMaterial('#ffe600', 14, 0.1)
  const cone = tinted([
    [new THREE.CylinderGeometry(1.5, 1.5, 3, 24).translate(0, 0.6, 0), '#e8b800'],
    [new THREE.CylinderGeometry(2.6, 2.6, 0.5, 24).translate(0, 2.2, 0), '#d5dee7'],
  ])
  const coneM = atmos(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), u)
  const units = seq.map((slot, i) => {
    const g = new THREE.Group()
    g.position.copy(slots[slot]!)
    g.rotation.y = 0.5
    scene.add(g)
    const up = new THREE.Group()
    up.scale.setScalar(S)
    g.add(up)
    mesh(lt.body, wt, up)
    mesh(cone, coneM, up)
    const rotor = mesh(lt.rotor, wt, up)
    rotor.position.y = 40
    rotor.rotation.z = i * 0.7
    const p = slots[slot]!
    const land = v3(lerp(p.x, SUB.x, 0.62) + 2, 0.05, Math.min(-14, lerp(p.z, SUB.z, 0.55)))
    const cable = new THREE.Mesh(tube([v3(p.x, SEA + 0.08, p.z), v3(lerp(p.x, land.x, 0.5), SEA + 0.08, Math.min(-26, lerp(p.z, land.z, 0.45))), v3(land.x * 0.6 + 14, SEA + 0.1, -21.5), v3(SUB.x + 0.6, 0.12, -13.2), v3(SUB.x, 0.4, SUB.z - 1.2)], 0.085, 90, 5), feed.mat)
    cable.renderOrder = 6
    scene.add(cable)
    return { g, up, rotor, cable, k: i < city.turbines ? 1 : 0 }
  })
  {
    const tg = transformerGeo(0.42)
    for (const dx of [-1.1, 1.0]) {
      const g = new THREE.Group()
      g.position.set(SUB.x + dx, 0.02, SUB.z)
      g.rotation.y = Math.PI / 2
      scene.add(g)
      mesh(tg.tank, M.castLight, g)
      mesh(tg.porcelain, M.brass, g)
      mesh(tg.tips, M.steel, g)
    }
  }
  const YARD = v3(cellX(11), 0, cellZ(1))
  const packs = Array.from({ length: MAX_BATTERY / 2 }, (_, i) => {
    const g = new THREE.Group()
    g.position.set(YARD.x + (i % 2 ? 1.05 : -1.05), 0, YARD.z - 1.7 + Math.floor(i / 2) * 0.86)
    scene.add(g)
    mesh(weld([block(1.8, 0.62, 0.6, 0.04, 0, 0.36, 0), block(1.6, 0.06, 0.5, 0.02, 0, 0.7, 0)]), M.paint, g)
    const m = new THREE.MeshBasicMaterial({ color: '#0b2a22' })
    const b = mesh(new THREE.BoxGeometry(1.5, 0.1, 0.62).translate(0.75, 0, 0), m, g)
    b.position.set(-0.75, 0.42, 0)
    b.castShadow = false
    return { g, b, m, k: 0 }
  })
  // Feeders under the main streets
  const line = energyMaterial('#00ffab', 9, 0.05)
  const z1 = cellZ(1) + PITCH / 2
  const z3 = cellZ(3) + PITCH / 2
  const xr = cellX(10) - PITCH / 2
  for (const p of [
    [v3(SUB.x, 0.3, SUB.z + 1), v3(SUB.x, 0.08, z1), v3(-24.2, 0.08, z1)],
    [v3(SUB.x - 0.4, 0.3, SUB.z + 1), v3(xr, 0.08, z1 + 0.2), v3(xr, 0.08, z3), v3(-29.6, 0.08, z3)],
    [v3(xr + 0.2, 0.08, z1), v3(xr + 0.2, 0.08, z3 + PITCH), v3(-18, 0.08, z3 + PITCH)],
    [v3(xr, 0.08, z1 - 0.2), v3(xr, 0.08, z1 - PITCH), v3(-16, 0.08, z1 - PITCH)],
  ]) {
    const path = new THREE.CurvePath<THREE.Vector3>()
    for (let i = 0; i < p.length - 1; i++) path.add(new THREE.LineCurve3(p[i]!, p[i + 1]!))
    const pts = path.getSpacedPoints(120)
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 240, 0.07, 5), line.mat)
    m.renderOrder = 6
    scene.add(m)
  }

  // Steam over the factories
  const puffs = facs.flatMap((l) =>
    Array.from({ length: 7 }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#dfe9f2', transparent: true, opacity: 0, depthWrite: false }))
      scene.add(s)
      return { s, l, o: i / 7 }
    }),
  )

  /* ---------- Celebration ---------- */
  const ring = new THREE.Mesh(
    new THREE.CircleGeometry(60, 96).rotateX(-Math.PI / 2).translate(0, 0.09, 0),
    new THREE.ShaderMaterial({
      uniforms: { uWinR, uWinK },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec2 vP; uniform float uWinR,uWinK; void main(){ float r=length(vP)-uWinR; float a=exp(-r*r*0.9)+0.3*exp(-abs(min(r,0.0))*0.16)*step(r,0.0); gl_FragColor=vec4(vec3(0.0,1.0,0.67),clamp(a*uWinK*0.8,0.0,1.0)); }`,
    }),
  )
  ring.renderOrder = 8
  scene.add(ring)
  const uFw = { value: 99 }
  const uFwPx = { value: 1 }
  {
    const n = low ? 60 : 120
    const bursts = 8
    const r = rng(41)
    const pos: number[] = []
    const dir: number[] = []
    const inf: number[] = []
    const col: number[] = []
    const cs = ['#00ffab', '#ffe600', '#00e5ff', '#ffffff'].map((c) => new THREE.Color(c))
    for (let b = 0; b < bursts; b++) {
      const o = [(r() - 0.5) * 62, 17 + r() * 9, -8 + (r() - 0.5) * 26]
      const c = cs[b % 4]!
      for (let i = 0; i < n; i++) {
        const a = r() * TAU
        const y = r() * 2 - 1
        const q = Math.sqrt(1 - y * y)
        const s = 5.5 + r() * 2.2
        pos.push(o[0]!, o[1]!, o[2]!)
        dir.push(Math.cos(a) * q * s, y * s, Math.sin(a) * q * s)
        inf.push(b * 0.42 + r() * 0.05, r())
        col.push(c.r, c.g, c.b)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aD', new THREE.Float32BufferAttribute(dir, 3))
    g.setAttribute('aI', new THREE.Float32BufferAttribute(inf, 2))
    g.setAttribute('aC', new THREE.Float32BufferAttribute(col, 3))
    const fw = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uT: uFw, uPx: uFwPx, uMap: { value: glowTexture() } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec3 aD,aC; attribute vec2 aI; uniform float uT,uPx; varying float vA; varying vec3 vC;
          void main(){ float t=uT-aI.x; float l=clamp(t/2.1,0.0,1.0); float e=1.0-exp(-3.2*max(t,0.0));
            vec3 p=position+aD*e; p.y-=1.1*max(t,0.0)*max(t,0.0);
            vA=step(0.0,t)*(1.0-l)*(0.55+0.45*sin(uT*24.0+aI.y*60.0)*step(0.45,l)); vC=aC;
            vec4 mv=modelViewMatrix*vec4(p,1.0); gl_PointSize=min(uPx*(1.0+0.9*aI.y)/-mv.z,70.0); gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `uniform sampler2D uMap; varying float vA; varying vec3 vC; void main(){ gl_FragColor=vec4(vC*3.4,texture2D(uMap,gl_PointCoord).a*vA); }`,
      }),
    )
    fw.frustumCulled = false
    fw.renderOrder = 9
    scene.add(fw)
  }

  /* ---------- Light ---------- */
  const sun = new THREE.DirectionalLight('#ffffff', 2)
  sun.castShadow = !low
  sun.shadow.mapSize.setScalar(tier === 'high' ? 3072 : 2048)
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.05
  sun.shadow.autoUpdate = false
  Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 32, bottom: -32, near: 10, far: 220 })
  scene.add(sun, sun.target)
  const hemi = new THREE.HemisphereLight('#6fa9d8', '#16302c', 0.7)
  scene.add(hemi)

  /* ---------- Picking ---------- */
  const ray = new THREE.Raycaster()
  const b3 = new THREE.Box3()
  const hit = v3()
  const V = views.city
  const cam = { c: null as THREE.PerspectiveCamera | null, w: 1, h: 1 }
  const tops = homes.map((l) => ({ l, box: b3.clone().set(v3(l.x - l.w / 2, 0, l.z - l.d / 2), v3(l.x + l.w / 2, l.h, l.z + l.d / 2)) }))
  V.pick = (x, y) => {
    if (!cam.c) return -1
    ray.setFromCamera(new THREE.Vector2((x / cam.w) * 2 - 1, 1 - (y / cam.h) * 2), cam.c)
    let best = -1
    let near = Infinity
    for (const t of tops) {
      const p = ray.ray.intersectBox(t.box, hit)
      if (!p) continue
      const d = p.distanceTo(ray.ray.origin)
      if (d < near) {
        near = d
        best = t.l.id
      }
    }
    return best
  }
  const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 1.8, 2), transparent: true, depthTest: false }))
  frame.renderOrder = 10
  frame.visible = false
  scene.add(frame)

  const rig = new Rig()
  const cfg = refConfig()
  const tmp: Look = cloneLook(LOOKS.night)
  const pc = new THREE.Color()
  let phase = 0
  let n = 0
  let idle = 0
  let zoom = V.zoom
  let yaw = V.yaw
  let tilt = V.tilt

  const update = (f: Frame) => {
    const { dt, t } = f
    const T = engine.track('city')
    const paused = ui().paused
    if (!paused) stepCity(t, dt)
    const run = paused ? 0 : 1

    // Time of day
    const h = city.clock
    let k = 0
    while (k < HOURS.length - 2 && h > HOURS[k + 1]![0]) k++
    const [ha, la] = HOURS[k]!
    const [hb, lb] = HOURS[k + 1]!
    Object.assign(tmp, cloneLook(LOOKS[la]))
    blendLook(tmp, LOOKS[lb], smooth(ha, hb, h))
    blendLook(look, tmp, ease(dt, 0.35))
    u.uZen.value.copy(look.zen)
    u.uMid.value.copy(look.mid)
    u.uHor.value.copy(look.hor)
    u.uGlow.value.copy(look.glow)
    u.uGround.value.copy(look.ground)
    u.uNight.value = look.night
    uN.value = smooth(0.12, 0.75, look.night)
    u.uCloud.value = look.cloud * 0.8
    u.uFog.value = lerp(0.00055, 0.0016, uN.value)
    u.uDrift.value.x += dt * run * city.v * 0.0006
    // The sun crosses from east to west; the moon takes over at night
    const day = (h - 6.2) / 12
    const up = day > 0 && day < 1
    const az = up ? lerp(1.9, -1.9, day) : 0.7
    const el = up ? Math.max(0.07, Math.sin(day * Math.PI) * 0.95) : 0.55
    const sd = v3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el) * (up ? 0.6 : 1)).normalize()
    u.uSun.value.lerp(sd, up ? 1 : ease(dt, 0.6)).normalize()
    sun.color.copy(look.sunC)
    sun.intensity = lerp(look.sunI * 0.85, 0.9, uN.value) * (up ? smooth(0, 0.09, day) * smooth(1, 0.91, day) * 0.92 + 0.08 : 1)
    // Light the side that faces the viewer rather than only the back
    sun.position.set(u.uSun.value.x * 90, Math.max(0.35, u.uSun.value.y) * 90, up ? Math.abs(u.uSun.value.z) * 70 + 20 : 60)
    uSunC.value.copy(look.sunC)
    hemi.intensity = look.hemi * lerp(0.75, 1.5, uN.value)
    scene.environmentIntensity = look.env * 0.55
    n++
    if (n % 5 === 1) sun.shadow.needsUpdate = true

    // Lights follow what the grid can deliver
    for (const g of groups) {
      const a = g.pow.array as Float32Array
      g.list.forEach((l, i) => (a[i] = l.fed))
      g.pow.needsUpdate = true
    }
    const lampLoad = loads[loads.length - 1]!
    uLamp.value = lampLoad.fed * uN.value
    uTown.value += ((city.powered / BUILDINGS) * uN.value - uTown.value) * ease(dt, 0.4)
    for (const s of signs) s.m.color.copy(s.c).multiplyScalar(0.05 + s.l.fed * s.k * lerp(0.55, 1, uN.value))
    const blink = 0.55 + 0.45 * Math.sin(t * 7)
    homes.forEach((l, i) => {
      if (!l.on) pc.copy(padOff).multiplyScalar(lerp(0.8, 0.35, uN.value))
      else if (l.got) pc.copy(padOn).multiplyScalar(lerp(0.75, 0.42, uN.value))
      else pc.copy(padLost).multiplyScalar(blink)
      pads.setColorAt(i, pc)
    })
    pads.instanceColor!.needsUpdate = true

    // Traffic
    const bp = beamP.array as Float32Array
    trips.forEach((c, i) => {
      if (!paused) c.at += dt * c.v
      const s = (c.at % c.len) / c.len
      const w = c.dir > 0 ? s : 1 - s
      const dx = (c.q.b.x - c.q.a.x) / c.len
      const dz = (c.q.b.z - c.q.a.z) / c.len
      const x = lerp(c.q.a.x, c.q.b.x, w) - dz * 0.2 * c.dir
      const z = lerp(c.q.a.z, c.q.b.z, w) + dx * 0.2 * c.dir
      o3.position.set(x, 0.02, z)
      o3.rotation.set(0, Math.atan2(-dz * c.dir, dx * c.dir), 0)
      o3.scale.setScalar(0.55 * smooth(0, 0.04, s) * (1 - smooth(0.96, 1, s)) + 0.001)
      o3.updateMatrix()
      cars.setMatrixAt(i, o3.matrix)
      bp.set([x + dx * c.dir * 0.32, 0.14, z + dz * c.dir * 0.32, x - dx * c.dir * 0.3, 0.14, z - dz * c.dir * 0.3], i * 6)
    })
    cars.instanceMatrix.needsUpdate = true
    beamP.needsUpdate = true
    uBeam.value = uN.value * 0.9
    const tl = stat.fed
    if (!paused) ride += dt * tl * 0.24
    train.position.x = -5.4 + Math.sin(ride) * 23 * smooth(0.12, 0.6, Math.abs(Math.sin(ride)))
    trainW.color.setRGB(0.03 + tl * 1.5 * lerp(0.4, 1, uN.value), 0.05 + tl * 1.2 * lerp(0.4, 1, uN.value), 0.08 + tl * 0.7 * lerp(0.4, 1, uN.value))

    // Turbines rise out of the sea when added
    const rpm = operate(city.v, cfg, city.v > 25).rpm
    units.forEach((q, i) => {
      const goal = i < city.turbines ? 1 : 0
      q.k += (goal - q.k) * ease(dt, goal ? 0.42 : 0.3)
      if (Math.abs(goal - q.k) < 0.002) q.k = goal
      q.g.visible = q.k > 0.004
      q.up.position.y = -19 * (1 - q.k)
      if (!paused) q.rotor.rotation.z -= dt * (rpm / 60) * TAU * smooth(0.5, 1, q.k) * (0.95 + (i % 4) * 0.03)
      q.cable.visible = q.k > 0.94
    })
    const pw = city.turbines ? city.gen / (city.turbines * 500) : 0
    if (!paused) phase += dt * (0.1 + 0.55 * pw)
    feed.u.uPhase.value = phase
    feed.u.uPower.value = pw > 0.005 ? 0.25 + pw * 0.75 : 0
    line.u.uPhase.value = phase * 1.2
    line.u.uPower.value = city.demand > 0 ? (city.served / Math.max(1, city.demand)) * 0.6 : 0
    packs.forEach((q, i) => {
      const goal = i < Math.ceil(city.battery / 2) ? 1 : 0
      q.k += (goal - q.k) * ease(dt, 0.2)
      q.g.visible = q.k > 0.01
      q.g.scale.setScalar(Math.max(0.001, q.k))
      const lv = city.battery > 0 ? city.charge / city.battery : 0
      q.b.scale.x = Math.max(0.02, lv)
      const c = lv < 0.15 ? padLost : padOn
      q.m.color.copy(c).multiplyScalar(1.1 + (city.flow > 1 ? 0.7 * Math.max(0, Math.sin(t * 5 - i)) : 0))
    })
    puffs.forEach((p) => {
      const c = (t * 0.16 + p.o) % 1
      const wl = Math.min(1.6, city.v * 0.09)
      p.s.position.set(p.l.x + 3.1 + c * c * 3.4 * wl, 3.9 + c * 2.6, p.l.z - 0.6 + c * 0.8)
      p.s.scale.setScalar(0.5 + c * 1.9)
      ;(p.s.material as THREE.SpriteMaterial).opacity = p.l.fed * 0.26 * (1 - c) * smooth(0, 0.15, c) * lerp(1, 0.35, uN.value)
    })

    // Win: a wave of light runs through the streets, then fireworks
    const w = t - city.wonAt
    uWinR.value = w * 17
    uWinK.value = w >= 0 && w < 5 ? 1 - smooth(3, 5, w) : 0
    ring.visible = uWinK.value > 0
    uFw.value = w > 0.5 ? w - 0.5 : 99

    // Camera
    if (V.dragging || !T.pinned) idle = 0
    else idle += dt
    if (idle > 5 && !ui().reduced && !paused && V.hover < 0) V.yaw += dt * 0.012 * smooth(5, 9, idle)
    const g = ease(dt, 0.16)
    zoom += (V.zoom - zoom) * g
    yaw += (V.yaw - yaw) * g
    tilt += (V.tilt - tilt) * g
    const arrive = 1 - smooth(0.35, 1, T.enter)
    const wide = f.w >= 1024
    const fov = f.portrait ? 50 : 36
    const span = f.portrait ? 74 : wide ? 88 : 96
    const dist = (span / (2 * Math.tan((fov * Math.PI) / 360) * Math.max(0.42, f.aspect))) * 0.99 / zoom + arrive * 60
    const el2 = tilt + arrive * 0.25 + pointer.sy * -0.012
    const y2 = yaw + pointer.sx * 0.02 + arrive * 0.5
    const target = v3(0, 1.4, -2)
    const p = v3(Math.sin(y2) * Math.cos(el2), Math.sin(el2), Math.cos(y2) * Math.cos(el2)).multiplyScalar(dist).add(target)
    const P = pose(p, target, fov)
    P.sx = 0.5
    P.sy = f.portrait ? 0.285 : wide ? 0.5 : 0.36
    rig.apply(f.camera, P, dt, f.w, f.h, ui().reduced ? 0.02 : 0.08, 0.5, 2400)
    cam.c = f.camera
    cam.w = f.w
    cam.h = f.h
    const scale = (f.h * gl.getPixelRatio()) / (2 * Math.tan((f.camera.fov * Math.PI) / 360))
    ;(scene.userData as { lampPx: { value: number } }).lampPx.value = scale
    uBeamPx.value = scale
    uFwPx.value = scale

    // Outline and label anchor for the building under the pointer
    const l = V.hover >= 0 ? loads[V.hover] : undefined
    frame.visible = !!l
    if (l) {
      frame.position.set(l.x, 0, l.z)
      frame.scale.set(l.w + 0.24, l.h + 0.16, l.d + 0.24)
      put('city:hover', v3(l.x, l.h + 0.5, l.z), f.camera, f.w, f.h)
    }
  }

  return {
    scene,
    update,
    look: () => ({ bloom: lerp(0.3, 0.85, uN.value), exposure: 1, vignette: 0.42 }),
    dispose() {
      V.pick = null
      disposeTree(scene)
      env.dispose()
    },
  }
}
export default create
