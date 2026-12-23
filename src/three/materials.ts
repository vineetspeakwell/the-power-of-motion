import * as THREE from 'three'

/** Uniforms shared by every shader that reacts to the pointer or the clock. */
export const shared = {
  uTime: { value: 0 },
  /** Pointer in device pixels, origin bottom-left like gl_FragCoord */
  uLens: { value: new THREE.Vector2(-9999, -9999) },
  uLensR: { value: 160 },
}

export const COL = {
  blue: new THREE.Color('#008CFF'),
  cyan: new THREE.Color('#00E5FF'),
  green: new THREE.Color('#00FFAB'),
  yellow: new THREE.Color('#FFE600'),
  silver: new THREE.Color('#BFCAD6'),
  night: new THREE.Color('#050810'),
  warm: new THREE.Color('#FFD98A'),
}

const canvas = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  return el
}

let _noise: THREE.DataTexture | null = null
/** 256 x 256 random texture that all GLSL noise reads from. */
export function noiseTexture(): THREE.DataTexture {
  if (_noise) return _noise
  const n = 256
  const d = new Uint8Array(n * n * 4)
  let s = 1234567
  for (let i = 0; i < d.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    d[i] = s >>> 24
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return (_noise = t)
}

/** Fine directional scratches: breaks up reflections on machined metal. */
function brushed(vertical: boolean): THREE.CanvasTexture {
  const c = canvas(256, 256, (g) => {
    g.fillStyle = '#8c8c8c'
    g.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 1500; i++) {
      const v = 90 + Math.random() * 110
      g.fillStyle = `rgba(${v},${v},${v},${0.1 + Math.random() * 0.25})`
      const p = Math.random() * 256
      const q = Math.random() * 256
      const l = 40 + Math.random() * 200
      if (vertical) g.fillRect(p, q - l / 2, 0.8, l)
      else g.fillRect(q - l / 2, p, l, 0.8)
    }
  })
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** Thin sheet-steel layers for the stator and rotor cores. */
function laminated(): THREE.CanvasTexture {
  const c = canvas(8, 256, (g) => {
    for (let y = 0; y < 256; y++) {
      const v = y % 4 === 0 ? 40 : 150 + Math.random() * 50
      g.fillStyle = `rgb(${v},${v},${v})`
      g.fillRect(0, y, 8, 1)
    }
  })
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

let lib: ReturnType<typeof make> | null = null
function make() {
  const rough = brushed(false)
  const roughV = brushed(true)
  const lam = laminated()
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o)
  return {
    paint: new THREE.MeshPhysicalMaterial({ color: '#e9eef4', roughness: 0.36, clearcoat: 0.55, clearcoatRoughness: 0.32 }),
    steel: std({ color: '#b4bfcc', metalness: 1, roughness: 0.42, roughnessMap: rough }),
    polished: std({ color: '#dfe6ee', metalness: 1, roughness: 0.2, roughnessMap: roughV }),
    dark: std({ color: '#4a5768', metalness: 0.95, roughness: 0.55, roughnessMap: rough }),
    cast: std({ color: '#2b3c55', metalness: 0.45, roughness: 0.5 }),
    castLight: std({ color: '#54708f', metalness: 0.5, roughness: 0.42 }),
    lam: std({ color: '#7f8ea0', metalness: 0.9, roughness: 0.5, roughnessMap: lam, bumpMap: lam, bumpScale: 0.6 }),
    copper: std({ color: '#e08a4a', metalness: 1, roughness: 0.3, roughnessMap: roughV }),
    brass: std({ color: '#e8b948', metalness: 1, roughness: 0.3 }),
    rubber: std({ color: '#141a22', metalness: 0, roughness: 0.82 }),
    concrete: std({ color: '#7e8a96', metalness: 0, roughness: 0.92 }),
    yellow: std({ color: '#e8c200', metalness: 0.2, roughness: 0.42 }),
    magN: std({ color: '#dfe7ef', metalness: 0.7, roughness: 0.26 }),
    magS: std({ color: '#0a7be6', metalness: 0.7, roughness: 0.26 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#bfe9ff',
      roughness: 0.06,
      transparent: true,
      opacity: 0.16,
      metalness: 0,
      clearcoat: 1,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  }
}
/** Shared base materials. Clone one before changing it for a single part. */
export const mats = () => (lib ??= make())

/**
 * Makes a painted housing see-through on demand: `solid` fades the whole shell,
 * and the lens cuts a round window that follows the pointer.
 */
export function xray(base: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial) {
  const u = { uSolid: { value: 1 }, uLensOn: { value: 0 }, uTint: { value: new THREE.Color('#2aa7ff') } }
  const m = base.clone()
  m.transparent = true
  m.side = THREE.DoubleSide
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uLens: shared.uLens, uLensR: shared.uLensR })
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uSolid, uLensOn, uLensR; uniform vec2 uLens; uniform vec3 uTint;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float fres = pow(clamp(1.0 - abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 2.4);
        float ld = distance(gl_FragCoord.xy, uLens) / uLensR;
        float hole = uLensOn * (1.0 - smoothstep(0.82, 1.0, ld));
        float solid = uSolid * (1.0 - hole);
        diffuseColor.a = mix(0.035 + fres * 0.42, 1.0, solid);
        outgoingLight = mix(outgoingLight * 0.35 + uTint * fres * 0.55, outgoingLight, solid);
        float rim = uLensOn * uSolid * smoothstep(0.80, 0.93, ld) * (1.0 - smoothstep(0.93, 1.02, ld));
        outgoingLight += vec3(0.0, 0.9, 1.0) * rim * 1.6;
        diffuseColor.a = max(diffuseColor.a, rim * 0.8);
        if (!gl_FrontFacing) diffuseColor.a *= mix(0.45, 1.0, solid);
        #include <opaque_fragment>`,
      )
  }
  m.customProgramCacheKey = () => 'xray'
  return { mat: m, u }
}

