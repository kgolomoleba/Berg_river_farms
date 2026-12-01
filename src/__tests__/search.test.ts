import { describe, expect, it } from 'vitest'
import { suggest } from '../search'

describe('one search box', () => {
  it('lists every town when empty, and filters by name', () => {
    expect(suggest('').length).toBeGreaterThan(10)
    expect(suggest('wel')).toEqual([
      expect.objectContaining({ kind: 'town', name: 'Wellington' }),
    ])
    expect(suggest('RIEBEEK').map((s) => s.kind === 'town' && s.name)).toEqual([
      'Riebeek Kasteel',
      'Riebeek West',
    ])
  })
  it('turns a title-deed number into one farm per division', () => {
    const all = suggest('re/750')
    expect(all).toHaveLength(10)
    expect(all[0]).toEqual({
      kind: 'farm',
      number: 'RE/750',
      division: 'PAARL',
    })
  })
  it('narrows to the division typed, in either order, with or without "farm"', () => {
    const one = [{ kind: 'farm', number: '750', division: 'PAARL' }]
    expect(suggest('750 paarl')).toEqual(one)
    expect(suggest('Paarl 750')).toEqual(one)
    expect(suggest('Farm 750, Paarl')).toEqual(one)
    expect(suggest('plaas 1/396 malm')).toEqual([
      { kind: 'farm', number: '1/396', division: 'MALMESBURY' },
    ])
  })
  it('finds nothing for nonsense, and never passes on unsafe text', () => {
    expect(suggest('xyz')).toEqual([])
    expect(suggest("750' or 1=1")).toEqual([])
  })
})
