// Draws the cartoon land textures (256x256 SVG) into public/textures.
// Usage: node scripts/generate-textures.mjs (from the project root)
import fs from 'fs'
import path from 'path'

const out = path.join(process.cwd(), 'public', 'textures')
const SIZE = 256

// small seeded RNG so the textures are stable between runs
const rng = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

const svg = (body, base) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
<rect width="${SIZE}" height="${SIZE}" fill="${base}"/>
${body.join('\n')}
</svg>
`

const f = (n) => n.toFixed(1)

/** Soft blobs of a lighter or darker shade for some depth. */
const patches = (r, count, colors, min, max) =>
  Array.from({ length: count }, () => {
    const color = colors[Math.floor(r() * colors.length)]
    return `<ellipse cx="${f(r() * SIZE)}" cy="${f(r() * SIZE)}" rx="${f(
      min + r() * (max - min)
    )}" ry="${f((min + r() * (max - min)) * 0.6)}" fill="${color}" opacity="0.7"/>`
  })

/** Cartoon grass tufts: three rounded blades. */
const tufts = (r, count, color) =>
  Array.from({ length: count }, () => {
    const x = r() * SIZE
    const y = r() * SIZE
    const s = 5 + r() * 4
    return `<path d="M${f(x - s)} ${f(y)} Q${f(x - s * 0.6)} ${f(y - s)} ${f(
      x - s * 0.2
    )} ${f(y - s * 1.4)} M${f(x)} ${f(y)} Q${f(x)} ${f(y - s)} ${f(x + s * 0.1)} ${f(
      y - s * 1.8
    )} M${f(x + s)} ${f(y)} Q${f(x + s * 0.6)} ${f(y - s)} ${f(x + s * 0.3)} ${f(
      y - s * 1.3
    )}" stroke="${color}" stroke-width="2.5" stroke-linecap="round" fill="none"/>`
  })

const flowers = (r, count, colors) =>
  Array.from({ length: count }, () => {
    const x = r() * SIZE
    const y = r() * SIZE
    const color = colors[Math.floor(r() * colors.length)]
    return `<g><circle cx="${f(x)}" cy="${f(y)}" r="3.2" fill="${color}" stroke="#3d6b2a" stroke-width="1"/><circle cx="${f(
      x
    )}" cy="${f(y)}" r="1.2" fill="#ffd23f"/></g>`
  })

/** Round cartoon trees: trunk, outlined canopy and a highlight. */
const trees = (r, count) => {
  const list = Array.from({ length: count }, () => ({
    x: 14 + r() * (SIZE - 28),
    y: 14 + r() * (SIZE - 28),
    s: 13 + r() * 7,
    tone: r(),
  })).sort((a, b) => a.y - b.y)

  return list.map(({ x, y, s, tone }) => {
    const canopy = tone > 0.5 ? '#3f9a3a' : '#358a35'
    return `<g>
<ellipse cx="${f(x)}" cy="${f(y + s * 0.95)}" rx="${f(s * 0.9)}" ry="${f(s * 0.3)}" fill="#1f4d1f" opacity="0.35"/>
<rect x="${f(x - s * 0.18)}" y="${f(y + s * 0.3)}" width="${f(s * 0.36)}" height="${f(s * 0.6)}" rx="2" fill="#8a5a2b" stroke="#4a2f14" stroke-width="2"/>
<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.8)}" fill="${canopy}" stroke="#1e4d1e" stroke-width="2.5"/>
<circle cx="${f(x - s * 0.25)}" cy="${f(y - s * 0.25)}" r="${f(s * 0.28)}" fill="#7cc56a" opacity="0.8"/>
</g>`
  })
}

/** Rounded grey rocks with an outline and a highlight. */
const rocks = (r, count) =>
  Array.from({ length: count }, () => {
    const x = r() * SIZE
    const y = r() * SIZE
    const s = 6 + r() * 7
    return `<g>
<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(s)}" ry="${f(s * 0.7)}" fill="#9a968a" stroke="#5c584e" stroke-width="2"/>
<ellipse cx="${f(x - s * 0.3)}" cy="${f(y - s * 0.25)}" rx="${f(s * 0.35)}" ry="${f(s * 0.2)}" fill="#c9c5b8"/>
</g>`
  })

/** Snow mounds: white bumps with a blue shadow line. */
const mounds = (r, count) =>
  Array.from({ length: count }, () => {
    const x = r() * SIZE
    const y = r() * SIZE
    const s = 12 + r() * 14
    return `<path d="M${f(x - s)} ${f(y)} Q${f(x)} ${f(y - s * 0.9)} ${f(x + s)} ${f(
      y
    )} Z" fill="#ffffff" stroke="#a9c4e2" stroke-width="2.5" stroke-linejoin="round"/>`
  })

const sparkles = (r, count) =>
  Array.from({ length: count }, () => {
    const x = r() * SIZE
    const y = r() * SIZE
    return `<path d="M${f(x)} ${f(y - 4)} L${f(x + 1)} ${f(y - 1)} L${f(x + 4)} ${f(
      y
    )} L${f(x + 1)} ${f(y + 1)} L${f(x)} ${f(y + 4)} L${f(x - 1)} ${f(y + 1)} L${f(
      x - 4
    )} ${f(y)} L${f(x - 1)} ${f(y - 1)} Z" fill="#ffffff" opacity="0.9"/>`
  })

const TEXTURES = {
  plain: (r) =>
    svg(
      [
        ...patches(r, 14, ['#8fd468', '#6fb24d'], 18, 40),
        ...tufts(r, 34, '#4f8f33'),
        ...flowers(r, 9, ['#ffffff', '#ff8fb1', '#ffe066']),
      ],
      '#7cc157'
    ),
  forest: (r) =>
    svg(
      [...patches(r, 10, ['#4f9440', '#3c7a33'], 20, 45), ...trees(r, 26)],
      '#467f3a'
    ),
  snow: (r) =>
    svg(
      [
        ...patches(r, 12, ['#dbe9f8', '#cfe0f3'], 20, 45),
        ...mounds(r, 12),
        ...sparkles(r, 14),
      ],
      '#eef5fd'
    ),
  tundra: (r) =>
    svg(
      [
        ...patches(r, 14, ['#a9ad86', '#c2c19f'], 18, 40),
        ...tufts(r, 22, '#6f7f45'),
        ...rocks(r, 11),
      ],
      '#b4b592'
    ),
}

Object.entries(TEXTURES).forEach(([name, draw], i) => {
  const file = path.join(out, `${name}.svg`)
  fs.writeFileSync(file, draw(rng(1234 + i * 77)))
  console.log('wrote', file)
})
