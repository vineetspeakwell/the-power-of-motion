import * as THREE from 'three'
import { lerp } from '@/core/physics'
import { noiseTexture, shared } from '../materials'

/** One weather and time-of-day look. Every value blends smoothly into the next. */
export interface Look {
  zen: THREE.Color
  mid: THREE.Color
  hor: THREE.Color
  glow: THREE.Color
  ground: THREE.Color
  grass: THREE.Color
  sunC: THREE.Color
  /** Sun azimuth (0 = straight behind the turbine, + = right) and elevation, degrees */
  az: number
  /** Extra degrees between the visible sun and the key light, for shape on the turbine */
  kick: number
  el: number
  sunI: number
  hemi: number
  env: number
  cloud: number
  fog: number
  night: number
  storm: number
  rain: number
}

const C = (h: string) => new THREE.Color(h)
export type LookId = 'dawn' | 'dusk' | 'calm' | 'breeze' | 'strong' | 'rated' | 'storm' | 'night'

export const LOOKS: Record<LookId, Look> = {
  dawn: {
    zen: C('#040f2b'), mid: C('#0d458f'), hor: C('#74b8e6'), glow: C('#ffbf6b'), ground: C('#12303a'), grass: C('#4c8f72'),
    sunC: C('#ffd29a'), az: 25, kick: 104, el: 5.5, sunI: 3.8, hemi: 0.6, env: 0.5, cloud: 0.52, fog: 0.00030, night: 0.05, storm: 0, rain: 0,
  },
  dusk: {
    zen: C('#030919'), mid: C('#0a2d62'), hor: C('#3c86bd'), glow: C('#ffb661'), ground: C('#0f2530'), grass: C('#2c6153'),
    sunC: C('#ffd2a0'), az: 30, kick: 100, el: 5, sunI: 2.5, hemi: 0.42, env: 0.4, cloud: 0.46, fog: 0.00026, night: 0.4, storm: 0, rain: 0,
  },
  calm: {
    zen: C('#2b5f9f'), mid: C('#7fb4de'), hor: C('#f3e3c2'), glow: C('#ffe2a4'), ground: C('#3d5d50'), grass: C('#8dbb7c'),
    sunC: C('#ffe9c4'), az: -38, kick: -70, el: 13, sunI: 3.4, hemi: 0.85, env: 0.7, cloud: 0.3, fog: 0.00052, night: 0, storm: 0, rain: 0,
  },
  breeze: {
    zen: C('#0f4c9e'), mid: C('#4b99dc'), hor: C('#c5e4f5'), glow: C('#fff1cc'), ground: C('#3a6049'), grass: C('#86c06f'),
    sunC: C('#fff4dd'), az: 40, kick: 60, el: 38, sunI: 4.4, hemi: 0.95, env: 0.8, cloud: 0.42, fog: 0.0002, night: 0, storm: 0, rain: 0,
  },
  strong: {
    zen: C('#123f7c'), mid: C('#4383bd'), hor: C('#b4d3e4'), glow: C('#ffeabf'), ground: C('#33574a'), grass: C('#74aa69'),
    sunC: C('#ffeed0'), az: 62, kick: 50, el: 27, sunI: 4.0, hemi: 0.8, env: 0.7, cloud: 0.62, fog: 0.00024, night: 0, storm: 0.12, rain: 0,
  },
  rated: {
    zen: C('#0a2f6b'), mid: C('#2b75ba'), hor: C('#a9d5ea'), glow: C('#ffd891'), ground: C('#2b5046'), grass: C('#6ba468'),
    sunC: C('#ffe3b0'), az: 30, kick: 80, el: 16, sunI: 4.4, hemi: 0.75, env: 0.68, cloud: 0.58, fog: 0.00023, night: 0, storm: 0.05, rain: 0,
  },
  storm: {
    zen: C('#0a0f18'), mid: C('#1d2a3a'), hor: C('#4a5d70'), glow: C('#5e7183'), ground: C('#1a2a2c'), grass: C('#3a5148'),
    sunC: C('#9fb6cc'), az: 20, kick: 60, el: 40, sunI: 0.9, hemi: 0.62, env: 0.34, cloud: 0.95, fog: 0.0011, night: 0.25, storm: 1, rain: 1,
  },
  night: {
    zen: C('#02040c'), mid: C('#06142e'), hor: C('#143a63'), glow: C('#2d6ea8'), ground: C('#0a171d'), grass: C('#173a36'),
    sunC: C('#9cc6ff'), az: -48, kick: 0, el: 34, sunI: 0.75, hemi: 0.26, env: 0.2, cloud: 0.36, fog: 0.00036, night: 1, storm: 0, rain: 0,
  },
}

