import type { MediaStream } from '@jellyfin/sdk/lib/generated-client/models'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { getSession } from '../../../api/session'
import { plainT, type Translate } from '../../../lib/format'
import { ListItem, MaterialIcon, SelectedDot } from '../../../ui'
import { firstVideoIndex, getPlaybackEngine, PLAYBACK_SPEEDS, qualityLabel, qualitySteps, sizeClass, TrackIndex, usePlaybackStore, videoTrackPlayable } from '../engine'
import styles from './PlaybackDialogs.module.css'
import { MoreSheet } from './MoreSheet'
import { PlayerSheet } from './PlayerSheet'
import { SubtitleStyleSheet } from './SubtitleStyleSheet'
import { speedLabel, streamLabels } from './text'
import { CONTENT_SCALE_LABELS, CONTENT_SCALES, type ContentScale, type PlayerDialog } from './types'

export interface PlaybackDialogsProps {
  dialog: PlayerDialog
  setDialog: (d: PlayerDialog | null) => void
  showDebug: boolean
  onToggleDebug: () => void
  scale: ContentScale
  onScale: (s: ContentScale) => void
  /** Captions -> "Search & Download" */
  onSearchSubtitles: () => void
  /** picture in picture, offered by the phone strip's More sheet */
  pip?: { supported: boolean; active: boolean; toggle: () => void }
}

/**
 * A video track's lines: its title over the server's description ("720p - H264 - SDR"), else that description alone.
 * The server's description of a titled stream starts with the title, which the second line leaves out.
 */
function videoLabels(t: Translate, s: MediaStream, n: number): { headline: string; supporting: string | null } {
  const title = s.Title?.trim() || null
  const display = s.DisplayTitle?.trim() || null
  const rest = title && display?.startsWith(`${title} - `) ? display.slice(title.length + 3) : display
  return { headline: title ?? display ?? `${t('video')} ${n + 1}`, supporting: title ? rest : null }
}

/** Float.toString of the speed ("1.0", "0.25") for the Settings row. */
const floatString = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n))

/** `hasSubtitleDownloadPermission` (PlaybackPage.kt:754-755). */
function canDownloadSubtitles(): boolean {
  const p = getSession()?.userDto.Policy
  return !!(p?.IsAdministrator || p?.EnableSubtitleManagement)
}

/**
 * `PlaybackDialog` (W/ui/playback/PlaybackDialog.kt): Settings / Speed / Scale / Quality on elevation 1, Captions /
 * Audio on elevation 3. Choosing a speed or scale returns to Settings, like upstream's dismiss handler. Upstream
 * opens the Settings group bottom-start, above its Settings button at the start of the controller, and the track
 * lists bottom-end; in the web strip the settings, subtitles and audio buttons are at the physical left in every
 * language, so every sheet opens at the left, above them.
 */
