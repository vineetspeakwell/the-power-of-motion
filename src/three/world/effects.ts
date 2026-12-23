import * as THREE from 'three'
import { smooth, TAU } from '@/core/physics'
import { rng } from '../geo'

/** Streaks of moving air. Simulated on the CPU so they can react to the pointer and the rotor. */
export class WindField {
  mesh: THREE.Mesh
  private n: number
  private p: Float32Array
  private v: Float32Array
  private life: Float32Array
  private head: THREE.InstancedBufferAttribute
  private tail: THREE.InstancedBufferAttribute
  private al: THREE.InstancedBufferAttribute
  private r = rng(9)
  u = { uAspect: { value: 1.6 }, uPx: { value: 0.0016 }, uColor: { value: new THREE.Color('#e6f2ff') }, uGain: { value: 1 } }
  center = new THREE.Vector3(-4, 38, 14)
  half = new THREE.Vector3(78, 40, 80)
  /** World units per metre, for miniature scenes */
  scale = 1

  constructor(n: number) {
    this.n = n
    this.p = new Float32Array(n * 3)
    this.v = new Float32Array(n * 3)
    this.life = new Float32Array(n)
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    const dyn = (k: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k)
      a.setUsage(THREE.DynamicDrawUsage)
      return a
    }
    this.head = dyn(3)
    this.tail = dyn(3)
    this.al = dyn(1)
    g.setAttribute('aHead', this.head)
    g.setAttribute('aTail', this.tail)
    g.setAttribute('aA', this.al)
    g.instanceCount = n
    const m = new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aHead,aTail; attribute float aA; uniform float uAspect,uPx; varying vec2 vQ; varying float vA;
        void main(){
          vec4 h = projectionMatrix*viewMatrix*vec4(aHead,1.0); vec4 t = projectionMatrix*viewMatrix*vec4(aTail,1.0);
          vQ = position.xy; vA = aA;
          if(h.w<1.0||t.w<1.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
          vec2 d = (h.xy/h.w-t.xy/t.w)*vec2(uAspect,1.0); float l=length(d); d = l>1e-6 ? d/l : vec2(1.0,0.0);
          vec4 p = mix(t,h,position.x);
          float near = clamp(60.0/p.w,0.7,3.2);
          p.xy += vec2(-d.y,d.x)/vec2(uAspect,1.0)*position.y*uPx*near*p.w;
          vA *= smoothstep(2.0,9.0,p.w);
          gl_Position = p;
        }`,
      fragmentShader: `uniform vec3 uColor; uniform float uGain; varying vec2 vQ; varying float vA; void main(){ float e = 1.0-abs(vQ.y); gl_FragColor = vec4(uColor, vA*uGain*pow(clamp(vQ.x,0.0,1.0),1.7)*clamp(e,0.0,1.0)*(1.0-smoothstep(0.96,1.0,vQ.x))); }`,
    })
    this.mesh = new THREE.Mesh(g, m)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
    for (let i = 0; i < n; i++) this.spawn(i, true)
  }

  private spawn(i: number, first = false) {
    const { center: c, half: h } = this
    const r = this.r
    this.p[i * 3] = c.x + (r() * 2 - 1) * h.x
    this.p[i * 3 + 1] = c.y + (r() * 2 - 1) * h.y
    this.p[i * 3 + 2] = first ? c.z + (r() * 2 - 1) * h.z : c.z + (0.1 + 0.9 * r()) * h.z
    this.life[i] = first ? r() : 0
  }

  update(
    dt: number,
    o: {
      t: number
      wind: number
      dir: THREE.Vector3
      hub: THREE.Vector3
      axis: THREE.Vector3
      radius: number
      omega: number
      ray: THREE.Ray
      push: THREE.Vector3 // pointer velocity in world units per metre of depth
      gain: number
    },
  ) {
    const { p, v, life, n } = this
    const k = 1 - Math.exp(-dt / 0.28)
    const sp = (2.1 * o.wind + 1.2) * this.scale
    const { x: hx, y: hy, z: hz } = o.hub
    const { x: ax, y: ay, z: az } = o.axis
    const ro = o.ray.origin
    const rd = o.ray.direction
    const pushL = o.push.length()
    const spin = THREE.MathUtils.clamp(o.omega / 3.6, -1.4, 1.4)
    const show = smooth(0.4, 7, o.wind) * 0.75 + (pushL > 0.05 ? 0.1 : 0)
    const H = this.head.array as Float32Array
    const T = this.tail.array as Float32Array
    const A = this.al.array as Float32Array
    for (let i = 0; i < n; i++) {
      const j = i * 3
      const x = p[j]!
      const y = p[j + 1]!
      const z = p[j + 2]!
      let vx = o.dir.x * sp
      let vy = o.dir.y * sp
      let vz = o.dir.z * sp
      // Gentle eddies
      const s1 = Math.sin(x * 0.055 + o.t * 0.5 + i) * 0.13 * sp
      const s2 = Math.cos(z * 0.06 - o.t * 0.4 + i * 1.7) * 0.11 * sp
      vx += s2
      vy += s1 * 0.6
      // Air slows and swirls after giving energy to the rotor
      const dx = x - hx
      const dy = y - hy
      const dz = z - hz
      const along = -(dx * ax + dy * ay + dz * az)
      if (along > -6 * this.scale && along < 70 * this.scale) {
        const rx = dx + ax * along
        const ry = dy + ay * along
        const rz = dz + az * along
        const r = Math.hypot(rx, ry, rz)
        if (r < o.radius * 1.15) {
          const w = smooth(-6 * this.scale, 3 * this.scale, along) * (1 - smooth(o.radius * 0.95, o.radius * 1.15, r)) * Math.min(1, Math.abs(spin) * 1.4)
          vx *= 1 - 0.42 * w
          vy *= 1 - 0.42 * w
          vz *= 1 - 0.42 * w
          // Swirl is opposite to the way the blades turn
          const tx = ay * rz - az * ry
          const ty = az * rx - ax * rz
          const tz = ax * ry - ay * rx
          const q = (0.62 * w * spin * sp) / Math.max(4 * this.scale, r)
          vx += tx * q
          vy += ty * q
          vz += tz * q
        }
      }
      // The pointer stirs whatever is under it, at any depth
      if (pushL > 0.02) {
        const cx = x - ro.x
        const cy = y - ro.y
        const cz = z - ro.z
        const depth = cx * rd.x + cy * rd.y + cz * rd.z
        if (depth > 2) {
          const d2 = cx * cx + cy * cy + cz * cz - depth * depth
          const rad = 0.13 * depth
          const f = Math.exp(-d2 / (rad * rad))
          if (f > 0.01) {
            vx += o.push.x * depth * f
            vy += o.push.y * depth * f
            vz += o.push.z * depth * f
          }
        }
      }
      v[j] = v[j]! + (vx - v[j]!) * k
      v[j + 1] = v[j + 1]! + (vy - v[j + 1]!) * k
      v[j + 2] = v[j + 2]! + (vz - v[j + 2]!) * k
      p[j] = x + v[j]! * dt
      p[j + 1] = y + v[j + 1]! * dt
      p[j + 2] = z + v[j + 2]! * dt
      life[i] = life[i]! + dt * (0.1 + 0.018 * o.wind)
      if (
        life[i]! > 1 ||
        Math.abs(p[j]! - this.center.x) > this.half.x * 1.25 ||
        Math.abs(p[j + 1]! - this.center.y) > this.half.y * 1.2 ||
        Math.abs(p[j + 2]! - this.center.z) > this.half.z * 1.25
      )
        this.spawn(i)
      H[j] = p[j]!
      H[j + 1] = p[j + 1]!
      H[j + 2] = p[j + 2]!
      const L = 0.15
      T[j] = p[j]! - v[j]! * L
      T[j + 1] = p[j + 1]! - v[j + 1]! * L
      T[j + 2] = p[j + 2]! - v[j + 2]! * L
      const lf = life[i]!
      A[i] = Math.sin(Math.min(1, lf) * Math.PI) * show * o.gain * (0.35 + 0.65 * ((i * 37) % 10) * 0.1)
    }
    this.head.needsUpdate = this.tail.needsUpdate = this.al.needsUpdate = true
  }
}

export function makeRain(count: number) {
  const r = rng(3)
  const base = new Float32Array(count * 6)
  const end = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const x = r() * 90
    const y = r() * 60
    const z = r() * 90
    base.set([x, y, z, x, y, z], i * 6)
    end[i * 2 + 1] = 1
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(base, 3))
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1))
  const u = { uT: { value: 0 }, uAmt: { value: 0 }, uV: { value: new THREE.Vector3(6, -38, -16) } }
  const m = new THREE.LineSegments(
    g,
    new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float aEnd; uniform float uT; uniform vec3 uV; varying float vA; void main(){ vec3 b = vec3(90.0,60.0,90.0);
        vec3 p = mod(position + uV*uT - cameraPosition, b) - b*0.5; p += cameraPosition; p -= uV*0.028*aEnd; vA = 1.0-aEnd;
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
      fragmentShader: `uniform float uAmt; varying float vA; void main(){ gl_FragColor = vec4(0.62,0.74,0.86,0.34*uAmt*(0.25+0.75*vA)); }`,
    }),
  )
  m.frustumCulled = false
  m.visible = false
  m.renderOrder = 7
  return { mesh: m, u }
}

/** Forked lightning far behind the ridge. */
export class Lightning {
  group = new THREE.Group()
  flash = 0
  private wait = 2
  private mat = new THREE.LineBasicMaterial({ color: new THREE.Color(5, 6, 8), transparent: true, opacity: 0, depthWrite: false })
  private line = new THREE.LineSegments(new THREE.BufferGeometry(), this.mat)
  onStrike: (() => void) | null = null
  constructor() {
    this.line.frustumCulled = false
    this.group.add(this.line)
  }
  private strike() {
    const pts: number[] = []
    const a = (Math.random() - 0.5) * 1.0
    const d = 1500 + Math.random() * 900
    const branch = (x: number, y: number, z: number, len: number, depth: number) => {
      let px = x
      let py = y
      const steps = 12 + Math.floor(Math.random() * 8)
      for (let i = 0; i < steps && py > -20; i++) {
        const nx = px + (Math.random() - 0.5) * len * 0.16
        const ny = py - (len / steps) * (0.6 + Math.random() * 0.8)
        pts.push(px, py, z, nx, ny, z, px + 2.2, py, z, nx + 2.2, ny, z)
        if (depth < 2 && Math.random() < 0.16) branch(nx, ny, z, len * 0.45, depth + 1)
        px = nx
        py = ny
      }
    }
    branch(Math.sin(a) * d, 760, -Math.cos(a) * d, 900, 0)
    this.line.geometry.dispose()
    this.line.geometry = new THREE.BufferGeometry()
    this.line.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    this.flash = 1
    this.onStrike?.()
  }
  update(dt: number, storm: number, calm: boolean) {
    this.flash *= Math.exp(-dt / 0.16)
    if (storm > 0.6) {
      this.wait -= dt
      if (this.wait <= 0) {
        this.strike()
        // With reduced motion, storms do not flash repeatedly.
        this.wait = calm ? 60 : Math.random() < 0.3 ? 0.18 : 3.5 + Math.random() * 6
      }
    } else this.wait = 1.2
    this.mat.opacity = Math.min(1, this.flash * 1.6)
    this.line.visible = this.flash > 0.02
    return this.flash * (0.7 + 0.3 * Math.random())
  }
}

/** The dial around the rotor: shows output, pointer position, and the gesture to make. */
export function makeDial(R: number) {
  const u = {
    uShow: { value: 0 },
    uGuide: { value: 0 },
    uLevel: { value: 0 },
    uPointer: { value: 0 },
    uPointerOn: { value: 0 },
    uSpin: { value: 0 },
    uT: { value: 0 },
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy/${R.toFixed(1)}; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; uniform float uShow,uGuide,uLevel,uPointer,uPointerOn,uSpin,uT;
      const float PI = 3.14159265;
      float band(float r, float c, float w){ float aa = max(fwidth(r)*1.2,1e-5); return 1.0-smoothstep(w,w+aa,abs(r-c)); }
      float wrap(float a){ return mod(a+PI,2.0*PI)-PI; }
      void main(){
        float r = length(vP); if(r<1.0||r>1.24) discard;
        float a = atan(vP.x,vP.y); float a01 = fract(a/(2.0*PI)+1.0);
        vec3 cyan = vec3(0.0,0.9,1.0), yel = vec3(1.0,0.9,0.0), wh = vec3(0.75,0.85,0.95);
        vec3 c = wh*band(r,1.065,0.0018)*0.55;
        float da = clamp(fwidth(a01*72.0),1e-4,0.3);
        float tick = 1.0-smoothstep(0.045,0.045+da,abs(fract(a01*72.0+0.5)-0.5));
        float big = step(abs(fract(a01*12.0+0.5)-0.5),0.09);
        c += wh*tick*smoothstep(1.078,1.081,r)*(1.0-smoothstep(1.094+0.018*big,1.097+0.018*big,r))*(0.28+0.4*big);
        // Output, as a share of rated power
        float lv = (1.0-smoothstep(uLevel-0.002,uLevel+0.002,a01))*step(0.004,uLevel);
        c += mix(cyan,yel,smoothstep(0.15,0.85,uLevel))*lv*band(r,1.065,0.009)*1.9;
        // Pointer bearing
        float p = abs(wrap(a-uPointer));
        c += cyan*uPointerOn*(1.0-smoothstep(0.0,0.075,p))*band(r,1.065,0.013)*2.2;
        // The gesture: a comet running round the dial
        float h = mod(uT*1.9-a,2.0*PI);
        float tail = exp(-h*1.5)*step(h,2.0*PI);
        c += cyan*uGuide*tail*band(r,1.065,0.006+0.014*exp(-h*7.0))*2.6;
        gl_FragColor = vec4(c*uShow, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const ring = new THREE.Mesh(new THREE.RingGeometry(R * 0.99, R * 1.26, 128, 1), mat)
  ring.renderOrder = 8

  const size = 2048
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const g = cv.getContext('2d')!
  const write = (msg: string) => {
    g.clearRect(0, 0, size, size)
    g.fillStyle = '#ffffff'
    g.font = '500 46px "Space Grotesk"'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const rad = (size / 2) * (1.165 / 1.26)
    const glyphs = [...msg]
    const ws = glyphs.map((c) => g.measureText(c).width + 3.4)
    const total = ws.reduce((s, x) => s + x, 0)
    for (const start of [0, Math.PI]) {
      let a = start - total / rad / 2
      glyphs.forEach((ch, i) => {
        a += ws[i]! / rad / 2
        g.save()
        g.translate(size / 2, size / 2)
        g.rotate(a)
        g.translate(0, -rad)
        g.fillText(ch, 0, 0)
        g.restore()
        a += ws[i]! / rad / 2
      })
    }
    tex.needsUpdate = true
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.anisotropy = 8
  const tm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide })
  const text = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.52, R * 2.52), tm)
  text.renderOrder = 8
  const group = new THREE.Group()
  group.add(ring, text)
  return { group, u, text, tm, write, TAU }
}
