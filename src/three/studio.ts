import * as THREE from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import type { Tier } from '@/core/store'
import { pointer } from '@/core/pointer'
import { studioEnv } from './materials'
import type { Frame } from './stage-types'

/** A dark room with soft light, a glossy floor and a lamp that follows the pointer. */
export function makeStudio(gl: THREE.WebGLRenderer, tier: Tier, o: { floor?: number; size?: number; glow?: string; far?: number; reflect?: boolean } = {}) {
  const scene = new THREE.Scene()
  const env = studioEnv(gl, 'studio')
  scene.environment = env
  scene.environmentIntensity = 0.75

  const uGlow = { value: new THREE.Color(o.glow ?? '#0b3a6e') }
  const back = new THREE.Mesh(
    new THREE.SphereGeometry(o.far ?? 160, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uGlow },
      vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vD; uniform vec3 uGlow; void main(){ vec3 d=normalize(vD); float h=exp(-pow((d.y+0.02)*3.0,2.0));
        vec3 c = mix(vec3(0.0032,0.0055,0.0115), uGlow*0.5, h*0.42); gl_FragColor=vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  back.renderOrder = -10
  scene.add(back)

  const key = new THREE.DirectionalLight('#ffffff', 2.1)
  key.position.set(14, 22, 12)
  key.castShadow = tier !== 'low'
  key.shadow.mapSize.setScalar(tier === 'high' ? 2048 : 1024)
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.025
  const s = o.size ?? 14
  Object.assign(key.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 80 })
  scene.add(key, key.target)
  const rim = new THREE.DirectionalLight('#3aa8ff', 2.4)
  rim.position.set(-16, 9, -14)
  scene.add(rim)
  scene.add(new THREE.HemisphereLight('#6fb6ff', '#0a1320', 0.28))
  const lamp = new THREE.PointLight('#eaf6ff', 0, 60, 2)
  scene.add(lamp)

  if (o.floor !== undefined) {
    const geo = new THREE.CircleGeometry((o.far ?? 160) * 0.55, 64)
    let floor: THREE.Mesh
    if (tier === 'high' && o.reflect !== false) {
      const r = new Reflector(geo, { textureWidth: 1024, textureHeight: 640, clipBias: 0.003, multisample: 0 })
      const m = r.material as THREE.ShaderMaterial
      m.uniforms.uGlow = uGlow
      m.vertexShader = `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vP; void main(){ vUv=textureMatrix*vec4(position,1.0); vP=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`
      // A few offset samples stand in for the blur of a brushed surface.
      m.fragmentShader = `uniform sampler2D tDiffuse; uniform vec3 uGlow; varying vec4 vUv; varying vec3 vP; void main(){ vec2 uv=vUv.xy/vUv.w; vec3 c=vec3(0.0);
        for(int i=0;i<9;i++){ float a=float(i)*2.4; float r=sqrt(float(i))*0.0026; c+=texture2D(tDiffuse,uv+vec2(cos(a),sin(a)*1.8)*r).rgb; }
        c/=9.0; vec3 v=normalize(cameraPosition-vP); float f=0.10+0.5*pow(1.0-abs(v.y),3.0); float d=length(vP.xz); float fade=1.0-smoothstep(14.0,60.0,d);
        vec3 base=vec3(0.0042,0.0075,0.015)+uGlow*0.028*exp(-d*0.05);
        gl_FragColor=vec4(base+min(c,vec3(3.0))*f*fade,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
      floor = r
    } else {
      floor = new THREE.Mesh(
        geo,
        new THREE.ShaderMaterial({
          uniforms: { uGlow },
          vertexShader: `varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: `varying vec3 vP; uniform vec3 uGlow; void main(){ float d=length(vP.xz); vec3 v=normalize(cameraPosition-vP); float f=pow(1.0-abs(v.y),3.0);
            gl_FragColor=vec4(vec3(0.0042,0.0075,0.015)+uGlow*(0.05*exp(-d*0.06)+0.10*f*smoothstep(8.0,60.0,d)),1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        }),
      )
    }
    floor.rotation.x = -Math.PI / 2
    floor.position.y = o.floor
    scene.add(floor)
    if (tier !== 'low') {
      const sh = new THREE.Mesh(geo.clone(), new THREE.ShadowMaterial({ opacity: 0.5, transparent: true }))
      sh.rotation.x = -Math.PI / 2
      sh.position.y = o.floor + 0.004
      sh.receiveShadow = true
      scene.add(sh)
    }
  }

  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  return {
    scene,
    key,
    rim,
    lamp,
    ray,
    uGlow,
    /** Aim the inspection lamp: call after the camera has moved. */
    light(f: Frame, dist: number, power = 1) {
      ndc.set(pointer.nx, pointer.ny)
      ray.setFromCamera(ndc, f.camera)
      lamp.position.copy(ray.ray.origin).addScaledVector(ray.ray.direction, dist * 0.62)
      lamp.intensity = (pointer.touch ? 0.5 : 1) * power * dist * dist * 0.11
      lamp.distance = dist * 1.6
    },
    dispose: () => env.dispose(),
  }
}

/** True when the ray from the pointer meets one of these objects. */
export function hits(ray: THREE.Raycaster, cam: THREE.Camera, x: number, y: number, w: number, h: number, list: THREE.Object3D[]) {
  ray.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), cam)
  return ray.intersectObjects(list, true)[0] ?? null
}
