import { beforeEach, describe, expect, it } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { useSummary } from '../use/summary'
import { HistoryBattle } from '../types/battle'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
} from './helpers'

// Player 1 (agrarian) holds 2 cities and a hex with 4 spearmen; IA 1 holds a
// city; IA 2 fell in round 5.
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

const battle = (values: Partial<HistoryBattle>): HistoryBattle => ({
  terrainId: 0,
  isActive: false,
  attacker: at(0, 0),
  defender: at(1, 0),
  ...values,
})

beforeEach(() => {
  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  Object.assign(grid[4 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  Object.assign(grid[2 * 6 + 3], {
    owner: 'Player 1',
    units: makeUnits('Player 1', { spearman: 4 }),
  })
  Object.assign(grid[5 * 6 + 5], { owner: 'IA 1', city: makeCity() })

  const store = useTestScene(grid)
  store.player = makePlayer({
    name: 'Player 1',
    nation: 'agrarian',
    technologies: ['agriculture', 'writing'],
  })
  store.IA = [
    makePlayer({ name: 'IA 1', isIA: 'default', technologies: [] }),
    makePlayer({
      name: 'IA 2',
      isIA: 'default',
      isAlive: false,
      defeatedRound: 5,
      technologies: [],
    }),
  ]
  store.barbarians = [makePlayer({ name: 'Bárbaros 1', isBarbarian: true })]
})

describe('match summary', () => {
  it('lists every empire, the winner first and the fallen last', () => {
    const empires = useSummary().getEmpires('Player 1')

    expect(empires.map((e) => e.name)).toEqual(['Player 1', 'IA 1', 'IA 2'])
    expect(empires[0]).toMatchObject({
      isHuman: true,
      isWinner: true,
      isAlive: true,
      nation: 'Agrária',
      cities: 2,
      territories: 3,
      units: 4,
      technologies: 2,
    })
    expect(empires[2]).toMatchObject({ isAlive: false, defeatedRound: 5 })
  })

  it('leaves the barbarians out', () => {
    expect(
      useSummary()
        .getEmpires()
        .map((e) => e.name)
    ).not.toContain('Bárbaros 1')
  })

  it('counts the finished battles of a player by result', () => {
    useBattleStore().battles = [
      battle({ attackerOwner: 'Player 1', winner: 'Player 1' }),
      battle({ defenderOwner: 'Player 1', winner: 'Player 1' }),
      battle({ attackerOwner: 'Player 1', winner: 'IA 1' }),
      battle({ attackerOwner: 'Player 1', draw: true }),
      // still going: not counted
      battle({ attackerOwner: 'Player 1', isActive: true }),
      // someone else's
      battle({ attackerOwner: 'IA 1', winner: 'IA 1' }),
    ]

    expect(useSummary().getBattleStats(APP().player)).toEqual({
      fought: 4,
      won: 2,
      lost: 1,
      draws: 1,
    })
  })
})
