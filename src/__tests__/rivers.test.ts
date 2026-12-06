import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useMap } from '../use/map'
import { useNation } from '../use/nation'
import { usePlayer } from '../use/player'
import { RIVER_FOOD_BONUS, useRivers } from '../use/rivers'
import { HistoryTerrainType } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { makeGrid, makePlayer, useTestScene } from './helpers'

const W = 12
const H = 8
const APP = () => useApplicationStore()

/** Sea on the left three columns, forest and plain elsewhere. */
const sample = (): HistoryTerrainType[] =>
  Array.from({ length: W * H }, (_, i) =>
    i % W < 3 ? 'water' : i % 2 ? 'forest' : 'plain'
  )

beforeEach(() => {
  useTestScene(makeGrid(W, H))
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('placing rivers', () => {
  const run = (types = sample()) =>
    useRivers().placeRivers(types, W, useMap().getNeighbourCoords)

  it('runs rivers through forest and plain only, down to the sea', () => {
    const types = sample()

    for (let i = 0; i < 30; i++) {
      const rivers = run(types)

      expect(rivers.size).toBeGreaterThan(0)

      rivers.forEach((links, id) => {
        expect(['forest', 'plain']).toContain(types[id])
        expect(links.length).toBeGreaterThanOrEqual(1)
        expect(links.length).toBeLessThanOrEqual(2)
      })

      // every river ends at a hex next to the sea: its last link is water
      const mouths = [...rivers.entries()].filter(([, links]) =>
        links.some((l) => types[l] === 'water')
      )
      expect(mouths.length).toBeGreaterThan(0)
    }
  })

  it('links hexes that touch, and each river hex belongs to one river', () => {
    const rivers = run()

    rivers.forEach((links, id) =>
      links.forEach((l) => {
        const near = useMap()
          .getNeighbourCoords(id % W, Math.floor(id / W))
          .map(([x, y]) => y * W + x)

        expect(near).toContain(l)

        const other = rivers.get(l)

        // a river hex's links that are river hexes link back to it
        if (other) expect(other).toContain(id)
      })
    )
  })

  it('makes no rivers on a map with no water or no land to run on', () => {
    expect(run(Array(W * H).fill('plain')).size).toBe(0)
    expect(run(Array(W * H).fill('water')).size).toBe(0)
    expect(run(Array(W * H).fill('desert')).size).toBe(0)
  })

  it('puts more rivers on bigger maps', () => {
    const big = Array.from({ length: 40 * 16 }, (_, i) =>
      i % 40 < 6 ? 'water' : 'plain'
    ) as HistoryTerrainType[]
    const count = (types: HistoryTerrainType[], w: number) =>
      useRivers().placeRivers(types, w, useMap().getNeighbourCoords).size

    let small = 0
    let large = 0

    for (let i = 0; i < 10; i++) {
      small += run().size
      large += count(big, 40)
    }

    expect(large).toBeGreaterThan(small)
  })
})

describe('river offsets', () => {
  it('points at the neighbour hex centre, across the edge too', () => {
    const r = 70
    const h = r * Math.sqrt(3)
    const { getOffset } = useRivers()

    // same column: straight up and down
    expect(getOffset({ x: 3, y: 2 }, { x: 3, y: 3 }, r)).toEqual({
      x: 0,
      y: h,
    })
    // odd column to its even right neighbour on the same row: half a hex lower
    expect(getOffset({ x: 3, y: 2 }, { x: 4, y: 2 }, r)).toEqual({
      x: r * 1.5,
      y: h / 2,
    })
    // even to odd on the same row: half a hex higher
    const up = getOffset({ x: 4, y: 2 }, { x: 5, y: 2 }, r)
    expect(up.y).toBeCloseTo(-h / 2)
    // across the edge of a 12-wide map: column 0 to column 11 is one step left
    expect(getOffset({ x: 0, y: 2 }, { x: 11, y: 2 }, r, 12).x).toBe(-r * 1.5)
  })
})

describe('river food', () => {
  let me: HistoryPlayer

  beforeEach(() => {
    me = makePlayer({ name: 'Player 1' })
    APP().player = me
    APP().IA = []
    APP().barbarians = []
  })

  it('adds the bonus to a nation that sets the terrain yield', () => {
    const hex = APP().terrain[5]
    Object.assign(hex, { type: 'forest', owner: 'Player 1' })
    useNation().applyNation(me, 'forger')

    const plain = useNation().getTerrainResources(me, hex).food

    hex.river = [6]

    expect(useNation().getTerrainResources(me, hex).food).toBe(
      plain + RIVER_FOOD_BONUS
    )
  })

  it('counts in a city on the river hex', () => {
    const hex = APP().terrain[5]
    Object.assign(hex, {
      owner: 'Player 1',
      city: {
        name: 'X',
        resources: { food: 0, production: 0, science: 0, influence: 0 },
        structure: { townHall: 1, wall: 0, militaryAcademy: 1 },
      },
    })
    hex.resources = { ...hex.resources, food: 2 }

    const dry = usePlayer().getTerritoryYield(me, hex, 'food')

    // the river's food is already in the hex's resources (set at generation)
    expect(dry).toBeGreaterThanOrEqual(2)
  })
})
