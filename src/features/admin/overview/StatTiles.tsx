// The three solid tiles under the Overview's top bar (design D): streams now, plays in the period with the trend, what needs attention; each a link to its panel (attention opens its list).
import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toNowPlayingRows } from '../api/nowPlaying'
import { useSessions } from '../api/queries'
import { StatTile, StatTiles as KitTiles, TileIcon } from '../ui/StatTile'
import { toneCounts } from './overviewModel'
import { PLAYING_ID, PLAYS_ID } from './sectionIds'
import { type Stats } from '../api/statsModel'
import { useAttentionLines } from './useAttentionLines'
import { shortNumber } from '../ui/shortNumber'

/** A tile shows the busy wording (no "now") from this many streams on, as the Now playing panel turns compact. */
export const BUSY_STREAMS = 6

/** Each tile's glyph. */
const TILE_GLYPH = { streams: 'playCircle', plays: 'bars', attention: 'warn' } as const

type Tile = { key: keyof typeof TILE_GLYPH; value: string; caption: ReactNode; title?: string; target?: string }

export function StatTiles({ stats, days, onAttention }: { stats: Stats | null; days: number; onAttention: () => void }) {
  const { t, i18n } = useTranslation()
  const sessions = useSessions()
  const { lines, isPending: attentionPending } = useAttentionLines()
  const lang = i18n.language

  const tiles = useMemo((): Tile[] => {
    const dash = '–'
    const playing = toNowPlayingRows(sessions.data)
    const transcoding = playing.filter((r) => r.playMethod === 'Transcode').length
    const counts = toneCounts(lines.map((l) => l.tone))
    const busy = playing.length >= BUSY_STREAMS
    const streamWord = t(busy ? 'web_admin_overview_tile_streams_busy' : 'web_admin_overview_tile_streams')
    const trend = stats?.trendPercent
    const trendText =
      trend == null ? null : trend >= 0 ? t('web_admin_overview_trend_up', { p1: trend }) : t('web_admin_overview_trend_down', { p1: Math.abs(trend) })
    const attentionDetail = counts.err
      ? t('web_admin_overview_count_errors', { count: counts.err })
      : counts.warn
        ? t('web_admin_overview_count_warnings', { count: counts.warn })
        : counts.note
          ? t('web_admin_overview_count_notes', { count: counts.note })
          : t('web_admin_overview_tile_attention_clear')
    return [
      {
        key: 'streams',
        target: PLAYING_ID,
        value: sessions.data ? shortNumber(playing.length, lang) : dash,
        caption: transcoding > 0 ? `${streamWord} · ${t('web_admin_overview_streams_transcoding', { count: transcoding })}` : streamWord,
      },
      {
        key: 'plays',
        target: PLAYS_ID,
        value: stats ? shortNumber(stats.totalPlays, lang) : dash,
        caption: (
          <>
            {t('web_admin_overview_tile_plays', { count: days })}
            {trendText && <span> {trendText}</span>}
          </>
        ),
        title: trendText ? t('web_admin_overview_trend_label', { p1: trendText, count: days }) : undefined,
      },
      {
        key: 'attention',
        value: attentionPending && lines.length === 0 ? dash : shortNumber(lines.length, lang),
        caption: `${t('web_admin_overview_need_attention')} · ${attentionDetail}`,
      },
    ]
  }, [sessions.data, lines, attentionPending, stats, days, lang, t])

  return (
    <KitTiles label={t('web_admin_overview_tiles')}>
      {tiles.map((tile) => (
        <StatTile
          key={tile.key}
          name={tile.key}
          problem={tile.key === 'attention'}
          icon={<TileIcon name={TILE_GLYPH[tile.key]} />}
          value={tile.value}
          caption={tile.caption}
          title={tile.target ? tile.title : t('web_admin_overview_attention_open')}
          anchor={tile.target}
          onClick={tile.target ? undefined : onAttention}
        />
      ))}
    </KitTiles>
  )
}