export const cloneLook = (l: Look): Look =>
  Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v instanceof THREE.Color ? v.clone() : v])) as unknown as Look

export function blendLook(out: Look, to: Look, k: number) {
  for (const key of Object.keys(out) as (keyof Look)[]) {
    const a = out[key]
    const b = to[key]
    if (a instanceof THREE.Color) a.lerp(b as THREE.Color, k)
    else (out as unknown as Record<string, number>)[key] = lerp(a as number, b as number, k)
  }
}

export function sunDir(l: Look, out: THREE.Vector3) {
  const az = (l.az * Math.PI) / 180
  const el = (l.el * Math.PI) / 180
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
}

/** Shared by the sky dome and the mountains so distant ridges melt into the same air. */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uZen,uMid,uHor,uGlow,uSun; uniform float uNight,uIso,uFlash;
vec3 skyBase(vec3 d){
  float h = max(d.y,0.0);
  vec3 c = mix(uHor,uMid,smoothstep(0.0,0.2,h));
  c = mix(c,uZen,smoothstep(0.1,0.72,h));
  float s = max(dot(d,uSun),0.0);
  float low = 1.0-smoothstep(0.0,0.42,h);
  // Mixing, not adding, keeps the band of sunrise golden instead of pink
  c = mix(c, uGlow*(0.72+0.5*pow(s,10.0)), clamp(pow(s,3.2)*0.78*low*low + pow(s,30.0)*0.5, 0.0, 0.92));
  return c;
}`

export const NOISE_GLSL = /* glsl */ `
uniform sampler2D uNoise;
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return texture2D(uNoise,(i+f+0.5)/256.0).r; }
float fbm(vec2 p, int o){ float a=0.5,s=0.0; for(int i=0;i<6;i++){ if(i>=o) break; s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p+17.3; a*=0.5; } return s; }`

export function skyUniforms() {
  return {
    uNoise: { value: noiseTexture() },
    uTime: shared.uTime,
    uZen: { value: new THREE.Color() },
    uMid: { value: new THREE.Color() },
    uHor: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() },
    uSun: { value: new THREE.Vector3(0, 0.2, -1) },
    uNight: { value: 0 },
    uIso: { value: 0 },
    uFlash: { value: 0 },
    uCloud: { value: 0.4 },
    uStorm: { value: 0 },
    uDrift: { value: new THREE.Vector2() },
    uFog: { value: 0.0004 },
    uGround: { value: new THREE.Color() },
  }
}
export type SkyU = ReturnType<typeof skyUniforms>

export function makeSky(u: SkyU, octaves: number) {
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir; uniform float uTime,uCloud,uStorm; uniform vec2 uDrift; uniform vec3 uGround;
      ${NOISE_GLSL} ${SKY_GLSL}
      float hash(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = skyBase(d);
        float s = max(dot(d,uSun),0.0);
        // The sun itself, or the moon at night
        float disc = smoothstep(0.99955,0.99985,s);
        c += mix(vec3(1.0,0.93,0.78)*9.0, vec3(0.75,0.86,1.0)*1.3, uNight)*disc*(1.0-uStorm)*step(0.0,d.y);
        // Stars
        if(uNight>0.02 && d.y>0.0){
          vec3 g = floor(d*190.0); float r = hash(g);
          vec3 f = fract(d*190.0)-0.5;
          float st = (1.0-smoothstep(0.0,0.42,length(f)))*step(0.9935,r);
          c += vec3(0.8,0.9,1.0)*st*(0.6+0.4*sin(uTime*2.0+r*90.0))*uNight*smoothstep(0.02,0.3,d.y)*1.2;
        }
        // Two sheets of cloud: soft bodies, thin wisps above
        if(d.y>0.004){
          vec2 p = d.xz/(d.y+0.16);
          vec2 q = p*0.95 + uDrift;
          float w = fbm(q*1.6+3.1, 3);
          float f = fbm(q + 0.55*w, ${octaves});
          float cov = mix(0.62,0.26,uCloud);
          float dens = smoothstep(cov,cov+0.24,f);
          float l = fbm(q + 0.55*w + uSun.xz*0.3 + vec2(0.0,-0.05), ${Math.max(2, octaves - 1)});
          float lit = clamp(0.42+(f-l)*2.4,0.0,1.0);
          vec3 shade = mix(uMid*0.62+uHor*0.16, vec3(0.045,0.06,0.085), uStorm);
          vec3 light = mix(uHor*0.72+uGlow*0.42, vec3(0.25,0.3,0.36), uStorm);
          light *= mix(1.0,0.3,uNight);
          vec3 cc = mix(shade,light,lit) + uGlow*pow(s,8.0)*0.5*(1.0-dens*0.6)*(1.0-uStorm);
          c = mix(c,cc,dens*0.9*smoothstep(0.0,0.13,d.y));
          float wisp = smoothstep(0.5,0.78,fbm(p*vec2(0.5,1.7)+uDrift*0.5+40.0,4));
          c += (uHor*0.2+uGlow*0.14)*wisp*0.32*(1.0-uStorm)*(1.0-uNight*0.8)*smoothstep(0.08,0.4,d.y);
        } else {
          c = mix(c, uGround*0.55+uHor*0.12, (1.0-smoothstep(-0.05,0.0,d.y)));
        }
        c += vec3(0.55,0.68,0.85)*uFlash*(0.25+0.75*(1.0-smoothstep(0.0,0.9,d.y)));
        // Studio darkness for the anatomy sections
        vec3 iso = mix(vec3(0.0035,0.0062,0.0125), vec3(0.006,0.019,0.042), exp(-pow((d.y+0.03)*3.2,2.0)));
        c = mix(c,iso,uIso);
        gl_FragColor = vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat)
  m.frustumCulled = false
  m.renderOrder = -10
  return m
}

/** Far mountains: a ring of ridged noise, shaded by hand so haze matches the sky exactly. */
export function makeMountains(u: SkyU, fine: boolean) {
  const seg = fine ? 520 : 380
  const rows = fine ? 52 : 40
  const pos: number[] = []
  const idx: number[] = []
  const r0 = 950
  const r1 = 5600
  const n = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
    return s - Math.floor(s)
  }
  const vn = (x: number, y: number) => {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const fx = x - ix
    const fy = y - iy
    const a = fx * fx * (3 - 2 * fx)
    const b = fy * fy * (3 - 2 * fy)
    return lerp(lerp(n(ix, iy), n(ix + 1, iy), a), lerp(n(ix, iy + 1), n(ix + 1, iy + 1), a), b)
  }
  const ridge = (x: number, y: number) => {
    let a = 0.55
    let s = 0
    let prev = 1
    for (let i = 0; i < 6; i++) {
      const v = 1 - Math.abs(vn(x, y) * 2 - 1)
      s += v * v * a * prev
      prev = v
      x = x * 2.03 + 11.1
      y = y * 2.03 + 5.3
      a *= 0.5
    }
    return s
  }
  for (let j = 0; j <= rows; j++) {
    const f = j / rows
    const r = r0 + (r1 - r0) * f ** 1.35
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const env = Math.min(1, f * 3.4) * (0.42 + 0.95 * f)
      const big = ridge(x / 1500 + 4.2, z / 1500 - 1.7)
      const h = -46 + env * big * 1080 + ridge(x / 420, z / 420) * 70 * env
      pos.push(x, h, z)
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i
      idx.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normal; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW; varying vec3 vN; uniform vec3 uGround; uniform float uFog,uStorm;
      ${NOISE_GLSL} ${SKY_GLSL}
      void main(){
        vec3 n = normalize(vN); if(n.y<0.0) n=-n;
        float rough = fbm(vW.xz*0.02,4);
        n = normalize(n + vec3(rough-0.5,0.0,fbm(vW.zx*0.021+9.0,4)-0.5)*0.55);
        float lit = max(dot(n,uSun),0.0);
        vec3 rock = mix(uGround*0.8+vec3(0.02,0.035,0.05), vec3(0.16,0.2,0.26), smoothstep(40.0,340.0,vW.y));
        float snow = smoothstep(300.0,470.0,vW.y + (rough-0.5)*240.0)*smoothstep(0.42,0.72,n.y);
        vec3 alb = mix(rock, vec3(0.72,0.82,0.93), snow);
        vec3 sunC = mix(vec3(1.0,0.86,0.66)*2.1, vec3(0.5,0.68,1.0)*0.35, uNight)*(1.0-0.8*uStorm);
        vec3 amb = mix(uMid,uHor,0.45)*mix(0.62,0.4,uNight);
        vec3 c = alb*(sunC*lit + amb*(0.45+0.55*n.y));
        vec3 v = vW-cameraPosition; float dist = length(v); vec3 d = v/dist;
        vec3 air = skyBase(normalize(vec3(d.x,max(d.y,0.012),d.z)));
        float f = 1.0-exp(-dist*(uFog*0.72+0.00006));
        f = max(f, (1.0-smoothstep(-40.0,120.0,vW.y))*0.82*smoothstep(700.0,2200.0,dist));
        c = mix(c, air, clamp(f,0.0,0.97));
        c += vec3(0.2,0.26,0.34)*uFlash;
        gl_FragColor = vec4(c*(1.0-uIso),1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const m = new THREE.Mesh(g, mat)
  m.frustumCulled = false
  return m
}
