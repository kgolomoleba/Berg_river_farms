import { useCallback, useEffect, useMemo, useState } from 'react'
import { allFarmsCsv, download } from './exports'
import { useI18n, locale, type Key } from './i18n'
import type { Farm } from './farms'
import type { PeriodStats, Period } from './stats'
import { loadFarmStats, mapLimit, ndviArea } from './useFarmData'
import { coverageSummary } from './coverage'
import type { MultiPolygon } from './geo'
import LineChart from './LineChart'
import { fetchFarmHistory, type FarmHistory } from './history'
import {
  buildRegionalTrends,
  regionalPlainSummary,
  type RegionalView,
} from './regional'
import {
  buildFarmIntelligence,
  buildFarmComparisons,
  needsAttention,
  strongestImprovement,
  type FarmComparison,
} from './comparisons'
import { generateRegionalInsights } from './insights'

type Row = { farm: Farm; stats?: [PeriodStats, PeriodStats]; error?: string }
type SortKey = 'name' | 'cover' | 'rain'

const fmt = (n: number, d = 0) => (Number.isFinite(n) ? n.toFixed(d) : '—')
const signed = (n: number, d = 0) =>
  Number.isFinite(n) ? `${n > 0 ? '+' : ''}${n.toFixed(d)}` : '—'
const coverChange = (r: Row) =>
  r.stats ? r.stats[1].meanCover - r.stats[0].meanCover : NaN
const rainChange = (r: Row) =>
  r.stats &&
  r.stats[0].totalRain > 0 &&
  Number.isFinite(r.stats[0].totalRain) &&
  Number.isFinite(r.stats[1].totalRain) &&
  (r.stats[0].rainDataDays == null
    ? r.stats[0].days > 0
    : r.stats[0].rainDataDays > 0) &&
  (r.stats[1].rainDataDays == null
    ? r.stats[1].days > 0
    : r.stats[1].rainDataDays > 0)
    ? ((r.stats[1].totalRain - r.stats[0].totalRain) / r.stats[0].totalRain) *
      100
    : NaN

type Props = {
  farms: Farm[]
  periods: [Period, Period]
  names: [string, string]
  size: 0 | 1
  disabled: boolean
  onSelect: (id: string) => void
  area: MultiPolygon | null
}

