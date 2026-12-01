import { useEffect, useState } from 'react'
import LineChart, { type ChartEvent } from './LineChart'
import { fetchFarmHistory, HISTORY_YEARS, type FarmHistory } from './history'
import { ndviArea } from './useFarmData'
import type { Farm } from './farms'
import { useI18n, locale } from './i18n'
import { coverFromNdvi, dayIndex } from './stats'
import type { DiaryEntry } from './store'

export default function History({
  farm,
  size,
  diary,
}: {
  farm: Farm
  size: 0 | 1
  diary: DiaryEntry[]
}) {
  const { t, lang } = useI18n()
  const [data, setData] = useState<FarmHistory | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let live = true
    setLoading(true)
    setData(null)
    setError(null)
    fetchFarmHistory(farm.lat, farm.lon, ndviArea(farm, size))
      .then((d) => live && setData(d))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
    // Reload only when the farm's location or outline changes, not on rename.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [farm.id, farm.lat, farm.lon, farm.boundary, size])

  const loc = locale(lang)
  const monthLabel = (ym: string) =>
    new Date(ym + '-01T00:00:00Z').toLocaleDateString(loc, {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    })

  const xMax = data ? dayIndex(data.start, data.end) : 1
  const xLabel = (x: number) =>
    data
      ? new Date(
          Date.parse(data.start + 'T00:00:00Z') + x * 86_400_000
        ).toLocaleDateString(loc, {
          month: 'short',
          year: '2-digit',
          timeZone: 'UTC',
        })
      : ''

  const events: ChartEvent[] = data
    ? diary
        .filter((e) => e.day >= data.start && e.day <= data.end)
        .map((e) => ({
          x: dayIndex(data.start, e.day),
          label: `${e.day}: ${e.note}`,
          color: 'var(--series-1)',
        }))
    : []

  return (
    <section className="history" aria-label={t('history.title')}>
      <div className="panel-head">
        <h3>{t('history.title', { years: HISTORY_YEARS })}</h3>
        <span className="muted">{t('history.hint')}</span>
      </div>
      {loading && <p className="hint">{t('history.loading')}</p>}
      {error && <p className="notice small error">{t('history.error')}</p>}
      {data && (
        <>
          {data.cover.length > 0 ? (
            <LineChart
              title={t('history.cover')}
              series={[
                {
                  key: 'cover',
                  label: t('history.cover'),
                  color: 'var(--series-1)',
                  points: data.cover.map((pt) => ({
                    x: dayIndex(data.start, pt.date),
                    y: coverFromNdvi(pt.ndvi),
                    date: pt.date,
                  })),
                },
              ]}
              xMax={xMax}
              xLabel={xLabel}
              format={(v) => `${v.toFixed(0)}%`}
              yMaxFloor={50}
              events={events}
              eventLabel={t('chart.note')}
            />
          ) : (
            !loading && <p className="muted">{t('history.noCover')}</p>
          )}
          {data.monthly.length > 0 && (
            <LineChart
              title={t('history.rain')}
              series={[
                {
                  key: 'rain',
                  label: t('history.rain'),
                  color: 'var(--series-2)',
                  points: data.monthly.map((m, i) => ({
                    x: i,
                    y: m.rain,
                    date: m.month,
                  })),
                },
              ]}
              xMax={Math.max(1, data.monthly.length - 1)}
              xLabel={(x) => monthLabel(data.monthly[Math.round(x)]?.month ?? data.monthly[0].month)}
              format={(v) => `${v.toFixed(0)} mm`}
              yMaxFloor={20}
            />
          )}
        </>
      )}
    </section>
  )
}
