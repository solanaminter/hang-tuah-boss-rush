import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { Court, lights } from './courtyard'
import { Fighter } from './fighters'

export const canvas = document.querySelector('canvas')!
export const scene = new T.Scene()
export const cam = new T.PerspectiveCamera(44, 1, 0.07, 136)
export const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.79
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
const gl = renderer.getContext()
const ext = gl.getExtension('WEBGL_debug_renderer_info')
const software = !!ext && /swiftshader|llvmpipe/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
const mobile = matchMedia('(pointer:coarse)').matches
const hdr = !!gl.getExtension('EXT_color_buffer_float')
const rt = new T.WebGLRenderTarget(1, 1, {
  type: hdr ? T.HalfFloatType : T.UnsignedByteType,
  samples: 0,
})
const composer = new EffectComposer(renderer, rt)
composer.addPass(new RenderPass(scene, cam))
const glow = new UnrealBloomPass(new T.Vector2(512, 256), 0.34, 0.39, 1.08)
composer.addPass(glow)
// Resolve the highest-contrast single-pixel edges on devices without MSAA.
// Keep the grade in the final pass so a canvas capture has the same framing.
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, soften: {value: 0} },
  vertexShader: `
    varying vec2 coord;
    void main() {
      coord=uv;
      gl_Position=vec4(position.xy,0.,1.);
    }`,
  fragmentShader: `
    varying vec2 coord;
    uniform sampler2D tDiffuse;
    uniform float soften;
    void main() {
      vec3 c = texture2D(tDiffuse, coord).rgb;
      if(soften>0.){
        vec2 d = vec2(.64)/vec2(textureSize(tDiffuse,0));
        vec3 a = texture2D(tDiffuse,coord+d).rgb + texture2D(tDiffuse,coord-d).rgb;
        vec3 b = texture2D(tDiffuse,coord+vec2(d.x,-d.y)).rgb + texture2D(tDiffuse,coord-vec2(d.x,-d.y)).rgb;
        vec3 avg = (a+b)*.25;
        float edge = length(avg-c)/(.15+length(c));
        c = mix(c,avg,smoothstep(.1,.54,edge)*soften);
      }
      vec2 dist = coord-.5;
      c *= 1. - smoothstep(.08,.55,dot(dist,dist))*.59;
      gl_FragColor = vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
composer.addPass(finish)
export const court = new Court(scene)
export const lighting = lights(scene)
export const hero = new Fighter(scene, false),
  boss = new Fighter(scene, true)
// Software WebGL has a very limited pixel budget. Keep the PBR paving and
// actors, but simplify the distant architecture and keep contact shadows in combat.
if (software) {
  lighting.sun.shadow.mapSize.set(1024, 1024)
  lighting.sun.shadow.normalBias = 0.031
  const simple = new Map<T.MeshStandardMaterial, T.MeshLambertMaterial>()
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
    const source = o.material
    if (source.map) source.map.anisotropy = source === court.floor ? 4 : 1
    if (source.normalMap) source.normalMap.anisotropy = source === court.floor ? 3 : 1
    if (source === court.floor || o.castShadow || source.alphaTest > 0) return
    if (!simple.has(source)) {
      simple.set(
        source,
        new T.MeshLambertMaterial({
          color: source.color,
          map: source.map,
          side: source.side,
          alphaTest: source.alphaTest,
        }),
      )
    }
    o.material = simple.get(source)
  })
}
export type Quality = 'Auto' | 'Low' | 'Med' | 'High'
let playing = false
let quality: Quality = 'Auto'

export function performanceMode(active: boolean) {
  playing = active
  resize()
}
export function setQuality(tier: Quality) {
  quality = tier
  resize()
}
export function resize(capture = false) {
  const w = Math.max(1,innerWidth), h = Math.max(1,innerHeight)
  const tier = quality === 'Auto' ? (software && playing ? 'Low' : mobile && !software ? 'Med' : 'High') : quality
  const high = tier==='High'
  const low = tier==='Low'
  const samples = high && !mobile && !software ? Math.min(4,renderer.capabilities.maxSamples) : 0
  const budget = software
    ? (playing ? (low ? 365000 : high ? 1060000 : 680000) : high ? 1470000 : low ? 520000 : 840000)
    : high ? 3600000 : low ? 720000 : 1620000
  const dpr = low ? 1 : high ? 2 : 1.6
  const scale = capture
    ? Math.min(Math.max(devicePixelRatio,1920/Math.max(w,h)),Math.sqrt(3600000/(w*h)),4096/Math.max(w,h))
    : Math.min(Math.max(devicePixelRatio, high && !samples ? 1.26 : 1),dpr,Math.sqrt(budget/(w*h)))
  const width=Math.max(1,Math.floor(w*scale)), height=Math.max(1,Math.floor(h*scale))
  if(canvas.width!==width || canvas.height!==height) {
    renderer.setSize(width,height,false)
    composer.setSize(width,height)
  }
  for(const target of [composer.renderTarget1,composer.renderTarget2]){
    if(target.samples!==samples){
      target.dispose()
      target.samples=samples
    }
  }
  glow.enabled = hdr && (!low || capture)
  glow.setSize(Math.max(64,Math.round(width*.54)),Math.max(64,Math.round(height*.54)))
  renderer.shadowMap.enabled = !low && (!mobile || high)
  finish.uniforms.soften.value = samples || (low && !capture) ? 0 : .47
  court.sparks.geometry.setDrawRange(0,low ? 520 : 1340)
  cam.aspect = w/h
  cam.updateProjectionMatrix()
}
resize()
export function draw(t: number, rage: boolean) {
  court.update(t, cam, rage, hero.root.position,canvas.height)
  composer.render()
}

// Read immediately after a fresh render. No persistent drawing buffer or simulation tick.
export function snapshot(t: number,rage:boolean) {
  try {
    resize(true)
    draw(t,rage)
    return new Promise<Blob|null>((resolve)=>canvas.toBlob(resolve,'image/png'))
  } finally {
    resize()
    draw(t,rage)
  }
}
