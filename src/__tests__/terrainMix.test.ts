import { beforeEach, describe, expect, it } from 'vitest'
import { useMap } from '../use/map'
import { useOptionsState } from '../store/options'
import { HistoryMapCreateOptions, HistoryTerrainMix } from '../types/map'

const OPTIONS = () => useOptionsState()

/** Share of each terrain on the middle rows of a random map (no poles). */
const shares = (
  mix: HistoryTerrainMix | undefined,
  type: HistoryMapCreateOptions['type'] = 'pangea'
) => {
  OPTIONS().map.type = type
  OPTIONS().map.terrain = mix

  const counts: Record<string, number> = {}
  const n = 6000

  for (let i = 0; i < n; i++) {
    const t = useMap().generateType({ x: i % 20, y: 4 })
    counts[t] = (counts[t] ?? 0) + 1
  }

  return (type: string) => (counts[type] ?? 0) / n
}

beforeEach(() => {
  OPTIONS().map.size = 'medium'
})

describe('terrain mix', () => {
  it('defaults to the usual map', () => {
    expect(OPTIONS().map.terrain).toBe('normal')
  })

  it('normal keeps today’s shares, and an older save without it too', () => {
    const normal = shares('normal')
    const old = shares(undefined)

    ;[normal, old].forEach((share) => {
      expect(share('plain')).toBeGreaterThan(0.55)
      expect(share('desert')).toBeGreaterThan(0.04)
      expect(share('desert')).toBeLessThan(0.14)
      expect(share('forest')).toBeGreaterThan(0.1)
    })
  })

  it('has more desert, plains or forests than the usual map', () => {
    const normal = shares('normal')
    const desert = shares('desert')
    const plain = shares('plain')
    const forest = shares('forest')

    expect(desert('desert')).toBeGreaterThan(normal('desert') + 0.25)
    expect(plain('plain')).toBeGreaterThan(normal('plain'))
    expect(plain('forest')).toBeLessThan(normal('forest'))
    expect(forest('forest')).toBeGreaterThan(normal('forest') + 0.25)
    expect(forest('plain')).toBeLessThan(normal('plain'))
    // each map still has a bit of everything else, but little desert apart
    expect(plain('desert')).toBeLessThan(0.05)
    expect(forest('desert')).toBeLessThan(0.05)
  })

  it('works on continents and archipelagos too', () => {
    ;(['continents', 'archipelago'] as const).forEach((type) => {
      const normal = shares('normal', type)

      expect(shares('desert', type)('desert')).toBeGreaterThan(
        normal('desert') + 0.25
      )
      expect(shares('forest', type)('forest')).toBeGreaterThan(
        normal('forest') + 0.2
      )
    })
  })

  it('leaves the Mapa-Mundi alone', () => {
    const world = (mix: HistoryTerrainMix) => {
      OPTIONS().map.type = 'world'
      OPTIONS().map.terrain = mix

      return Array.from({ length: 16 }, (_, y) =>
        Array.from({ length: 40 }, (_, x) =>
          useMap().generateType({ x, y })
        ).join(',')
      ).join('|')
    }

    expect(world('desert')).toBe(world('normal'))
  })
})
