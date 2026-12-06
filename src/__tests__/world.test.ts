import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { MAP_SIZES, useOptionsState } from '../store/options'
import { useMap } from '../use/map'
import { useUtils } from '../use/utils'
import { HistoryTerrain } from '../types/map'
import WORLD from '../defines/terrain/generate/world.json'
import { makeGrid, makePlayer, useTestScene } from './helpers'

const W = WORLD.width
const H = WORLD.height

/** The Mapa-Mundi as terrain, laid out like map.create does. */
const world = (): HistoryTerrain[] => {
  useOptionsState().setMapType('world')
  const grid = makeGrid(W, H)
  const map = useMap()

  grid.forEach((t) => (t.type = map.getWorldType(t)))

  return grid
}

const at = (grid: HistoryTerrain[], lon: number, lat: number) => {
  // longitude from 180°W, latitude from 90°N
  const x = Math.floor((lon + 180) / (360 / W))
  const y = Math.floor((90 - lat) / (180 / H))

  return grid[y * W + x]
}

/** Land hexes joined to `start` by neighbours (the dateline included when it wraps). */
const landFrom = (grid: HistoryTerrain[], start: HistoryTerrain) => {
  const utils = useUtils()
  const land = grid.filter((t) => t.type !== 'water')
  const seen = new Set([start.id])
  const queue = [start]

  while (queue.length) {
    const t = queue.shift()!

    land
      .filter((n) => !seen.has(n.id) && utils.isAdjacentHex(t, n))
      .forEach((n) => {
        seen.add(n.id)
        queue.push(n)
      })
  }

  return seen
}

beforeEach(() => {
  useTestScene(makeGrid(W, H))
})

describe('the Mapa-Mundi data', () => {
  it('is a 40 x 16 grid with an even width (hex columns)', () => {
    expect(WORLD.rows).toHaveLength(H)
    WORLD.rows.forEach((row) => expect(row).toHaveLength(W))
    expect(W % 2).toBe(0)
  })

  it('only uses the letters of its legend', () => {
    const letters = Object.keys(WORLD.legend)

    WORLD.rows.forEach((row) =>
      [...row].forEach((c) => expect(letters).toContain(c))
    )
  })

  it('fits the Gigante map size', () => {
    expect(MAP_SIZES.giant).toMatchObject({ width: W, height: H })
  })

  it('is about a third land, like Earth', () => {
    const land = WORLD.rows.join('').replace(/~/g, '').length

    expect(land / (W * H)).toBeGreaterThan(0.25)
    expect(land / (W * H)).toBeLessThan(0.5)
  })
})

describe('Earth on the grid', () => {
  it('puts the oceans and the continents where they are', () => {
    const grid = world()

    // oceans
    expect(at(grid, -150, 0).type).toBe('water') // Pacific
    expect(at(grid, -30, 0).type).toBe('water') // Atlantic
    expect(at(grid, 75, -10).type).toBe('water') // Indian
    // continents
    expect(at(grid, -100, 40).type).not.toBe('water') // North America
    expect(at(grid, -60, -10).type).not.toBe('water') // South America
    expect(at(grid, 20, 5).type).not.toBe('water') // Africa
    expect(at(grid, 80, 50).type).not.toBe('water') // Asia
    expect(at(grid, 135, -25).type).not.toBe('water') // Australia
  })

  it('puts the climates where they are', () => {
    const grid = world()

    expect(at(grid, -40, 75).type).toBe('snow') // Greenland
    expect(at(grid, 0, -85).type).toBe('snow') // Antarctica
    expect(at(grid, 90, 72).type).toBe('tundra') // Siberian coast
    expect(at(grid, 100, 58).type).toBe('forest') // the taiga
    expect(at(grid, -60, -3).type).toBe('forest') // the Amazon
    expect(at(grid, 22, 0).type).toBe('forest') // the Congo
    expect(at(grid, 22, 25).type).toBe('desert') // the Sahara
    expect(at(grid, 87, 30).type).toBe('snow') // the Himalaya
  })

  it('joins the continents as Earth does', () => {
    const grid = world()
    const useWrap = (width: number) => (useApplicationStore().wrapWidth = width)
    useWrap(0)

    const europe = landFrom(grid, at(grid, 30, 52))
    const africa = at(grid, 20, 5)
    const americaN = at(grid, -100, 40)
    const americaS = at(grid, -60, -10)
    const australia = at(grid, 135, -25)
    const antarctica = at(grid, 0, -85)

    // Africa hangs from Asia at Suez; the Americas meet at Panama
    expect(europe.has(africa.id)).toBe(true)
    expect(landFrom(grid, americaN).has(americaS.id)).toBe(true)
    // Australia and Antarctica are islands apart
    expect(europe.has(australia.id)).toBe(false)
    expect(europe.has(antarctica.id)).toBe(false)
    expect(landFrom(grid, americaN).has(australia.id)).toBe(false)
    // the Americas touch Eurasia only across the dateline
    expect(europe.has(americaN.id)).toBe(false)

    useWrap(W)
    expect(landFrom(grid, at(grid, 30, 52)).has(americaN.id)).toBe(true)
  })
})

describe('picking the Mapa-Mundi', () => {
  it('fixes the size, whatever was picked', () => {
    const OPTIONS = useOptionsState()
    OPTIONS.setMapSize('small')

    OPTIONS.setMapType('world')

    expect(OPTIONS.map.type).toBe('world')
    expect(OPTIONS.map.size).toBe('giant')
    expect(OPTIONS.game.playersCount).toBe(MAP_SIZES.giant.empires)
    expect(useMap().getSize()).toEqual({ width: W, height: H })
  })

  it('ignores the size for the map itself', () => {
    const OPTIONS = useOptionsState()
    OPTIONS.setMapType('world')
    OPTIONS.map.size = 'small'

    expect(useMap().getSize()).toEqual({ width: W, height: H })
  })

  it('leaves the other biomes with their own sizes', () => {
    const OPTIONS = useOptionsState()
    OPTIONS.setMapType('pangea')
    OPTIONS.setMapSize('small')

    expect(useMap().getSize()).toEqual({ width: 6, height: 6 })
  })
})

describe('spawning', () => {
  const spawnAll = (count: number) => {
    const APP = useApplicationStore()
    const spots: HistoryTerrain[] = []

    for (let i = 0; i < count; i++) {
      const id = useUtils().getSpawnTerrainID()

      spots.push(APP.terrain[id])
      APP.terrain[id].owner = `Player ${i}`
    }

    return spots
  }

  it('never puts a player or a tribe on water on the Mapa-Mundi', () => {
    for (let run = 0; run < 20; run++) {
      const grid = world()
      // as the data defines them: only plain and forest are colonizable
      grid.forEach(
        (t) => (t.isColonizable = ['plain', 'forest'].includes(t.type))
      )
      useTestScene(grid)

      // 8 empires and 4 tribes
      spawnAll(12).forEach((t) => {
        expect(t.type).not.toBe('water')
        expect(['plain', 'forest']).toContain(t.type)
      })
    }
  })

  it('refuses a city on water', () => {
    const APP = useApplicationStore()
    const grid = world()
    useTestScene(grid)
    const sea = grid.find((t) => t.type === 'water')!
    sea.isColonizable = true
    sea.owner = 'Player 1'
    const player = makePlayer({ name: 'Player 1' })

    APP.createCity(player, sea.id, true)

    expect(APP.terrain[sea.id].city).toBeUndefined()
  })
})
