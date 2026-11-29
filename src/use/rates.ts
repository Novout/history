import { useOptionsState } from '../store/options'

/**
 * Quantities the new game screen scales for every player alike: what each
 * resource yields per round, the military capacity and the trade route
 * limit. Costs and upkeep stay as they are.
 */
export const RATE_KEYS = [
  'food',
  'production',
  'influence',
  'science',
  'gold',
  'militaryCapacity',
  'tradeRoutes',
] as const

export type HistoryRateKey = (typeof RATE_KEYS)[number]

export type HistoryRates = Record<HistoryRateKey, number>

export const RATE_NAMES: Record<HistoryRateKey, string> = {
  food: 'Comida',
  production: 'Produção',
  influence: 'Influência',
  science: 'Ciência',
  gold: 'Ouro',
  militaryCapacity: 'Capacidade militar',
  tradeRoutes: 'Rotas comerciais',
}

/** The three levels of each quantity. */
export const RATE_LEVELS = [
  { value: 0.5, name: 'Baixo' },
  { value: 1, name: 'Padrão' },
  { value: 2, name: 'Alto' },
] as const

export const DEFAULT_RATES = (): HistoryRates => ({
  food: 1,
  production: 1,
  influence: 1,
  science: 1,
  gold: 1,
  militaryCapacity: 1,
  tradeRoutes: 1,
})

/** The game's share of a quantity (1 for older saves, which have none). */
export const getRate = (key: HistoryRateKey): number =>
  useOptionsState().game.rates?.[key] ?? 1
