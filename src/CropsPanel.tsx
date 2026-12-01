import { useEffect, useState } from 'react'
import { cropCensus, type CensusResult } from './crops'
import type { Farm, Season } from './farms'
import { fetchCoverHistory, seasonPattern, type SeasonPattern } from './history'
import Icon from './Icon'
import { useI18n, locale, type Key } from './i18n'
import { coverFromNdvi } from './stats'
import { ndviArea } from './useFarmData'

const fmtHa = (n: number) => (n >= 100 ? n.toFixed(0) : n.toFixed(1))

export default function CropsPanel({
  farm,
  size,
  onSeason,
  onCensus,
}: {
  farm: Farm
  size: 0 | 1
  onSeason?: (s: Season) => void
  onCensus?: (c: CensusResult[]) => void
}) {
  const { t } = useI18n()
  const [data, setData] = useState<CensusResult[] | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let live = true
    setLoading(true)
    setData(null)
    cropCensus(farm)
      .then((d) => {
        if (!live) return
        setData(d)
        onCensus?.(d)
      })
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
    // Reload only when the farm's location or outline changes, not on rename.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [farm.id, farm.lat, farm.lon, farm.boundary])

  const allFailed = data?.every((d) => d.error)
  const irrigation = (s: string) =>
    s === 'Irrigated'
      ? t('crops.irrigated')
      : s === 'Dry land'
        ? t('crops.dry')
        : s

  return (
    <>
      <SatellitePattern farm={farm} size={size} onSeason={onSeason} />
      <section className="crops" aria-label={t('crops.title')}>
        <div className="crops-head">
          <h3>{t('crops.title')}</h3>
          <span className="muted">{t('crops.source')}</span>
        </div>
        {!farm.boundary && <p className="hint">{t('crops.point')}</p>}
        {loading && <p className="hint">{t('crops.loading')}</p>}
        {allFailed && <p className="hint">{t('crops.unavailable')}</p>}
        {data && !allFailed && (
          <div className="crops-grid">
            {[2023, 2017, 2013].map((y) => (
              <div key={y} className="crop-year">
                <div className="crop-year-title">{y}</div>
                {(['Winter', 'Summer'] as const).map((season) => {
                  const d = data.find(
                    (x) => x.year === y && x.season === season
                  )
                  return (
                    <div key={season} className="crop-season">
                      <div className="crop-season-title">
                        {t(
                          season === 'Winter' ? 'crops.winter' : 'crops.summer'
                        )}
                      </div>
                      {d?.error ? (
                        <div className="muted small">{t('crops.na')}</div>
                      ) : !d?.rows.length ? (
                        <div className="muted small">{t('crops.none')}</div>
                      ) : (
                        <ul>
                          {d.rows.map((r) => (
                            <li key={`${r.crop}|${r.irrigation}`}>
                              <span>
                                {r.crop}
                                {r.irrigation && (
                                  <small> · {irrigation(r.irrigation)}</small>
                                )}
                              </span>
                              <b>{fmtHa(r.areaHa)} ha</b>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  )
}

/**
 * The farm's growing pattern read from 3 years of satellite greenness: which
 * months it is greenest, and what kind of crop that points to. Works for any
 * farm, whether or not the crop census can be reached.
 */
function SatellitePattern({
  farm,
  size,
  onSeason,
}: {
  farm: Farm
  size: 0 | 1
  onSeason?: (s: Season) => void
}) {
  const { t, lang } = useI18n()
  const [pattern, setPattern] = useState<SeasonPattern | null>(null)
  const [state, setState] = useState<'loading' | 'done' | 'error'>('loading')

  useEffect(() => {
    let live = true
    setState('loading')
    setPattern(null)
    // Same satellite request as the History tab, so it comes from the
    // on-device cache when that tab has already been opened.
    fetchCoverHistory(farm.lat, farm.lon, ndviArea(farm, size))
      .then((cover) => {
        if (!live) return
        setPattern(seasonPattern(cover))
        setState('done')
      })
      .catch(() => live && setState('error'))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [farm.id, farm.lat, farm.lon, farm.boundary, size])

  const loc = locale(lang)
  const month = (m: number) =>
    new Date(Date.UTC(2024, m - 1, 1)).toLocaleDateString(loc, {
      month: 'short',
      timeZone: 'UTC',
    })
  const max = pattern
    ? Math.max(...pattern.byMonth.filter(Number.isFinite).map(coverFromNdvi), 1)
    : 1

  return (
    <section className="history pattern" aria-label={t('pattern.title')}>
      <div className="panel-head">
        <h3>{t('pattern.title')}</h3>
        <span className="muted">{t('pattern.source')}</span>
      </div>
      {state === 'loading' && <p className="hint">{t('pattern.loading')}</p>}
      {state === 'error' && (
        <p className="notice small error">{t('pattern.error')}</p>
      )}
      {state === 'done' && !pattern && (
        <p className="hint">{t('pattern.notEnough')}</p>
      )}
      {pattern && (
        <>
          <p className="pattern-verdict">
            <Icon name="leaf" />
            <span>
              <b>{t(`pattern.${pattern.season}` as Key)}</b>{' '}
              {t('pattern.peak', { month: month(pattern.peakMonth) })}
            </span>
          </p>
          <div className="pattern-bars" role="img" aria-label={t('pattern.bars')}>
            {pattern.byMonth.map((v, i) => {
              const cover = Number.isFinite(v) ? coverFromNdvi(v) : 0
              return (
                <div
                  key={i}
                  className={`pattern-bar ${i + 1 === pattern.peakMonth ? 'peak' : ''}`}
                  title={
                    Number.isFinite(v)
                      ? `${month(i + 1)}: ${cover.toFixed(0)}%`
                      : month(i + 1)
                  }
                >
                  <span style={{ height: `${(cover / max) * 100}%` }} />
                  <small>{month(i + 1).slice(0, 1)}</small>
                </div>
              )
            })}
          </div>
          {onSeason && farm.season !== pattern.season && (
            <button
              type="button"
              className="no-print"
              onClick={() => onSeason(pattern.season)}
            >
              <Icon name="checkCircle" />
              {t('pattern.use', { season: t(`season.${pattern.season}` as Key) })}
            </button>
          )}
          <p className="hint pattern-note">{t('pattern.note')}</p>
        </>
      )}
    </section>
  )
}
