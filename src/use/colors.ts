/**
 * Player colours that are easy to tell apart. Colours are compared in CIELAB
 * (ΔE, CIE76): a distance that follows what the eye sees, unlike RGB.
 */

/** The barbarians' fixed colour. */
export const BARBARIAN_COLOR = '#4A341C'
/**
 * The red that marks everything barbarian on the map and the minimap (camp
 * badges, territory and squad borders), so a tribe never passes for an
 * empire.
 */
export const BARBARIAN_MARK = '#D0342C'

/**
 * Colours of the map itself (grass, forest, water, snow): a territory in one
 * of them would melt into the ground, so they count as taken.
 */
export const TERRAIN_COLORS = [
  '#7cc157',
  '#467f3a',
  '#6f9fe8',
  '#eef5fd',
  '#e6cc7e',
  '#8d8478',
  '#b7afa0',
]

type Lab = [number, number, number]

const toLinear = (c: number) => {
  const v = c / 255

  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

/** '#rrggbb' to CIELAB (D65). */
export const hexToLab = (hex: string): Lab => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16)
  const r = toLinear((n >> 16) & 255)
  const g = toLinear((n >> 8) & 255)
  const b = toLinear(n & 255)

  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)

  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

/** How different two colours look (ΔE CIE76): about 2.3 is just noticeable. */
export const colorDistance = (a: string, b: string): number => {
  const [l1, a1, b1] = hexToLab(a)
  const [l2, a2, b2] = hexToLab(b)

  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}

/**
 * How far apart two player colours are on the map: like `colorDistance`,
 * but lightness counts for a third. A dark and a light blue still read as
 * "blue" under the fog and on the minimap; a different hue does not.
 */
export const playerColorDistance = (a: string, b: string): number => {
  const [l1, a1, b1] = hexToLab(a)
  const [l2, a2, b2] = hexToLab(b)

  return Math.hypot((l1 - l2) / 3, a1 - a2, b1 - b2)
}

/** HSL (hue 0-360, saturation and lightness 0-100) to '#rrggbb'. */
export const hslToHex = (h: number, s: number, l: number): string => {
  const sat = s / 100
  const light = l / 100
  const k = (n: number) => (n + h / 30) % 12
  const a = sat * Math.min(light, 1 - light)
  const f = (n: number) =>
    light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const hex = (v: number) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, '0')

  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`
}

/**
 * Bright, readable colours to pick from: every 10° of hue, at two
 * saturations and three lightnesses, keeping only those the eye sees as
 * neither too dark nor too pale (CIELAB lightness 30 to 85: a light yellow
 * would vanish on snow).
 */
export const getColorCandidates = (): string[] => {
  const colors: string[] = []

  for (let h = 0; h < 360; h += 10)
    for (const s of [70, 85])
      for (const l of [42, 52, 60]) colors.push(hslToHex(h, s, l))

  return colors.filter((color) => {
    const [lightness] = hexToLab(color)

    return lightness >= 30 && lightness <= 85
  })
}

/** Any candidate this close to the best distance may be picked. */
export const PICK_TOLERANCE = 0.93

/**
 * The candidate that stands farthest from every colour already taken (the
 * other players' and the terrain's). Among equally good ones it picks at
 * random, so games differ.
 */
export const getDistinctColor = (
  taken: string[],
  avoid: string[] = TERRAIN_COLORS
): string => {
  const others = [...taken, ...avoid]
  const candidates = getColorCandidates()

  if (others.length === 0)
    return candidates[Math.floor(Math.random() * candidates.length)]

  const scored = candidates.map((color) => ({
    color,
    distance: Math.min(...others.map((o) => playerColorDistance(color, o))),
  }))
  const best = Math.max(...scored.map((s) => s.distance))
  // the good enough ones, so each game gets its own palette
  const good = scored.filter((s) => s.distance >= best * PICK_TOLERANCE)

  return good[Math.floor(Math.random() * good.length)].color
}
