import { describe, expect, it } from 'vitest'
import {
  BARBARIAN_COLOR,
  TERRAIN_COLORS,
  colorDistance,
  playerColorDistance,
  getColorCandidates,
  getDistinctColor,
  hexToLab,
  hslToHex,
} from '../use/colors'

/** What game.start does: each IA picks away from everyone before it. */
const pickColors = (human: string, count: number) => {
  const taken = [human, BARBARIAN_COLOR]
  const colors: string[] = []

  for (let i = 0; i < count; i++) {
    const color = getDistinctColor(taken)
    taken.push(color)
    colors.push(color)
  }

  return [human, ...colors]
}

const minDistance = (colors: string[]) =>
  Math.min(
    ...colors.flatMap((a, i) =>
      colors.slice(i + 1).map((b) => playerColorDistance(a, b))
    )
  )

describe('colour maths', () => {
  it('converts HSL to hex', () => {
    expect(hslToHex(0, 100, 50)).toBe('#ff0000')
    expect(hslToHex(120, 100, 50)).toBe('#00ff00')
    expect(hslToHex(240, 100, 50)).toBe('#0000ff')
  })

  it('measures the difference the eye sees', () => {
    expect(colorDistance('#ff0000', '#ff0000')).toBe(0)
    // black and white are 100 apart in lightness
    expect(colorDistance('#000000', '#ffffff')).toBeCloseTo(100, 0)
    // two near reds are much closer than red and blue
    expect(colorDistance('#ff0000', '#f00a0a')).toBeLessThan(
      colorDistance('#ff0000', '#0000ff')
    )
    expect(hexToLab('#ffffff')[0]).toBeCloseTo(100, 0)
  })

  it('offers only bright, readable colours', () => {
    getColorCandidates().forEach((color) => {
      const [lightness] = hexToLab(color)

      expect(lightness).toBeGreaterThanOrEqual(30)
      expect(lightness).toBeLessThanOrEqual(85)
    })
  })
})

describe('player colours', () => {
  it('keeps every empire far from the others, the human included', () => {
    for (let run = 0; run < 20; run++) {
      // the giant map: the human and 7 IAs
      const colors = pickColors('#e832c3', 7)

      expect(new Set(colors).size).toBe(8)
      expect(minDistance(colors)).toBeGreaterThan(20)
    }
  })

  it('keeps the IAs away from the barbarians and the terrain', () => {
    const colors = pickColors('#3366ff', 7).slice(1)

    colors.forEach((color) => {
      expect(colorDistance(color, BARBARIAN_COLOR)).toBeGreaterThan(15)
      TERRAIN_COLORS.forEach((terrain) =>
        expect(colorDistance(color, terrain)).toBeGreaterThan(15)
      )
    })
  })

  it('moves away from a colour the human picked', () => {
    const human = '#ff0000'
    const [, first] = pickColors(human, 1)

    expect(colorDistance(first, human)).toBeGreaterThan(40)
  })

  it('gives each game its own palette', () => {
    const palettes = new Set(
      Array.from({ length: 10 }, () => pickColors('#3366ff', 7).join())
    )

    expect(palettes.size).toBeGreaterThan(1)
  })

  it('does better than random colours', () => {
    let random = 0
    let distinct = 0

    for (let run = 0; run < 30; run++) {
      const randomColors = Array.from(
        { length: 8 },
        () =>
          '#' +
          Math.floor(Math.random() * 16777215)
            .toString(16)
            .padStart(6, '0')
      )
      random += minDistance(randomColors)
      distinct += minDistance(pickColors('#e832c3', 7))
    }

    expect(distinct).toBeGreaterThan(random * 2)
  })
})
