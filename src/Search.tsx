import { useId, useRef, useState } from 'react'
import Icon from './Icon'
import type { Division } from './boundaries'
import { useI18n } from './i18n'
import { divisionName, suggest, type Suggestion } from './search'

type Props = {
  onTown: (lat: number, lon: number) => void
  onFarm: (division: Division, number: string) => void
  onLocate: () => void
  locating: boolean
  busy: boolean
}

/** One box: type a town or a title-deed farm number; or use my location. */
export default function Search(p: Props) {
  const { t } = useI18n()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const list = suggest(q)
  const shown = open && !p.busy

  const pick = (s: Suggestion | undefined) => {
    if (!s) return
    setOpen(false)
    input.current?.blur()
    if (s.kind === 'town') {
      setQ(s.name)
      p.onTown(s.lat, s.lon)
    } else {
      setQ(`${s.number} ${divisionName(s.division)}`)
      p.onFarm(s.division, s.number)
    }
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      const n = list.length || 1
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : n - 1)) % n)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      pick(list[active])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="search" role="search">
      <div className="search-box">
        <Icon name="search" className="search-icon" />
        <input
          ref={input}
          id={`${id}-q`}
          type="text"
          role="combobox"
          aria-label={t('find.title')}
          aria-expanded={shown}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={
            shown && list.length ? `${id}-${active}` : undefined
          }
          placeholder={t('search.placeholder')}
          value={q}
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
          disabled={p.busy}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={(e) => {
            e.target.select()
            setOpen(true)
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={onKey}
        />
        <button
          type="button"
          className="search-locate"
          onClick={p.onLocate}
          disabled={p.locating || p.busy}
          aria-label={t('find.myLocation')}
          title={t('find.myLocation')}
        >
          <Icon name="locate" className={p.locating ? 'spin' : ''} />
        </button>
      </div>

      {shown && (
        <div className="search-pop">
          <ul id={`${id}-list`} role="listbox" aria-label={t('find.title')}>
            {list.map((s, i) => (
              <li
                key={s.kind === 'town' ? s.name : s.division}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'on' : ''}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(s)}
              >
                <Icon name={s.kind === 'town' ? 'pin' : 'map'} />
                <span className="search-main">
                  {s.kind === 'town'
                    ? s.name
                    : t('search.farm', { number: s.number })}
                </span>
                <span className="search-tag">
                  {s.kind === 'town'
                    ? t('search.town')
                    : t('search.division', {
                        division: divisionName(s.division),
                      })}
                </span>
              </li>
            ))}
          </ul>
          {!list.length && <p className="search-note">{t('search.none')}</p>}
          {!q && <p className="search-note">{t('search.tip')}</p>}
        </div>
      )}
    </div>
  )
}
