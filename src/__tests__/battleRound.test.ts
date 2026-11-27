import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { useCycleState } from '../store/cycle'
import { useBattle } from '../use/battle'
import { HistoryPlayer } from '../types/player'
import {
  makeGrid,
  makePlayer,
  makeTerrain,
  makeUnits,
  useTestScene,
} from './helpers'

// Player 1 has 10 spearmen at (2,2); IA 1 has 3 spearmen next to it at (3,2).
let me: HistoryPlayer
let ia: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

/** What game.next() does around the battles. */
const passRound = () => {
  useBattleStore().runBattles()
  useCycleState().round++
  useBattleStore().showPlayerRoundBattles()
}

beforeEach(() => {
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true)
  )

  const grid = makeGrid(6, 6)
  grid[2 * 6 + 2].units = makeUnits('Player 1', { spearman: 10 })
  grid[2 * 6 + 3].units = makeUnits('IA 1', { spearman: 3 })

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

describe('battle losses', () => {
  it('counts wounded units as standing', () => {
    expect(
      useBattle().getAliveByType([
        ['spearman', 'front_line', 2.2],
        ['archer', 'back_line', 3],
        ['spearman', 'front_line', 1],
      ])
    ).toEqual({ spearman: 4, archer: 3 })
  })

  it('lists only the unit types that lost units', () => {
    expect(
      useBattle().getLosses(
        { spearman: 10, archer: 3, barrier: 3 },
        { spearman: 7, archer: 3 }
      )
    ).toEqual({ spearman: 3, barrier: 3 })
  })

  it('updates the squad on the map to the units left', () => {
    const terrain = makeTerrain({
      units: makeUnits('Player 1', { spearman: 10, archer: 2 }),
    })

    useBattle().syncSquad(terrain, [['spearman', 'front_line', 6.5]])

    expect(terrain.units?.spearman.count).toBe(7)
    expect(terrain.units?.archer.count).toBe(0)
  })
})

describe('battle rounds', () => {
  it('records who fought', async () => {
    await APP().attack(at(2, 2), at(3, 2))

    const [battle] = useBattleStore().battles
    expect(battle.attackerOwner).toBe(me.name)
    expect(battle.defenderOwner).toBe(ia.name)
    expect(battle.lastReport).toBeUndefined()
  })

  it('reports the units killed in the round and removes them from the map', async () => {
    useCycleState().round = 4
    await APP().attack(at(2, 2), at(3, 2))

    useBattleStore().runBattles()

    const [battle] = useBattleStore().battles
    // 10 spearmen deal 50 damage: 2.8 of 3 spearmen (18 HP) die
    // 3 spearmen deal 15 damage: one spearman is wounded, none dies
    expect(battle.lastReport).toEqual({
      gameRound: 4,
      battleRound: 1,
      attacker: {},
      defender: { spearman: 2 },
    })
    expect(at(3, 2).units?.spearman.count).toBe(1)
    expect(at(2, 2).units?.spearman.count).toBe(10)
    expect(battle.round?.value).toBe(2)
  })

  it('reports the last round and the winner when the battle ends', async () => {
    await APP().attack(at(2, 2), at(3, 2))

    useBattleStore().runBattles()
    useBattleStore().runBattles()

    const [battle] = useBattleStore().battles
    expect(battle.isActive).toBe(false)
    expect(battle.winner).toBe(me.name)
    expect(battle.lastReport?.battleRound).toBe(2)
    expect(battle.lastReport?.defender).toEqual({ spearman: 1 })
    // the winner takes the hex
    expect(at(3, 2).units?.owner).toBe(me.name)
    expect(at(2, 2).units).toBeUndefined()
  })

  it('reports wall pieces destroyed', async () => {
    const city = at(3, 2)
    city.owner = ia.name
    city.city = {
      name: 'IA city',
      resources: city.resources,
      structure: { townHall: 1, wall: 0, militaryAcademy: 1 },
    }
    await APP().attack(at(2, 2), city)

    useBattleStore().runBattles()

    // the barrier (3 pieces, 20 HP) takes the hits first: 25 damage = 1 piece
    expect(useBattleStore().battles[0].lastReport?.defender).toEqual({
      barrier: 1,
    })
  })
})

describe('battle window after a round', () => {
  it('opens on the human battle when the round passes', async () => {
    await APP().attack(at(2, 2), at(3, 2))
    APP().absolute.battleWindow = false
    APP().absolute.terrainInfo = true

    passRound()

    expect(APP().absolute.battleWindow).toBe(true)
    expect(APP().absolute.terrainInfo).toBe(false)
    expect(APP().actives.battleClicked).toBe(0)
  })

  it('opens when an IA attacks the human', async () => {
    ia.players.enemies.push(me.name)
    await APP().attack(at(3, 2), at(2, 2))
    expect(APP().absolute.battleWindow).toBe(false)

    passRound()

    expect(APP().absolute.battleWindow).toBe(true)
  })

  it('still shows a battle that ended in the round that just passed', async () => {
    await APP().attack(at(2, 2), at(3, 2))
    passRound()
    passRound()

    expect(useBattleStore().battles[0].winner).toBe(me.name)
    expect(useBattleStore().getPlayerRoundBattles).toHaveLength(1)
    expect(useBattleStore().getPlayerBattles).toHaveLength(0)

    // one round later it is old news
    APP().absolute.battleWindow = false
    passRound()

    expect(useBattleStore().getPlayerRoundBattles).toHaveLength(0)
    expect(APP().absolute.battleWindow).toBe(false)
  })

  it('does not open for battles between IAs', async () => {
    const other = makePlayer({ name: 'IA 2', isIA: 'default' })
    APP().IA.push(other)
    at(2, 2).units = makeUnits('IA 2', { spearman: 10 })
    at(3, 2).units = makeUnits('IA 1', { spearman: 3 })
    await APP().attack(at(2, 2), at(3, 2))

    passRound()

    expect(useBattleStore().battles).toHaveLength(1)
    expect(APP().absolute.battleWindow).toBe(false)
  })

  it('lists every human battle of the round', async () => {
    at(0, 0).units = makeUnits('Player 1', { spearman: 10 })
    at(1, 0).units = makeUnits('IA 1', { spearman: 30 })
    await APP().attack(at(2, 2), at(3, 2))
    await APP().attack(at(0, 0), at(1, 0))

    passRound()

    expect(useBattleStore().getPlayerRoundBattles).toHaveLength(2)
  })
})
