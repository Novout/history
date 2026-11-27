import { afterEach, describe, expect, it, vi } from 'vitest'
import { useUtils } from '../use/utils'
import { useApplicationStore } from '../store/application'
import { makeGrid, makeTerrain } from './helpers'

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
        ]),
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
        ]),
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
      expect(useUtils().getRandomColor()).toMatch(/^#[0-9a-f]{1,6}$/)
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
        Array.from({ length: 30 }, () => useUtils().getRandomTerrainID()),
      )

      expect([...ids]).toEqual([2])
    })
  })
})
