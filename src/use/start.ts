import { Application, Assets } from 'pixi.js'
import { Viewport } from 'pixi-viewport'
import { EffectScope, effectScope, markRaw } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useApplicationStore } from '../store/application'
import { useGame } from './game'
import { useCycleState } from '../store/cycle'
import { useDefines } from './defines'
import { STRUCTURE_TYPES } from '../store/application'
import { HistorySave, useSave } from './save'
import { useGlobalStore } from '../store/global'
import { useProfile } from './profile'
import { useMarvels } from './marvels'
import { useNaturals } from './naturals'
import { useProfileStore } from '../store/profile'
import { useToast } from 'vue-toastification'
import { isMobileScreen } from './screen'

/** Map zoom limits (pinch on touch screens) and the starting zoom on phones. */
export const MIN_MAP_ZOOM = 0.3
export const MAX_MAP_ZOOM = 1.5
export const MOBILE_MAP_ZOOM = 0.55

/**
 * The running game's watchers (map redraws) and window listeners. They are
 * made outside any component, so they live in this scope and stop with it
 * when the game is left; otherwise they would keep redrawing a map that is
 * gone.
 */
let scope: EffectScope | null = import.meta.hot?.data.scope ?? null

// a hot reload (dev) evaluates this module again: hand the running game's
// scope to the new copy, so exit() can still stop it
if (import.meta.hot)
  import.meta.hot.dispose((data) => {
    data.scope = scope
  })

export const useStart = () => {
  const APP = useApplicationStore()
  const CYCLE = useCycleState()

  const game = useGame()

  /** Starts a new game, or carries on `save` (a restored auto-save). */
  const create = async (save?: HistorySave) => {
    // a new game shows only its own XP on the result screen
    useProfileStore().lastAward = null

    scope?.stop()
    const gameScope = effectScope(true)
    scope = gameScope

    const app = new Application()

    await app.init({
      antialias: true,
      resolution: devicePixelRatio,
      autoDensity: true,
      backgroundAlpha: 0.75,
      width: window.innerWidth,
      height: window.innerHeight,
    })

    await Assets.load([
      { alias: 'icon_production', src: '/icons/production.svg' },
      { alias: 'icon_food', src: '/icons/food.svg' },
      { alias: 'icon_unit', src: '/icons/unit.svg' },
      { alias: 'icon_castle', src: '/icons/castle.svg' },
      // a barbarian camp, drawn instead of the castle
      { alias: 'icon_camp', src: '/icons/camp.svg' },
      { alias: 'icon_wonder', src: '/icons/wonder.svg' },
      { alias: 'icon_fragment', src: '/icons/fragment.svg' },
      // natural resources (public/icons/naturals)
      ...useNaturals()
        .getNaturals()
        .map((n) => ({
          alias: `natural_${n.id}`,
          src: `/icons/naturals/${n.id}.svg`,
        })),
      // one badge per marvel (public/icons/marvels)
      ...useMarvels()
        .getMarvels()
        .map((m) => ({
          alias: `marvel_${m.id}`,
          src: `/icons/marvels/${m.id}.svg`,
        })),
      // map badges of the buildings (scripts/generate-structure-icons.mjs)
      ...STRUCTURE_TYPES.map((type) => ({
        alias: `structure_${type}`,
        src: `/icons/structures/${type}.svg`,
      })),
      ...useDefines().getAllTerrainTextures(),
    ])

    const viewport = new Viewport({
      screenWidth: window.innerWidth,
      screenHeight: window.innerHeight,
      worldWidth: 999999999,
      worldHeight: 999999999,
      events: app.renderer.events,
    })

    app.stage.addChild(viewport)

    // drag to move; on touch screens two fingers zoom (within limits)
    viewport
      .drag()
      .pinch()
      .clampZoom({ minScale: MIN_MAP_ZOOM, maxScale: MAX_MAP_ZOOM })

    // a phone sees more of the map at once: the hexes are drawn for desktop
    if (isMobileScreen()) viewport.setZoom(MOBILE_MAP_ZOOM, true)

    document.querySelector('#game')?.appendChild(app.canvas)

    APP.context = markRaw(app)
    APP.viewport = markRaw(viewport)

    gameScope.run(() => {
      useEventListener('resize', () => {
        app.renderer.resize(window.innerWidth, window.innerHeight)
        viewport.resize(window.innerWidth, window.innerHeight)
      })

      if (save) game.restore(save)
      else game.start()

      CYCLE.started = true

      // auto-save (production only): right away, so a new game replaces the
      // old save, and whenever the page is hidden or closed, which keeps the
      // moves made during the current round
      const autoSave = useSave()
      autoSave.save()
      useEventListener(document, 'visibilitychange', () => {
        if (document.visibilityState === 'hidden') autoSave.save()
      })
      // closing the page leaves the game: its new rounds pay XP
      useEventListener(window, 'pagehide', () => {
        awardInterrupted()
        autoSave.save()
      })
    })
  }

  /**
   * A game left before its end still pays XP for its new rounds. The round
   * is remembered (and saved), so carrying the game on later never pays the
   * same rounds twice.
   */
  const awardInterrupted = () => {
    if (!CYCLE.started || !CYCLE.exists || CYCLE.result) return

    const award = useProfile().awardMatch('interrupt')

    if (award) useToast().info(`+${award.total} XP pela partida`)
  }

  /** Stops the game's watchers and listeners and removes the Pixi canvas. */
  const teardown = () => {
    scope?.stop()
    scope = null

    // the display objects go; the loaded textures stay cached for next game
    APP.context?.destroy(true, { children: true })
  }

  /**
   * Leaves the game for the main menu. The game is auto-saved first (in
   * production), so the menu offers to continue it; pass `save: false` when
   * the game is over.
   */
  const exit = ({ save = true }: { save?: boolean } = {}) => {
    awardInterrupted()

    if (save) useSave().save()

    teardown()
    useGlobalStore().reset()
  }

  return { create, exit }
}
