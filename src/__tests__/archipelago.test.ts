import { describe, expect, it } from 'vitest'
import { useMap } from '../use/map'
import { useUtils } from '../use/utils'
import { useOptionsState } from '../store/options'
import ARCHIPELAGO_DEFINE from '../defines/terrain/generate/archipelago.json'
import { makeGrid } from './helpers'

const SIZES = [
  [6, 6],
  [12, 8],
  [30, 8],
  [40, 16],
]
const [, MAX_SIZE] = ARCHIPELAGO_DEFINE.islandSize

/** Land hexes of a generated archipelago, grouped in connected islands. */
const islands = (width: number, height: number) => {
  const sea = useMap().getArchipelagoSea(width, height)
  const land = makeGrid(width, height).filter((t) => !sea.has(`${t.x},${t.y}`))
  const utils = useUtils()
  const seen = new Set<number>()
  const groups: number[] = []

  land.forEach((start) => {
    if (seen.has(start.id)) return

    let size = 0
    const queue = [start]
    seen.add(start.id)

    while (queue.length) {
      const t = queue.shift()!
      size++

      land
        .filter((n) => !seen.has(n.id) && utils.isAdjacentHex(t, n))
        .forEach((n) => {
          seen.add(n.id)
          queue.push(n)
        })
    }

    groups.push(size)
  })

  return { land: land.length, total: width * height, groups }
}

describe('archipelago map', () => {
  it('lists the same neighbours as isAdjacentHex', () => {
    const grid = makeGrid(6, 6)
    const utils = useUtils()

    grid.forEach((a) => {
      const coords = useMap()
        .getNeighbourCoords(a.x, a.y)
        .map(([x, y]) => `${x},${y}`)

      grid.forEach((b) => {
        expect(coords.includes(`${b.x},${b.y}`)).toBe(utils.isAdjacentHex(a, b))
      })
    })
  })

  it.each(SIZES)('keeps every island of a %ix%i map small', (width, height) => {
    for (let run = 0; run < 30; run++) {
      const { groups } = islands(width, height)

      // touching islands would merge into a group bigger than one island
      groups.forEach((size) => expect(size).toBeLessThanOrEqual(MAX_SIZE))
    }
  })

  it.each(SIZES)('makes several islands on a %ix%i map', (width, height) => {
    for (let run = 0; run < 30; run++) {
      const { groups, land, total } = islands(width, height)

      expect(groups.length).toBeGreaterThanOrEqual(2)
      // mostly sea, never more land than asked for
      expect(land).toBeLessThanOrEqual(
        Math.round(total * ARCHIPELAGO_DEFINE.land)
      )
      expect(land).toBeGreaterThanOrEqual(Math.round(total * 0.2))
    }
  })

  it('has no lakes or snow on the islands', () => {
    useOptionsState().map.type = 'archipelago'
    const sea = new Set<string>()

    for (let run = 0; run < 200; run++)
      for (let y = 0; y < 8; y++)
        expect(['plain', 'forest', 'tundra']).toContain(
          useMap().generateType({ x: 1, y }, sea)
        )
  })
})
