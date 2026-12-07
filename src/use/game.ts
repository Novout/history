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
import { useConstruction } from './construction'
import { useTechnology } from './technology'
import { HistorySave, useSave } from './save'
import { GOLD_DEFINE, useGold } from './gold'
import START_DEFINE from '../defines/start.json'
import { BARBARIAN_COLOR, getDistinctColor } from './colors'
import { useHandicap } from './handicap'
import { useVictory } from './victory'
import { useRandomEvents } from './randomEvents'
import { useCulture } from './culture'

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

  /**
   * An empire as it starts the game, the human's and the IAs' alike
   * (`src/defines/start.json`): only their nations make them differ.
   */
  const makeEmpire = (
    values: Pick<HistoryPlayer, 'name' | 'color' | 'isIA'>
  ): HistoryPlayer => ({
    ...values,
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
      ...START_DEFINE.resources,
      multipliers: {
        influence: 1.0,
        food: 1.0,
        production: 1.0,
        science: 1.0,
      },
    },
    militaryCapability: START_DEFINE.militaryCapability,
    cityLimit: START_DEFINE.cityLimit,
    influenceBase: START_DEFINE.influenceBase,
    gold: GOLD_DEFINE.start,
  })

  const start = () => {
    map.create(OPTIONS.map)

    const human = makeEmpire({
      name: OPTIONS.game.player.name,
      color: OPTIONS.game.player.color,
      isIA: false,
    })

    nation.applyNation(human, OPTIONS.game.player.nation)
    nation.applyLeader(human, OPTIONS.game.player.leader)
    APP.setNewPlayer(human)

    for (let i = 0; i < OPTIONS.game.barbarians; i++) {
      APP.setNewPlayer({
        name: `Bárbaros ${i + 1}`,
        color: BARBARIAN_COLOR,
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

    const taken = [human.color, BARBARIAN_COLOR]

    for (let i = 1; i < OPTIONS.game.playersCount; i++) {
      const computer = makeEmpire({
        name: `Player ${i + 1}`,
        // far from the human's, the barbarians', the other IAs' and the
        // terrain's colours: whose hex it is stays clear
        color: getDistinctColor(taken),
        isIA: 'default',
      })

      // the difficulty (1-5) scales the IAs' starting stock too
      const factor = useHandicap().getResourceFactor(computer)
      ;(['food', 'production', 'influence', 'science'] as const).forEach(
        (r) =>
          (computer.resources[r] = Math.round(computer.resources[r] * factor))
      )
      computer.gold = Math.round((computer.gold ?? 0) * factor)

      taken.push(computer.color)
      nation.applyNation(computer, nation.getRandomNationId())
      // each IA its own historical leader, never the human's
      nation.applyLeader(
        computer,
        nation.getRandomLeaderId([
          OPTIONS.game.player.leader,
          ...APP.IA.map((p) => p.leader),
        ])
      )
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
    // and buildings under way get their work
    useConstruction().runConstructions()

    APP.IA.forEach((p) => {
      ia.runTurn(p)

      runActions(p)
    })

    runActions(APP.player as HistoryPlayer)

    // the round's income may have made someone rich enough to win
    useVictory().checkVictories()

    CYCLE.round++

    // fortune and misfortune of the new round
    useRandomEvents().runRandomEvents()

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
    // the difficulty (1-5) scales what the IA empires earn
    const { scaleGain } = useHandicap()

    p.resources.food += scaleGain(p, player.getFood(p))
    p.resources.production += scaleGain(p, player.getProduction(p))
    p.resources.influence += scaleGain(p, player.getInfluence(p))
    p.resources.science += scaleGain(p, player.getScience(p))
    p.culture = (p.culture ?? 0) + scaleGain(p, useCulture().getIncome(p))
    // trade, wonders and the base, minus building upkeep (never below 0)
    useGold().collectGold(p)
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

  return { start, restore, next, makeEmpire }
}
