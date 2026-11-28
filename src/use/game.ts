import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { useOptionsState } from '../store/options'
import { HistoryPlayer } from '../types/player'
import { useMap } from './map'
import { usePlayer } from './player'
import { useUtils } from './utils'
import { useIA } from './ia'
import { computed, watch } from 'vue'
import { useEvents } from './events'
import { watchThrottled } from '@vueuse/core'
import { useBattleStore } from '../store/battle'
import { useToast } from 'vue-toastification'
import { useNProgress } from '@vueuse/integrations/useNProgress'
import { useSquads } from './squads'
import { useDiplomacy } from './diplomacy'
import { useNation } from './nation'
import { useTrade } from './trade'
import { useRecruit } from './recruit'
import { useTechnology } from './technology'
import { HistorySave, useSave } from './save'
import { GOLD_DEFINE, useGold } from './gold'

export const useGame = () => {
  const APP = useApplicationStore()
  const OPTIONS = useOptionsState()
  const CYCLE = useCycleState()
  const BATTLE = useBattleStore()

  const utils = useUtils()
  const map = useMap()
  const player = usePlayer()
  const ia = useIA()
  const nation = useNation()
  const events = useEvents()
  const toast = useToast()
  const progress = useNProgress()

  const start = () => {
    map.create(OPTIONS.map)

    const human: HistoryPlayer = {
      name: OPTIONS.game.player.name,
      color: OPTIONS.game.player.color,
      isIA: false,
      isAlive: true,
      isBarbarian: false,
      players: {
        known: [],
        allies: [],
        enemies: [],
      },
      opinions: {},
      technologies: [],
      resources: {
        influence: 5,
        food: 30,
        production: 30,
        science: 2,
        multipliers: {
          influence: 1.0,
          food: 1.0,
          production: 1.0,
          science: 1.0,
        },
      },
      militaryCapability: 0,
      cityLimit: 1,
      influenceBase: 8,
      gold: GOLD_DEFINE.start,
    }

    nation.applyNation(human, OPTIONS.game.player.nation)
    APP.setNewPlayer(human)

    for (let i = 0; i < OPTIONS.game.barbarians; i++) {
      APP.setNewPlayer({
        name: `Bárbaros ${i + 1}`,
        color: '#4A341C',
        isIA: 'barbarian',
        isBarbarian: true,
        isAlive: true,
        players: {
          known: [],
          allies: [],
          enemies: [],
        },
        opinions: {},
        technologies: [],
        resources: {
          influence: 5,
          food: 30,
          production: 30,
          science: 2,
          multipliers: {
            influence: 1.0,
            food: 1.0,
            production: 1.0,
            science: 1.0,
          },
        },
        militaryCapability: 0,
        cityLimit: 3,
        influenceBase: 3,
      })
    }

    for (let i = 1; i < OPTIONS.game.playersCount; i++) {
      const computer: HistoryPlayer = {
        name: `Player ${i + 1}`,
        color: utils.getRandomColor(),
        isIA: 'default',
        isBarbarian: false,
        isAlive: true,
        players: {
          known: [],
          allies: [],
          enemies: [],
        },
        opinions: {},
        technologies: [],
        resources: {
          influence: 5,
          food: 30,
          production: 30,
          science: 2,
          multipliers: {
            influence: 1.0,
            food: 1.0,
            production: 1.0,
            science: 1.0,
          },
        },
        militaryCapability: 0,
        cityLimit: 3,
        influenceBase: 8,
        gold: GOLD_DEFINE.start,
      }

      nation.applyNation(computer, nation.getRandomNationId())
      APP.setNewPlayer(computer)
    }

    show()
  }

  /** Draws the map state, centres the camera on the capital, starts redraws. */
  const show = () => {
    // what is affordable at the start is not news
    APP.research.affordable = useTechnology().getAffordable(APP.player)

    map.load()

    // start with the camera on the human's capital
    const [capital] = player.getCityTerritories(APP.player)
    if (capital) map.focusOn(capital)

    watchers()
  }

  /** Carries on a saved game: the same map, players, battles and round. */
  const restore = (save: HistorySave) => {
    OPTIONS.map = { ...save.options.map }
    OPTIONS.game = {
      ...save.options.game,
      player: { ...save.options.game.player },
    }

    map.create(OPTIONS.map, save.application.terrain)
    useSave().apply(save)

    show()
  }

  const next = () => {
    if (!CYCLE.exists) {
      toast.error('O jogo já terminou!')

      return
    }

    progress.start()

    runEvents()

    BATTLE.runBattles()

    useDiplomacy().runRound()
    useTrade().validateRoutes()
    // cities put their production into the units they are training
    useRecruit().runRecruitment()

    APP.IA.forEach((p) => {
      ia.runTurn(p)

      runActions(p)
    })

    runActions(APP.player as HistoryPlayer)

    CYCLE.round++

    // the new round: tell the human what it can now research
    useTechnology().checkResearchNotice()

    runTerrainSets()

    BATTLE.showPlayerRoundBattles()

    // auto-save at the end of every round (production builds only)
    useSave().save()

    if (progress.isLoading) progress.done()
  }

  const runEvents = () => {
    events.setKnownPlayers()
    events.defeatedPlayer()
  }

  const runActions = (p: HistoryPlayer) => {
    p.resources.food += player.getFood(p)
    p.resources.production += player.getProduction(p)
    p.resources.influence += player.getInfluence(p)
    p.resources.science += player.getScience(p)
    // trade routes pay gold to both their ends
    p.gold = (p.gold ?? 0) + useGold().getGoldIncome(p)
  }

  const runTerrainSets = () => {
    useSquads().deselect()

    APP.terrain.forEach((tr) => {
      if (!tr.units) return

      // every squad may march again; redraw it without the "moved" fade
      tr.units.wasMoved = false
      APP.setSquadSprite(tr)
    })
  }

  const watchers = () => {
    watchThrottled(
      APP.terrain,
      () => {
        map.load()
      },
      { deep: true, throttle: 500 }
    )

    watch(
      computed(() => CYCLE.round),
      () => {
        map.load()
      }
    )

    // redraw the trade route lines when a route opens or closes
    watch(
      () => APP.tradeRoutes.length,
      () => {
        map.load()
      }
    )
  }

  return { start, restore, next }
}
