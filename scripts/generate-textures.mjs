// Draws the cartoon land textures (256x256 SVG) into public/textures: several
// variants per terrain (<terrain>-<n>.svg), each with its trees, rocks, tufts
// and mounds spread in other places.
// Usage: node scripts/generate-textures.mjs (from the project root)
import fs from 'fs'
import path from 'path'

const out = path.join(process.cwd(), 'public', 'textures')
const SIZE = 256
/** Keep in step with "textureVariants" in src/defines/terrain/*.json */
const VARIANTS = 8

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

/**
 * Spread points: random places at least `gap` apart (dart throwing), so the
 * objects of a texture never pile up and each variant lays them out anew.
 */
const spread = (r, count, gap, margin = 8) => {
  const points = []

  for (let tries = 0; points.length < count && tries < count * 60; tries++) {
    const p = {
      x: margin + r() * (SIZE - margin * 2),
      y: margin + r() * (SIZE - margin * 2),
    }

    if (points.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= gap))
      points.push(p)
  }

  return points
}

/** A count around `base`, so variants differ in how full they are. */
const around = (r, base, spreadBy) =>
  Math.round(base - spreadBy + r() * spreadBy * 2)

/** Soft blobs of a lighter or darker shade for some depth. */
const patches = (r, count, colors, min, max) =>
  spread(r, count, 30, 0).map(({ x, y }) => {
    const color = colors[Math.floor(r() * colors.length)]
    return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(
      min + r() * (max - min)
    )}" ry="${f((min + r() * (max - min)) * 0.6)}" fill="${color}" opacity="0.7"/>`
  })

