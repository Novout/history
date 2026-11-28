import { beforeEach, describe, expect, it } from 'vitest'
import { useOptionsState } from '../store/options'
import {
  DEFAULT_RESOURCE_LEVEL,
  RESOURCE_LEVELS_LIST,
  getLevelFactor,
  useHandicap,
} from '../use/handicap'
import { useGold, GOLD_DEFINE } from '../use/gold'
import { useApplicationStore } from '../store/application'
import { makeGrid, makePlayer, useTestScene } from './helpers'

const human = makePlayer({ name: 'Player 1' })
const ia = makePlayer({ name: 'IA 1', isIA: 'default' })
const barbarian = makePlayer({
  name: 'Bárbaros 1',
  isIA: 'barbarian',
  isBarbarian: true,
})

const setLevel = (level: 1 | 2 | 3 | 4 | 5) =>
  (useOptionsState().game.resourceLevel = level)

beforeEach(() => {
  const store = useTestScene(makeGrid(6, 6))
  store.player = human
  store.IA = [ia]
})

describe('difficulty levels', () => {
  it('goes from 1 to 5, with 2 by default', () => {
    expect(RESOURCE_LEVELS_LIST).toEqual([1, 2, 3, 4, 5])
    expect(DEFAULT_RESOURCE_LEVEL).toBe(2)
    expect(useOptionsState().game.resourceLevel).toBe(2)
  })

  it('gives the IAs the same as the human at level 2', () => {
    expect(getLevelFactor(2)).toBe(1)
    expect(useHandicap().getResourceFactor(ia)).toBe(1)
  })

  it('gives the IAs more the higher the level', () => {
    const factors = RESOURCE_LEVELS_LIST.map(getLevelFactor)

    expect(factors).toEqual([...factors].sort((a, b) => a - b))
    expect(getLevelFactor(1)).toBeLessThan(1)
    expect(getLevelFactor(5)).toBeGreaterThan(getLevelFactor(4))
  })

  it('never changes the human or the barbarians', () => {
    setLevel(5)

    expect(useHandicap().getResourceFactor(human)).toBe(1)
    expect(useHandicap().getResourceFactor(barbarian)).toBe(1)
    expect(useHandicap().getResourceFactor(ia)).toBe(getLevelFactor(5))
  })
})

describe('scaling the IA gains', () => {
  it('scales what an IA earns', () => {
    setLevel(4)

    expect(useHandicap().scaleGain(ia, 10)).toBe(10 * getLevelFactor(4))
    expect(useHandicap().scaleGain(human, 10)).toBe(10)
  })

  it('leaves losses alone: upkeep costs everyone the same', () => {
    setLevel(5)

    expect(useHandicap().scaleGain(ia, -3)).toBe(-3)
  })

  it('scales the IA gold collected each round', () => {
    setLevel(5)
    const stock = (p: typeof ia) => {
      p.gold = 0
      useGold().collectGold(p)

      return p.gold
    }

    expect(stock(useApplicationStore().player!)).toBe(GOLD_DEFINE.basePerRound)
    expect(stock(useApplicationStore().IA[0])).toBe(
      GOLD_DEFINE.basePerRound * getLevelFactor(5)
    )
  })
})
