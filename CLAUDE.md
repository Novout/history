# CLAUDE.md

This file gives Claude Code guidance for working in this repository.

## Project overview

**History** is a study project: a turn-based 4X strategy game that runs in the browser. It is built with **Vue 3** (UI/HUD), **Pinia** (all game state), **Pixi.js v8** + **pixi-viewport v7** (hex map rendering) and **Vite 8**. Styling uses **UnoCSS** (Uno + Wind presets, Google fonts Poppins/Raleway).

User-facing text (toasts, labels) is in Portuguese; code identifiers are in English.

## Commands

The package manager is **pnpm**.

```powershell
pnpm install
pnpm dev        # Vite dev server on http://localhost:3000
pnpm build      # production build to dist/
pnpm preview    # build + preview on port 5000
pnpm type-check # vue-tsc --noEmit
pnpm test       # Vitest unit tests (run once)
pnpm test:watch # Vitest in watch mode
pnpm format     # Prettier on src/**/*.{vue,ts}
```

Unit tests use **Vitest** with happy-dom (config in `vite.config.ts`). `pnpm type-check` runs `vue-tsc --noEmit` (also run by `pnpm build`). TypeScript is pinned to 6.x because vue-tsc does not support TS 7 yet.

`vite build` splits Vue/Pinia (`vue` chunk) and the other small libraries (`vendor`) out of the app chunk (`build.rolldownOptions.output.codeSplitting` in `vite.config.ts`), which keeps every chunk under the 500 kB warning. Never put Pixi in a group: it registers its extensions as side effects in module order, and a split Pixi chunk breaks at runtime (blank page, `Cannot read properties of undefined (reading 'add')`). Check a build change with `npx vite preview`, not only the build output.

PWA: `vite-plugin-pwa` (`VitePWA` in `vite.config.ts`) with `registerType: 'autoUpdate'`; `src/main.ts` calls `registerSW({ immediate: true })` (`virtual:pwa-register`), so a new deploy takes over and the page reloads by itself. `includeAssets: ['**/*']` precaches everything in `public/`; `workbox.globPatterns` covers only the build output (`*.{js,css,html}`, `assets/**`) so public files are not listed twice. The app icon is `public/favicon.svg` (a grass hex with a castle), used by `index.html` and the manifest. The service worker exists only in builds (not in `pnpm dev`). The Claude app's built-in browser pane cannot register service workers: check the PWA in a regular browser.

## Code style

- Prettier: 2-space indent, single quotes, **no semicolons**, indented `<script>`/`<style>` in Vue files.
- Vue SFCs use `<script setup lang="ts">`.
- Components under `src/ui/` are **auto-registered globally** by `unplugin-vue-components` (no imports needed in templates; `components.d.ts` is generated).
- Path alias `@` → `src/`.
- Custom UnoCSS rules/shortcuts (`bg-blur`, `history-line-item`, etc.) live in `vite.config.ts`.

## Architecture

### Entry and lifecycle
- `src/main.ts` mounts the app with Pinia, `vue-directive-providers` and `vue-toastification`.
- `src/App.vue` calls `useStart()` (`src/use/start.ts`), whose async `create()` initializes the Pixi `Application` (`await app.init`), loads icons from `public/icons` via `Assets` (aliases `icon_production`, `icon_food`, `icon_unit`), creates the `Viewport`, then calls `useGame().start()` and sets `CYCLE.started`. Before start, `GameNew` (new-game screen) is shown; after, `GameProvider` (HUD + map).

### Leaving a game
`useStart().create()` runs the game inside a detached `effectScope` (module-level `scope` in `start.ts`): the map watchers of `game.watchers()` and the window listeners (resize, auto-save on hide/close) are made outside any component and live there. `useStart().exit()` auto-saves (production), stops that scope, destroys the Pixi app (`destroy(true, { children: true })`: canvas and display objects, not the cached textures) and resets every store, so `App.vue` shows `GameNew` again. The HUD's "← Menu principal" (`GameHUDRound.vue`) calls it after a `confirm()`; the victory/defeat screen's button calls `exit({ save: false })`.

### End of the game
`useEvents().endGame(outcome, winner?)` ends it once: `CYCLE.exists = false` (no more rounds), `CYCLE.result = { outcome, winner, round }`, the auto-save is cleared and open windows close. It runs on victory (the last non-barbarian empire standing, `setWinnerPlayer`) and on defeat: when the human loses its last city, even with several IAs still fighting (`defeatedPlayer`, which also stamps `player.defeatedRound`). `GameOver.vue` (last in `GameProvider`, above the HUD) shows it with the match data from `src/use/summary.ts`: rounds, the human's battles won/lost/drawn (`getBattleStats`), empires defeated, cities, territories, technologies, troops, economic and military power, and a table of every empire but barbarians (`getEmpires`: winner, living by land, then the fallen with their round). Never reset the stores alone to leave a game: the watchers would keep redrawing a map that is gone.

Hot reload (dev) keeps the running game: `App.vue` (the HMR boundary for the whole `start` → `game` → `map` chain, the JSON defines and most of `src/use`) never tears the game down when it remounts, and on mount it moves the live Pixi canvas into its new `<main>`; `start.ts` hands its game `scope` to its next copy through `import.meta.hot.data`; every store calls `acceptHMRUpdate`, so editing a store updates it in place. Code already running (the map watchers) keeps the old version of a module until the next game or a page reload.

