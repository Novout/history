import { afterEach, describe, expect, it, vi } from 'vitest'
import { SPAWN_SPREAD, useUtils } from '../use/utils'
import { useApplicationStore } from '../store/application'
import { usePlayer } from '../use/player'
import { makeGrid, makePlayer, makeTerrain, useTestScene } from './helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useUtils', () => {
  describe('isAdjacentHex', () => {
    // 6 columns: even ids are even columns, odd ids are odd columns
    const grid = makeGrid(6, 6)
    const at = (x: number, y: number) => grid[y * 6 + x]

    it('finds the 6 neighbours of a hex in an even column', () => {
      const utils = useUtils()
      const center = at(2, 2)

      const neighbours = grid.filter((t) => utils.isAdjacentHex(center, t))

      expect(neighbours.map((t) => [t.x, t.y])).toEqual(
        expect.arrayContaining([
          [2, 1],
          [3, 2],
          [3, 3],
          [2, 3],
          [1, 3],
          [1, 2],
        ])
      )
      expect(neighbours).toHaveLength(6)
    })

    it('finds the 6 neighbours of a hex in an odd column', () => {
      const utils = useUtils()
      const center = at(3, 2)

      const neighbours = grid.filter((t) => utils.isAdjacentHex(center, t))

      expect(neighbours.map((t) => [t.x, t.y])).toEqual(
        expect.arrayContaining([
          [3, 1],
          [4, 1],
          [4, 2],
          [3, 3],
          [2, 2],
          [2, 1],
        ])
      )
      expect(neighbours).toHaveLength(6)
    })

    it('does not treat a hex as adjacent to itself or to far hexes', () => {
      const utils = useUtils()

      expect(utils.isAdjacentHex(at(2, 2), at(2, 2))).toBe(false)
      expect(utils.isAdjacentHex(at(2, 2), at(4, 2))).toBe(false)
      expect(utils.isAdjacentHex(at(0, 0), at(5, 5))).toBe(false)
    })
  })

  describe('getRandomInArray', () => {
    it('returns the item at the random index', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5)

      expect(useUtils().getRandomInArray(['a', 'b', 'c', 'd'])).toBe('c')
    })

    it('returns undefined for an empty array', () => {
      expect(useUtils().getRandomInArray([])).toBeUndefined()
    })
  })

  describe('getRandomColor', () => {
    it('keeps a given hex color', () => {
      expect(useUtils().getRandomColor('#3a4411')).toBe('#3a4411')
    })

    it('generates a # prefixed hex color', () => {
      expect(useUtils().getRandomColor()).toMatch(/^#[0-9a-f]{6}$/)
    })

    it('pads small random colors to 6 digits', () => {
      // 0x0aaf34 would come out as 'aaf34' without padding
      vi.spyOn(Math, 'random').mockReturnValue(0x0aaf34 / 16777215)

      expect(useUtils().getRandomColor()).toBe('#0aaf34')
    })
  })

  describe('getRandomPercentage', () => {
    it('returns a value between 1 and 100', () => {
      const random = vi.spyOn(Math, 'random')

      random.mockReturnValue(0)
      expect(useUtils().getRandomPercentage()).toBe(1)

      random.mockReturnValue(0.9999)
      expect(useUtils().getRandomPercentage()).toBe(100)
    })
  })

  describe('getRandomTerrainID', () => {
    it('skips owned and non-colonizable terrain', () => {
      const APP = useApplicationStore()
      APP.terrain = [
        makeTerrain({ id: 0, owner: 'Player 1' }),
        makeTerrain({ id: 1, isColonizable: false }),
        makeTerrain({ id: 2 }),
      ]

      const ids = new Set(
        Array.from({ length: 30 }, () => useUtils().getRandomTerrainID())
      )

      expect([...ids]).toEqual([2])
    })
  })
})

