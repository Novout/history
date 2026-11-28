import { describe, expect, it } from 'vitest'
import { useGame } from '../use/game'
import START_DEFINE from '../defines/start.json'
import { GOLD_DEFINE } from '../use/gold'

describe('starting empires', () => {
  const empires = () => {
    const game = useGame()

    return {
      human: game.makeEmpire({ name: 'Player 1', color: '#f00', isIA: false }),
      ia: game.makeEmpire({ name: 'Player 2', color: '#00f', isIA: 'default' }),
    }
  }

  it('gives the human and the IAs the same start', () => {
    const { human, ia } = empires()
    const strip = (p: typeof human) => {
      const { name, color, isIA, ...rest } = p

      return rest
    }

    expect(strip(ia)).toEqual(strip(human))
  })

  it('starts everyone with one city allowed, like the human', () => {
    const { human, ia } = empires()

    expect(human.cityLimit).toBe(1)
    expect(ia.cityLimit).toBe(human.cityLimit)
  })

  it('reads the start from src/defines/start.json', () => {
    const { ia } = empires()

    expect(ia.resources).toMatchObject(START_DEFINE.resources)
    expect(ia.influenceBase).toBe(START_DEFINE.influenceBase)
    expect(ia.militaryCapability).toBe(START_DEFINE.militaryCapability)
    expect(ia.gold).toBe(GOLD_DEFINE.start)
  })

  it('never shares objects between empires', () => {
    const { human, ia } = empires()

    human.resources.food = 999

    expect(ia.resources.food).toBe(START_DEFINE.resources.food)
  })
})