### State (`src/store/`)
All game state lives in Pinia stores ("only Vue Pinia statement values").
- `application.ts` — the core store: Pixi context/viewport, terrain hexes, player, IA players, barbarians, active selections, open windows, and most mutating game actions (owners, cities, structures, units).
- `cycle.ts` — game started/exists flags and current round.
- `battle.ts` — battles and their resolution (`runBattles`).
- `options.ts` — new-game options.
- `global.ts` — `reset()` that resets all other stores.

### Game logic (`src/use/`)
Composables named `useX()` that hold logic:
- `game.ts` — `start()` and `next()` (round cycle) plus watchers that redraw the map when terrain or round changes.
- `map.ts` — hex map generation and Pixi drawing (graphic hex → territory owner hex → fog hex). `getVisibility()` gives each hex `visible` (own and known players' land, hexes next to own land or squads), `fog` (the ring right around the visible ones and every hex seen before, black at 0.8 alpha) or `black` (never seen, opaque); `load()` redraws it and remembers the visible hexes in `APP.explored` (`explore`), so a hex a squad discovered stays in fog after the squad leaves. Meeting a leader: before drawing, `load()` calls `meetSighted()`: any other player's hex in the human's own sight (`isSighted`: its land and the hexes next to its land or squads) makes that player known both ways (`diplomacy.meet`, with a toast), so all of its land is `visible` from then on. Both fog levels are a child with `type: 'fog'`, so fogged hexes ignore clicks and sprites. `focusOn(terrain)` centres the camera on a hex; `game.start()` uses it on the human's capital.
- `player.ts` — per-player calculations (resources, territories, best-case choices).
- `ia.ts` — AI for computer players (`runTurn`), see "AI" below.
- `events.ts` — known players, defeated players, winner detection.
- `battle.ts`, `units.ts` — troop/battle mechanics.
- `defines.ts` — loads JSON definitions; `factory.ts`, `name.ts`, `utils.ts`, `listeners.ts` — helpers and Pixi event handlers.

### Auto-save (production only)
`src/use/save.ts` keeps the game in `localStorage` (`history:autosave`) when `import.meta.env.PROD`; in dev nothing is saved or offered. `serialize()` stores plain copies of the options (map, game), round, `APP.terrain` (each hex keeps its `texture` variant), players, trade routes, explored hexes, recruit queue and battles. It saves when a game starts (replacing the old save), at the end of every `next()`, and when the page is hidden or closed (`start.ts`), so moves made during a round survive. A finished game (winner, or the human defeated) clears it. `read()` ignores other `SAVE_VERSION`s and broken data: bump `SAVE_VERSION` when the saved shape changes.
Restoring: `GameNew.vue` shows a "Jogo salvo" banner with Continuar; `useStart().create(save)` → `game.restore(save)` sets the options, rebuilds the Pixi map from the saved hexes (`map.create(opts, savedTerrain)`), then `useSave().apply(save)` puts the stores back and links battles to `APP.terrain` again (their `attacker`/`defender` are the store's terrain objects in a running game). Tests pass `useSave({ enabled: true, storage })`.

### Round cycle (`useGame().next()`)
Events → battles → for each IA: `ia.runTurn` + collect resources → player collects resources → `round++` → reset per-round terrain flags.

### Structures
Built on a terrain with `APP.setStructure(player, type, terrain)`: only on the player's own annexed land, never on a city, only on the terrain types in the building's `isBuildable` and once its technology is known.
Building takes time (`src/use/construction.ts`, numbers in `src/defines/construction.json`): `setStructure` pays the cost at once and leaves `terrain.construction` (`type`, `progress`, `required` = the building's production cost, nation discount included); `canPlaceStructure` refuses a hex with one under way. Each round (`runConstructions` in `next()`, after recruitment) every construction gets `basePerRound` (4) plus `empireShare` (30%) of the owner's production per round, split among its constructions (`getRate`), so production speeds building up; when done the building stands (`finish`, toast for the human). A construction is lost with the land, its owner's fall or a city founded on the hex. Gold: `APP.buyStructure` still buys a building finished, and `useGold().rushConstruction` finishes one under way for the missing work × `rushPerProduction` ("Adiantar" in the terrain panel, which also shows the progress and each building's estimated rounds, `getBuildRounds`). The map badge of a building under way is drawn at 45% alpha. Tests about what a building does use the `build` helper (place and finish) or `finishConstructions()` after the IA built. Costs are in `cost.json` (`usePlayer().getStructureCost`), income in `getStructureValue` (the building's `resources` level 0 plus the terrain's own). Farm (plain, food), Madeireira (forest, production), Pesqueiro (water, food), Academia (plain/forest/snow/tundra: +3 science on its hex and +10% science for the whole empire; the old Centro Acadêmico was merged into it, and saves turn one into an Academia) Altar (plain/forest/snow/tundra, influence: `getInfluence` adds buildings' influence to `influenceBase` before the multiplier), Mercado (`market`, Cunhagem, needs Comércio: `gold` +5 a round, read by `useGold().getStructureGold` in `getGoldIncome`) and Centro Militar (`military_center`, Logística, needs Militarismo: `militaryCapacity` +8, read by `usePlayer().getStructureMilitaryCapacity` in `getMilitaryCapacity`) and Academia Militar (`military_academy`, Flanco, needs Militarismo: `militaryCapacityMultiplier` +20%, summed over the player's buildings by `usePlayer().getMilitaryCapacityMultiplier`; `getMilitaryCapacity` is the flat total times 1 + that, rounded down); all three on plain/forest/snow/tundra. A building's `multipliers` (level 0) add to the player's own in `usePlayer().getMultiplier(player, resource)`, which `getFood/getProduction/getInfluence/getScience` and recruit production use instead of `player.resources.multipliers`. The IA builds by terrain type (`STRUCTURE_BY_TERRAIN`: academies on snow, altars on tundra); The IA never builds (or buys) a building it could not keep: `canKeepUpStructure` lets one through only if its gold income stays at 0 or above with the new upkeep, counting the buildings under way (`getProjectedGoldIncome`); the Mercado, which pays for itself, always passes. `buildNeededStructures` first adds a Mercado when that projected income is under 2 and, when its army reaches `academyUpgradeAt` of the capacity, an Academia Militar once it knows Flanco (a Centro Militar before), on its poorest free land. The terrain panel hides the building buttons on a wonder hex. On the map `APP.setStructureSprite` (called by `map.load` for visible hexes and by `resetTerrain`) draws the building's badge where a city's castle would be (a `'structure'` child, redrawn only when the building changes): `public/icons/structures/<type>.svg`, made from the UI icons by `node scripts/generate-structure-icons.mjs` and loaded as `structure_<type>` (`STRUCTURE_TYPES`); a new building type needs an entry in that script and in `STRUCTURE_TYPES`.

### Difficulty (1-5)
`OPTIONS.game.resourceLevel` (new game screen, default 2, kept in saves): how much the IA empires earn, as a share of the human's (`src/defines/factors/resourceLevels.json`: 1 → 75%, 2 → 100%, 3 → 125%, 4 → 150%, 5 → 200%). `src/use/handicap.ts`: `getResourceFactor(player)` (1 for the human and barbarians) and `scaleGain(player, value)`, which scales only gains: `game.runActions` (food, production, influence, science), `gold.collectGold` and the IAs' starting stock in `game.start`. Costs and upkeep stay equal. This is apart from the IA aggressiveness (Fraca/Média/Forte), which changes how it plays.

### Player colours
`src/use/colors.ts`. Each IA's colour (`game.start`) and the human's default one (`store/options.ts`) come from `getDistinctColor(taken)`: among bright candidates (every 10° of hue, perceived CIELAB lightness 30-85) it keeps those whose smallest `playerColorDistance` to the taken colours (the human's, `BARBARIAN_COLOR`, the IAs before it, and `TERRAIN_COLORS` so territory never melts into the ground) is within `PICK_TOLERANCE` (93%) of the best, and picks one at random. `playerColorDistance` is ΔE CIE76 with lightness at a third: a dark and a light blue still read as one blue on the map.

### Starting economy
The human and the IAs start alike: `game.makeEmpire` builds both from `src/defines/start.json` (resources, `militaryCapability` 0, `cityLimit` 1, `influenceBase` 8, gold); only their nations make them differ (the IAs used to get a city limit of 3 against the human's 1). Barbarians are built apart (influence base 3). Every player's influence per round is `influenceBase` × multiplier. A new city (`APP.createCity`) takes its own yield from `src/defines/city.json`: 3 food, 3 production, 1 science, on top of its terrain and town hall. Military capacity is `militaryCapacityPerAcademy` (6) per academy level of each city (`usePlayer().getCityMilitaryCapacity`) plus `militaryCapability`. The city panel shows these same numbers (`getTerritoryYield`, `getCityMilitaryCapacity`).

### Data definitions (`src/defines/`)
Game balance is data-driven via JSON: terrain types and map generation (`terrain/`), buildings (`buildings/`), units with line/stack/attack/HP/cost/maintenance (`units/`), AI personality (`factors/`, typed by `HistoryIAPersonality` in `src/types/ia.ts`), random names (`random/`) and costs (`cost.json`). Add new content here and wire it in `src/use/defines.ts`.

### Types (`src/types/`)
Shared TypeScript types (`map`, `player`, `units`, `battle`, `stores`, `actions`, `sprite`, `game`, `utils`).

### UI (`src/ui/`)
- `GameHUD*`, `hud/` — HUD (header data, players, cities, battles, round button). The player cards at the top (`hud/GameHUDHeaderPlayers.vue`) take their player's colour on the bottom border and, at 30% (`TINT_ALPHA`), as a tint over the dark blurred background (`cardStyle`). Bottom left, in one flex container in `GameHUD.vue`: recruitment and constructions over Tecnologias, and the minimap (`GameHUDMinimap.vue`) beside them.
- `hud/GameHUDConstructions.vue` (under the recruitment list, only while the human builds): every building under way with its icon, a compact progress bar, the rounds left (`useConstruction().getRoundsLeft`) and the closest own city, closest to done first. A click opens the terrain panel; the header collapses the list and shows the number of sites.
- Minimap: a 2D canvas of the whole map drawn from the Pixi hex positions; logic in `src/use/minimap.ts` (`getHex`, `getTransform`, `clampCenter`, `getClosestHex`). It follows `map.getVisibility()`: never seen hexes dark grey, seen before darkened terrain, visible hexes in their owner's `color` (enemies in theirs), with cities (white squares) and squads (dots). Zoom 1x-6x with the buttons or the wheel, drag to pan when zoomed, a click moves the game camera there. The yellow box is the camera, followed on the Pixi ticker because `viewport.moveCenter` from code emits no 'moved'.
- `terrain/` — terrain info panel and battle window (rows/slots).
- `material/` — reusable primitives (buttons, headings, inputs, modal, resource badges).
- `icons/` — SVG icon components.

## Game design notes
- Hex-based terrain with per-type settings.
- Troops are Ikariam-style: grouped per hex, moved hex-to-hex, combat is count- and line-based (front/back lines).
- Resources: food, production, influence, science.

## Pixi v8 conventions
- Pixi objects stored in Pinia (`context`, `viewport`, `terrainContainer`) are wrapped in `markRaw` so Vue does not proxy them.
- Each terrain hex is a `Container` whose children are tagged with a custom `type` (`'fog'`, `'territory'`, `'city'`, `'structure'`, `'wonder'`, `'unit'`, `'hover'`) and looked up/removed by that tag. Only `Container`s hold children; `Graphics` are leaves.
- Hover: `map.setHover(hex, on)` on `pointerover`/`pointerout` draws a `'hover'` outline `HOVER_BORDER_EXTRA` (2) px thicker than the hex border: `TERRITORY_BORDER` (3) + 2 in the owner's colour, or 2 px white on a free hex. Hexes in fog do not react.
- Use the v8 Graphics API (`.poly()/.rect()` then `.fill({...})/.stroke({...})`), `new Text({ text, style })`, `Sprite.from('<asset alias>')`, `eventMode = 'static'` and `new Color(str).toNumber()`.
- Colors in `src/defines/terrain/*.json` are `"0x..."` strings: convert with `Number()` before passing to Pixi.
- Terrain textures: a terrain JSON may set `"texture": "/textures/<name>-{n}.svg"` and `"textureVariants": 8` (files in `public/textures/`); `useDefines().getTerrainTextures(type)` lists the variants and `start.ts` preloads `getAllTerrainTextures()`. `map.pickTexture` gives each hex a variant that no neighbour drawn before it shows, and `factory.hexagon({ texture })` stretches it over the hex. The land textures are cartoon SVGs (256 px) drawn by `node scripts/generate-textures.mjs` (seeded, so reruns give the same files; its `VARIANTS` must match `textureVariants`): objects are spread with a minimum gap and every variant lays them out anew. Water has no texture and draws waves in `map.ts`; the forest texture has its own trees, so `map.ts` draws triangle trees only on untextured forest.

## Tests
- Tests live in `src/__tests__/*.test.ts`. `setup.ts` gives every test a fresh Pinia and mocks `vue-toastification`.
- Use the builders in `src/__tests__/helpers.ts` (`makeGrid`, `makeTerrain`, `makePlayer`, `makeCity`, `makeUnits`). `makeGrid(width, height)` lays out ids in row order, like `map.create()`. `makePlayer` knows every technology unless `technologies` is given (technology tests pass `[]`).
- Pixi scene code (`map.load`, sprite actions such as `APP.resetTerrain`) is mocked or spied in logic tests. `useTestScene(terrain)` loads terrain into the store with an empty Pixi scene and stubs the sprite actions, so store actions like `createCity` or `attack` can run.
- Terrain read back from the store is a reactive proxy: compare by `id` or with `toEqual`, not with `toBe`/`toContain`.
- `it.fails` marks a known bug: remove it once the bug is fixed.

## Battles
- `APP.attack` creates a `HistoryBattle` (with `attackerOwner`/`defenderOwner` names); `BATTLE.runBattles()` fights one battle round per game round, at the start of `next()`.
- Each fought round stores `battle.lastReport`: the game round, the battle round and the units (or wall/barrier pieces) each side lost. A wounded unit (fractional count) still counts as standing and fights with all its strength: damage uses `getFighting(count)` (rounded up; below `DEAD`, 1e-6, it is float noise and gone). Counting the fraction instead made even battles shrink both sides by the same share forever. When both sides fall in the same round the battle ends in a draw (`battle.draw`, no winner): both squads leave the map and nobody takes the hex. The survivors are synced back to the squads on the map (`useBattle().syncSquad`).
- City walls: cities start at wall level 0, which puts nothing in front of the line-up: the city's units take the blows themselves (the old `barrier` is no longer used). From level 1 a defending city puts 3 `wall` pieces in front (`getWallHP`/`getWallAttack` in `useBattle`; level N uses index N-1 of `units/wall.json`). While they stand the units behind them take no damage, the pieces add their attack to the defender's damage and damage to them adds up as fractions. A city with no squad and a wall (level 1+) is not taken at once: `APP.attack` opens a battle against its walls, and squads cannot march into a city under siege; at level 0 it is undefended land and is taken (and razed) at once. Line-ups leave out empty unit lines.
- Retreat: `BATTLE.retreat(battle)` lets the attacker call off an active battle. Its remaining units stay on the hex they attacked from (spent for the round: `wasMoved`), both squads leave combat, the defender keeps its hex and is the winner (`battle.retreated`). The battle window offers "Recuar" to the human attacker; the IA retreats its lost attacks in `runTurn` (`retreatLostBattles`: squad strength under `retreatRatio` of the defence, 0.5 by default, 0.7 Fraca, 0.35 Forte).
- After the round passes, `BATTLE.showPlayerRoundBattles()` opens the battle window on the human's battles still going or fought in the round that just passed (`getPlayerRoundBattles`); the window pages through them and shows the last round's losses and the winner.

## Recruitment
`src/use/recruit.ts`, orders in `APP.recruitQueue` (`HistoryRecruitOrder`).
- `APP.recruitUnits(player, city, units)` checks capacity by weight (the army, the units in training and the order itself, `getUnitsWeightInRecord`: a catapult takes 3, a dragon 5), pays the cost at once and queues the order. **One order per city at a time**; it returns false when refused.
- An order needs its units' production cost (`getRequiredProduction`). Each round (`runRecruitment` in `next()`, after the battles) the city adds its production: terrain + city + town hall, times the player's production multiplier (`getCityProduction`, at least 1). On top of that the empire helps: `EMPIRE_RECRUIT_SHARE` (10%) of the owner's production per round (`usePlayer().getProduction`, never negative) is split among the owner's orders (`getEmpireBonus`); `getRecruitProduction(city)` is the city's share plus that, and `{ planning: true }` counts the order about to be placed. It is a speed-up only: no production is spent, units are paid when ordered, and the share is kept low so recruiting is never instant. So production decides how many rounds recruiting takes (`getRecruitRounds`, `getRoundsLeft`).
- When done, the units join the city's squad (a new squad if there is none) and the human gets a toast. They wait while another player's squad or a squad in battle holds the city; the order is lost if the city falls or changes hands.
- `GameRecruitProgress.vue` draws the progress bar and rounds left, in the city panel (with the time estimate before recruiting) and, compact, in the HUD city list.
- `hud/GameHUDRecruits.vue` (bottom left, above Tecnologias, only while the human trains units): every order with its city, unit types and counts, and the compact progress bar, closest to done first. A click on an order opens the city panel; the header collapses the list and shows the total units in training.

## Starting positions
`APP.setNewPlayer` places each player with `utils.getSpawnTerrainID()` on a free, colonizable hex. The first player starts anywhere (centre included). Each next one picks at random among the hexes whose distance to every owned hex is at least `SPAWN_SPREAD` (0.7) of the farthest possible distance, and at least `MIN_SPAWN_DISTANCE` (3) while the map has room: everyone starts apart, but not only on the edges.

## Map types
Sizes (`OPTIONS.map.size`, `map.getSize()`) come from `src/defines/terrain/sizes.json` (`MAP_SIZES` in `store/options.ts`): Pequeno 6x6 with 2 empires and 1 barbarian tribe, Médio 12x8 with 4 and 1, Grande 30x8 with 6 and 2, Gigante 40x16 with 8 and 4. Picking a size on the new game screen calls `OPTIONS.setMapSize(size)`, which fills in those numbers (the empires include the human); the player can still change them. Widths must stay even (neighbours rely on id parity matching column parity). `map.getTileOrigin(column, row, radius)` gives the point `factory.hexagonTile` snaps to the grid; it is computed from the row index, because the old running sum (1.8 radius per row) drifted and skipped a row from the 10th row on.

`OPTIONS.map.type` (picked on the new game screen): `pangea` (random terrain, `terrain/generate/pangea.json`), `continents` (`continents.json`) or `archipelago` (`archipelago.json`). For continents, `map.getContinentsSea(width, height)` draws a sea channel (`channel` share of the width, at least 1 column) from top to bottom that wanders one column per row; each row also covers the row above's channel so no diagonal land bridge crosses it, and maps 10+ wide get a ragged coast (`coast` %). `generateType(coords, sea)` returns water on the sea and the pangea-like distribution elsewhere. For archipelagos, `map.getArchipelagoSea(width, height)` grows islands of `islandSize` hexes from random seeds until `land` of the map is land; a hex joins an island only if no other island touches it, so islands are always split by water (`getNeighbourCoords` mirrors `utils.isAdjacentHex`). Its define has `forest: 0` and no snow row, so islands have no lakes or snow.

## Wrapping map
`OPTIONS.map.wrap` ("Bordas interligadas" on the new game screen, on by default; older saves have none and do not wrap): the last column sits next to the first. `map.create` sets `APP.wrapWidth` (the width, 0 when off) before generating, and every rule reads it: `utils.isAdjacentHex` and `getHexDistance` go the short way across the edge (`getColumnDelta`), `map.getNeighbourCoords` wraps x (archipelago islands and texture variants never meet across it), and the continents map adds a sea down column 0 so the two continents stay apart. Tests leave `wrapWidth` at 0 unless they set it.
Drawing (`src/use/wrap.ts`, on the Pixi ticker): there is one set of hexes; each frame every hex moves to the copy of its place (`baseX`, set in `hexTerrain`) closest to the camera (`getWrappedX`, period `width × 1.5 × radius`), the camera is brought back within half a turn of the middle (`getWrappedCameraX`, same picture), and the trade routes are redrawn when hexes moved (`map.redrawTradeRoutes`). When the map is narrower than the screen, a `'wrap'` container under the hexes shows two pictures of it (a RenderTexture redrawn each frame, not clickable). The minimap uses `baseX` and draws the camera box on both sides of the edge.

## Squad movement
- Water is annexable (for fisheries, `buildings/fishery.json`) but not accessible: squads enter it only after Navegação (`navigation` feature). `usePlayer().canEnter(player, terrain)` is the rule, used by `canMarch`, `getSquadAttacks`, `APP.attack`, `APP.moveSquad`, the IA (`isTarget`, `canWalk`) and the city panel. A squad on water can only be attacked by players that know Navegação.
- Squads raised in cities march **once per round** to an **adjacent** hex that is accessible, has no squad and is unowned or the player's own (`usePlayer().canMarch`). New squads start with `wasMoved: true`, so they march from the next round. Barbarians never march.
- Players (human and IA) move with `APP.marchSquad(player, from, to)`, which enforces the rules and returns false otherwise. `APP.moveSquad` skips the rules and is only for conquests (after a won battle or taking undefended land).
- On the map (`src/use/squads.ts`): a click on a ready squad selects it and highlights its marches (green) and attacks (red); a click on a highlight gives the order. A double click still opens the terrain panel. Moved squads are drawn faded until `runTerrainSets` resets `wasMoved` at the next round.

## Technology
`src/defines/technologies.json` (types in `src/types/technology.ts`), logic in `src/use/technology.ts`. Players keep `technologies` (ids); everybody starts with none.
- A technology costs science (paid at once, `research`) and needs its `requires` first. It unlocks `structures`, `units` and `features` (`advancedWalls`, `advancedAcademy`, `navigation`). Anything no technology unlocks is free: the spearman.
- A technology may also have `effects`, applied once when researched (`applyEffects`): `multiplier` (resource multipliers, e.g. Ferreiro +20% production) and `cityLimit` (Centro I, II and III, +1 city each, in a chain). Effects are not applied to `makePlayer`'s default technologies in tests.
- `isUnlocked(player, { kind, id })` guards the rules: `APP.setStructure` and `APP.recruitUnits` (any locked unit in the order refuses it). Trade routes need no technology: Comércio adds 2 to the route limit instead (`tradeRouteLimit` effect, read by `getTradeRouteBonus` in `useTrade().getRouteLimit`). Walls: `getWallLimit(player)` is 1 until Alvenaria (`advancedWalls` feature), then 5; `APP.upgradeWall` returns false above the limit. The city's military academy ("Militar"): `getAcademyLimit(player)` is 2 until Militarismo (`advancedAcademy` feature, needs Arquearia), then 5; `APP.upgradeMilitarAcademy` returns false above it, and the IA (`upgradeAcademy`) only picks cities below it. Navegação (`navigation` feature, needs Pesca) lets squads enter water. Lavoura (id `agriculture`) unlocks the farm. `tileYield` effects are read every round instead of applied once: `getTileYieldBonus(player, resource)` adds to each own hex already yielding at least 1 of the resource (`usePlayer().getTerritoryYield`, used by `getFood/getProduction` and recruit production; bare annexed land yields nothing). Agricultura (`advanced_agriculture`, needs Lavoura) gives +1 food, Metais Pesados (`heavy_metals`, needs Ferreiro and Engenharia) +1 production. `makePlayer` leaves `tileYield` technologies out of its defaults. Escrita unlocks the Academia (`academy`, `buildings/academy.json`). Educação (needs Escrita) unlocks no building: a `tileYield` of +1 science on every hex already making science (`getTerritoryYield` covers science too; the town hall adds no science). Unidade (`unity`, needs Escrita) unlocks the Altar (`altar`, `buildings/altar.json`): +5 influence on any annexed land but water.
- UI: the HUD button (`GameHUDTechnology.vue`, bottom left) opens `GameTechnologies.vue`, a tree laid out by `getTreeLayout()` (one column per tier from `getTier`, each technology on the average row of its requirements) with SVG lines from requirements to technologies: white once the technology is researched, grey before. Cards use `box-border` so their fixed height includes padding. The city panel greys out locked structures, unit inputs and trade routes with the technology they need.
- Research notice: at the start of each round (`game.next`, after `round++`) `checkResearchNotice()` compares `getAffordable(player)` with the last round's (`APP.research.affordable`); technologies that just became affordable join `APP.research.notice`, shown by `GameHUDResearchNotice.vue` above the Tecnologias button. Opening the technologies (the notice or the button) or its "×" dismisses it; a researched or no longer affordable technology leaves it. What is affordable when a game starts or is restored is not news.
- IA: `researchTechnologies` (each turn, after upkeep) buys what it can afford in `RESEARCH_ORDER`; recruiting and building skip what is locked.

## Player levels
The player's XP is kept between games in `useProfileStore` (`src/store/profile.ts`), saved in localStorage under `history:profile` (`history:profile:dev` in dev, so dev play never touches it); it is not reset with a game. Logic in `src/use/profile.ts`, numbers in `src/defines/levels.json`.
- Levels: `getLevel(xp)`; level L needs `firstLevelXp + (L - 1) × levelXpStep` more XP.
- `awardMatch(reason)` pays the game: `xpPerRound` for every round since `CYCLE.xpRound` (then set to the current round, and saved, so a game carried on later never pays the same rounds twice; an older save starts from its round), and when the game ended (`endGame`, `reason: 'end'`) also the outcome (victory or participation), `perCity` for the human's cities and `perEmpireDefeated`. The IA difficulty multiplies it (`difficulty`). A game left before its end pays its rounds (`reason: 'interrupt'`): "Menu principal" (`useStart().exit`, with a toast) and closing the page (`pagehide`).
- UI: `GameProfileLevel.vue` (level, XP bar, next reward) on the new game screen and on the result screen, whose "Experiência" block lists the award (`PROFILE.lastAward`, cleared when a game starts) and a level-up line.
- Rewards: `rewards` in `levels.json` (`HistoryLevelReward`: `level`, `kind` nation or biome, `id`, `name`). Level 5 unlocks the Caravaneira nation (`caravan`: `routeInfluence` +50 influence for every route it opens, paid in `useTrade().createRoute`; `routeGold` +2 gold a round on each of its routes, in `getTradeBonus`; +1 trade route). Level 10 unlocks the Erudita nation (`scholar`: +25% science; `researchCost` 0.8, so `useTechnology().getResearchCost(player, id)` is what `canResearch`, `research` and the tree show; `startTechnology` Escrita, given by `applyNation` through `useTechnology().grant`). The new game screen greys out a locked nation ("Libera no nível N") and falls back to Agrária if a locked one was picked; IAs never draw a level nation (`getRandomNationId`). `isRewardUnlocked(kind, id)` (true for anything not listed), `getUnlockedRewards`, `getNextRewards`: gate exclusive nation powers and new biomes with these.

## Wonders
`src/use/wonders.ts`, the list in `src/defines/wonders.json` (`HistoryWonder`: name, description, `bonuses` of food, production, science, influence or gold per round). A hex holds one in `terrain.wonder` (kept in saves).
- Placement: `map.create` calls `placeWonders` on a new map (not on a restored one): `MAP_SIZES[size].wonders` (Pequeno 1, Médio 2, Grande 4, Gigante 6) different wonders on random free land (not water), `WONDER_SPACING` (3) steps apart. A wonder hex is not colonizable, so nobody starts or founds a city on it, and `canPlaceStructure` refuses buildings there.
- Bonus: `getWonderBonus(player, resource)` sums the wonders the player owns (annexed or taken); `getFood/getProduction/getScience/getInfluence` and `getGoldIncome` add it each round, after the multipliers. The bonus follows the hex's owner.
- Look: `map.drawWonder` puts a golden monument (`public/icons/wonder.svg`, alias `icon_wonder`) and the name on the hex; the minimap draws a gold diamond once the hex was seen; the terrain panel shows `GameTerrainInfoWonder.vue`; the result screen counts each empire's wonders.
- IA: `getTerrainValue` adds 20 for a wonder, so it annexes them first.

## Gold
`src/use/gold.ts`, prices in `src/defines/gold.json`. `player.gold` (optional: older saves count 0; human and IAs start with `start`, barbarians with none).
- Income: every living empire gets `basePerRound` (3) each round (barbarians none), and both ends of a trade route get more (`trade.json` `origin.gold` 3 for the sender, `destination.gold` 2 for the receiver, through `getTradeBonus`); Every building costs `structureUpkeep` (1) gold a round (`getStructureUpkeep`), taken from `getGoldIncome`, which may go negative. `game.runActions` calls `collectGold`, which adds the income but never takes the stock below 0 (no debt: a broke empire just cannot buy or rush). The HUD header shows the net income (red when negative); the terrain panel notes the upkeep where buildings are built and on each built one.
- Rushing training: `rushOrder(player, order)` pays `getRushCost` (the missing production × `rushPerProduction`) and finishes the order now (`useRecruit().completeOrder`); no gold is spent when the units cannot be delivered (an enemy holds the city) or the order is someone else's. Button "Adiantar" in the city's recruit panel.
- Buying buildings: `APP.buyStructure(player, type, terrain)` pays `getStructureGoldCost` (food + production of the building, nation discount included, × `structurePerResource`) instead of food and production. It shares `APP.canPlaceStructure` with `setStructure`: the technology must be researched, own annexed land, no city, a terrain the building fits. A gold button sits by each building in the terrain panel.
- IA: `spendGold` (after `buildStructures`) rushes the orders of threatened cities, then buys buildings it can pay for.

## Nations
`src/defines/nations.json` lists the nation types, each with three bonuses (types in `src/types/nation.ts`). The human picks one on the new game screen (`OPTIONS.game.player.nation`); each IA gets a random one in `game.start`; barbarians have none.
- `useNation().applyNation(player, id)` sets `player.nation` and applies the stat bonuses at creation: `multiplier` (resource multipliers), `influenceBase`, `militaryCapability`, `cityLimit`.
- The other bonuses are read with `useNation().getBonus(player, type)` where the rule runs: `annexPerRound` (`APP.canAnnexThisRound`), `tradeRoutes` (`useTrade().getRouteLimit`), `annexCost` (`APP.getAnnexCost` and `APP.getAnnexFoodCost`), `structureCost` (`usePlayer().getStructureCost(type, player)`, also used by the panel and the IA), `attack` and `defense` (damage in `BATTLE.runBattles`), `researchCost` (`useTechnology().getResearchCost`). `startTechnology` is applied at creation like the stat bonuses. Factors for `annexCost`/`structureCost`/`attack`/`defense`/`researchCost` multiply (1 without a bonus); the rest add up (0).

## Trade routes
`src/use/trade.ts`, routes in `APP.tradeRoutes` (`HistoryTradeRoute`: origin and destination city ids and owners), bonuses in `src/defines/trade.json`.
- A city opens a route to a city of another player both sides have met (each has the other in `players.known`; `isPartner`) and is not at war with (no barbarians). An IA can know the human one way (`meetNeighbours`) before the human met it: until then it neither opens a route to the human nor receives one. **Each city takes part in one route at most**, as origin or destination.
- Anyone may open routes, no technology needed. A player opens at most `routesPerPlayer` (2) routes, plus the `tradeRoutes` nation bonus (Mercantil +2) and Comércio (+2). Only routes it opened count (`getOpenedRoutes`), not routes others open to its cities. The HUD shows opened/limit.
- Each round the origin's owner gets `origin` food/production and the destination's owner `destination` (added in `usePlayer().getFood/getProduction` via `getTradeBonus`). Trade partners also get `OPINION_PER_ROUND.TRADE`.
- War between the owners cancels their routes (`diplomacy.declareWar` → `cancelRoutesBetween`); `validateRoutes()` (each round in `next()`) drops routes whose cities fell or changed hands, and `getTradeBonus` ignores them right away.
- The human opens or cancels routes in the city panel (`GameTerrainInfoTrade.vue`); IAs open them in `runTurn` (`openTradeRoutes`: allies first, then by opinion, never with negative opinion). The human's own routes (also those an IA opened to it, even with the IA's city out of sight) and routes with both cities visible are drawn as gold lines on a `type: 'routes'` layer above the hexes (`map.isRouteShown`).

## Diplomacy
`src/use/diplomacy.ts`. Every player has `opinions` (-100 to 100) of the others; the relation is `neutral`, `ally` (`players.allies`) or `enemy` (`players.enemies`). Barbarians are always enemies and have no opinions. Limits and amounts are the `OPINION` and `OPINION_PER_ROUND` constants.
- **Events:** attacking a squad or land declares war (`APP.declareWar` → `diplomacy.declareWar`): both become enemies, an alliance between them ends, the defender and its allies think worse of the attacker. Annexing next to someone (`onAnnex`) and taking their land (`onLandTaken`) also cost opinion.
- **Each round** (`runRound`, after the battles): between players that met, opinion drifts by `getOpinionModifiers` (no border +, border -, war with/without battles, alliance, common enemy). Then IAs make peace or ally on their own when both opinions pass the limits, and an IA breaks an alliance (also with the human) when its opinion falls too low.
- **Human:** the HUD player cards show the relation dot and the IA's opinion of the human; a click opens `GameDiplomacy.vue` to propose peace or an alliance (the IA accepts by opinion, `canAcceptPeace` / `canAcceptAlliance`) or break an alliance.

## AI
`useIA().runTurn(player)` plays one living, non-barbarian IA player per round, in this order:
1. **Upkeep:** dismiss units (highest upkeep first) if food or production would go negative this round.
2. **War:** after `graceTurns`, declare war on the weakest neighbour it dislikes (opinion at most `OPINION.WAR`) when its own army is `warRatio` times stronger. One war at a time; barbarians are always hostile.
3. **Expansion:** annex the best adjacent territory (one per round, like every player), paying influence and food while keeping the food reserve.
4. **Defense:** build walls up to `wallLevelWhenThreatened` (capped by `getWallLimit`) in cities with hostile squads next to them.
5. **Recruitment:** order units in every city that is not already training, filling the military capacity (2 spearmen : 1 archer, catapults when there is room; units in training count) without dropping below the reserves (unless threatened) or making income per round negative (counting the upkeep of units in training).
6. **Development:** found cities (not next to another city), farms on plains, lumber camps on forests, town hall upgrades, academy upgrades when the army is near capacity. While it has a spot for a new city (`getColonizeSpot`), it saves food for it: no annexing below `COLONIZE_FOOD` + reserve, no building on the spot, no town hall/academy upgrades and recruiting only in threatened cities.
7. **Squads:** attack a neighbouring target if `attackRatio` times stronger (cities first), hold a threatened city, otherwise march one step (BFS) toward the closest target once at least `minSquadToMove` weight.

Difficulty: the new game screen sets `OPTIONS.game.difficulty` (Fraca `weak`, Média `medium` — the default, Forte `strong`; kept in saves). `getPersonality` merges `factors/default.json`, the IA type, then `factors/difficulty.json` for that level (medium changes nothing; weak waits longer, needs a bigger edge and bigger squads; strong goes to war from round 5 with a 1.1 edge, attacks at even strength, moves 4-weight squads, builds level 3 walls). Barbarians ignore it.

AI actions go through the same store actions as the human (`annex`, `createCity`, `recruitUnits`, `moveSquad`, `attack`...). `APP.declareWar` asks the human with `confirm()` but lets the IA decide; the battle window only opens for the human's own attacks.