export function PlaybackDialogs({ dialog, setDialog, showDebug, onToggleDebug, scale, onScale, onSearchSubtitles, pip }: PlaybackDialogsProps) {
  const { t: tr, i18n } = useTranslation()
  const t = plainT(tr)
  const locale = i18n.language
  const engine = getPlaybackEngine()
  const st = usePlaybackStore()
  const close = () => setDialog(null)
  const thenSettings = (apply: () => void) => () => {
    apply()
    setDialog('settings')
  }
  // the picture playing: the chosen video track, else the file's first
  const video = st.videoStreams.find((s) => s.Index === (st.videoIndex ?? firstVideoIndex(st.source))) ?? null
  const fps = video?.RealFrameRate ?? video?.AverageFrameRate
  /** "Auto (1080p)" with the size playing (the element's, else the file's), or the chosen size */
  const qualityText = () => {
    if (st.quality != null) return qualityLabel(st.quality, fps)
    const playing = sizeClass(st.videoWidth, st.videoHeight) || sizeClass(video?.Width, video?.Height)
    return playing ? t('web_quality_auto_playing', { p1: qualityLabel(playing, fps) }) : t('web_quality_auto')
  }

  switch (dialog) {
    case 'more':
      return <MoreSheet setDialog={setDialog} pip={pip} />

    case 'settings': {
      const videoAt = Math.max(0, st.videoStreams.findIndex((s) => s.Index === (st.videoIndex ?? firstVideoIndex(st.source))))
      const rows: Array<{ key: PlayerDialog | 'debug' | 'help'; headline: string; supporting?: string | null }> = [
        // web addition (owner request, Jellyfin 12): only titles with two or more video tracks get the row
        ...(st.videoStreams.length > 1
          ? [{ key: 'video' as const, headline: t('web_video_track'), supporting: videoLabels(t, st.videoStreams[videoAt], videoAt).headline }]
          : []),
        { key: 'speed', headline: t('playback_speed'), supporting: floatString(st.playbackRate) },
        { key: 'scale', headline: t('video_scale'), supporting: t(CONTENT_SCALE_LABELS[scale]) },
        // web addition (owner request): the Settings page's subtitle style options, with the video as the preview
        { key: 'subtitleStyle', headline: t('subtitle_style') },
        // owner decision d13: YouTube's Quality instead of the TV's Max bitrate (PlaybackDialog.kt:172)
        { key: 'quality', headline: t('web_quality'), supporting: qualityText() },
        { key: 'debug', headline: t(showDebug ? 'hide_debug_info' : 'show_debug_info') },
        { key: 'help', headline: t('web_shortcut_title') },
      ]
      return (
        <PlayerSheet label={t('settings')} placement="bottom-left" className={styles.compactSheet} surface={1} onClose={close}>
          {rows.map((r) => (
            <ListItem
              key={r.key}
              headline={<Line>{r.headline}</Line>}
              supporting={r.supporting ? <Line>{r.supporting}</Line> : null}
              // no leading slot: upstream keeps an empty selection dot here, which only made the menu wider
              className={styles.row}
              onClick={() => {
                if (r.key === 'debug') {
                  close()
                  onToggleDebug()
                } else setDialog(r.key)
              }}
            />
          ))}
        </PlayerSheet>
      )
    }

    case 'speed':
      return (
        <PlayerSheet label={t('playback_speed')} placement="bottom-left" className={styles.compactSheet} onClose={() => setDialog('settings')} initialFocus="[data-current]">
          {PLAYBACK_SPEEDS.map((r) => (
            <Choice
              key={r}
              headline={speedLabel(r)}
              selected={Math.abs(r - st.playbackRate) < 1e-6}
              onClick={thenSettings(() => engine.setPlaybackRate(r))}
            />
          ))}
        </PlayerSheet>
      )

    case 'scale':
      return (
        <PlayerSheet label={t('video_scale')} placement="bottom-left" className={styles.compactSheet} onClose={() => setDialog('settings')} initialFocus="[data-current]">
          {CONTENT_SCALES.map((s) => (
            <Choice
              key={s}
              headline={t(CONTENT_SCALE_LABELS[s])}
              selected={s === scale}
              onClick={thenSettings(() => onScale(s))}
            />
          ))}
        </PlayerSheet>
      )

    case 'subtitleStyle':
      return <SubtitleStyleSheet onClose={() => setDialog('settings')} />

    case 'quality': {
      const pick = (height: number | null) => {
        close()
        engine.setQuality(height)
      }
      return (
        <PlayerSheet label={t('web_quality')} placement="bottom-left" className={styles.compactSheet} onClose={() => setDialog('settings')} initialFocus="[data-current]">
          {/* YouTube's "< Quality": back to Settings, as Escape is */}
          <button type="button" className={styles.sheetBack} data-focusable onClick={() => setDialog('settings')}>
            <MaterialIcon name="chevron_left" size={22} />
            {t('web_quality')}
          </button>
          {qualitySteps(video).map((s) => (
            <Choice
              key={s.height}
              check
              headline={
                <>
                  {qualityLabel(s.height, fps)}
                  {s.badge && <sup className={styles.badge}>{s.badge}</sup>}
                </>
              }
              selected={st.quality === s.height}
              attr="data-quality"
              onClick={() => pick(s.height)}
            />
          ))}
          <Choice check headline={t('web_quality_auto')} selected={st.quality == null} attr="data-quality" onClick={() => pick(null)} />
        </PlayerSheet>
      )
    }

    case 'video': {
      const caps = engine.capabilities()
      const first = firstVideoIndex(st.source)
      const current = st.videoIndex ?? first
      return (
        <PlayerSheet label={t('web_video_track')} placement="bottom-left" className={styles.compactSheet} onClose={close} initialFocus="[data-current]">
          {st.videoStreams.map((s, i) => {
            const l = videoLabels(t, s, i)
            // the first picture plays as it does today; another only as a copy the server does not re-encode
            const playable = s.Index === first || (st.allowDirectStream && videoTrackPlayable(s, caps))
            return (
              <Choice
                key={s.Index}
                headline={l.headline}
                supporting={playable ? l.supporting : t('web_video_track_unplayable')}
                selected={s.Index === current}
                disabled={!playable}
                attr="data-video-track"
                onClick={() => {
                  close()
                  if (s.Index != null) engine.setVideo(s.Index)
                }}
              />
            )
          })}
        </PlayerSheet>
      )
    }

    case 'audio':
      return (
        <PlayerSheet label={t('audio')} placement="bottom-right" surface={3} onClose={close} initialFocus="[data-current]">
          {st.audioStreams.map((s) => (
            <StreamChoice
              key={s.Index}
              t={t}
              locale={locale}
              stream={s}
              selected={s.Index === st.audioIndex}
              onPick={(index) => {
                close()
                engine.setAudio(index)
              }}
            />
          ))}
        </PlayerSheet>
      )

    case 'captions': {
      // the raw choice, so "Only forced" stays selected after a restart (spec 08 PB-7)
      const current = st.subtitleChoice === TrackIndex.UNSPECIFIED ? (st.subtitleIndex ?? TrackIndex.DISABLED) : st.subtitleChoice
      const pick = (index: number) => {
        close()
        engine.setSubtitle(index)
      }
      const focusCurrent = current >= 0 ? '[data-current]' : '[data-none]'
      return (
        <PlayerSheet label={t('subtitles')} placement="bottom-right" surface={3} onClose={close} initialFocus={focusCurrent} wrap>
          <Choice headline={t('none')} selected={current === TrackIndex.DISABLED} onClick={() => pick(TrackIndex.DISABLED)} attr="data-none" />
          <Choice headline={t('only_forced_subtitles')} selected={current === TrackIndex.ONLY_FORCED} onClick={() => pick(TrackIndex.ONLY_FORCED)} />
          {st.subtitleStreams.length > 0 && <hr className={styles.divider} />}
          {st.subtitleStreams.map((s) => (
            <StreamChoice key={s.Index} t={t} locale={locale} stream={s} selected={s.Index === current} onPick={pick} />
          ))}
          <hr className={styles.divider} />
          <ListItem
            headline={<Line>{t('search_and_download')}</Line>}
            leading={<SelectedDot selected={false} />}
            className={styles.row}
            disabled={!canDownloadSubtitles()}
            onClick={() => {
              close()
              onSearchSubtitles()
            }}
          />
        </PlayerSheet>
      )
    }

    default:
      return null
  }
}