/** Light moving along a tube. Phase is integrated by the caller so speed changes never jump. */
export function energyMaterial(color: THREE.ColorRepresentation, repeat = 6, base = 0.12) {
  const u = {
    uPhase: { value: 0 },
    uPower: { value: 0 },
    uColor: { value: new THREE.Color(color) },
    uRepeat: { value: repeat },
    uBase: { value: base },
    /** Portion of the path that is live, 0 to 1 */
    uReach: { value: 1 },
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; varying float vF; void main(){ vUv = uv;
      vec4 mv = modelViewMatrix * vec4(position,1.0);
      vF = abs(dot(normalize(normalMatrix*normal), normalize(-mv.xyz)));
      gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uPhase,uPower,uRepeat,uBase,uReach; uniform vec3 uColor; varying vec2 vUv; varying float vF;
      void main(){
        float f = fract(vUv.x*uRepeat - uPhase);
        float pulse = smoothstep(0.0,0.75,f)*smoothstep(1.0,0.93,f);
        float live = 1.0 - smoothstep(uReach-0.012, uReach+0.001, vUv.x);
        float a = (uBase + pulse*1.5*uPower + uPower*0.18) * live * (0.35+0.65*vF);
        gl_FragColor = vec4(uColor*(0.7+pulse*2.6*uPower), a);
        #include <colorspace_fragment>
      }`,
  })
  return { mat, u }
}

let _glow: THREE.CanvasTexture | null = null
export function glowTexture(): THREE.CanvasTexture {
  if (_glow) return _glow
  const c = canvas(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    r.addColorStop(0, 'rgba(255,255,255,1)')
    r.addColorStop(0.18, 'rgba(255,255,255,0.55)')
    r.addColorStop(0.45, 'rgba(255,255,255,0.14)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 128, 128)
  })
  return (_glow = new THREE.CanvasTexture(c))
}
export function glowSprite(color: THREE.ColorRepresentation, size: number, opacity = 1) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color,
      opacity,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  s.scale.setScalar(size)
  return s
}

/** Text drawn once to a texture, for labels that live inside the 3D scene. */
export function textPlane(text: string, h: number, color = '#ffffff', font = '600 88px "Space Grotesk"') {
  const pad = 16
  const probe = document.createElement('canvas').getContext('2d')!
  probe.font = font
  const w = Math.ceil(probe.measureText(text).width) + pad * 2
  const c = canvas(w, 120, (g) => {
    g.font = font
    g.fillStyle = color
    g.textBaseline = 'middle'
    g.fillText(text, pad, 62)
  })
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry((h * w) / 120, h),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }),
  )
  return m
}

/**
 * Studio light for reflections: a dark room with long softboxes, rendered once
 * into an environment map. This is what makes bare metal look like metal.
 */
export function studioEnv(gl: THREE.WebGLRenderer, kind: 'studio' | 'sky' = 'studio'): THREE.Texture {
  const s = new THREE.Scene()
  const panel = (w: number, h: number, x: number, y: number, z: number, c: string, i: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }),
    )
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    s.add(m)
  }
  if (kind === 'studio') {
    s.background = new THREE.Color('#0a1424')
    panel(16, 3, 0, 11, 2, '#ffffff', 7)
    panel(3, 14, -11, 2, 5, '#cfe8ff', 4.5)
    panel(2, 12, 11, 3, -2, '#38b6ff', 5)
    panel(10, 1.2, 2, 2, 12, '#ffffff', 2.4)
    panel(12, 1.4, 0, -4, -11, '#0a78d8', 2.2)
    panel(4, 4, 7, 6, 9, '#ffe9b0', 2.5)
  } else {
    s.background = new THREE.Color('#2a6fae')
    panel(60, 26, 0, -14, 0, '#0e1f24', 1)
    panel(22, 5, 9, 3, -11, '#ffe2a8', 5)
    panel(26, 8, -10, 4, 9, '#9fd4f7', 1.6)
    panel(18, 18, 0, 14, 0, '#1b4c86', 1)
    panel(3, 3, 11, 5, 5, '#fff2d0', 14)
  }
  const pm = new THREE.PMREMGenerator(gl)
  const rt = pm.fromScene(s, 0.03)
  pm.dispose()
  s.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    }
  })
  return rt.texture
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    m.geometry?.dispose()
    const list = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
    list.forEach((x) => x.dispose())
  })
}
