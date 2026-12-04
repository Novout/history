import TECHNOLOGIES_DEFINE from '../defines/technologies.json'
import { HistoryPlayer } from '../types/player'
import { useApplicationStore } from '../store/application'
import { useNation } from './nation'
import { HistoryResourcesType } from '../types/map'
import {
  HistoryTechnology,
  HistoryTechnologyId,
  HistoryUnlockable,
} from '../types/technology'

const TECHNOLOGIES = TECHNOLOGIES_DEFINE as HistoryTechnology[]

/** Wall levels: none until Alvenaria, which opens all of them. */
export const BASE_WALL_LEVEL = 0
export const MAX_WALL_LEVEL = 5

/** Military academy levels: up to 2 for anyone; Militarismo opens the rest. */
export const BASE_ACADEMY_LEVEL = 2
export const MAX_ACADEMY_LEVEL = 5

/**
 * Technologies: researched with science, they unlock structures, units and
 * features (trade routes). Anything no technology unlocks is free (the
 * spearman).
 */
export const useTechnology = () => {
  const getTechnologies = (): HistoryTechnology[] => TECHNOLOGIES

  const getTechnology = (id: HistoryTechnologyId) =>
    TECHNOLOGIES.find((t) => t.id === id)

  const hasTechnology = (
    p: HistoryPlayer | null | undefined,
    id: HistoryTechnologyId
  ) => !!p?.technologies?.includes(id)

  /** The technology that unlocks something, if any. */
  const getRequiredTechnology = (
    unlockable: HistoryUnlockable
  ): HistoryTechnology | undefined =>
    TECHNOLOGIES.find((t) => {
      switch (unlockable.kind) {
        case 'structure':
          return t.unlocks.structures.includes(unlockable.id)
        case 'unit':
          return t.unlocks.units.includes(unlockable.id)
        case 'feature':
          return t.unlocks.features.includes(unlockable.id)
        case 'marvel':
          return !!t.unlocks.marvels?.includes(unlockable.id)
      }
    })

  const isUnlocked = (
    p: HistoryPlayer | null | undefined,
    unlockable: HistoryUnlockable
  ): boolean => {
    const technology = getRequiredTechnology(unlockable)

    return !technology || hasTechnology(p, technology.id)
  }

  /** Not researched yet and every requirement researched. */
  const isAvailable = (p: HistoryPlayer | null, id: HistoryTechnologyId) => {
    const technology = getTechnology(id)

    return (
      !!p &&
      !!technology &&
      !hasTechnology(p, id) &&
      technology.requires.every((r) => hasTechnology(p, r))
    )
  }

  /**
   * Science the player pays for a technology: its cost times the nation's
   * `researchCost` (Erudita), at least 1.
   */
  const getResearchCost = (
    p: HistoryPlayer | null | undefined,
    id: HistoryTechnologyId
  ): number => {
    const cost = getTechnology(id)?.cost ?? 0

    return Math.max(
      1,
      Math.round(cost * useNation().getBonus(p, 'researchCost'))
    )
  }

  const canResearch = (p: HistoryPlayer | null, id: HistoryTechnologyId) =>
    isAvailable(p, id) && p!.resources.science >= getResearchCost(p, id)

  /**
   * Gives a technology without paying for it (a nation's starting
   * technology), with its lasting bonuses.
   */
  const grant = (p: HistoryPlayer, id: HistoryTechnologyId) => {
    const technology = getTechnology(id)

    if (!technology || hasTechnology(p, id)) return

    p.technologies = [...(p.technologies ?? []), id]
    applyEffects(p, technology)
  }

  /** Pays the science and learns the technology. */
  /** Gives the player the lasting bonuses of a technology. */
  const applyEffects = (p: HistoryPlayer, technology: HistoryTechnology) => {
    technology.effects?.forEach((effect) => {
      switch (effect.type) {
        case 'multiplier':
          p.resources.multipliers[effect.resource] += effect.value
          break
        case 'cityLimit':
          p.cityLimit += effect.value
          break
        // read every round by getTileYieldBonus, nothing to keep
        case 'tileYield':
        case 'tradeRouteLimit':
        case 'perRound':
          break
      }
    })
  }

  const research = (
    p: HistoryPlayer | null,
    id: HistoryTechnologyId
  ): boolean => {
    if (!canResearch(p, id)) return false

    const technology = getTechnology(id)!

    p!.resources.science -= getResearchCost(p, id)
    p!.technologies = [...(p!.technologies ?? []), id]

    // researched: no longer news
    const APP = useApplicationStore()
    APP.research.notice = APP.research.notice.filter((n) => n !== id)

    applyEffects(p!, technology)

    return true
  }

  /**
   * Extra yield of a resource on each of the player's hexes that already
   * yield at least 1 of it (Agricultura, Metais Pesados).
   */
  const getTileYieldBonus = (
    p: HistoryPlayer | null | undefined,
    resource: HistoryResourcesType
  ): number =>
    TECHNOLOGIES.filter((t) => hasTechnology(p, t.id)).reduce(
      (sum, t) =>
        sum +
        (t.effects ?? []).reduce(
          (s, e) =>
            e.type === 'tileYield' && e.resource === resource ? s + e.value : s,
          0
        ),
      0
    )

  /**
   * A flat amount of a resource the player's technologies give every round
   * (Escrita: +0.5 science).
   */
  const getPerRoundBonus = (
    p: HistoryPlayer | null | undefined,
    resource: HistoryResourcesType
  ): number =>
    TECHNOLOGIES.filter((t) => hasTechnology(p, t.id)).reduce(
      (sum, t) =>
        sum +
        (t.effects ?? []).reduce(
          (s, e) =>
            e.type === 'perRound' && e.resource === resource ? s + e.value : s,
          0
        ),
      0
    )

  /** More trade routes the player may open, from its technologies (Comércio). */
  const getTradeRouteBonus = (p: HistoryPlayer | null | undefined): number =>
    TECHNOLOGIES.filter((t) => hasTechnology(p, t.id)).reduce(
      (sum, t) =>
        sum +
        (t.effects ?? []).reduce(
          (s, e) => (e.type === 'tradeRouteLimit' ? s + e.value : s),
          0
        ),
      0
    )

  /** Technologies the player can research right now (enough science). */
  const getAffordable = (p: HistoryPlayer | null): HistoryTechnologyId[] =>
    TECHNOLOGIES.filter((t) => canResearch(p, t.id)).map((t) => t.id)

  /**
   * At the start of a round: the technologies the human can now afford that
   * it could not before become the notice above the Tecnologias button.
   * A round with nothing new keeps the notice already shown.
   */
  const checkResearchNotice = () => {
    const APP = useApplicationStore()
    const affordable = getAffordable(APP.player)
    const fresh = affordable.filter(
      (id) => !APP.research.affordable.includes(id)
    )

    APP.research.affordable = affordable
    // drop what was researched or can no longer be paid
    APP.research.notice = APP.research.notice.filter((id) =>
      affordable.includes(id)
    )

    if (fresh.length > 0)
      APP.research.notice = [
        ...APP.research.notice,
        ...fresh.filter((id) => !APP.research.notice.includes(id)),
      ]
  }

  /** The notice is read: it goes until something new can be researched. */
  const dismissResearchNotice = () => {
    useApplicationStore().research.notice = []
  }

  /**
   * Highest military academy level a player's cities may reach: 2 until
   * Militarismo, then all of them.
   */
  const getAcademyLimit = (p: HistoryPlayer | null | undefined): number =>
    isUnlocked(p, { kind: 'feature', id: 'advancedAcademy' })
      ? MAX_ACADEMY_LEVEL
      : BASE_ACADEMY_LEVEL

  /** Highest wall level a player may build: none until Alvenaria, then all of them. */
  const getWallLimit = (p: HistoryPlayer | null | undefined): number =>
    isUnlocked(p, { kind: 'feature', id: 'advancedWalls' })
      ? MAX_WALL_LEVEL
      : BASE_WALL_LEVEL

  /** How many requirement steps a technology is from the root ones. */
  const getTier = (id: HistoryTechnologyId): number => {
    const requires = getTechnology(id)?.requires ?? []

    return requires.length === 0 ? 0 : 1 + Math.max(...requires.map(getTier))
  }

  /**
   * Places the tree: one column per tier, left to right. Each technology sits
   * on the average row of its requirements (or the next free row), so the
   * lines from requirements to technologies stay short.
   */
  const getTreeLayout = () => {
    const rows = new Map<HistoryTechnologyId, number>()
    const tiers = Math.max(...TECHNOLOGIES.map((t) => getTier(t.id))) + 1

    for (let tier = 0; tier < tiers; tier++) {
      const desired = TECHNOLOGIES.filter((t) => getTier(t.id) === tier).map(
        (t, index) => ({
          id: t.id,
          row:
            t.requires.length === 0
              ? index
              : t.requires.reduce((sum, r) => sum + rows.get(r)!, 0) /
                t.requires.length,
        })
      )

      let next = 0
      desired
        .sort((a, b) => a.row - b.row)
        .forEach(({ id, row }) => {
          const placed = Math.max(Math.round(row), next)

          rows.set(id, placed)
          next = placed + 1
        })
    }

    const nodes = TECHNOLOGIES.map((t) => ({
      id: t.id,
      column: getTier(t.id),
      row: rows.get(t.id)!,
    }))

    return {
      columns: tiers,
      rows: Math.max(...nodes.map((n) => n.row)) + 1,
      nodes,
      links: TECHNOLOGIES.flatMap((t) =>
        t.requires.map((from) => ({ from, to: t.id }))
      ),
    }
  }

  return {
    getTier,
    getWallLimit,
    getAcademyLimit,
    getAffordable,
    checkResearchNotice,
    dismissResearchNotice,
    getTileYieldBonus,
    getTradeRouteBonus,
    getPerRoundBonus,
    getTreeLayout,
    getTechnologies,
    getTechnology,
    hasTechnology,
    getRequiredTechnology,
    isUnlocked,
    isAvailable,
    canResearch,
    getResearchCost,
    grant,
    research,
  }
}
