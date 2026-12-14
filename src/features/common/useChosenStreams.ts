// The streams a title will play with (saved choices, then the person's preferences and the server's), for its page,
// its menu's stream choices and the chooser dialog.
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useMemo } from 'react'
import type { ServerUserConfig } from '../../api/playback/streamChoice'
import { useSession } from '../../api/session'
import { getItemPlayback, getSeriesTrackChoices, usePlaybackChoicesStore } from '../../stores/playbackChoices'
import { usePrefs } from '../../stores/preferences'
import { computeChosenStreams, type ChosenStreams } from './streams'

/**
 * The source/audio/subtitle a Play press would use (`ItemPlaybackRepository.getSelectedTracks`), re-computed
 * whenever a remembered choice changes.
 */
export function useChosenStreams(item: BaseItemDto | undefined): ChosenStreams | null {
  const doc = usePlaybackChoicesStore((s) => s.doc)
  const preferredAudioLanguage = usePrefs('preferredAudioLang')
  const preferredSubtitleLanguage = usePrefs('preferredSubtitleLang')
  const subtitleMode = usePrefs('subtitleMode')
  const userConfig = useSession()?.userDto?.Configuration as ServerUserConfig | undefined
  return useMemo(() => {
    void doc
    if (!item?.MediaSources?.length || !item.Id) return null
    return computeChosenStreams(
      item,
      getItemPlayback(item.Id),
      getSeriesTrackChoices(item, 'AUDIO'),
      getSeriesTrackChoices(item, 'SUBTITLE'),
      { preferredAudioLanguage, preferredSubtitleLanguage, subtitleMode },
      userConfig,
    )
  }, [doc, item, preferredAudioLanguage, preferredSubtitleLanguage, subtitleMode, userConfig])
}
