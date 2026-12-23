import * as THREE from 'three'
import { rng } from './geo'
import { glowTexture } from './materials'

export interface FlowStop {
  at: number
  color: string
  /** Distance from the centre line */
  spread: number
  size: number
  alpha: number
}

/** Particles carried along a path: air, water, steam or flame. */
export class Flow {
  points: THREE.Points
  private n: number
  private t: Float32Array
  private r: Float32Array
  private a: Float32Array
  private pos: Float32Array
  private col: Float32Array
  private lut: { p: THREE.Vector3; n: THREE.Vector3; b: THREE.Vector3 }[]
  private stops: (FlowStop & { c: THREE.Color })[]
  uPx = { value: 1 }
  length: number

  constructor(path: THREE.Vector3[], n: number, stops: FlowStop[], additive = true, seed = 1) {
    this.n = n
    const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal')
    this.length = curve.getLength()
    const seg = 220
    const fr = curve.computeFrenetFrames(seg)
    this.lut = Array.from({ length: seg + 1 }, (_, i) => ({ p: curve.getPointAt(i / seg), n: fr.normals[i]!, b: fr.binormals[i]! }))
    this.stops = stops.map((s) => ({ ...s, c: new THREE.Color(s.color) }))
    const r = rng(seed)
    this.t = Float32Array.from({ length: n }, () => r())
    this.r = Float32Array.from({ length: n }, () => Math.sqrt(r()))
    this.a = Float32Array.from({ length: n }, () => r() * Math.PI * 2)
    this.pos = new Float32Array(n * 3)
    this.col = new Float32Array(n * 4)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage))
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uMap: { value: glowTexture() }, uPx: this.uPx },
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        vertexShader: `attribute vec4 aCol; attribute float aSize; varying vec4 vC; uniform float uPx; void main(){ vC=aCol; vec4 m=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*uPx/-m.z; gl_Position=projectionMatrix*m; }`,
        fragmentShader: `uniform sampler2D uMap; varying vec4 vC; void main(){ float a=texture2D(uMap,gl_PointCoord).r; gl_FragColor=vec4(vC.rgb,vC.a*a); }`,
      }),
    )
    this.points.frustumCulled = false
    this.points.renderOrder = 5
  }

  /** speed in units per second, amount 0..1, swirl in radians per unit of path */
  update(dt: number, speed: number, amount: number, o: { swirl?: number; from?: number; boost?: number } = {}) {
    const g = this.points.geometry
    const size = g.attributes.aSize!.array as Float32Array
    const S = this.stops
    const d = (speed * dt) / this.length
    const last = this.lut.length - 1
    for (let i = 0; i < this.n; i++) {
      let t = this.t[i]! + d * (0.8 + 0.4 * ((i * 13) % 7) * 0.14)
      if (t > 1) {
        t %= 1
        this.a[i] = Math.random() * Math.PI * 2
      }
      this.t[i] = t
      let k = 0
      while (k < S.length - 2 && t > S[k + 1]!.at) k++
      const a = S[k]!
      const b = S[k + 1] ?? a
      const f = b === a ? 0 : Math.min(1, Math.max(0, (t - a.at) / (b.at - a.at)))
      const l = this.lut[Math.min(last, Math.round(t * last))]!
      const rad = (a.spread + (b.spread - a.spread) * f) * this.r[i]!
      const an = this.a[i]! + (o.swirl ?? 0) * t * this.length
      const c = Math.cos(an) * rad
      const s = Math.sin(an) * rad
      this.pos[i * 3] = l.p.x + l.n.x * c + l.b.x * s
      this.pos[i * 3 + 1] = l.p.y + l.n.y * c + l.b.y * s
      this.pos[i * 3 + 2] = l.p.z + l.n.z * c + l.b.z * s
      const on = i / this.n < amount && t >= (o.from ?? 0) ? 1 : 0
      const fade = Math.min(1, t * 14) * Math.min(1, (1 - t) * 14)
      this.col[i * 4] = a.c.r + (b.c.r - a.c.r) * f
      this.col[i * 4 + 1] = a.c.g + (b.c.g - a.c.g) * f
      this.col[i * 4 + 2] = a.c.b + (b.c.b - a.c.b) * f
      this.col[i * 4 + 3] = (a.alpha + (b.alpha - a.alpha) * f) * fade * on * (o.boost ?? 1)
      size[i] = (a.size + (b.size - a.size) * f) * (0.7 + 0.6 * this.r[i]!)
    }
    g.attributes.position!.needsUpdate = true
    g.attributes.aCol!.needsUpdate = true
    g.attributes.aSize!.needsUpdate = true
  }
}
