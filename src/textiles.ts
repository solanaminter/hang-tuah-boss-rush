import * as T from 'three'
import { canvas, PI } from './art'

type Loom = CanvasRenderingContext2D

// Small eight-petal flowers and nested pucuk rebung triangles in gold thread.
export function flower(c: Loom, x: number, y: number, r: number) {
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  for (let i = 0; i < 8; i++) {
    c.rotate(PI / 4)
    c.fill(new Path2D('M0 -.22 L-.19 -.61 L0 -1 L.19 -.61Z'))
  }
  c.fillRect(-0.115, -0.115, 0.23, 0.23)
  c.restore()
}

export function border(c: Loom, x: number, y: number, step: number, count: number, height: number) {
  c.save()
  c.translate(x, y)
  c.scale(step / 100, height / 100)
  const shoot = new Path2D('M0 0L50 98L100 0H90L50 78L10 0Z M18 0L50 62L82 0L50 44Z M37 0L50 27L63 0Z M0 18L10 37L0 59L-10 37Z')
  c.fillRect(0, -12, count * 100, 6)
  c.fillRect(0, -23, count * 100, 3)
  for (let i = 0; i < count; i++) {
    c.fill(shoot)
    c.translate(100, 0)
  }
  c.restore()
}

function songket(sash: boolean) {
  const map = canvas(1024, 256, (c) => {
    const silk = c.createLinearGradient(0, 0, 0, 256)
    silk.addColorStop(0, sash ? '#970324' : '#141333')
    silk.addColorStop(0.45, sash ? '#fe1436' : '#146071')
    silk.addColorStop(1, sash ? '#910018' : '#11142d')
    c.fillStyle = silk
    c.fillRect(0, 0, 1024, 256)
    c.fillStyle = sash ? '#ffa546' : '#ffc360'
    for (const side of [1, -1]) border(c, 0, side === 1 ? 24 : 232, 64, 16, side * (sash ? 39 : 58))
    for (let i = 0; i <= 16; i++) {
      const r = i % 2 ? 16 : 37
      flower(c, i * 64, 128, r)
      if (r > 20) {
        c.save()
        c.translate(i * 64, 128)
        c.rotate(PI / 4)
        c.strokeStyle = '#ffb45c'
        c.lineWidth = 3
        c.strokeRect(-33, -33, 66, 66)
        c.restore()
      }
    }
    c.fillStyle = '#1d0b2252'
    for (let i = 0; i < 256; i += 3) c.fillRect(0, i, 1024, 1)
  })
  // The yellow threads catch the light while the surrounding silk stays matte.
  const m = new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.79, metalness: 0.06 })
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        float thread = smoothstep(.04, .27, diffuseColor.g);
        roughnessFactor -= .42 * thread;
        totalEmissiveRadiance += diffuseColor.rgb * (.11 + thread * .46);
      `)
      .replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        metalnessFactor += .45 * thread;
      `)
  }
  return m
}

export const selendang = songket(true)
export const sampin = songket(false)
