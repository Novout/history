import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { useCycleState } from '../store/cycle'
import { useBattle } from '../use/battle'
import { useIA } from '../use/ia'
import { usePlayer } from '../use/player'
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
      structure: { townHall: 1, wall: 1, militaryAcademy: 1 },
    }
    at(2, 2).units!.catapult.count = 2
    await APP().attack(at(2, 2), city)

    useBattleStore().runBattles()

    // the wall (3 pieces, 50 HP) takes the hits first: 2 catapults x 35 and
    // 10 spearmen x 1 = 80 damage, a piece and a half
    expect(useBattleStore().battles[0].lastReport?.defender).toEqual({
      wall: 1,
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

describe('city walls in combat', () => {
  /** Turns (3,2) into an IA city with the given wall level. */
  const makeCity = (wall: number, withSquad = true) => {
    const city = at(3, 2)
    city.owner = ia.name
    city.city = {
      name: 'IA city',
      resources: city.resources,
      structure: { townHall: 1, wall, militaryAcademy: 1 },
    }
    if (!withSquad) city.units = undefined

    return city
  }

  it('gives every wall level its own HP and attack', () => {
    const { getWallHP, getWallAttack } = useBattle()

    // level 0 is the barrier
    expect([0, 1, 2, 3, 4, 5].map(getWallHP)).toEqual([
      20, 50, 80, 120, 150, 200,
    ])
    expect([0, 1, 2, 3, 4, 5].map(getWallAttack)).toEqual([
      2, 10, 16, 20, 24, 28,
    ])
  })

  it('leaves empty lines out of the battle line-up', () => {
    // only spearmen: the empty dragon, catapult and archer lines are left out
    expect(useBattle().getUnitsCounter(at(2, 2), 'attacker')).toEqual([
      ['spearman', 'front_line', 10],
    ])
  })

  it('keeps the units behind the wall until it falls', async () => {
    await APP().attack(at(2, 2), makeCity(1))

    useBattleStore().runBattles()

    expect(at(3, 2).units?.spearman.count).toBe(3)
  })

  it('makes the wall shoot back, harder at higher levels', async () => {
    await APP().attack(at(2, 2), makeCity(3))

    useBattleStore().runBattles()

    // 3 pieces x 20 attack = 60 damage (the 3 spearmen behind the wall do
    // not shoot): 3.3 spearmen die
    expect(useBattleStore().battles[0].lastReport?.attacker).toEqual({
      spearman: 3,
    })
  })

  it('lets only ranged units shoot from behind the wall', () => {
    const battle = useBattle()

    // 3 level 1 pieces (10 each) + 4 archers x 3 + 1 catapult x 8 + 1 dragon
    // x 35 (it flies over the wall); the 10 spearmen wait
    expect(
      battle.damageInUnitsWithWall(
        [
          ['wall', 'wall', 3],
          ['spearman', 'front_line', 10],
          ['archer', 'back_line', 4],
          ['catapult', 'destruction_line', 1],
          ['dragon', 'extra', 1],
        ],
        1
      )
    ).toBe(30 + 12 + 8 + 35)
    expect(battle.isRanged('archer')).toBe(true)
    expect(battle.isRanged('catapult')).toBe(true)
    expect(battle.isRanged('spearman')).toBe(false)
    expect(battle.isRanged('dragon')).toBe(true)
  })

  it('lets every unit fight once the wall falls', async () => {
    // a level 1 wall (150 HP) against 6 catapults falls in the first round
    at(2, 2).units = makeUnits('Player 1', { spearman: 10, catapult: 6 })
    makeCity(1)
    at(3, 2).units = makeUnits('IA 1', { spearman: 10 })
    await APP().attack(at(2, 2), at(3, 2))

    useBattleStore().runBattles()
    // first round: only the wall shot (30)
    expect(useBattleStore().battles[0].lastReport?.attacker).toEqual({
      spearman: 1,
    })

    useBattleStore().runBattles()
    // second round: no wall left, the defenders' spearmen fight too
    const lost = useBattleStore().battles[0].lastReport?.attacker.spearman ?? 0
    expect(lost).toBeGreaterThanOrEqual(2)
  })

  it('lets small hits add up on a level 5 wall', async () => {
    await APP().attack(at(2, 2), makeCity(5))

    useBattleStore().runBattles()

    // 10 spearmen deal 1 damage each to a wall: 10 / 200 HP of one piece
    const [wall] = useBattleStore().battles[0].round!.defender
    expect(wall[2]).toBeCloseTo(2.95)
  })

  it('sends the damage the wall did not need on to the units behind it', async () => {
    // 6 catapults and 10 spearmen deal 210 + 10 to the wall pieces (3 x 50 HP):
    // the 70 left over reach the units at field attack, 7/22 of (6 x 8 + 10 x 5)
    at(2, 2).units = makeUnits('Player 1', { spearman: 10, catapult: 6 })
    await APP().attack(at(2, 2), makeCity(1))

    useBattleStore().runBattles()

    const [battle] = useBattleStore().battles
    expect(battle.round!.defender.some(([, line]) => line === 'wall')).toBe(
      false
    )
    const share = 1 - 150 / 220
    const left = 3 - ((6 * 8 + 10 * 5) * 0.85 * share) / 18
    expect(battle.round!.defender[0][2]).toBeCloseTo(left)
  })

  it('shields the units in a city: they take 15% less damage', async () => {
    await APP().attack(at(2, 2), makeCity(0))

    useBattleStore().runBattles()

    // 10 spearmen deal 50, 42.5 in the city: 2.36 of 3 spearmen
    const [battle] = useBattleStore().battles
    expect(battle.round!.defender[0][2]).toBeCloseTo(3 - 42.5 / 18)
  })

  it('defends a city with no squad behind its wall', async () => {
    await APP().attack(at(2, 2), makeCity(1, false))

    // not taken at once: the wall fights
    expect(at(3, 2).owner).toBe(ia.name)
    expect(at(2, 2).units?.inCombat).toBe(true)
    expect(useBattleStore().battles).toHaveLength(1)

    // 3 pieces of 50 HP shooting 10 each: 10 spearmen do not get through
    for (let i = 0; i < 20 && useBattleStore().battles[0].isActive; i++)
      useBattleStore().runBattles()

    const [battle] = useBattleStore().battles
    expect(battle.winner).toBe(ia.name)
    expect(at(3, 2).owner).toBe(ia.name)
    expect(at(2, 2).units).toBeUndefined()
  })

  it('leaves a city at wall level 0 with no squad undefended', async () => {
    await APP().attack(at(2, 2), makeCity(0, false))

    // no barrier, no battle: the attackers walk in at once
    expect(useBattleStore().battles).toHaveLength(0)
    expect(at(3, 2).owner).toBe(me.name)
    expect(at(3, 2).units?.owner).toBe(me.name)
  })

  it('keeps reinforcements out of a city under siege', async () => {
    const city = makeCity(1, false)
    at(4, 2).owner = ia.name
    at(4, 2).units = makeUnits(ia.name, { spearman: 5 })

    expect(usePlayer().canMarch(ia, at(4, 2), city)).toBe(true)

    await APP().attack(at(2, 2), city)

    expect(usePlayer().canMarch(ia, at(4, 2), city)).toBe(false)
  })
})

describe('battles always end', () => {
  /** Runs rounds until the battle ends; returns how many it took. */
  const fight = (limit = 50) => {
    const [battle] = useBattleStore().battles
    let rounds = 0

    while (battle.isActive && rounds < limit) {
      useBattleStore().runBattles()
      rounds++
    }

    return { battle, rounds }
  }

  it('lets a wounded unit fight with all its strength', () => {
    const battle = useBattle()

    expect(battle.getFighting(0.3)).toBe(1)
    expect(battle.getFighting(2.01)).toBe(3)
    expect(battle.getFighting(4)).toBe(4)
    expect(battle.getFighting(0)).toBe(0)
    // floating point leftovers are no unit at all
    expect(battle.getFighting(1e-9)).toBe(0)
    expect(battle.getMaxCountByStack(0.4, 'spearman')).toBe(1)
  })

  it('ends an even battle in a draw: 6 spearmen x 6 spearmen', async () => {
    at(2, 2).units = makeUnits(me.name, { spearman: 6 })
    at(3, 2).units = makeUnits(ia.name, { spearman: 6 })

    await APP().attack(at(2, 2), at(3, 2))
    const { battle, rounds } = fight()

    expect(battle.isActive).toBe(false)
    expect(rounds).toBeLessThan(15)
    expect(battle.draw).toBe(true)
    expect(battle.winner).toBeUndefined()
    // both armies are gone and nobody took the hex
    expect(at(2, 2).units).toBeUndefined()
    expect(at(3, 2).units).toBeUndefined()
    expect(at(3, 2).owner).not.toBe(me.name)
    // a draw is no longer listed as going on
    expect(useBattleStore().getPlayerBattles).toEqual([])
  })

  it('ends a close battle with a winner', async () => {
    at(2, 2).units = makeUnits(me.name, { spearman: 7 })
    at(3, 2).units = makeUnits(ia.name, { spearman: 6 })

    await APP().attack(at(2, 2), at(3, 2))
    const { battle, rounds } = fight()

    expect(battle.isActive).toBe(false)
    expect(rounds).toBeLessThan(15)
    expect(battle.winner).toBe(me.name)
    expect(at(3, 2).units?.owner).toBe(me.name)
    expect(at(3, 2).units?.spearman.count).toBeGreaterThanOrEqual(1)
  })

  it('never leaves both sides stuck on a sliver of a unit', async () => {
    for (const [a, d] of [
      [1, 1],
      [2, 2],
      [3, 3],
      [10, 10],
      [12, 11],
    ]) {
      useBattleStore().battles = []
      at(2, 2).units = makeUnits(me.name, { spearman: a })
      at(3, 2).units = makeUnits(ia.name, { spearman: d })

      await APP().attack(at(2, 2), at(3, 2))

      expect(fight().battle.isActive).toBe(false)
    }
  })
})

describe('retreating', () => {
  it('ends the battle with the defender holding the hex', async () => {
    await APP().attack(at(2, 2), at(3, 2))
    const [battle] = useBattleStore().battles

    expect(useBattleStore().retreat(battle)).toBe(true)

    expect(battle.isActive).toBe(false)
    expect(battle.retreated).toBe(true)
    expect(battle.winner).toBe(ia.name)
    expect(useBattleStore().getPlayerBattles).toEqual([])
  })

  it('keeps the remaining units on the hex they attacked from', async () => {
    await APP().attack(at(2, 2), at(3, 2))
    const [battle] = useBattleStore().battles
    useBattleStore().runBattles()
    const left = at(2, 2).units!.spearman.count

    useBattleStore().retreat(battle)

    expect(at(2, 2).units?.owner).toBe(me.name)
    expect(at(2, 2).units?.spearman.count).toBe(left)
    expect(at(2, 2).units?.inCombat).toBe(false)
    // spent for this round
    expect(at(2, 2).units?.wasMoved).toBe(true)
    // the defender is free again and keeps its hex
    expect(at(3, 2).units?.owner).toBe(ia.name)
    expect(at(3, 2).units?.inCombat).toBe(false)
  })

  it('stops the fighting: no more rounds are fought', async () => {
    await APP().attack(at(2, 2), at(3, 2))
    const [battle] = useBattleStore().battles
    useBattleStore().retreat(battle)
    const counts = [
      at(2, 2).units!.spearman.count,
      at(3, 2).units!.spearman.count,
    ]

    useBattleStore().runBattles()

    expect([
      at(2, 2).units!.spearman.count,
      at(3, 2).units!.spearman.count,
    ]).toEqual(counts)
  })

  it('cannot retreat from a battle already over', async () => {
    await APP().attack(at(2, 2), at(3, 2))
    const [battle] = useBattleStore().battles
    battle.isActive = false

    expect(useBattleStore().retreat(battle)).toBe(false)
    expect(battle.retreated).toBeUndefined()
  })

  it('lets the IA call off an attack it is losing', async () => {
    // the IA attacks with 3 spearmen a squad of 10
    await APP().attack(at(3, 2), at(2, 2))
    const [battle] = useBattleStore().battles

    useIA().retreatLostBattles(ia, useIA().getPersonality(ia))

    expect(battle.retreated).toBe(true)
    expect(battle.winner).toBe(me.name)
  })

  it('keeps the IA fighting an attack it is winning', async () => {
    at(3, 2).units!.spearman.count = 30
    await APP().attack(at(3, 2), at(2, 2))
    const [battle] = useBattleStore().battles

    useIA().retreatLostBattles(ia, useIA().getPersonality(ia))

    expect(battle.isActive).toBe(true)
  })
})

describe('one battle at a time', () => {
  beforeEach(() => {
    // a second squad of the human, also next to the IA's at (3,2)
    at(3, 1).units = makeUnits('Player 1', { spearman: 10 })
  })

  it('does not let a squad already fighting be attacked again', async () => {
    await APP().attack(at(2, 2), at(3, 2))

    await APP().attack(at(3, 1), at(3, 2))

    expect(useBattleStore().battles).toHaveLength(1)
    expect(at(3, 1).units?.inCombat).toBeFalsy()
  })

  it('leaves a squad in battle out of the attacks shown on the map', async () => {
    const before = usePlayer()
      .getSquadAttacks(me, at(3, 1))
      .map((t) => t.id)
    expect(before).toContain(at(3, 2).id)

    await APP().attack(at(2, 2), at(3, 2))

    expect(
      usePlayer()
        .getSquadAttacks(me, at(3, 1))
        .map((t) => t.id)
    ).not.toContain(at(3, 2).id)
  })

  it('counts the attacker too: it cannot be attacked while it attacks', async () => {
    at(1, 2).units = makeUnits('IA 1', { spearman: 3 })
    ia.players.enemies.push(me.name)

    await APP().attack(at(2, 2), at(3, 2))
    await APP().attack(at(1, 2), at(2, 2))

    expect(useBattleStore().battles).toHaveLength(1)
    expect(useBattleStore().isEngaged(at(2, 2))).toBe(true)
  })

  it('frees the squad once its battle is over', async () => {
    await APP().attack(at(2, 2), at(3, 2))
    useBattleStore().retreat(useBattleStore().battles[0])

    expect(useBattleStore().isEngaged(at(3, 2))).toBe(false)
  })
})

describe('damage reaches every line', () => {
  it('kills the whole line-up when the damage is enough', async () => {
    // 30 spearmen deal 150: 1 spearman (18) and 10 archers (70) all fall
    at(2, 2).units = makeUnits('Player 1', { spearman: 30 })
    at(3, 2).units = makeUnits('IA 1', { spearman: 1, archer: 10 })

    await APP().attack(at(2, 2), at(3, 2))
    passRound()

    const [battle] = useBattleStore().battles
    expect(battle.winner).toBe(me.name)
    expect(battle.lastReport?.defender).toEqual({ spearman: 1, archer: 10 })
  })

  it("shields the attacker's dragons behind its spearmen", async () => {
    at(2, 2).units = makeUnits('Player 1', { spearman: 10, dragon: 1 })
    at(3, 2).units = makeUnits('IA 1', { archer: 30 })

    await APP().attack(at(2, 2), at(3, 2))
    passRound()

    expect(at(2, 2).units?.dragon.count).toBe(1)
    expect(at(2, 2).units!.spearman.count).toBeLessThan(10)
  })
})

describe('a wall under siege', () => {
  const siege = async (wall: number) => {
    const city = at(3, 2)
    city.owner = ia.name
    city.city = {
      name: 'IA city',
      resources: city.resources,
      structure: { townHall: 1, wall, militaryAcademy: 1 },
    }
    ia.resources.food = 999
    ia.resources.production = 999

    await APP().attack(at(2, 2), city)

    return city
  }

  it('cannot be raised while the battle goes on', async () => {
    const city = await siege(2)
    useBattleStore().runBattles()

    expect(useBattleStore().isUnderSiege(city)).toBe(true)
    expect(APP().upgradeWall(ia, city)).toBe(false)
    expect(city.city!.structure.wall).toBe(2)
  })

  it('keeps the damage already taken', async () => {
    const city = await siege(2)
    useBattleStore().runBattles()
    const [wall] = useBattleStore().battles[0].round!.defender
    const hp = wall[2] * useBattle().getWallHP(2)

    APP().upgradeWall(ia, city)

    expect(wall[2] * useBattle().getWallHP(city.city!.structure.wall)).toBe(hp)
  })

  it('is left to the IA too, which builds walls when threatened', async () => {
    const city = await siege(1)
    const personality = { ...useIA().getPersonality(ia) }

    useIA().buildWalls(ia, personality, [city])

    expect(city.city!.structure.wall).toBe(1)
  })

  it('can be raised again once the battle is over', async () => {
    const city = await siege(2)
    useBattleStore().retreat(useBattleStore().battles[0])

    expect(useBattleStore().isUnderSiege(city)).toBe(false)
    expect(APP().upgradeWall(ia, city)).toBe(true)
    expect(city.city!.structure.wall).toBe(3)
  })
})
