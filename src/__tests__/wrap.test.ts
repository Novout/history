import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useOptionsState } from '../store/options'
import { useUtils } from '../use/utils'
import { useMap } from '../use/map'
import { usePlayer } from '../use/player'
import {
  getWrapPeriod,
  getWrappedCameraX,
  getWrappedX,
} from '../use/wrap'
import { HistoryTerrain } from '../types/map'
import { makeGrid, makePlayer, makeUnits, useTestScene } from './helpers'

const WIDTH = 12
const HEIGHT = 8
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * WIDTH + x]

beforeEach(() => {
  useTestScene(makeGrid(WIDTH, HEIGHT))
  APP().wrapWidth = WIDTH
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('the wrap option', () => {
  it('is on for a new game', () => {
    expect(useOptionsState().map.wrap).toBe(true)
  })

  it('is off until a map is made with it (older saves have none)', () => {
    APP().$reset()

    expect(APP().wrapWidth).toBe(0)
  })
})

describe('neighbours across the edge', () => {
  it('joins the first and the last columns', () => {
    const utils = useUtils()

    // column 0 is even (half a hex lower), column 11 odd
    expect(utils.isAdjacentHex(at(0, 3), at(11, 3))).toBe(true)
    expect(utils.isAdjacentHex(at(0, 3), at(11, 4))).toBe(true)
    expect(utils.isAdjacentHex(at(0, 3), at(11, 2))).toBe(false)

    expect(utils.isAdjacentHex(at(11, 3), at(0, 3))).toBe(true)
    expect(utils.isAdjacentHex(at(11, 3), at(0, 2))).toBe(true)
    expect(utils.isAdjacentHex(at(11, 3), at(0, 4))).toBe(false)
  })

  it('gives every hex six neighbours, edges included (but top and bottom)', () => {
    const utils = useUtils()

    APP()
      .terrain.filter((t) => t.y > 0 && t.y < HEIGHT - 1)
      .forEach((t) => {
        const count = APP().terrain.filter((o) =>
          utils.isAdjacentHex(t, o)
        ).length

        expect(count).toBe(6)
      })
  })

  it('keeps adjacency symmetric', () => {
    const utils = useUtils()

    APP().terrain.forEach((a) =>
      APP().terrain.forEach((b) =>
        expect(utils.isAdjacentHex(a, b)).toBe(utils.isAdjacentHex(b, a))
      )
    )
  })

  it('does not join the edges on a map that does not wrap', () => {
    APP().wrapWidth = 0

    expect(useUtils().isAdjacentHex(at(0, 3), at(11, 3))).toBe(false)
  })

  it('lists the same neighbours in map.getNeighbourCoords', () => {
    const map = useMap()
    const utils = useUtils()

    APP().terrain.forEach((a) => {
      const coords = map
        .getNeighbourCoords(a.x, a.y)
        .map(([x, y]) => `${x},${y}`)

      APP().terrain.forEach((b) =>
        expect(coords.includes(`${b.x},${b.y}`)).toBe(utils.isAdjacentHex(a, b))
      )
    })
  })
})

describe('distances across the edge', () => {
  it('counts the short way round', () => {
    const utils = useUtils()

    expect(utils.getHexDistance(at(0, 3), at(11, 3))).toBe(1)
    expect(utils.getHexDistance(at(1, 3), at(10, 3))).toBe(3)
    expect(utils.getHexDistance(at(0, 0), at(6, 0))).toBe(6)
  })

  it('is 1 exactly between neighbours', () => {
    const utils = useUtils()

    APP().terrain.forEach((a) =>
      APP().terrain.forEach((b) =>
        expect(utils.getHexDistance(a, b) === 1).toBe(
          utils.isAdjacentHex(a, b)
        )
      )
    )
  })
})

describe('playing across the edge', () => {
  it('lets a squad march from the last column to the first', () => {
    const me = makePlayer({ name: 'Player 1' })
    APP().player = me
    at(11, 3).units = makeUnits('Player 1', { spearman: 3 })

    expect(usePlayer().canMarch(me, at(11, 3), at(0, 3))).toBe(true)
    expect(APP().marchSquad(me, at(11, 3), at(0, 3))).toBe(true)
    expect(at(0, 3).units?.owner).toBe('Player 1')
  })

  it('sees the land across the edge', () => {
    const me = makePlayer({ name: 'Player 1' })
    APP().player = me
    APP().IA = []
    APP().barbarians = []
    at(0, 3).owner = 'Player 1'

    const visibility = useMap().getVisibility()

    expect(visibility[at(11, 3).id]).toBe('visible')
    expect(visibility[at(10, 3).id]).toBe('fog')
  })
})

describe('generating a wrapping map', () => {
  /** Connected groups of land hexes. */
  const groups = (sea: Set<string>) => {
    const utils = useUtils()
    const land = APP().terrain.filter((t) => !sea.has(`${t.x},${t.y}`))
    const seen = new Set<number>()
    const result: HistoryTerrain[][] = []

    land.forEach((start) => {
      if (seen.has(start.id)) return

      const group = [start]
      seen.add(start.id)

      for (let i = 0; i < group.length; i++)
        land
          .filter((n) => !seen.has(n.id) && utils.isAdjacentHex(group[i], n))
          .forEach((n) => {
            seen.add(n.id)
            group.push(n)
          })

      result.push(group)
    })

    return result
  }

  it('keeps the continents apart across the edge too', () => {
    for (let run = 0; run < 20; run++) {
      const sea = useMap().getContinentsSea(WIDTH, HEIGHT)

      // the first column is sea, so the edges never meet on land
      for (let y = 0; y < HEIGHT; y++) expect(sea.has(`0,${y}`)).toBe(true)
      expect(groups(sea).length).toBeGreaterThanOrEqual(2)
    }
  })

  it('never lets islands touch across the edge', () => {
    const utils = useUtils()

    for (let run = 0; run < 20; run++) {
      const sea = useMap().getArchipelagoSea(WIDTH, HEIGHT)
      const islands = groups(sea)

      islands.forEach((a, i) =>
        islands.forEach((b, j) => {
          if (i === j) return

          a.forEach((h) =>
            b.forEach((o) => expect(utils.isAdjacentHex(h, o)).toBe(false))
          )
        })
      )
    }
  })
})

describe('drawing a wrapping map', () => {
  const period = getWrapPeriod(WIDTH, 100)

  it('turns once every width columns', () => {
    const map = useMap()

    expect(period).toBe(
      map.getTileOrigin(WIDTH, 0, 100).x - map.getTileOrigin(0, 0, 100).x
    )
  })

  it('moves each hex to its copy closest to the camera', () => {
    expect(getWrappedX(200, 300, period)).toBe(200)
    // the last column shows left of the first one when the camera is there
    expect(getWrappedX(200 + 11 * 150, 0, period)).toBe(200 - 150)
    expect(getWrappedX(200, 1800, period)).toBe(200 + period)
  })

  it('keeps every hex within half a turn of the camera', () => {
    for (let camera = -5000; camera <= 5000; camera += 137)
      for (let column = 0; column < WIDTH; column++) {
        const x = getWrappedX(200 + column * 150, camera, period)

        expect(Math.abs(x - camera)).toBeLessThanOrEqual(period / 2)
      }
  })

  it('brings the camera back within a turn of the middle', () => {
    const middle = 1000

    expect(getWrappedCameraX(1200, middle, period)).toBe(1200)
    expect(getWrappedCameraX(1200 + period, middle, period)).toBe(1200)
    expect(getWrappedCameraX(1200 - 3 * period, middle, period)).toBe(1200)
  })
})