describe('spawn positions', () => {
  describe('getHexDistance', () => {
    const grid = makeGrid(6, 6)

    it('is 1 exactly for adjacent hexes', () => {
      const utils = useUtils()

      grid.forEach((a) =>
        grid.forEach((b) => {
          expect(utils.getHexDistance(a, b) === 1).toBe(
            utils.isAdjacentHex(a, b)
          )
        })
      )
    })

    it('is 0 for the same hex and grows across the map', () => {
      const utils = useUtils()

      expect(utils.getHexDistance({ x: 2, y: 2 }, { x: 2, y: 2 })).toBe(0)
      expect(utils.getHexDistance({ x: 0, y: 0 }, { x: 0, y: 5 })).toBe(5)
      expect(utils.getHexDistance({ x: 0, y: 0 }, { x: 5, y: 0 })).toBe(5)
      expect(utils.getHexDistance({ x: 0, y: 0 }, { x: 5, y: 5 })).toBe(7)
    })
  })

  describe('getSpawnTerrainID', () => {
    const isEdge = ({ x, y }: { x: number; y: number }) =>
      x === 0 || y === 0 || x === 5 || y === 5

    it('starts the first player anywhere: the centre too', () => {
      const grid = makeGrid(6, 6)
      useApplicationStore().terrain = grid

      const spots = Array.from(
        { length: 300 },
        () => grid[useUtils().getSpawnTerrainID()]
      )

      expect(spots.some(isEdge)).toBe(true)
      expect(spots.some((t) => !isEdge(t))).toBe(true)
    })

    it('starts the next player far from the others, not only at the farthest hex', () => {
      const grid = makeGrid(6, 6)
      grid[0].owner = 'Player 1'
      useApplicationStore().terrain = grid

      const utils = useUtils()
      const spots = new Set<number>()

      // the farthest hexes from (0,0) are 7 steps away: anything from
      // ceil(7 x SPAWN_SPREAD) = 5 steps on may be picked
      for (let i = 0; i < 200; i++) {
        const id = utils.getSpawnTerrainID()

        expect(utils.getHexDistance(grid[0], grid[id])).toBeGreaterThanOrEqual(
          Math.ceil(7 * SPAWN_SPREAD)
        )
        spots.add(id)
      }

      expect(spots.size).toBeGreaterThan(2)
    })

    it('skips owned and non-colonizable terrain', () => {
      const grid = makeGrid(6, 6)
      grid[0].owner = 'Player 1'
      grid[35].isColonizable = false
      grid[34].owner = 'Player 2'
      useApplicationStore().terrain = grid

      for (let i = 0; i < 100; i++)
        expect([0, 34, 35]).not.toContain(useUtils().getSpawnTerrainID())
    })

    it('never starts a player on water, even if water were colonizable', () => {
      const grid = makeGrid(6, 6)
      // half the map is sea that wrongly counts as colonizable land
      grid.forEach((t) => {
        if (t.x < 3) {
          t.type = 'water'
          t.isColonizable = true
        }
      })
      useApplicationStore().terrain = grid

      for (let i = 0; i < 300; i++)
        expect(grid[useUtils().getSpawnTerrainID()].type).not.toBe('water')
    })

    it('starts a nation of the sea on water, and only that nation', () => {
      const grid = makeGrid(6, 6)
      grid.forEach((t) => {
        t.type = t.x < 3 ? 'water' : 'plain'
        t.isColonizable = t.type === 'plain'
      })
      useApplicationStore().terrain = grid

      for (let i = 0; i < 100; i++) {
        expect(grid[useUtils().getSpawnTerrainID('water')].type).toBe('water')
        expect(grid[useUtils().getSpawnTerrainID()].type).toBe('plain')
      }
    })

    it('can start a player in the centre of a medium map', () => {
      let centre = 0

      for (let game = 0; game < 100; game++) {
        const APP = useTestScene(makeGrid(12, 8))

        APP.setNewPlayer(makePlayer({ name: 'Player 1' }))
        APP.setNewPlayer(makePlayer({ name: 'Player 2', isIA: 'default' }))
        APP.setNewPlayer(makePlayer({ name: 'Player 3', isIA: 'default' }))

        centre += usePlayer()
          .getAllCityTerritories()
          .filter((t) => t.x >= 3 && t.x <= 8 && t.y >= 2 && t.y <= 5).length
      }

      expect(centre).toBeGreaterThan(0)
    })

    it('fails clearly when the map is full', () => {
      const grid = makeGrid(2, 2)
      grid.forEach((t) => (t.owner = 'Player 1'))
      useApplicationStore().terrain = grid

      expect(() => useUtils().getSpawnTerrainID()).toThrow(
        'No free terrain to spawn a player'
      )
    })

    it('keeps every starting city away from the others', () => {
      for (let game = 0; game < 200; game++) {
        const APP = useTestScene(makeGrid(6, 6))

        // the default game: the human, 1 barbarian and 2 IAs
        APP.setNewPlayer(makePlayer({ name: 'Player 1' }))
        APP.setNewPlayer(
          makePlayer({
            name: 'Bárbaros 1',
            isIA: 'barbarian',
            isBarbarian: true,
          })
        )
        APP.setNewPlayer(makePlayer({ name: 'Player 2', isIA: 'default' }))
        APP.setNewPlayer(makePlayer({ name: 'Player 3', isIA: 'default' }))

        const cities = usePlayer().getAllCityTerritories()
        expect(cities).toHaveLength(4)

        const utils = useUtils()
        cities.forEach((a) =>
          cities
            .filter((b) => b.id !== a.id)
            .forEach((b) => {
              expect(utils.getHexDistance(a, b)).toBeGreaterThanOrEqual(3)
            })
        )
      }
    })
  })
})
