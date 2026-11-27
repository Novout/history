import { describe, expect, it } from 'vitest'
import { Graphics } from 'pixi.js'
import { useFactory } from '../use/factory'

describe('useFactory', () => {
  describe('hexagonTile', () => {
    const radius = 100
    const height = radius * Math.sqrt(3)

    it('snaps an even column to a whole hex row', () => {
      const p = useFactory().hexagonTile({ radius, x: 0, y: height * 2 })

      expect(p.x).toBe(0)
      expect(p.y).toBeCloseTo(height * 2)
    })

    it('shifts odd columns down by half a hex', () => {
      const p = useFactory().hexagonTile({ radius, x: 200, y: 200 })

      expect(p.x).toBe(150)
      expect(p.y).toBeCloseTo(height + height / 2)
    })
  })

  describe('hexagon', () => {
    it('returns a tagged container with one Graphics child', () => {
      const hex = useFactory().hexagon({
        type: 'fog',
        radius: 100,
        color: 0x000000,
      })

      expect(hex.type).toBe('fog')
      expect(hex.children).toHaveLength(1)
      expect(hex.children[0]).toBeInstanceOf(Graphics)
    })

    it('fits the hexagon inside its radius', () => {
      const hex = useFactory().hexagon({
        type: 'territory',
        radius: 50,
        color: 0xff0000,
      })

      const bounds = (hex.children[0] as Graphics).getLocalBounds()

      expect(bounds.width).toBeCloseTo(100)
      expect(bounds.height).toBeCloseTo(50 * Math.sqrt(3))
    })
  })
})
