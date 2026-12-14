// The admin Playback page (board P-Playback): a summary of the transcoding settings leading to their page, resume and streaming beside trickplay, one draft of the server configuration with the Save/Discard bar.
import type { ServerConfiguration, TrickplayOptions } from '@jellyfin/sdk/lib/generated-client/models'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { nav } from '../../../app/nav'
import { useApi } from '../../../api/session'
import { savePlayback, useEncodingConfig } from '../api/playback'
import { serverKeys, useServerConfig } from '../api/server'
import { useDraft } from '../api/useDraft'
import { useDraftSave } from '../api/useDraftSave'
import { FormRow } from '../../../ui/web/FormRow'
import { NumberField } from '../../../ui/web/NumberField'
import { DashPage, PageBar } from '../ui/PageBar'
import { Panel, PanelColumns, PanelNote } from '../ui/Panel'
import { SaveBar } from '../ui/SaveBar'
import { TextInput } from '../../../ui/web/TextInput'
import styles from './Playback.module.css'
import { formatWidths, parseWidths, summaryParts } from './playbackModel'
import { BlockError, BlockLoading } from '../ui/BlockStates'
import { pageGate } from '../ui/pageGate'
import { FieldRows } from '../ui/FieldRows'
import { labelKeys, type FieldProblem } from '../ui/fieldList'
import { RESUME_FIELDS, TRICKPLAY_GENERATION_FIELDS, TRICKPLAY_INTERVAL_FIELDS, TRICKPLAY_QUALITY_FIELDS } from './playbackFields'

/** The label key of each saved field, for the Save bar's list of changes: the field lists' and the rows drawn here. */
const LABELS: Record<string, string> = {
  ...labelKeys([...RESUME_FIELDS, ...TRICKPLAY_GENERATION_FIELDS, ...TRICKPLAY_INTERVAL_FIELDS, ...TRICKPLAY_QUALITY_FIELDS]),
  RemoteClientBitrateLimit: 'web_admin_playback_bitrate',
  WidthResolutions: 'web_admin_playback_tp_widths',
  TileWidth: 'web_admin_playback_tp_tile',
  TileHeight: 'web_admin_playback_tp_tile',
}

/** "Internet streaming limit" → "internet streaming limit" for the Save bar (a leading acronym stays). */
export const lowerFirst = (s: string) => (s.length > 1 && s[1] === s[1]?.toLocaleLowerCase() ? s.charAt(0).toLocaleLowerCase() + s.slice(1) : s)

