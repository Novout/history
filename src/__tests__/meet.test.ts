import { beforeEach, describe, expect, it } from 'vitest'
import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useMap } from '../use/map'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
} from './helpers'

// 8x8 map. Player 1 holds (1,1); IA 1 holds a city at (6,6) and the land
// around it, far out of sight.
let me: HistoryPlayer
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 8 + x]
const IA_LAND = [
  [6, 6],
  [5, 6],
  [6, 5],
  [7, 6],
  [6, 7],
  [4, 6],
]

beforeEach(() => {
  const grid = makeGrid(8, 8)
  Object.assign(grid[1 * 8 + 1], { owner: 'Player 1', city: makeCity() })
  IA_LAND.forEach(([x, y]) => (grid[y * 8 + x].owner = 'IA 1'))
  grid[6 * 8 + 6].city = makeCity()

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = [makePlayer({ name: 'IA 1', isIA: 'default' })]
  store.barbarians = []

  me = store.player!
  ia = store.IA[0]
})

const iaLandVisibility = () => {
  const visibility = useMap().getVisibility()

  return IA_LAND.map(([x, y]) => visibility[at(x, y).id])
}

describe('meeting a leader', () => {
  it('sees nothing of a leader it has not met', () => {
    expect(useMap().meetSighted()).toEqual([])
    expect(iaLandVisibility()).not.toContain('visible')
  })

  it('reveals all of its land once one of its hexes is in sight', () => {
    // a squad walks next to the edge of the IA's land, at (4,6)
    at(3, 6).units = makeUnits(me.name, { spearman: 2 })

    const met = useMap().meetSighted()

    expect(met.map((p) => p.name)).toEqual(['IA 1'])
    expect(iaLandVisibility().every((v) => v === 'visible')).toBe(true)
  })

  it('makes both of them known to each other, with a notice', () => {
    at(3, 6).units = makeUnits(me.name, { spearman: 2 })

    useMap().meetSighted()

    expect(me.players.known).toContain('IA 1')
    expect(ia.players.known).toContain('Player 1')
    expect(useToast().info).toHaveBeenCalledWith(
      expect.stringContaining('IA 1')
    )
  })

  it('meets a leader only once', () => {
    at(3, 6).units = makeUnits(me.name, { spearman: 2 })

    useMap().meetSighted()

    expect(useMap().meetSighted()).toEqual([])
  })

  it('also meets a leader whose land reaches its border', () => {
    at(2, 1).owner = 'IA 1'

    expect(useMap().meetSighted().map((p) => p.name)).toEqual(['IA 1'])
    expect(iaLandVisibility().every((v) => v === 'visible')).toBe(true)
  })
})
