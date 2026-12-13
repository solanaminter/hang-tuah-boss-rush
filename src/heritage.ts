import * as T from 'three'
import { basic, canvas, shape, surface, box, cyl, group, sweep } from './art'
import { flower, border } from './textiles'

// A carved timber gable. The little perforations reveal the light of the hall.
const panel = canvas(768, 512, (c) => {
  const wood = c.createLinearGradient(0, 0, 0, 512)
  wood.addColorStop(0, '#170f1c')
  wood.addColorStop(0.8, '#733423')
  wood.addColorStop(1, '#291727')
  c.fillStyle = wood
  c.fillRect(0, 0, 768, 512)
  c.fillStyle = '#291623'
  for (let i = 0; i < 768; i += 24) c.fillRect(i, 0, 4, 512)
  c.translate(384, 472)
  c.strokeStyle = '#efa043'
  c.fillStyle = '#ffcd65'
  c.lineWidth = 9
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    c.stroke(new Path2D('M0 -408L340 -4H0 M0 -381L298 -24H0'))
    c.fill(new Path2D('M0 -330 Q13 -181 95 -129 Q168 -87 115 -64 Q81 -52 91 -92 Q34 -89 69 -44 Q13 -60 0 -140Z'))
    c.stroke(new Path2D('M16 -290 L201 -64 L169 -64'))
    c.restore()
  }
  c.fillStyle='#783218'
  flower(c, 0, -126, 48)
  c.fillStyle='#ffae4a'
  border(c, -352, 18, 44, 16, 19)
  c.globalCompositeOperation='destination-in'
  c.fill(new Path2D('M0 -472L384 40H-384Z'))
})
const carved = new T.MeshBasicMaterial({ map: panel, color: 0xcf936c, side: T.DoubleSide, alphaTest:.5 })
const fascia = basic(0.098, 0.029, 0.021)
const trim = basic(0.49, 0.18, 0.054)
const lamp = basic(5.1, 1.36, 0.163)
const lacquer = basic(0.039, 0.014, 0.026)

export function gable(parent: T.Group, x: number, z: number, size:number) {
  const g = group(parent, x, 0.18, z)
  g.scale.setScalar(size)
  shape(g, carved, surface(2, 1, (u, t) => [(u - 0.5) * 4.6, t * 2.98, 0]))
  box(g, lacquer, 0, 0, 0, 5, 0.13, 0.24)
  for(const s of [-1,1]) {
    sweep(g,lacquer,[[s*2.76,-0.15,0],[s*1.95,.36,0],[s*.39,2.43,0],[-s*.49,3.73,.08]],.154,.038,5,10)
    sweep(g,trim,[[s*2.7,-.13,.11],[s*1.95,.34,.14],[s*.39,2.43,.09],[-s*.49,3.73,.12]],.033,.008,4,10)
    sweep(g,fascia,[[s*2.61,-.02,0],[s*2.85,.12,0],[s*2.83,.41,.04]],.107,.01,5,5)
  }
}

export function gallery(parent: T.Group, w: number) {
  // Pointed scallops, brass edging and hanging lights under the eaves.
  const eave = (u:number) => u ** 6 * 1.246
  for(let i=-24;i<=24;i++){
    const u = i / 24
    cyl(parent,fascia,u*w,eave(u)-.195,3.62,.008,.29,.107,4)
  }
  sweep(parent,trim,Array.from({length:25},(_,i)=>[(i/12-1)*w,eave(i/12-1)-.074,3.73]),.018,.018,4,36)
  for(const i of [-3,-1,1,3]){
    const x = i*w*.259
    const y = eave(x/w)-.74
    cyl(parent,lacquer,x,y+.36,3.45,.021,.69,.021,4)
    cyl(parent,lamp,x,y,3.45,.089,.26,.098,6)
    for(const s of [-1,1])cyl(parent,fascia,x,y+s*.15,3.45,.13,.059,.11,6)
    cyl(parent,trim,x,y-.23,3.45,.012,.139,.028,4)
  }
}

// A single animated mesh for the swifts circling the pass.
export function swifts(scene:T.Scene) {
  const count = 9
  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(count*12*3),3).setUsage(T.DynamicDrawUsage)
  const indices = []
  for (let i=0;i<count*2;i++){
    const k = i*6
    indices.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4,k,k+5,k+1)
  }
  geo.setIndex(indices)
  geo.setAttribute('position',pos)
  const mat = new T.MeshBasicMaterial({side:T.DoubleSide, color:0x421f28,fog:false, transparent:true, opacity:.83, depthWrite:false})
  const flock = shape(scene,mat,geo)
  flock.frustumCulled=false
  const wings = [-1,1]
  return (t:number,cam:T.Camera)=>{
    flock.position.copy(cam.position)
    for(let i=0;i<count;i++) {
      const a = t*.026-.235+i*.023
      const r = 36 + Math.sin(i*3.6)*7
      const x = Math.sin(a)*r, z=-Math.cos(a)*r
      const y = r*(.255 + .026*Math.sin(i*1.91)+.024*Math.sin(.49*t+i*.52))
      const beat = .37 + Math.sin(7*t+i*3.1)*Math.max(0,Math.sin(i+t*1.5))
      const scale = .71+.24*Math.sin(i*2.34)
      for(let j=0;j<2;j++){
        const s=wings[j]*scale, k=i*12+j*6
        pos.setXYZ(k,x,y,z)
        pos.setXYZ(k+1,x+.17*scale,y+.07,z)
        pos.setXYZ(k+2,x-.26*s-.045,y+.24*scale*beat,z+.21*s)
        pos.setXYZ(k+3,x-.26*s+.098,y+.29*scale*beat+.083,z+.24*s)
        pos.setXYZ(k+4,x-.52*s-.078,y+.39*scale*beat-.093,z+.5*s)
        pos.setXYZ(k+5,x-.19*scale,y-.087,z)
      }
    }
    pos.needsUpdate=true
  }
}
