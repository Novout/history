import EVENTS_DEFINE from '../defines/events.json'
import { useApplicationStore } from '../store/application'
import { useCycleState } from '../store/cycle'
import { HistoryResourcesType, HistoryTerrain } from '../types/map'
import { HistoryPlayer } from '../types/player'
import { HistoryRandomEvent } from '../types/randomEvent'
import { useDefines } from './defines'
import { useDiplomacy } from './diplomacy'
import { usePlayer } from './player'

export const EVENTS = EVENTS_DEFINE.events as HistoryRandomEvent[]

const SQUAD_TYPES = ['spearman', 'archer', 'catapult', 'dragon'] as const

const RESOURCE_NAMES: Record<HistoryResourcesType, string> = {
  food: 'comida',
  production: 'produção',
  science: 'ciência',
  influence: 'influência',
}

/**
 * Random events: after a few rounds, every living empire may be struck each
 * round by a good or a bad event (`src/defines/events.json`). The human is
 * told in a card on the HUD (`APP.eventNotice`).
 */
export const useRandomEvents = () => {
  const APP = useApplicationStore()
  const CYCLE = useCycleState()
  const player = usePlayer()

  /** Later events are bigger: +100% every `scalePerRounds` rounds. */
  const getScale = () => 1 + CYCLE.round / EVENTS_DEFINE.scalePerRounds

  const getSquads = (p: HistoryPlayer) =>
    player
      .getUnitsTerritories(p)
      .filter((t) => !t.units!.inCombat && player.getUnitsCountInTerrain(t) > 0)

  /** A city the volunteers can join: no other squad and no battle there. */
  const getHost = (p: HistoryPlayer): HistoryTerrain | undefined =>
    player
      .getCityTerritories(p)
      .find((t) => !t.units || (t.units.owner === p.name && !t.units.inCombat))

  /** Whether the event would change anything for this empire. */
  const fits = (p: HistoryPlayer, event: HistoryRandomEvent): boolean => {
    switch (event.kind) {
      case 'resource':
        return event.value > 0 || p.resources[event.resource!] >= 1
      case 'gold':
        return event.value > 0 || (p.gold ?? 0) >= 1
      case 'units':
        return !!getHost(p)
      case 'plague':
        return getSquads(p).length > 0
      case 'opinion':
        return p.players.known.length > 0
    }
  }

  /**
   * Applies the event to the empire and returns what it did, in Portuguese.
   * Losses never take a stock below zero.
   */
  const apply = (p: HistoryPlayer, event: HistoryRandomEvent): string => {
    switch (event.kind) {
      case 'resource': {
        const key = event.resource!
        const wanted = Math.round(event.value * getScale())
        const change = Math.max(wanted, -Math.floor(p.resources[key]))

        p.resources[key] += change

        return `${change > 0 ? '+' : ''}${change} de ${RESOURCE_NAMES[key]}`
      }
      case 'gold': {
        const wanted = Math.round(event.value * getScale())
        const change = Math.max(wanted, -Math.floor(p.gold ?? 0))

        p.gold = (p.gold ?? 0) + change

        return `${change > 0 ? '+' : ''}${change} de ouro`
      }
      case 'units': {
        const host = getHost(p)

        if (!host) return ''

        const count = Math.round(event.value * getScale())

        if (!host.units) {
          const units = useDefines().getUnits()

          units.owner = p.name
          units.squad = useDefines().getRandomSquadName()
          APP.setSquad(host, units)
        }

        APP.terrain[host.id].units!.spearman.count += count
        APP.setSquadSprite(APP.terrain[host.id])

        return `+${count} lanceiros em ${host.city!.name}`
      }
      case 'plague': {
        let lost = 0

        getSquads(p).forEach((t) => {
          SQUAD_TYPES.forEach((type) => {
            const unit = t.units![type]
            const dead = Math.floor(unit.count * -event.value)

            unit.count -= dead
            lost += dead
          })
          APP.setSquadSprite(t)
        })

        return lost > 0
          ? `${lost} soldados perdidos`
          : 'Suas tropas resistiram sem perdas'
      }
      case 'opinion': {
        p.players.known.forEach((name) => {
          const other = player.getPlayer(name)

          if (other && !other.isBarbarian)
            useDiplomacy().changeOpinion(other, p.name, event.value)
        })

        return `${event.value > 0 ? '+' : ''}${event.value} na opinião dos impérios conhecidos sobre você`
      }
    }
  }

  /** One event picked among those that would matter to the empire. */
  const pick = (p: HistoryPlayer): HistoryRandomEvent | undefined => {
    const pool = EVENTS.filter((e) => fits(p, e))

    return pool[Math.floor(Math.random() * pool.length)]
  }

  /** The round's events, for every living empire (never barbarians). */
  const runRandomEvents = () => {
    // last round's news is old
    APP.eventNotice = null

    if (CYCLE.round < EVENTS_DEFINE.fromRound) return

    const empires = [APP.player, ...APP.IA].filter(
      (p): p is HistoryPlayer => !!p && p.isAlive && !p.isBarbarian
    )

    empires.forEach((p) => {
      if (Math.random() >= EVENTS_DEFINE.chance) return

      const event = pick(p)

      if (!event) return

      const effect = apply(p, event)

      if (p.name === APP.player?.name)
        APP.eventNotice = {
          name: event.name,
          description: event.description,
          effect,
          good: event.value > 0,
        }
    })
  }

  return { getScale, fits, apply, pick, runRandomEvents }
}
