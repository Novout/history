// Builds the map badges of the buildings (public/icons/structures/<type>.svg)
// from the icons the UI already uses (src/ui/icons/Icon<Name>.vue): the glyph
// in white on a coloured disc.
// Usage: node scripts/generate-structure-icons.mjs (from the project root)
import fs from 'fs'
import path from 'path'

const root = process.cwd()
const out = path.join(root, 'public', 'icons', 'structures')

/** Building type → its UI icon and badge colours (disc, rim). */
const STRUCTURES = {
  farm: { icon: 'IconFarm', fill: '#8a6a12', rim: '#f2cf5b' },
  lumber: { icon: 'IconLumber', fill: '#5a3a1a', rim: '#c98a4b' },
  fishery: { icon: 'IconFishery', fill: '#1d4e89', rim: '#7fb8f0' },
  academy: { icon: 'IconAcademy', fill: '#4b2a7a', rim: '#b896f0' },
  altar: { icon: 'IconAltar', fill: '#7a1f2a', rim: '#f08a7a' },
  market: { icon: 'IconMarket', fill: '#7a5a00', rim: '#ffd23f' },
  military_center: {
    icon: 'IconMilitaryCenter',
    fill: '#3a3f47',
    rim: '#c9ced6',
  },
  military_academy: {
    icon: 'IconMilitaryAcademy',
    fill: '#5c1f1f',
    rim: '#e0a040',
  },
  quarry: { icon: 'IconQuarry', fill: '#55504a', rim: '#d6d0c4' },
  theater: { icon: 'IconTheater', fill: '#7a1f5c', rim: '#f0a0d0' },
}

fs.mkdirSync(out, { recursive: true })

Object.entries(STRUCTURES).forEach(([type, { icon, fill, rim }]) => {
  const vue = fs.readFileSync(
    path.join(root, 'src', 'ui', 'icons', `${icon}.vue`),
    'utf8'
  )
  const viewBox = vue.match(/viewBox="([^"]+)"/)[1]
  // the glyph's shapes, painted white
  const shapes = [...vue.matchAll(/<path[\s\S]*?(?:\/>|<\/path>)/g)]
    .map((m) =>
      m[0]
        .replace(/currentColor/g, '#ffffff')
        .replace(/fillRule/g, 'fill-rule')
        .replace(/clipRule/g, 'clip-rule')
        .replace(/\s+/g, ' ')
    )
    .join('\n    ')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <circle cx="32" cy="32" r="29" fill="${fill}" fill-opacity="0.9" stroke="${rim}" stroke-width="3"/>
  <svg x="15" y="15" width="34" height="34" viewBox="${viewBox}">
    ${shapes}
  </svg>
</svg>
`
  fs.writeFileSync(path.join(out, `${type}.svg`), svg)
  console.log('wrote', `public/icons/structures/${type}.svg`)
})