/**
 * One line of a row at the font's own height, as Compose lays out a one-line Text (see PlaybackDialogs.module.css).
 * The text takes its direction from its content (`<bdi>`): a value such as ".25", "-1.5s" or "100 Mbps" and a track
 * title from the server read left to right in a right-to-left interface, a translated label right to left.
 */
function Line({ children }: { children: ReactNode }) {
  return (
    <span className={styles.line}>
      <bdi>{children}</bdi>
    </span>
  )
}

/** An audio or subtitle stream as a row: its language and title over its details. */
function StreamChoice({ t, locale, stream, selected, onPick }: { t: Translate; locale: string; stream: MediaStream; selected: boolean; onPick: (index: number) => void }) {
  const l = streamLabels(t, stream, locale)
  return <Choice headline={l.headline} supporting={l.supporting} selected={selected} onClick={() => stream.Index != null && onPick(stream.Index)} />
}

function Choice({
  headline,
  supporting,
  selected,
  onClick,
  attr,
  disabled,
  check,
}: {
  headline: ReactNode
  supporting?: string | null
  selected: boolean
  onClick: () => void
  attr?: string
  disabled?: boolean
  /** YouTube's check mark on the chosen row instead of the TV's dot (the Quality list) */
  check?: boolean
}) {
  const extra: Record<string, boolean | undefined> = { 'data-current': selected || undefined }
  if (attr) extra[attr] = true
  return (
    <div className={styles.choice} {...extra}>
      <ListItem
        headline={<Line>{headline}</Line>}
        supporting={supporting ? <Line>{supporting}</Line> : null}
        leading={check ? <MaterialIcon name="check" size={20} style={{ visibility: selected ? 'visible' : 'hidden' }} /> : <SelectedDot selected={selected} />}
        selected={selected}
        className={styles.row}
        onClick={onClick}
        disabled={disabled}
        role="menuitemradio"
      />
    </div>
  )
}
