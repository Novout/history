import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { usePlayer } from '../use/player'
import { useIA } from '../use/ia'
import { useDefines } from '../use/defines'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeResources,
  makeUnits,
  useTestScene,
  build,
  finishConstructions,
} from './helpers'

// 6x6 map. Player 1 has a city and a squad at (2,2); (3,2) is a lake.
let me: HistoryPlayer
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

const makeWater = (x: number, y: number) => {
  const water = useDefines().getTerrainDefine('water')

  Object.assign(at(x, y), {
    type: 'water',
    isAccessible: water.isAccessible,
    isColonizable: water.isColonizable,
    isAttachable: water.isAttachable,
    resources: makeResources(),
  })
}

beforeEach(() => {
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true)
  )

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
  me.resources.influence = 100

  makeWater(3, 2)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('water', () => {
  // makePlayer knows every technology: these rules hold before Navegação
  beforeEach(() => {
    me.technologies = me.technologies.filter((t) => t !== 'navigation')
  })

  it('can be annexed', () => {
    APP().annex(me, at(3, 2))

    expect(at(3, 2).owner).toBe(me.name)
  })

  it('cannot hold a city', () => {
    APP().annex(me, at(3, 2))
    me.resources.food = 500

    APP().createCity(me, at(3, 2).id)

    expect(at(3, 2).city).toBeUndefined()
  })

  it('cannot be crossed by squads, owned or not', () => {
    const player = usePlayer()

    expect(APP().marchSquad(me, at(2, 2), at(3, 2))).toBe(false)

    APP().annex(me, at(3, 2))
    expect(APP().marchSquad(me, at(2, 2), at(3, 2))).toBe(false)
    expect(player.getSquadMoves(me, at(2, 2)).map((t) => t.id)).not.toContain(
      at(3, 2).id
    )
  })

  it('cannot be attacked, even when an enemy owns it', async () => {
    at(3, 2).owner = ia.name
    me.players.enemies.push(ia.name)

    expect(
      usePlayer()
        .getSquadAttacks(me, at(2, 2))
        .map((t) => t.id)
    ).not.toContain(at(3, 2).id)

    await APP().attack(at(2, 2), at(3, 2))

    expect(at(3, 2).owner).toBe(ia.name)
    expect(at(2, 2).units?.owner).toBe(me.name)
    expect(useBattleStore().battles).toHaveLength(0)
  })
})

describe('water with Navegação', () => {
  it('lets squads march into water', () => {
    expect(usePlayer().canEnter(me, at(3, 2))).toBe(true)
    expect(APP().marchSquad(me, at(2, 2), at(3, 2))).toBe(true)
    expect(at(3, 2).units?.owner).toBe(me.name)
  })

  it('keeps squads without it out of water', () => {
    ia.technologies = []

    expect(usePlayer().canEnter(ia, at(3, 2))).toBe(false)
    expect(usePlayer().canEnter(ia, at(2, 2))).toBe(true)
  })

  it('lets squads fight a squad on water', async () => {
    at(3, 2).units = makeUnits(ia.name, { spearman: 1 })

    await APP().attack(at(2, 2), at(3, 2))

    expect(useBattleStore().battles).toHaveLength(1)
  })

  it('protects a squad on water from players without it', async () => {
    at(3, 2).units = makeUnits(me.name, { spearman: 5 })
    at(4, 2).units = makeUnits(ia.name, { spearman: 20 })
    ia.technologies = []

    expect(
      usePlayer()
        .getSquadAttacks(ia, at(4, 2))
        .map((t) => t.id)
    ).not.toContain(at(3, 2).id)

    await APP().attack(at(4, 2), at(3, 2))

    expect(useBattleStore().battles).toHaveLength(0)
  })

  describe('IA squads', () => {
    // a lake column splits the IA squad at (4,2) from its target at (2,2)
    const march = () => {
      makeWater(3, 1)
      makeWater(3, 3)
      at(4, 2).owner = ia.name
      at(4, 2).units = makeUnits(ia.name, { spearman: 30 })
      ia.players.enemies.push(me.name)
      at(2, 2).units = undefined

      useIA().moveSquads(ia, {
        ...useIA().getPersonality(ia),
        minSquadToMove: 1,
        attackRatio: 1000,
      })

      return APP().terrain.find((t) => t.units?.owner === ia.name)
    }

    it('sail toward a target across water', () => {
      expect(march()?.type).toBe('water')
    })

    it('stay on land without Navegação', () => {
      ia.technologies = []

      expect(march()?.type).not.toBe('water')
    })
  })
})

describe('fishery', () => {
  beforeEach(() => {
    APP().annex(me, at(3, 2))
    me.resources.food = 100
    me.resources.production = 100
  })

  it('costs the same as a farm', () => {
    expect(usePlayer().getStructureCost('fishery')).toEqual(
      usePlayer().getStructureCost('farm')
    )
  })

  it('is built on water', () => {
    build(me, 'fishery', at(3, 2))

    expect(at(3, 2).structure).toBe('fishery')
    expect(me.resources.food).toBe(100 - 10)
    expect(me.resources.production).toBe(100 - 20)
  })

  it('is not built on land', () => {
    at(2, 1).owner = me.name

    build(me, 'fishery', at(2, 1))

    expect(at(2, 1).structure).toBeUndefined()
    expect(me.resources.food).toBe(100)
  })

  it('adds food like a farm', () => {
    const before = usePlayer().getFood(me)

    build(me, 'fishery', at(3, 2))

    // water has no food of its own: the fishery gives its 2
    expect(usePlayer().getStructureValue(at(3, 2), 'fishery').food).toBe(2)
    expect(usePlayer().getFood(me)).toBe(before + 2)
  })

  it('is built by the IA on its water', () => {
    at(3, 2).owner = ia.name
    ia.resources.food = 500
    ia.resources.production = 500

    useIA().buildStructures(ia, useIA().getPersonality(ia))
    finishConstructions()

    expect(at(3, 2).structure).toBe('fishery')
  })
})

describe('water hexes', () => {
  it('give 1 food of their own on a new map', () => {
    const { resources } = useDefines().getTerrainDefine('water')

    expect(resources.length).toBeGreaterThan(0)
    resources.forEach((r) => {
      expect(r.food).toBe(1)
      expect(r.production).toBe(0)
    })
  })
})