export default function PlaybackPage() {
  const { t } = useTranslation()
  const api = useApi()
  const qc = useQueryClient()
  const config = useServerConfig()
  const encoding = useEncodingConfig()
  const draft = useDraft<ServerConfiguration>(config.data)
  const { saving, error: saveError, save: saveDraft } = useDraftSave(draft)
  const [widthsText, setWidthsText] = useState<string | null>(null)

  const bar = <PageBar title={t('web_admin_playback_title')} />
  const gated = pageGate('playback', bar, [config], !!config.data && !!draft.value)
  if (gated) return gated

  const c = draft.value
  const tp: TrickplayOptions = c.TrickplayOptions ?? {}
  const changedKeys = new Set(draft.changes.map((ch) => String(ch.path[ch.path[0] === 'TrickplayOptions' ? 1 : 0])))
  const changed = (k: string) => changedKeys.has(k)
  const setT = <K extends keyof TrickplayOptions>(k: K, v: TrickplayOptions[K]) => draft.set(['TrickplayOptions', k], v)
  const names = [...changedKeys].map((k) => lowerFirst(LABELS[k] ? t(LABELS[k]) : k))
  const resumeBad = (c.MinResumePct ?? 0) >= (c.MaxResumePct ?? 100)
  const problems: FieldProblem[] = resumeBad ? [{ fields: ['MinResumePct', 'MaxResumePct'], message: t('web_admin_playback_resume_bad', { p1: c.MaxResumePct ?? 100 }) }] : []
  const widthsShown = widthsText ?? formatWidths(tp.WidthResolutions)
  // every part must be a whole number of pixels (board S-Devices-Playback: "320, 480, abc" is refused)
  const widthsBad = parseWidths(widthsShown).length === 0 || widthsShown.split(/[\s,]+/).some((part) => part !== '' && !/^\d+$/.test(part))

  const save = () =>
    saveDraft(async () => {
      await savePlayback(api, draft.changes, [])
      await qc.invalidateQueries({ queryKey: serverKeys.config() })
      setWidthsText(null)
    }, t('web_admin_playback_saved'))

  const mbit = c.RemoteClientBitrateLimit ? Math.round((c.RemoteClientBitrateLimit / 1_000_000) * 100) / 100 : null

  return (
    <DashPage name="playback">
      {bar}
      <PanelColumns
        start={
          <>
            <Panel
              name="transcoding"
              title={t('web_admin_playback_transcoding')}
              end={
                <Link to={nav.admin.transcoding()} className={styles.headLink} data-focusable>
                  {t('web_admin_playback_transcoding_settings')}
                </Link>
              }
            >
              {encoding.isError ? (
                <BlockError onRetry={() => void encoding.refetch()} />
              ) : !encoding.data ? (
                <BlockLoading />
              ) : (
                <Link to={nav.admin.transcoding()} className={styles.summary} data-focusable data-admin-transcoding-summary>
                  <span>
                    {summaryParts(encoding.data).map((p, i) => (
                      <span key={p.key} className={i === 0 ? styles.strong : styles.muted}>
                        {i > 0 && ' · '}
                        {t(p.key, { p1: p.p1 })}
                      </span>
                    ))}
                  </span>
                  <span className={styles.chevron} aria-hidden="true">
                    ›
                  </span>
                </Link>
              )}
            </Panel>
            <Panel name="resume" title={t('web_admin_playback_resume')}>
              <div>
                <FieldRows fields={RESUME_FIELDS} draft={draft} problems={problems} />
              </div>
            </Panel>
            <Panel name="streaming" title={t('web_admin_playback_streaming')}>
              <div>
                <FormRow label={t('web_admin_playback_bitrate')} help={t('web_admin_playback_bitrate_help')} changed={changed('RemoteClientBitrateLimit')} field="RemoteClientBitrateLimit">
                  <NumberField value={mbit} onChange={(n) => draft.set(['RemoteClientBitrateLimit'], n ? Math.trunc(n * 1_000_000) : 0)} label={t('web_admin_playback_bitrate')} min={0} unit="Mbit/s" placeholder={t('web_admin_playback_no_limit')} />
                </FormRow>
              </div>
              <PanelNote>{t('web_admin_playback_bitrate_per_user')}</PanelNote>
            </Panel>
          </>
        }
        end={
          <Panel name="trickplay" title={t('web_admin_playback_trickplay')} sub={t('web_admin_playback_trickplay_sub')}>
            <div>
              <h3 className={styles.subhead}>{t('web_admin_playback_tp_generation')}</h3>
              <FieldRows fields={TRICKPLAY_GENERATION_FIELDS} draft={draft} />
              <h3 className={styles.subhead}>{t('web_admin_playback_tp_pictures')}</h3>
              <FieldRows fields={TRICKPLAY_INTERVAL_FIELDS} draft={draft} />
              <FormRow label={t('web_admin_playback_tp_widths')} help={widthsBad ? undefined : t('web_admin_playback_tp_widths_help')} error={widthsBad ? t('web_admin_playback_tp_widths_bad') : null} changed={changed('WidthResolutions')} field="WidthResolutions">
                <TextInput
                  value={widthsText ?? formatWidths(tp.WidthResolutions)}
                  onChange={(x) => {
                    setWidthsText(x)
                    setT('WidthResolutions', parseWidths(x))
                  }}
                  label={t('web_admin_playback_tp_widths')}
                  width={160}
                  invalid={widthsBad}
                  name="widths"
                  unit="px"
                />
              </FormRow>
              <FormRow label={t('web_admin_playback_tp_tile')} changed={changed('TileWidth') || changed('TileHeight')} field="Tile">
                <NumberField value={tp.TileWidth ?? null} onChange={(n) => setT('TileWidth', n ?? 1)} label={t('web_admin_playback_tp_tile_width')} min={1} integer />
                <span className={styles.unit} aria-hidden="true">
                  ×
                </span>
                <NumberField value={tp.TileHeight ?? null} onChange={(n) => setT('TileHeight', n ?? 1)} label={t('web_admin_playback_tp_tile_height')} min={1} integer />
              </FormRow>
              <FieldRows fields={TRICKPLAY_QUALITY_FIELDS} draft={draft} />
            </div>
          </Panel>
        }
      />
      <SaveBar busy={saving} error={saveError} dirty={draft.dirty} changeCount={changedKeys.size} names={names} invalidCount={problems.length + (widthsBad ? 1 : 0)} onSave={() => void save()} onDiscard={() => (draft.reset(), setWidthsText(null))} blocker={draft.blocker} />
    </DashPage>
  )
}
