import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { clamp } from './art'
import type { Duel } from './duel'

const { lerp, damp, smoothstep } = MathUtils
const startAngle = Math.atan2(2.93, 5.7)
export const views = ['Duel', 'Wide', 'High'] as const

export class DuelCamera {
  preset = 0
  private wide = 0
  private high = 0
  private yaw = 0
  private engage = 0
  private lookUp = 0
  private position = new Vector3()
  private target = new Vector3()
  constructor(private cam: PerspectiveCamera) {}

  update(duel: Duel, dt: number, time:number, shake:number, kick:number, snap=false) {
    const { cam } = this
    const { player, axis, distance, state } = duel
    const idle = state === 'waiting'
    const fit = clamp((cam.aspect - 0.45) / 1.03)
    const portrait = 1-smoothstep(cam.aspect,.42,.87)
    const transition = (value:number, target:number,speed:number) => snap ? target : damp(value,target,speed,dt)
    this.wide = transition(this.wide,Number(this.preset===1),6.1)
    this.high = transition(this.high,Number(this.preset===2),6.1)
    this.engage = transition(this.engage,idle ? 0 : 1-smoothstep(distance,1.56,6.4),7)
    const { engage, high, wide } = this
    const offset = lerp(0.157, startAngle, fit) + engage * lerp(0.19, 0.555, fit)
    const to = Math.atan2(axis.x, -axis.z) - offset
    const diff = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw))
    this.yaw = transition(this.yaw,this.yaw+diff,13)
    const yaw = this.yaw
    const depth = 4.95 + engage * 2.19 + (1 - fit) * 1.89 + Math.max(distance - 7, 0) * 0.18
      + wide*1.35 + high*.58 + portrait*(.93 + Math.max(.45-cam.aspect,0)*11)
    const x = (0.58 + fit * 0.85) * (1 - 0.33 * engage)
    const height = 1.46 + engage * 1.11 + (1 - fit) * 0.54 + high*2.65 + wide*.24
    this.target.set(
      player.pos.x - depth * Math.sin(yaw) + x * Math.cos(yaw),
      height,
      player.pos.z + depth * Math.cos(yaw) + x * Math.sin(yaw),
    )
    if (snap || idle) this.position.copy(this.target)
    else this.position.lerp(this.target, 1 - Math.exp(-17 * dt))
    // Shake belongs to the presentation, never to the next frame's tracking position.
    cam.position.copy(this.position)
    cam.position.x += shake*.47*Math.sin(time*109)
    cam.position.y += shake*.39*Math.sin(time*142) + .015*Math.sin(time*1.45)*(1-engage)
    const b = duel.enemy
    const lifting = ['slam','runes','rage'].includes(b.pose) && b.t < b.hit
    this.lookUp = transition(this.lookUp,lifting ? .057 : 0,6)
    cam.rotation.set(
      this.lookUp - .06 - .055*engage - .056*(1-fit) - high*(.305-.088*portrait) - .01*wide,
      -yaw, shake*.035*Math.sin(63*time), 'YXZ')
    cam.fov = 44 + this.lookUp * 90 + engage * 6.5 + (1 - fit) * 4 + wide*5 + high*2 - kick*2.2
    cam.updateProjectionMatrix()
  }
}
