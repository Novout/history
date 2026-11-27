import { Container, Graphics } from 'pixi.js'
import { HistoryContainer } from '../types/sprite'

export const useFactory = () => {
  const hexagonTile = (options: { radius: number; x: number; y: number }) => {
    const hexagonHeight = options.radius * Math.sqrt(3)

    const newP = { x: 0, y: 0 }
    let xIdx = Math.round(options.x / (options.radius * (3 / 2)))
    newP.x = xIdx * (options.radius * (3 / 2))
    if (xIdx % 2) {
      newP.y =
        Math.floor(options.y / hexagonHeight) * hexagonHeight +
        hexagonHeight / 2
    } else {
      newP.y = Math.round(options.y / hexagonHeight) * hexagonHeight
    }

    return newP
  }

  const hexagon = ({
    type,
    radius,
    color,
    colorAlpha,
    border,
    borderAlpha,
  }: {
    type: string
    radius: number
    color: number
    colorAlpha?: number
    border?: number
    borderAlpha?: number
  }) => {
    const target = new Container() as HistoryContainer
    target.type = type

    const bg = new Graphics()

    const hexagonHeight = radius * Math.sqrt(3)
    bg.poly([
      -radius,
      0,
      -radius / 2,
      hexagonHeight / 2,
      radius / 2,
      hexagonHeight / 2,
      radius,
      0,
      radius / 2,
      -hexagonHeight / 2,
      -radius / 2,
      -hexagonHeight / 2,
    ])
    bg.fill({ color, alpha: colorAlpha || 1.0 })
    if (border) bg.stroke({ width: border, color, alpha: borderAlpha || 1.0 })
    target.addChild(bg)

    return target
  }

  return { hexagonTile, hexagon }
}
