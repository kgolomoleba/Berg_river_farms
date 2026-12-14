/**
 * One search box for everything a farmer might type: a town ("Paarl"), a
 * title-deed farm number ("750", "RE/750"), or both ("750 Malmesbury").
 */
import { TOWNS } from './area'
import { DIVISIONS, cleanFarmNumber, type Division } from './boundaries'

export type Suggestion =
  | { kind: 'town'; name: string; lat: number; lon: number }
  | { kind: 'farm'; number: string; division: Division }

export const divisionName = (d: Division) => d[0] + d.slice(1).toLowerCase()

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export function suggest(query: string): Suggestion[] {
  const words = fold(query)
    .replace(/[,;]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => w !== 'farm' && w !== 'plaas')

  const numberAt = words.findIndex((w) => /\d/.test(w) && cleanFarmNumber(w))
  if (numberAt >= 0) {
    const number = cleanFarmNumber(words[numberAt])!
    const rest = words.filter((_, i) => i !== numberAt).join(' ')
    const divisions = rest
      ? DIVISIONS.filter((d) => fold(d).startsWith(rest))
      : DIVISIONS
    return divisions.map((division) => ({ kind: 'farm', number, division }))
  }

  const text = words.join(' ')
  return TOWNS.filter((t) => !text || fold(t.name).includes(text)).map((t) => ({
    kind: 'town',
    name: t.name,
    lat: t.lat,
    lon: t.lon,
  }))
}
