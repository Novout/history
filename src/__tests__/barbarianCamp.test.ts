import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from 'vue-toastification'
import { useApplicationStore } from '../store/application'
import { useBattleStore } from '../store/battle'
import { BARBARIAN_REWARDS, useBarbarians } from '../use/barbarians'
import { HistoryPlayer } from '../types/player'
import {
  makeCity,
  makeGrid,
  makePlayer,
  makeUnits,
  useTestScene,
} from './helpers'

// 6x6 map. Player 1 has a squad at (2,2); Bárbaros 1 a camp at (3,2).
let me: HistoryPlayer
let tribe: HistoryPlayer
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]

/** Makes the random prize the one at `index` of BARBARIAN_REWARDS. */
const pick = (id: string) => {
  const index = BARBARIAN_REWARDS.findIndex((r) => r.id === id)

  vi.spyOn(Math, 'random').mockReturnValue(
    (index + 0.5) / BARBARIAN_REWARDS.length
  )
}

beforeEach(() => {
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true)
  )

  const grid = makeGrid(6, 6)
  grid[2 * 6 + 2].units = makeUnits('Player 1', { spearman: 30 })
  Object.assign(grid[2 * 6 + 3], {
    owner: 'Bárbaros 1',
    city: makeCity({ name: 'Acampamento' }),
    units: makeUnits('Bárbaros 1', { spearman: 1 }),
  })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = []
  store.barbarians = [
    makePlayer({ name: 'Bárbaros 1', isIA: 'barbarian', isBarbarian: true }),
  ]

  me = store.player!
  tribe = store.barbarians[0]
  me.gold = 0
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const takeCamp = async () => {
  await APP().attack(at(2, 2), at(3, 2))
  useBattleStore().runBattles()
}

describe('barbarian camps', () => {
  it('know a camp from any other city', () => {
    const barbarians = useBarbarians()

    expect(barbarians.isCamp(at(3, 2), tribe)).toBe(true)
    expect(barbarians.isCamp(at(2, 2), me)).toBe(false)
    expect(barbarians.isCamp(at(0, 0), tribe)).toBe(false)
  })

  it('pay a prize to whoever wins the battle on them', async () => {
    pick('gold')

    await takeCamp()

    expect(useBattleStore().battles[0].winner).toBe(me.name)
    expect(me.gold).toBe(60)
    expect(useToast().success).toHaveBeenCalledWith(
      'Acampamento bárbaro destruído! +60 de ouro'
    )
  })

  it('pay resources', async () => {
    pick('production')
    const production = me.resources.production

    await takeCamp()

    expect(me.resources.production).toBe(production + 50)
  })

  it('send units to the squad that took the camp', async () => {
    pick('spearmen')

    await takeCamp()

    // the squad moved into the camp, with 5 more spearmen
    expect(at(3, 2).units?.owner).toBe(me.name)
    // 30 (one wounded, still standing) + 5
    expect(at(3, 2).units!.spearman.count).toBe(35)
  })

  it('pay a camp taken with nobody in it, too', async () => {
    pick('food')
    at(3, 2).units = undefined
    const food = me.resources.food

    await APP().attack(at(2, 2), at(3, 2))

    expect(at(3, 2).owner).toBe(me.name)
    expect(me.resources.food).toBe(food + 50)
  })

  it('pay nothing for a battle lost or for an empire city', async () => {
    const barbarians = useBarbarians()

    expect(barbarians.rewardCampTaken(tribe, at(3, 2))).toBeUndefined()
    expect(barbarians.rewardCampTaken(null, at(3, 2))).toBeUndefined()

    // a win on a hex that is not a camp
    at(3, 2).owner = undefined
    at(3, 2).city = undefined
    at(3, 2).units = makeUnits('Bárbaros 1', { spearman: 1 })
    await takeCamp()
    expect(me.gold).toBe(0)
  })

  it('draw every prize from the list', () => {
    const barbarians = useBarbarians()
    const seen = new Set<string>()

    BARBARIAN_REWARDS.forEach((reward) => {
      pick(reward.id)
      seen.add(barbarians.rewardCampTaken(me, at(3, 2))!.id)
      vi.restoreAllMocks()
    })

    expect(seen.size).toBe(BARBARIAN_REWARDS.length)
  })
})

describe('a taken camp', () => {
  beforeEach(() => {
    // gold is the prize: nothing else changes the squad
    pick('gold')
  })

  it('becomes a city when the winner has room under its city limit', async () => {
    me.cityLimit = 2
    Object.assign(at(0, 0), { owner: me.name, city: makeCity() })

    await takeCamp()

    expect(at(3, 2).owner).toBe(me.name)
    expect(at(3, 2).city).toBeDefined()
    expect(at(3, 2).city!.name).not.toBe('Acampamento')
    expect(at(3, 2).city!.structure).toEqual({
      townHall: 1,
      wall: 0,
      militaryAcademy: 1,
    })
    expect(useToast().success).toHaveBeenCalledWith(
      expect.stringContaining('O acampamento virou a cidade')
    )
  })

  it('is razed when the winner is at its city limit, keeping the land', async () => {
    me.cityLimit = 1
    Object.assign(at(0, 0), { owner: me.name, city: makeCity() })

    await takeCamp()

    expect(at(3, 2).owner).toBe(me.name)
    expect(at(3, 2).city).toBeUndefined()
    expect(useToast().info).toHaveBeenCalledWith(
      'Sem limite de cidades disponível: o acampamento foi destruído.'
    )
  })

  it('follows the same rule when taken undefended', async () => {
    me.cityLimit = 1
    Object.assign(at(0, 0), { owner: me.name, city: makeCity() })
    at(3, 2).units = undefined

    await APP().attack(at(2, 2), at(3, 2))
    expect(at(3, 2).city).toBeUndefined()

    // with room, the empty camp becomes a city
    me.cityLimit = 3
    Object.assign(at(4, 2), {
      owner: 'Bárbaros 1',
      city: makeCity({ name: 'Acampamento' }),
    })
    at(3, 2).units!.wasMoved = false
    await APP().attack(at(3, 2), at(4, 2))
    expect(at(4, 2).owner).toBe(me.name)
    expect(at(4, 2).city).toBeDefined()
  })
})
