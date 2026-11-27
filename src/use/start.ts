import { Application, Assets } from 'pixi.js'
import { Viewport } from 'pixi-viewport'
import { markRaw } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useApplicationStore } from '../store/application'
import { useOptionsState } from '../store/options'
import { useGame } from './game'
import { useCycleState } from '../store/cycle'

export const useStart = () => {
  const APP = useApplicationStore()
  const OPTIONS = useOptionsState()
  const CYCLE = useCycleState()

  const game = useGame()

  const create = async () => {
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
      '/textures/plain.jpg',
      '/textures/forest.jpg',
      '/textures/snow.jpg',
      '/textures/tundra.jpg',
    ])

    const viewport = new Viewport({
      screenWidth: window.innerWidth,
      screenHeight: window.innerHeight,
      worldWidth: 999999999,
      worldHeight: 999999999,
      events: app.renderer.events,
    })

    app.stage.addChild(viewport)

    viewport.drag()

    document.querySelector('#game')?.appendChild(app.canvas)

    useEventListener('resize', () => {
      app.renderer.resize(window.innerWidth, window.innerHeight)
      viewport.resize(window.innerWidth, window.innerHeight)
    })

    APP.context = markRaw(app)
    APP.viewport = markRaw(viewport)

    game.start()

    CYCLE.started = true
  }

  const destroy = () => {
    APP.context?.destroy(true)

    APP.$reset()
    OPTIONS.$reset()
  }

  return { create, destroy }
}