/** Cartoon grass tufts: three rounded blades. */
const tufts = (r, count, color) =>
  spread(r, count, 18).map(({ x, y }) => {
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
  spread(r, count, 30).map(({ x, y }) => {
    const color = colors[Math.floor(r() * colors.length)]
    return `<g><circle cx="${f(x)}" cy="${f(y)}" r="3.2" fill="${color}" stroke="#3d6b2a" stroke-width="1"/><circle cx="${f(
      x
    )}" cy="${f(y)}" r="1.2" fill="#ffd23f"/></g>`
  })

/** Round cartoon trees: trunk, outlined canopy and a highlight. */
const trees = (r, count) =>
  spread(r, count, 30, 16)
    .map((p) => ({ ...p, s: 13 + r() * 7, tone: r() }))
    // back to front, so lower trees overlap the ones behind them
    .sort((a, b) => a.y - b.y)
    .map(({ x, y, s, tone }) => {
      const canopy = tone > 0.5 ? '#3f9a3a' : '#358a35'
      return `<g>
<ellipse cx="${f(x)}" cy="${f(y + s * 0.95)}" rx="${f(s * 0.9)}" ry="${f(s * 0.3)}" fill="#1f4d1f" opacity="0.35"/>
<rect x="${f(x - s * 0.18)}" y="${f(y + s * 0.3)}" width="${f(s * 0.36)}" height="${f(s * 0.6)}" rx="2" fill="#8a5a2b" stroke="#4a2f14" stroke-width="2"/>
<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.8)}" fill="${canopy}" stroke="#1e4d1e" stroke-width="2.5"/>
<circle cx="${f(x - s * 0.25)}" cy="${f(y - s * 0.25)}" r="${f(s * 0.28)}" fill="#7cc56a" opacity="0.8"/>
</g>`
    })

/** Rounded grey rocks with an outline and a highlight. */
const rocks = (r, count) =>
  spread(r, count, 34).map(({ x, y }) => {
    const s = 6 + r() * 7
    return `<g>
<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(s)}" ry="${f(s * 0.7)}" fill="#9a968a" stroke="#5c584e" stroke-width="2"/>
<ellipse cx="${f(x - s * 0.3)}" cy="${f(y - s * 0.25)}" rx="${f(s * 0.35)}" ry="${f(s * 0.2)}" fill="#c9c5b8"/>
</g>`
  })

/** Snow mounds: white bumps with a blue shadow line. */
const mounds = (r, count) =>
  spread(r, count, 40, 14).map(({ x, y }) => {
    const s = 12 + r() * 14
    return `<path d="M${f(x - s)} ${f(y)} Q${f(x)} ${f(y - s * 0.9)} ${f(x + s)} ${f(
      y
    )} Z" fill="#ffffff" stroke="#a9c4e2" stroke-width="2.5" stroke-linejoin="round"/>`
  })

const sparkles = (r, count) =>
  spread(r, count, 26).map(({ x, y }) => {
    return `<path d="M${f(x)} ${f(y - 4)} L${f(x + 1)} ${f(y - 1)} L${f(x + 4)} ${f(
      y
    )} L${f(x + 1)} ${f(y + 1)} L${f(x)} ${f(y + 4)} L${f(x - 1)} ${f(y + 1)} L${f(
      x - 4
    )} ${f(y)} L${f(x - 1)} ${f(y - 1)} Z" fill="#ffffff" opacity="0.9"/>`
  })

/** Sand dunes: soft crests with a shaded side. */
const dunes = (r, count) =>
  spread(r, count, 44, 14).map(({ x, y }) => {
    const s = 22 + r() * 22
    return `<g>
<path d="M${f(x - s)} ${f(y)} Q${f(x - s * 0.2)} ${f(y - s * 0.7)} ${f(x + s)} ${f(y)} Z" fill="#f0d98f" stroke="#c9a85a" stroke-width="2.5" stroke-linejoin="round"/>
<path d="M${f(x - s * 0.1)} ${f(y - s * 0.4)} Q${f(x + s * 0.3)} ${f(y - s * 0.3)} ${f(x + s)} ${f(y)} L${f(x)} ${f(y)} Z" fill="#d9bd72" opacity="0.8"/>
</g>`
  })

/** A few cartoon cacti. */
const cacti = (r, count) =>
  spread(r, count, 52, 20).map(({ x, y }) => {
    const s = 9 + r() * 5
    return `<g stroke="#2f6b2f" stroke-width="2" stroke-linejoin="round" fill="#5aa04a">
<ellipse cx="${f(x)}" cy="${f(y + s * 1.6)}" rx="${f(s * 0.9)}" ry="${f(s * 0.3)}" fill="#8a7440" opacity="0.4" stroke="none"/>
<rect x="${f(x - s * 0.3)}" y="${f(y - s)}" width="${f(s * 0.6)}" height="${f(s * 2.6)}" rx="${f(s * 0.3)}"/>
<path d="M${f(x - s * 0.3)} ${f(y + s * 0.5)} h${f(-s * 0.5)} v${f(-s * 0.8)} h${f(s * 0.0)}" fill="none"/>
<path d="M${f(x + s * 0.3)} ${f(y + s * 0.2)} h${f(s * 0.5)} v${f(-s * 0.8)}" fill="none"/>
</g>`
  })

/** Rocky peaks with snow caps, back to front. */
const peaks = (r, count) =>
  spread(r, count, 52, 24)
    .sort((a, b) => a.y - b.y)
    .map(({ x, y }) => {
      const s = 26 + r() * 20
      return `<g stroke-linejoin="round">
<ellipse cx="${f(x)}" cy="${f(y + s * 0.55)}" rx="${f(s * 1.05)}" ry="${f(s * 0.2)}" fill="#4d463d" opacity="0.35"/>
<path d="M${f(x - s)} ${f(y + s * 0.5)} L${f(x)} ${f(y - s * 0.9)} L${f(x + s)} ${f(y + s * 0.5)} Z" fill="#a89f91" stroke="#4d463d" stroke-width="3"/>
<path d="M${f(x)} ${f(y - s * 0.9)} L${f(x + s)} ${f(y + s * 0.5)} L${f(x + s * 0.15)} ${f(y + s * 0.5)} Z" fill="#7d7468"/>
<path d="M${f(x - s * 0.36)} ${f(y - s * 0.4)} L${f(x)} ${f(y - s * 0.9)} L${f(x + s * 0.36)} ${f(y - s * 0.4)} L${f(x + s * 0.12)} ${f(y - s * 0.5)} L${f(x - s * 0.06)} ${f(y - s * 0.34)} Z" fill="#f7fafc" stroke="#4d463d" stroke-width="2"/>
</g>`
    })

/** Angular boulders with a lit face. */
const boulders = (r, count) =>
  spread(r, count, 38, 18).map(({ x, y }) => {
    const s = 12 + r() * 12
    return `<g stroke="#5f584d" stroke-width="2.5" stroke-linejoin="round">
<path d="M${f(x - s)} ${f(y + s * 0.4)} L${f(x - s * 0.6)} ${f(y - s * 0.5)} L${f(x + s * 0.2)} ${f(y - s * 0.8)} L${f(x + s)} ${f(y - s * 0.1)} L${f(x + s * 0.7)} ${f(y + s * 0.5)} Z" fill="#a8a196"/>
<path d="M${f(x - s * 0.6)} ${f(y - s * 0.5)} L${f(x + s * 0.2)} ${f(y - s * 0.8)} L${f(x)} ${f(y - s * 0.1)} Z" fill="#d6d0c4"/>
</g>`
  })

const TEXTURES = {
  plain: (r) =>
    svg(
      [
        ...patches(r, around(r, 14, 3), ['#8fd468', '#6fb24d'], 18, 40),
        ...tufts(r, around(r, 32, 8), '#4f8f33'),
        ...flowers(r, around(r, 8, 4), ['#ffffff', '#ff8fb1', '#ffe066']),
      ],
      '#7cc157'
    ),
  forest: (r) =>
    svg(
      [
        ...patches(r, around(r, 10, 3), ['#4f9440', '#3c7a33'], 20, 45),
        ...trees(r, around(r, 24, 5)),
      ],
      '#467f3a'
    ),
  snow: (r) =>
    svg(
      [
        ...patches(r, around(r, 12, 3), ['#dbe9f8', '#cfe0f3'], 20, 45),
        ...mounds(r, around(r, 11, 3)),
        ...sparkles(r, around(r, 14, 4)),
      ],
      '#eef5fd'
    ),
  tundra: (r) =>
    svg(
      [
        ...patches(r, around(r, 14, 3), ['#a9ad86', '#c2c19f'], 18, 40),
        ...tufts(r, around(r, 20, 6), '#6f7f45'),
        ...rocks(r, around(r, 10, 3)),
      ],
      '#b4b592'
    ),
  // last, so the seeds of the other terrains do not change
  desert: (r) =>
    svg(
      [
        ...patches(r, around(r, 12, 3), ['#e9d083', '#d8bd6b'], 20, 44),
        ...dunes(r, around(r, 9, 2)),
        ...cacti(r, around(r, 3, 1)),
        ...rocks(r, around(r, 4, 2)),
      ],
      '#e6cc7e'
    ),
  // added last too: the seeds of the others stay
  mountain: (r) =>
    svg(
      [
        // the plain's greens: the grey peaks tell the two apart
        ...patches(r, around(r, 12, 3), ['#8fd468', '#6fb24d'], 20, 44),
        ...peaks(r, around(r, 7, 1)),
        ...rocks(r, around(r, 8, 3)),
      ],
      '#7cc157'
    ),
  stone: (r) =>
    svg(
      [
        // the forest's greens: the grey boulders tell the two apart
        ...patches(r, around(r, 12, 3), ['#4f9440', '#3c7a33'], 18, 40),
        ...boulders(r, around(r, 13, 3)),
        ...rocks(r, around(r, 8, 3)),
      ],
      '#467f3a'
    ),
}

// the single textures of the first version are replaced by the variants
Object.keys(TEXTURES).forEach((name) => {
  const old = path.join(out, `${name}.svg`)
  if (fs.existsSync(old)) fs.rmSync(old)
})

Object.entries(TEXTURES).forEach(([name, draw], t) => {
  for (let n = 1; n <= VARIANTS; n++) {
    const file = path.join(out, `${name}-${n}.svg`)
    fs.writeFileSync(file, draw(rng(1234 + t * 7919 + n * 104729)))
    console.log('wrote', file)
  }
})
