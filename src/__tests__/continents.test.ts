import { describe, expect, it } from 'vitest'
import { useMap } from '../use/map'
import { useUtils } from '../use/utils'
import { useOptionsState } from '../store/options'
import { makeGrid } from './helpers'

const SIZES = [
  [6, 6],
  [12, 8],
  [30, 8],
  [40, 16],
]

/** The land hexes of a generated sea, each one on its continent. */
const continents = (width: number, height: number) => {
  const sea = useMap().getContinentsSea(width, height)
  const land = makeGrid(width, height).filter((t) => !sea.has(`${t.x},${t.y}`))

  // land left of the first sea hex of its row, or right of it
  const side = (x: number, y: number) => {
    const first = Math.min(
      ...[...sea]
        .map((k) => k.split(',').map(Number))
        .filter(([, sy]) => sy === y)
        .map(([sx]) => sx)
    )

    return x < first ? 'left' : 'right'
  }

  return {
    sea,
    left: land.filter((t) => side(t.x, t.y) === 'left'),
    right: land.filter((t) => side(t.x, t.y) === 'right'),
  }
}

describe('continents map', () => {
  it.each(SIZES)(
    'splits a %ix%i map with a sea in every row',
    (width, height) => {
      for (let run = 0; run < 30; run++) {
        const { sea } = continents(width, height)

        for (let y = 0; y < height; y++)
          expect([...sea].some((k) => k.endsWith(`,${y}`))).toBe(true)
      }
    }
  )

  it.each(SIZES)(
    'never joins the two continents of a %ix%i map',
    (width, height) => {
      const utils = useUtils()

      for (let run = 0; run < 30; run++) {
        const { left, right } = continents(width, height)

        expect(left.length).toBeGreaterThan(0)
        expect(right.length).toBeGreaterThan(0)

        const bridge = left.some((a) =>
          right.some((b) => utils.isAdjacentHex(a, b))
        )
        expect(bridge).toBe(false)
      }
    }
  )

  it('makes water of the sea hexes and land elsewhere', () => {
    useOptionsState().map.type = 'continents'
    const sea = new Set(['3,0'])

    expect(useMap().generateType({ x: 3, y: 0 }, sea)).toBe('water')

    for (let run = 0; run < 50; run++)
      expect([
        'plain',
        'forest',
        'water',
        'tundra',
        'snow',
        'desert',
        'mountain',
        'stone',
      ]).toContain(useMap().generateType({ x: 0, y: 3 }, sea))
  })
})
