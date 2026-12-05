import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { useOptionsState } from '../store/options'
import { PROFILE_KEY, useProfileStore } from '../store/profile'
import { LEVELS_DEFINE, getLevel, getLevelXp, useProfile } from '../use/profile'
import { useEvents } from '../use/events'
import { useStart } from '../use/start'
import { useSave } from '../use/save'
import { makeCity, makeGrid, makePlayer, useTestScene } from './helpers'

// Map redraws need the Pixi scene; the events only need to trigger them.
vi.mock('../use/map', () => ({ useMap: () => ({ load: vi.fn() }) }))

// 6x6 map at round 11 (10 rounds played). Player 1 holds 2 cities; of the
// two IAs, IA 2 has already fallen.
const APP = () => useApplicationStore()
const at = (x: number, y: number) => APP().terrain[y * 6 + x]
const X = LEVELS_DEFINE

beforeEach(() => {
  localStorage.clear()

  const grid = makeGrid(6, 6)
  Object.assign(grid[2 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  Object.assign(grid[4 * 6 + 2], { owner: 'Player 1', city: makeCity() })
  Object.assign(grid[5 * 6 + 5], { owner: 'IA 1', city: makeCity() })

  const store = useTestScene(grid)
  store.player = makePlayer({ name: 'Player 1' })
  store.IA = [
    makePlayer({ name: 'IA 1', isIA: 'default' }),
    makePlayer({ name: 'IA 2', isIA: 'default', isAlive: false }),
  ]
  store.barbarians = []
  vi.spyOn(store, 'resetTerrain').mockImplementation(() => {})

  useCycleState().started = true
  useCycleState().round = 11
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('levels', () => {
  it('needs more XP for every level', () => {
    expect(getLevelXp(1)).toBe(X.firstLevelXp)
    expect(getLevelXp(2)).toBe(X.firstLevelXp + X.levelXpStep)
    expect(getLevelXp(3)).toBeGreaterThan(getLevelXp(2))
  })

  it('turns XP into a level and the progress inside it', () => {
    expect(getLevel(0)).toEqual({
      level: 1,
      xpInLevel: 0,
      xpForNext: getLevelXp(1),
    })
    expect(getLevel(getLevelXp(1))).toMatchObject({ level: 2, xpInLevel: 0 })
    expect(getLevel(getLevelXp(1) + getLevelXp(2) + 5)).toMatchObject({
      level: 3,
      xpInLevel: 5,
    })
  })

  it('starts at level 1 with no XP', () => {
    expect(useProfileStore().xp).toBe(0)
    expect(useProfile().getProgress().level).toBe(1)
  })
})

describe('XP for a finished game', () => {
  it('pays the rounds, the outcome, the cities and the empires defeated', () => {
    useEvents().endGame('victory', 'Player 1')

    const award = useProfileStore().lastAward!
    expect(award.reason).toBe('end')
    expect(award.items).toEqual([
      { label: '10 rodadas', xp: 10 * X.xpPerRound },
      { label: 'Vitória', xp: X.outcome.victory },
      { label: '2 cidades', xp: 2 * X.perCity },
      { label: '1 império derrotado', xp: X.perEmpireDefeated },
    ])
    expect(award.total).toBe(
      10 * X.xpPerRound +
        X.outcome.victory +
        2 * X.perCity +
        X.perEmpireDefeated
    )
    expect(useProfileStore().xp).toBe(award.total)
  })

  it('pays less for a defeat than for a victory', () => {
    expect(X.outcome.defeat).toBeLessThan(X.outcome.victory)

    useEvents().endGame('defeat', 'IA 1')

    expect(useProfileStore().lastAward!.items[1]).toEqual({
      label: 'Participação',
      xp: X.outcome.defeat,
    })
  })

  it('pays more against a stronger IA', () => {
    const xpAt = (difficulty: 'weak' | 'medium' | 'strong') => {
      useOptionsState().game.difficulty = difficulty
      useCycleState().result = { outcome: 'victory', round: 11 }

      return useProfile().getMatchXp('end').total
    }

    expect(xpAt('weak')).toBeLessThan(xpAt('medium'))
    expect(xpAt('medium')).toBeLessThan(xpAt('strong'))
  })

  it('tells when the player went up a level', () => {
    useProfileStore().xp = getLevelXp(1) - 1

    useEvents().endGame('victory', 'Player 1')

    const award = useProfileStore().lastAward!
    expect(award.levelBefore).toBe(1)
    // a victory may be worth more than one level
    expect(award.levelAfter).toBeGreaterThan(1)
    expect(award.levelAfter).toBe(getLevel(useProfileStore().xp).level)
  })
})

describe('XP for a game left before its end', () => {
  it('pays only the rounds played', () => {
    const award = useProfile().awardMatch('interrupt')!

    expect(award.items).toEqual([
      { label: '10 rodadas', xp: 10 * X.xpPerRound },
    ])
    expect(useProfileStore().xp).toBe(10 * X.xpPerRound)
  })

  it('never pays the same rounds twice', () => {
    useProfile().awardMatch('interrupt')
    const xp = useProfileStore().xp

    // left again at once: nothing new
    expect(useProfile().awardMatch('interrupt')).toBeNull()
    expect(useProfileStore().xp).toBe(xp)

    // 3 more rounds, then the game ends: only those rounds count again
    useCycleState().round = 14
    useEvents().endGame('victory', 'Player 1')

    expect(useProfileStore().lastAward!.items[0]).toEqual({
      label: '3 rodadas',
      xp: 3 * X.xpPerRound,
    })
  })

  it('is paid when going back to the main menu', () => {
    useStart().exit()

    expect(useProfileStore().xp).toBe(10 * X.xpPerRound)
    expect(useProfileStore().lastAward?.reason).toBe('interrupt')
  })

  it('is not paid again for a game already over', () => {
    useEvents().endGame('victory', 'Player 1')
    const xp = useProfileStore().xp

    useStart().exit({ save: false })

    expect(useProfileStore().xp).toBe(xp)
  })
})

describe('the profile between games', () => {
  it('is kept in its own storage key, apart from dev play', () => {
    useProfile().awardMatch('interrupt')

    expect(PROFILE_KEY).toBe('history:profile:dev')
    expect(JSON.parse(localStorage.getItem(PROFILE_KEY)!)).toEqual({
      xp: 10 * X.xpPerRound,
    })
  })

  it('survives the game reset', () => {
    useProfile().awardMatch('interrupt')
    useStart().exit()

    expect(useProfileStore().xp).toBe(10 * X.xpPerRound)
  })

  it('remembers the paid round in the save', () => {
    const storage = localStorage
    const save = useSave({ enabled: true, storage })

    useProfile().awardMatch('interrupt')
    save.save()

    const saved = save.read()!
    expect(saved.xpRound).toBe(11)

    useCycleState().xpRound = 1
    save.apply(saved)
    expect(useCycleState().xpRound).toBe(11)
  })

  it('pays an older save only from the round it was loaded', () => {
    const save = useSave({ enabled: true, storage: localStorage })
    save.save()
    const saved = save.read()!
    delete saved.xpRound

    save.apply(saved)

    expect(useCycleState().xpRound).toBe(11)
  })
})

describe('rewards', () => {
  it('opens anything no level holds back', () => {
    expect(useProfile().isRewardUnlocked('nation', 'agrarian')).toBe(true)
    expect(useProfile().isRewardUnlocked('biome', 'pangea')).toBe(true)
  })

  it('holds the Caravaneira back until level 5', () => {
    expect(useProfile().isRewardUnlocked('nation', 'caravan')).toBe(false)
    expect(useProfile().getNextRewards()).toEqual([
      expect.objectContaining({ level: 3, kind: 'nation', id: 'forger' }),
      expect.objectContaining({ level: 5, kind: 'nation', id: 'caravan' }),
      expect.objectContaining({ level: 10, kind: 'nation', id: 'scholar' }),
      expect.objectContaining({ level: 15, kind: 'nation', id: 'boreal' }),
      expect.objectContaining({ level: 20, kind: 'nation', id: 'maritime' }),
      expect.objectContaining({ level: 25, kind: 'nation', id: 'imperial' }),
    ])

    // the XP to reach level 5
    useProfileStore().xp = [1, 2, 3, 4].reduce((s, l) => s + getLevelXp(l), 0)

    expect(useProfile().getProgress().level).toBe(5)
    expect(useProfile().isRewardUnlocked('nation', 'caravan')).toBe(true)
    // the Forjadora (level 3) and the Caravaneira
    expect(useProfile().getUnlockedRewards('nation')).toHaveLength(2)
  })
})