export default function AllFarms({
  farms,
  periods,
  names,
  size,
  disabled,
  onSelect,
  area,
}: Props) {
  const { t, lang } = useI18n()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [sort, setSort] = useState<SortKey>('cover')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [selectionReady, setSelectionReady] = useState(false)
  const [trendHistories, setTrendHistories] = useState<(FarmHistory | null)[]>([])
  const [trendView, setTrendView] = useState<RegionalView>('monthly')

  const run = useCallback(async () => {
    if (disabled) return
    setBusy(true)
    setSelectionReady(false)
    setSelectedIds([])
    setTrendHistories(farms.map(() => null))
    const out: Row[] = farms.map((farm) => ({ farm }))
    setRows([...out])
    // A few at a time: quicker than one by one, gentle on the free services.
    await mapLimit(farms, 3, async (farm, i) => {
      try {
        out[i] = { farm, stats: await loadFarmStats(farm, periods, size) }
      } catch (e) {
        out[i] = { farm, error: e instanceof Error ? e.message : String(e) }
      }
      setRows([...out])
      try {
        const history = await fetchFarmHistory(
          farm.lat,
          farm.lon,
          ndviArea(farm, size)
        )
        setTrendHistories((current) => {
          const next = [...current]
          next[i] = history
          return next
        })
      } catch {
        setTrendHistories((current) => {
          const next = [...current]
          next[i] = null
          return next
        })
      }
    })
    setBusy(false)
  }, [disabled, farms, periods, size])

  useEffect(() => {
    if (farms.length) run()
  }, [run, farms.length])

  useEffect(() => {
    if (!selectionReady && rows?.some((row) => row.stats)) {
      setSelectedIds(
        rows?.filter((row) => row.stats).map((row) => row.farm.id) ?? []
      )
      setSelectionReady(true)
    }
  }, [rows, selectionReady])

  const key = (r: Row) =>
    sort === 'cover' ? coverChange(r) : sort === 'rain' ? rainChange(r) : 0
  const sorted = rows
    ? [...rows].sort((a, b) => {
        if (sort === 'name') return a.farm.name.localeCompare(b.farm.name)
        const x = key(a)
        const y = key(b)
        if (!Number.isFinite(x)) return 1
        if (!Number.isFinite(y)) return -1
        return x - y // biggest drops first
      })
    : null
  const done = rows?.filter((r) => r.stats).length ?? 0
  const successful = rows?.filter((r) => r.stats) ?? []
  const mean = (values: number[]) => {
    const valid = values.filter(Number.isFinite)
    return valid.length
      ? valid.reduce((sum, value) => sum + value, 0) / valid.length
      : NaN
  }
  const meanCover = mean(
    successful.map((r) => r.stats![1].meanCover)
  )
  const meanRain = mean(
    successful.map((r) => r.stats![1].totalRain)
  )
  const meanCoverChange = mean(successful.map(coverChange))
  const attentionCount = successful.filter((r) => coverChange(r) <= -5).length
  const coverage = coverageSummary(farms, area)
  const fmtHa = (ha: number) =>
    ha >= 1000 ? `${(ha / 1000).toFixed(1)}k ha` : `${fmt(ha, ha >= 100 ? 0 : 1)} ha`
  const comparisons = buildFarmComparisons(sorted ?? [])
  const farmIntelligence = buildFarmIntelligence(comparisons)
  const selectedComparisons = comparisons.filter(
    (row) => selectedIds.includes(row.id)
  )
  const strongest = strongestImprovement(selectedComparisons)
  const attentionRows = needsAttention(selectedComparisons)
  const incomplete = selectedComparisons.filter(
    (row) =>
      row.coverChange == null ||
      row.previousRain == null ||
      row.currentRain == null
  ).length
  const toggleFarm = (id: string) =>
    setSelectedIds((ids) =>
      ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]
    )
  const statusClass = (row: FarmComparison) =>
    row.status === 'improved'
      ? 'improved'
      : row.status === 'declined'
        ? 'declined'
        : row.status === 'unchanged'
          ? 'unchanged'
          : 'unknown'
  const availableHistories = trendHistories.filter(
    (history): history is FarmHistory => history != null
  )
  const regionalPoints = buildRegionalTrends(
    availableHistories,
    trendView,
    locale(lang)
  )
  const regionalSummary = regionalPlainSummary(regionalPoints)
  const insights = useMemo(
    () => generateRegionalInsights(regionalPoints, selectedComparisons),
    [regionalPoints, selectedComparisons]
  )

  return (
    <section className="all" id="all-farms">
      <div className="all-head">
        <div>
          <h3>{t('all.title')}</h3>
          <p className="hint">{t('all.hint')}</p>
        </div>
        <div className="all-actions">
          {rows && done > 0 && (
            <button
              type="button"
              onClick={() =>
                download(
                  `all-farms_${names[0]}_vs_${names[1]}.csv`,
                  allFarmsCsv(names, rows)
                )
              }
            >
              {t('all.download')}
            </button>
          )}
          <button
            type="button"
            className="primary"
            onClick={run}
            disabled={busy || disabled}
          >
            {busy
              ? t('all.busy', { done, total: farms.length })
              : rows
                ? t('all.again')
                : t('all.run')}
          </button>
        </div>
      </div>
      {rows && (
        <div className="region-metrics" aria-label={t('region.metrics')}>
          <div className="region-metric">
            <span>{t('region.represented')}</span>
            <strong>{coverage.total}</strong>
            <small>{t('region.representedHint')}</small>
          </div>
          <div className="region-metric">
            <span>{t('region.boundaries')}</span>
            <strong>{coverage.withBoundary}/{coverage.total}</strong>
            <small>
              {coverage.recordedAreaHa != null
                ? `${fmtHa(coverage.recordedAreaHa)} ${t('region.recorded')}`
                : t('region.boundaryNeeded')}
            </small>
          </div>
          <div className="region-metric">
            <span>{t('region.cover')}</span>
            <strong>{fmt(meanCover)}%</strong>
            <small>
              {Number.isFinite(meanCoverChange)
                ? `${signed(meanCoverChange)} pts ${t('region.vsEarlier')}`
                : t('region.pending')}
            </small>
          </div>
          <div className="region-metric">
            <span>{t('region.rain')}</span>
            <strong>{fmt(meanRain)} mm</strong>
            <small>{names[1]}</small>
          </div>
          <div className={`region-metric ${attentionCount ? 'attention' : ''}`}>
            <span>{t('region.attention')}</span>
            <strong>{attentionCount}</strong>
            <small>{t('region.coverDrop')}</small>
          </div>
        </div>
      )}
      {rows && (
        <section className="regional-insights" aria-labelledby="regional-insights-title">
          <div className="insights-head">
            <div>
              <h4 id="regional-insights-title">{t('insights.title')}</h4>
              <p className="hint">{t('insights.hint')}</p>
            </div>
          </div>
          {insights.length ? (
            <div className="insight-list">
              {insights.map((insight, index) => (
                <article
                  className={`insight-card ${insight.tone}`}
                  key={`${insight.kind}-${index}`}
                >
                  <div className="insight-icon" aria-hidden="true">
                    {insight.tone === 'positive'
                      ? '+'
                      : insight.tone === 'warning'
                        ? '!'
                        : insight.tone === 'insufficient'
                          ? '?'
                          : '='}
                  </div>
                  <div className="insight-copy">
                    <strong>
                      {t(
                        insight.kind === 'cover-improved'
                          ? 'insight.titlePositive'
                          : insight.kind === 'cover-declined'
                            ? 'insight.titleConcern'
                            : insight.kind === 'rain-increased' ||
                                insight.kind === 'rain-decreased'
                              ? 'insight.titleRain'
                              : insight.kind === 'cover-stable'
                                ? 'insight.titleStable'
                                : insight.kind === 'rain-stable'
                                  ? 'insight.titleRainStable'
                                  : insight.kind === 'farm-improvements'
                                    ? 'insight.titleFarmPositive'
                                    : insight.kind === 'farm-attention'
                                      ? 'insight.titleFarmAttention'
                                      : 'insight.titleInsufficient'
                      )}
                    </strong>
                    <p>
                      {t(insight.messageKey as Key, {
                        change: insight.change == null
                          ? ''
                          : signed(insight.change, 1),
                        period1: insight.periodLabels?.[0] ?? '',
                        period2: insight.periodLabels?.[1] ?? '',
                        names: insight.names?.join(', ') ?? '',
                        farms: insight.farmCount,
                        periods: insight.periodCount,
                      })}
                    </p>
                    <small>
                      {insight.scope === 'regional'
                        ? t('insights.supportRegional', {
                            farms: insight.farmCount,
                            periods: insight.periodCount,
                          })
                        : t('insights.supportFarm', {
                            farms: insight.farmCount,
                            periods: insight.periodCount,
                          })}
                    </small>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="hint">{t('insights.none')}</p>
          )}
        </section>
      )}
      {sorted && (
        <section className="farm-comparison" aria-labelledby="farm-comparison-title">
          <div className="comparison-head">
            <div>
              <h4 id="farm-comparison-title">{t('compare.title')}</h4>
              <p className="hint">{t('compare.hint')}</p>
            </div>
            <button
              type="button"
              className="comparison-select-all"
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === successful.length
                    ? []
                    : successful.map((row) => row.farm.id)
                )
              }
              disabled={successful.length === 0}
            >
              {selectedIds.length === successful.length
                ? t('compare.clear')
                : t('compare.selectAll')}
            </button>
          </div>

          {comparisons.some((row) => row.hasData) && (
            <div className="comparison-controls" aria-label={t('compare.select')}>
              {comparisons.map((row) => (
                <label
                  key={row.id}
                  className={selectedIds.includes(row.id) ? 'selected' : ''}
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(row.id)}
                    onChange={() => toggleFarm(row.id)}
                    disabled={!row.hasData}
                  />
                  <span>{row.name}</span>
                </label>
              ))}
            </div>
          )}

          <section className="farm-intelligence" aria-labelledby="farm-intelligence-title">
            <div className="intelligence-head">
              <div>
                <h5 id="farm-intelligence-title">{t('intelligence.title')}</h5>
                <p className="hint">
                  {farmIntelligence.regionalCover == null
                    ? t('intelligence.insufficient')
                    : t('intelligence.hint', {
                        average: fmt(farmIntelligence.regionalCover, 1),
                        period: names[1],
                      })}
                </p>
              </div>
              {farmIntelligence.regionalRain != null && (
                <strong className="intelligence-regional-rain">
                  {t('intelligence.regionalRain', {
                    rain: fmt(farmIntelligence.regionalRain, 0),
                  })}
                </strong>
              )}
            </div>
            {farmIntelligence.farms.length > 0 ? (
              <div className="intelligence-table" role="table">
                <div className="intelligence-row intelligence-labels" role="row">
                  <strong role="columnheader">{t('intelligence.rank')}</strong>
                  <strong role="columnheader">{t('intelligence.farm')}</strong>
                  <strong role="columnheader">{t('intelligence.cover')}</strong>
                  <strong role="columnheader">{t('intelligence.trend')}</strong>
                  <strong role="columnheader">{t('intelligence.attention')}</strong>
                </div>
                {farmIntelligence.farms.map((row) => (
                  <button
                    type="button"
                    className={`intelligence-row intelligence-status-${row.status}`}
                    key={row.id}
                    role="row"
                    onClick={() => onSelect(row.id)}
                  >
                    <span role="cell">
                      {row.rank ?? '—'}
                    </span>
                    <span role="cell" className="intelligence-farm-name">
                      {row.name}
                    </span>
                    <span role="cell">
                      {row.currentCover == null
                        ? t('intelligence.noData')
                        : `${fmt(row.currentCover, 1)}% · ${
                            row.coverDifference == null
                              ? t('intelligence.noComparison')
                              : `${signed(row.coverDifference, 1)} ${t('intelligence.pointsVsRegion')}`
                          }`}
                      {row.rainDifference != null && (
                        <small>
                          {t('intelligence.rainVsRegion', {
                            change: signed(row.rainDifference, 0),
                          })}
                        </small>
                      )}
                      {row.status !== 'unknown' && (
                        <small>
                          {t(
                            row.status === 'above'
                              ? 'intelligence.above'
                              : row.status === 'below'
                                ? 'intelligence.below'
                                : 'intelligence.around'
                          )}
                        </small>
                      )}
                    </span>
                    <span role="cell">
                      {row.coverChange == null
                        ? t('intelligence.noData')
                        : `${signed(row.coverChange, 1)} ${t('intelligence.points')}`}
                      {row.coverChange != null && (
                        <small>
                          {t(
                            row.trend === 'improved'
                              ? 'intelligence.improving'
                              : row.trend === 'declined'
                                ? 'intelligence.declining'
                                : 'intelligence.stable'
                          )}
                        </small>
                      )}
                    </span>
                    <span role="cell">
                      {row.trend === 'declined'
                        ? t('intelligence.attentionReason')
                        : t('intelligence.notFlagged')}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="hint">{t('intelligence.insufficient')}</p>
            )}
            <p className="comparison-disclaimer">{t('intelligence.disclaimer')}</p>
          </section>

          {selectedComparisons.length > 0 ? (
            <>
              <div className="comparison-summary">
                <div className="comparison-card improved">
                  <span>{t('compare.strongest')}</span>
                  <strong>
                    {strongest?.coverChange != null
                      ? strongest.name
                      : t('compare.noData')}
                  </strong>
                  <small>
                    {strongest?.coverChange != null
                      ? `${signed(strongest.coverChange, 1)} ${t('compare.points')}`
                      : t('compare.coverMissing')}
                  </small>
                </div>
                <div className="comparison-card declined">
                  <span>{t('compare.attention')}</span>
                  <strong>
                    {attentionRows.length
                      ? attentionRows.length
                      : t('compare.none')}
                  </strong>
                  <small>{t('compare.attentionHint')}</small>
                </div>
                <div className="comparison-card">
                  <span>{t('compare.incomplete')}</span>
                  <strong>{incomplete}</strong>
                  <small>{t('compare.incompleteHint')}</small>
                </div>
              </div>

              <div className="comparison-chart" role="img" aria-label={t('compare.chartLabel')}>
                {selectedComparisons.map((row) => (
                  <div className="comparison-row" key={row.id}>
                    <button
                      type="button"
                      className="comparison-farm"
                      onClick={() => onSelect(row.id)}
                    >
                      {row.name}
                    </button>
                    <div className="comparison-bars">
                      <div className="comparison-bar-line">
                        <span>{names[0]}</span>
                        <div className="comparison-bar-track">
                          <i
                            className="comparison-bar previous"
                            style={{
                              width: `${row.previousCover == null ? 0 : Math.max(0, Math.min(100, row.previousCover))}%`,
                            }}
                          />
                        </div>
                        <strong>
                          {row.previousCover == null
                            ? '—'
                            : `${fmt(row.previousCover, 1)}%`}
                        </strong>
                      </div>
                      <div className="comparison-bar-line">
                        <span>{names[1]}</span>
                        <div className="comparison-bar-track">
                          <i
                            className={`comparison-bar ${statusClass(row)}`}
                            style={{
                              width: `${row.currentCover == null ? 0 : Math.max(0, Math.min(100, row.currentCover))}%`,
                            }}
                          />
                        </div>
                        <strong>
                          {row.currentCover == null
                            ? '—'
                            : `${fmt(row.currentCover, 1)}%`}
                        </strong>
                      </div>
                    </div>
                    <div className={`comparison-change ${statusClass(row)}`}>
                      {row.coverChange == null
                        ? t('compare.noComparison')
                        : `${signed(row.coverChange, 1)} ${t('compare.points')}`}
                      {row.coverChange != null && (
                        <small>
                          {t(
                            row.status === 'improved'
                              ? 'compare.statusImproved'
                              : row.status === 'declined'
                                ? 'compare.statusDeclined'
                                : 'compare.statusUnchanged'
                          )}
                        </small>
                      )}
                      {row.rainChangePct != null && (
                        <small>
                          {t('compare.rainChange', {
                            change: signed(row.rainChangePct, 0),
                          })}
                        </small>
                      )}
                      {row.previousRain != null && row.currentRain != null && (
                        <small>
                          {t('compare.rainValues', {
                            previous: fmt(row.previousRain, 0),
                            current: fmt(row.currentRain, 0),
                          })}
                        </small>
                      )}
                      {row.rainChangePct == null &&
                        row.status !== 'unknown' &&
                        <small>{t('compare.rainMissing')}</small>}
                    </div>
                  </div>
                ))}
              </div>
              <p className="comparison-disclaimer">{t('compare.disclaimer')}</p>
            </>
          ) : (
            <p className="hint">{t('compare.selectHint')}</p>
          )}
        </section>
      )}
      {rows && (
        <section className="regional-trends" aria-labelledby="regional-trends-title">
          <div className="trends-head">
            <div>
              <h4 id="regional-trends-title">{t('trends.title')}</h4>
              <p className="hint">{t('trends.hint')}</p>
            </div>
            <div className="trends-toggle" role="group" aria-label={t('trends.title')}>
              {(['monthly', 'seasonal'] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  className={trendView === view ? 'on' : ''}
                  aria-pressed={trendView === view}
                  onClick={() => setTrendView(view)}
                >
                  {t(view === 'monthly' ? 'trends.monthly' : 'trends.seasonal')}
                </button>
              ))}
            </div>
          </div>

          {regionalPoints.length >= 2 ? (
            <>
              <div className="trend-statuses" aria-label={t('trends.summary')}>
                {[
                  ['improved', 'trends.improved'],
                  ['declined', 'trends.declined'],
                  ['unchanged', 'trends.stable'],
                  ['unknown', 'trends.unavailable'],
                ].map(([status, key]) => (
                  <span key={status} className={`trend-status ${status}`}>
                    <i />
                    {t(key as 'trends.improved' | 'trends.declined' | 'trends.stable' | 'trends.unavailable')}
                  </span>
                ))}
              </div>
              <LineChart
                title={t('trends.cover')}
                series={[
                  {
                    key: 'regional-cover',
                    label: t('trends.cover'),
                    color: 'var(--brand)',
                    points: regionalPoints
                      .filter((point) => point.cover != null)
                      .map((point, i) => ({
                        x: i,
                        y: point.cover!,
                        date: point.label,
                      })),
                  },
                ]}
                xMax={Math.max(1, regionalPoints.filter((point) => point.cover != null).length - 1)}
                xLabel={(x) =>
                  regionalPoints.filter((point) => point.cover != null)[Math.round(x)]?.label ?? ''
                }
                format={(value) => `${value.toFixed(0)}%`}
                yMaxFloor={50}
                markers
              />
              <LineChart
                title={t('trends.rain')}
                series={[
                  {
                    key: 'regional-rain',
                    label: t('trends.rain'),
                    color: 'var(--series-2)',
                    points: regionalPoints
                      .filter((point) => point.rain != null)
                      .map((point, i) => ({
                        x: i,
                        y: point.rain!,
                        date: point.label,
                      })),
                  },
                ]}
                xMax={Math.max(1, regionalPoints.filter((point) => point.rain != null).length - 1)}
                xLabel={(x) =>
                  regionalPoints.filter((point) => point.rain != null)[Math.round(x)]?.label ?? ''
                }
                format={(value) => `${value.toFixed(0)} mm`}
                yMaxFloor={20}
                markers
              />
              <div className="trend-participation">
                <strong>{t('trends.participation')}</strong>
                {regionalPoints.map((point) => (
                  <span key={point.period}>
                    {point.label}: {point.coverFarms}/{availableHistories.length} · {point.rainFarms}/{availableHistories.length}
                    {point.status !== 'unknown' &&
                      ` · ${t(
                        point.status === 'improved'
                          ? 'trends.improved'
                          : point.status === 'declined'
                            ? 'trends.declined'
                            : 'trends.stable'
                      )}`}
                  </span>
                ))}
              </div>
              <div className="trend-summary">
                <strong>{t('trends.summary')}</strong>
                {regionalSummary.coverChange != null && (
                  <p>
                    {t('trends.coverChange', {
                      change: signed(regionalSummary.coverChange, 1),
                    })}
                  </p>
                )}
                {regionalSummary.rainChange != null && (
                  <p>
                    {t('trends.rainChange', {
                      change: signed(regionalSummary.rainChange, 0),
                    })}
                  </p>
                )}
                <p>{t('trends.samePeriods')}</p>
              </div>
              <p className="comparison-disclaimer">{t('trends.disclaimer')}</p>
            </>
          ) : (
            <p className="hint">{t('trends.insufficient')}</p>
          )}
        </section>
      )}
      {sorted && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    className="sort"
                    onClick={() => setSort('name')}
                    aria-pressed={sort === 'name'}
                  >
                    {t('all.farm')}
                  </button>
                </th>
                <th>
                  {t('all.cover')} {names[0]}
                </th>
                <th>
                  {t('all.cover')} {names[1]}
                </th>
                <th>
                  <button
                    type="button"
                    className="sort"
                    onClick={() => setSort('cover')}
                    aria-pressed={sort === 'cover'}
                  >
                    {t('all.change')}
                  </button>
                </th>
                <th>
                  {t('all.rain')} {names[0]}
                </th>
                <th>
                  {t('all.rain')} {names[1]}
                </th>
                <th>
                  <button
                    type="button"
                    className="sort"
                    onClick={() => setSort('rain')}
                    aria-pressed={sort === 'rain'}
                  >
                    {t('all.rain')} %
                  </button>
                </th>
                <th>{t('all.dry')}</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.farm.id}>
                  <td>
                    <button
                      type="button"
                      className="row-link"
                      onClick={() => onSelect(r.farm.id)}
                    >
                      {r.farm.name}
                    </button>
                  </td>
                  {r.stats ? (
                    <>
                      <td>{fmt(r.stats[0].meanCover)}%</td>
                      <td>{fmt(r.stats[1].meanCover)}%</td>
                      <td className={coverChange(r) <= -5 ? 'drop' : ''}>
                        {signed(coverChange(r))}
                      </td>
                      <td>{fmt(r.stats[0].totalRain)} mm</td>
                      <td>{fmt(r.stats[1].totalRain)} mm</td>
                      <td>
                        {Number.isFinite(rainChange(r))
                          ? `${signed(rainChange(r))}%`
                          : '—'}
                      </td>
                      <td>
                        {r.stats[0].longestDrySpell} →{' '}
                        {r.stats[1].longestDrySpell}
                      </td>
                    </>
                  ) : (
                    <td colSpan={7} className="muted">
                      {r.error ? t('all.failed') : t('all.waiting')}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
