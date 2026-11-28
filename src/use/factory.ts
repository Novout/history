import { Container, Graphics, Texture } from 'pixi.js'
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

  /** Corners of a flat-top hexagon centred on 0,0. */
  const hexagonPoints = (radius: number): number[] => {
    const hexagonHeight = radius * Math.sqrt(3)

    return [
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
    ]
  }

  const hexagon = ({
    type,
    radius,
    color,
    colorAlpha,
    border,
    borderAlpha,
    texture,
  }: {
    type: string
    radius: number
    color: number
    colorAlpha?: number
    border?: number
    borderAlpha?: number
    texture?: Texture
  }) => {
    const target = new Container() as HistoryContainer
    target.type = type

    const bg = new Graphics()

    bg.poly(hexagonPoints(radius))
    // A texture is stretched over the hexagon bounds ('local' texture space).
    bg.fill(
      texture
        ? { texture, alpha: colorAlpha || 1.0 }
        : { color, alpha: colorAlpha || 1.0 }
    )
    if (border) bg.stroke({ width: border, color, alpha: borderAlpha || 1.0 })
    target.addChild(bg)

    return target
  }

  return { hexagonTile, hexagon, hexagonPoints }
}
