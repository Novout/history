import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { usePlayer } from '../use/player'
import { useSquads } from '../use/squads'
import { HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { HistoryContainer } from '../types/sprite'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
} from './helpers'

// 6x6 map: the human has a city with a ready squad at (2,2)
let me: HistoryPlayer
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]
const ids = (terrain: HistoryTerrain[]) =>
  terrain.map((t) => t.id).sort((a, b) => a - b)

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], {
    owner: 'Player 1',
    city: makeCity(),
    units: makeUnits('Player 1', { spearman: 5 }),
  })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = [makePlayer({ name: 'IA 1', isIA: 'default' })]
  store.barbarians = []

  me = store.player!
  ia = store.IA[0]
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('marching rules', () => {
  it('marches to any of the 6 free adjacent hexes', () => {
    expect(ids(usePlayer().getSquadMoves(me, at(2, 2)))).toEqual(
      ids([at(2, 1), at(3, 2), at(3, 3), at(2, 3), at(1, 3), at(1, 2)])
    )
  })

  it('does not march to water, occupied or foreign hexes', () => {
    at(2, 1).isAccessible = false
    at(3, 2).units = makeUnits(ia.name, { spearman: 1 })
    at(3, 3).owner = ia.name
    at(2, 3).owner = me.name

    expect(ids(usePlayer().getSquadMoves(me, at(2, 2)))).toEqual(
      ids([at(2, 3), at(1, 3), at(1, 2)])
    )
  })

  it('marches only once per round', () => {
    const from = at(2, 2)
    const to = at(2, 1)

    expect(APP().marchSquad(me, from, to)).toBe(true)
    expect(to.units?.wasMoved).toBe(true)

    // the squad is now on (2,1) and cannot move again this round
    expect(APP().marchSquad(me, to, at(2, 0))).toBe(false)
    expect(to.units?.owner).toBe(me.name)
    expect(usePlayer().getSquadMoves(me, to)).toEqual([])

    // next round
    to.units!.wasMoved = false
    expect(APP().marchSquad(me, to, at(2, 0))).toBe(true)
  })

  it('does not march to a hex that is not adjacent', () => {
    expect(APP().marchSquad(me, at(2, 2), at(5, 5))).toBe(false)
    expect(at(2, 2).units?.owner).toBe(me.name)
    expect(at(5, 5).units).toBeUndefined()
  })

  it('does not march a squad that is fighting or empty', () => {
    at(2, 2).units!.inCombat = true
    expect(APP().marchSquad(me, at(2, 2), at(2, 1))).toBe(false)

    at(2, 2).units = makeUnits(me.name)
    expect(APP().marchSquad(me, at(2, 2), at(2, 1))).toBe(false)
  })

  it('does not march another player squad', () => {
    expect(APP().marchSquad(ia, at(2, 2), at(2, 1))).toBe(false)
  })

  it('does not march barbarians', () => {
    const barbarian = makePlayer({ name: 'Bárbaros 1', isBarbarian: true })
    at(0, 0).units = makeUnits(barbarian.name, { spearman: 3 })

    expect(usePlayer().canMarch(barbarian, at(0, 0), at(1, 0))).toBe(false)
  })

  it('lets a squad raised this round march only on the next one', () => {
    const city = at(4, 4)
    city.owner = me.name
    city.city = makeCity()

    APP().createSquad(me, city, 'Beta')
    city.units!.spearman.count = 3

    expect(usePlayer().getSquadMoves(me, city)).toEqual([])

    city.units!.wasMoved = false
    expect(usePlayer().getSquadMoves(me, city).length).toBeGreaterThan(0)
  })

  it('lists enemy squads and foreign land next to the squad as attacks', () => {
    at(3, 2).units = makeUnits(ia.name, { spearman: 1 })
    at(2, 1).owner = ia.name
    at(5, 5).owner = ia.name

    expect(ids(usePlayer().getSquadAttacks(me, at(2, 2)))).toEqual(
      ids([at(2, 1), at(3, 2)])
    )
  })

  it('does not list allies as attacks', () => {
    at(3, 2).units = makeUnits(ia.name, { spearman: 1 })
    me.players.allies.push(ia.name)

    expect(usePlayer().getSquadAttacks(me, at(2, 2))).toEqual([])
  })
})

describe('useSquads', () => {
  const highlights = () =>
    APP()
      .terrainContainer!.children.map((hex, id) => ({
        id,
        count: (hex as HistoryContainer).children.filter(
          (c) => c.type === 'highlight'
        ).length,
      }))
      .filter((h) => h.count > 0)
      .map((h) => h.id)

  it('selects a ready squad and highlights its moves and attacks', () => {
    at(3, 2).units = makeUnits(ia.name, { spearman: 1 })

    expect(useSquads().select(at(2, 2))).toBe(true)

    expect(APP().actives.squad).toBe(at(2, 2).id)
    // the squad, 5 free hexes and 1 enemy squad
    expect(highlights()).toHaveLength(7)
    expect(highlights()).toContain(at(3, 2).id)
  })

  it('does not select squads that cannot act', () => {
    at(2, 2).units!.wasMoved = true

    expect(useSquads().select(at(2, 2))).toBe(false)
    expect(APP().actives.squad).toBe(-1)
    expect(highlights()).toEqual([])
  })

  it('marches with a click on the squad and then on a highlighted hex', () => {
    const squads = useSquads()

    expect(squads.onTerrainClick(at(2, 2).id)).toBe(false)
    expect(squads.onTerrainClick(at(2, 1).id)).toBe(true)

    expect(at(2, 1).units?.owner).toBe(me.name)
    expect(at(2, 2).units).toBeUndefined()
    expect(APP().actives.squad).toBe(-1)
    expect(highlights()).toEqual([])
  })

  it('attacks with a click on a highlighted enemy', () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true)
    )
    at(3, 2).units = makeUnits(ia.name, { spearman: 1 })
    const squads = useSquads()

    squads.onTerrainClick(at(2, 2).id)
    expect(squads.onTerrainClick(at(3, 2).id)).toBe(true)

    expect(useBattleStore().battles).toHaveLength(1)
    expect(me.players.enemies).toEqual([ia.name])
  })

  it('drops the selection on a click on a hex it cannot reach', () => {
    const squads = useSquads()

    squads.onTerrainClick(at(2, 2).id)
    expect(squads.onTerrainClick(at(5, 5).id)).toBe(false)

    expect(APP().actives.squad).toBe(-1)
    expect(at(2, 2).units?.owner).toBe(me.name)
  })

  it('keeps the selection on a second click on the squad (opens the panel)', () => {
    const squads = useSquads()

    squads.onTerrainClick(at(2, 2).id)
    expect(squads.onTerrainClick(at(2, 2).id)).toBe(false)

    expect(APP().actives.squad).toBe(at(2, 2).id)
  })

  it('switches to another ready squad', () => {
    at(4, 4).units = makeUnits(me.name, { spearman: 2 })
    const squads = useSquads()

    squads.onTerrainClick(at(2, 2).id)
    squads.onTerrainClick(at(4, 4).id)

    expect(APP().actives.squad).toBe(at(4, 4).id)
  })
})
