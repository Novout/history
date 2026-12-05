import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { useCycleState } from '../store/cycle'
import { useNation } from '../use/nation'
import { usePlayer } from '../use/player'
import { useIA } from '../use/ia'
import { HistoryNationId } from '../types/nation'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
  build,
  finishConstructions,
} from './helpers'

let me: HistoryPlayer
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

const withNation = (id: HistoryNationId, values = {}) => {
  const p = makePlayer(values)
  useNation().applyNation(p, id)

  return p
}

beforeEach(() => {
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true)
  )

  const grid = makeGrid(6, 6)
  grid[2 * 6 + 2].owner = 'Player 1'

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

describe('nations', () => {
  it('each give three bonuses', () => {
    const nations = useNation().getNations()

    expect(nations.map((n) => n.id)).toEqual([
      'agrarian',
      'militarist',
      'mercantile',
      'expansionist',
      'industrial',
      'caravan',
      'forger',
      'scholar',
      'boreal',
      'maritime',
      'imperial',
    ])
    nations.forEach((n) => {
      expect(n.bonuses, n.id).toHaveLength(3)
      n.bonuses.forEach((b) => expect(b.label).not.toBe(''))
    })
  })

  it('have no bonus without a nation', () => {
    const nation = useNation()
    const player = makePlayer()

    expect(nation.getBonus(player, 'annexCost')).toBe(1)
    expect(nation.getBonus(player, 'attack')).toBe(1)
    expect(nation.getBonus(player, 'annexPerRound')).toBe(0)
    expect(nation.getBonus(null, 'structureCost')).toBe(1)
  })

  it('picks a random nation for the IA', () => {
    const ids = useNation()
      .getNations()
      .map((n) => n.id)

    expect(ids).toContain(useNation().getRandomNationId())
  })
})

describe('bonuses on the player', () => {
  it('agrarian: more food and one more city', () => {
    const p = withNation('agrarian')

    expect(p.nation).toBe('agrarian')
    expect(p.resources.multipliers.food).toBe(1.25)
    expect(p.cityLimit).toBe(4)
  })

  it('militarist: more military capacity', () => {
    expect(withNation('militarist').militaryCapability).toBe(6)
  })

  it('mercantile: more influence and two more trade routes', () => {
    const p = withNation('mercantile')

    expect(p.influenceBase).toBe(5)
    expect(p.resources.multipliers.production).toBe(1)
    expect(useNation().getBonus(p, 'tradeRoutes')).toBe(2)
  })

  it('expansionist: one more city and influence', () => {
    const p = withNation('expansionist')

    expect(p.cityLimit).toBe(4)
    expect(p.influenceBase).toBe(4)
  })

  it('industrial: more production and military capacity', () => {
    const p = withNation('industrial')

    expect(p.resources.multipliers.production).toBe(1.25)
    expect(p.militaryCapability).toBe(3)
  })

  it('changes resources per round through the multipliers', () => {
    // a city with 2 food: terrain 0 + city 1 + town hall 1
    at(2, 2).city = makeCity()
    const before = usePlayer().getFood(me)
    expect(before).toBe(2)

    useNation().applyNation(me, 'agrarian')

    expect(usePlayer().getFood(me)).toBe(before * 1.25)
  })
})

describe('bonuses on the rules', () => {
  it('mercantile annexes for 30% less influence', () => {
    expect(APP().getAnnexCost(me)).toBe(10)

    useNation().applyNation(me, 'mercantile')

    expect(APP().getAnnexCost(me)).toBe(7)
  })

  it('expansionist annexes two hexes per round, not three', () => {
    useNation().applyNation(me, 'expansionist')
    me.resources.influence = 500

    APP().annex(me, at(2, 1))
    APP().annex(me, at(3, 2))
    APP().annex(me, at(1, 2))

    expect(usePlayer().getTerritories(me)).toHaveLength(3)
    expect(at(1, 2).owner).toBeUndefined()

    useCycleState().round++
    APP().annex(me, at(1, 2))
    expect(at(1, 2).owner).toBe(me.name)
  })

  it('agrarian and industrial build for 30% less', () => {
    const player = usePlayer()

    expect(player.getStructureCost('farm', me)).toEqual({
      food: 10,
      production: 20,
    })

    useNation().applyNation(me, 'agrarian')

    expect(player.getStructureCost('farm', me)).toEqual({
      food: 7,
      production: 14,
    })

    me.resources.food = 100
    me.resources.production = 100
    at(2, 2).city = undefined
    build(me, 'farm', at(2, 2))

    expect(me.resources.food).toBe(93)
    expect(me.resources.production).toBe(86)
  })

  it('militarist squads deal more damage', async () => {
    useNation().applyNation(me, 'militarist')
    me.players.enemies.push(ia.name)
    at(1, 0).units = makeUnits(me.name, { spearman: 10 })
    at(2, 0).units = makeUnits(ia.name, { spearman: 3 })
    await APP().attack(at(1, 0), at(2, 0))

    useBattleStore().runBattles()

    // without the bonus 50 damage kills 2 of 3 spearmen (18 HP);
    // with +20% the 60 damage kills all 3
    expect(useBattleStore().battles[0].lastReport?.defender).toEqual({
      spearman: 3,
    })
    expect(useBattleStore().battles[0].winner).toBe(me.name)
  })

  it('militarist squads take less damage', async () => {
    useNation().applyNation(ia, 'militarist')
    me.players.enemies.push(ia.name)
    at(1, 0).units = makeUnits(me.name, { spearman: 4 })
    at(2, 0).units = makeUnits(ia.name, { spearman: 10 })
    await APP().attack(at(1, 0), at(2, 0))

    useBattleStore().runBattles()

    // 4 spearmen deal 20 damage; -15% leaves 17, less than one 18 HP spearman
    expect(useBattleStore().battles[0].lastReport?.defender).toEqual({})
  })

  it('lets an expansionist IA annex twice in its turn', () => {
    useNation().applyNation(ia, 'expansionist')
    at(5, 5).owner = ia.name
    at(5, 5).city = {
      name: 'IA city',
      resources: at(5, 5).resources,
      structure: { townHall: 1, wall: 0, militaryAcademy: 1 },
    }
    ia.resources.influence = 500

    useIA().runTurn(ia)

    expect(usePlayer().getTerritories(ia)).toHaveLength(3)
  })
})
