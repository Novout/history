import { describe, expect, it } from 'vitest'
import { useUnits } from '../use/units'

describe('useUnits', () => {
  it('sums the recruit cost of every unit type', () => {
    const cost = useUnits().getRecruitCost({
      spearman: 2,
      archer: 1,
      catapult: 1,
      dragon: 1,
      wall: 0,
      barrier: 0,
    })

    // spearman 3/3, archer 4/4, catapult 10/10, dragon 20 production / 80 food
    expect(cost).toEqual({
      influence: 0,
      production: 2 * 3 + 4 + 10 + 20,
      food: 2 * 3 + 4 + 10 + 80,
      science: 0,
    })
  })

  it('costs nothing for no units', () => {
    expect(
      useUnits().getRecruitCost({
        spearman: 0,
        archer: 0,
        catapult: 0,
        dragon: 0,
        wall: 0,
        barrier: 0,
      }),
    ).toEqual({ influence: 0, production: 0, food: 0, science: 0 })
  })
})
