import { noHover } from '../../../lib/media'
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useSession } from '../../../api/session'
import { nav } from '../../../app/nav'
import { mayTakeInitialFocus } from '../../../app/shell'
import { usePrefs } from '../../../stores/preferences'
import { ExpandableButton, FaIcon, MaterialIcon, PlayButtons, menuFrom } from '../../../ui'
import { DeleteConfirm } from '../../common/DeleteConfirm'
import { canDeleteItem, useItemActions } from '../../common/useItemActions'
import type { MusicContextMenu } from '../menu/useMusicContextMenu'
import { startInstantMix } from '../service/musicService'

/** Upstream starts the instant mix and opens Now Playing 250 ms later. */
const INSTANT_MIX_NAV_DELAY_MS = 250

export type MusicButtonsProps = {
  /** The page's own album, artist or song. */
  item: BaseItemDto
  menu: MusicContextMenu
  /** false on the song page (SongDetailsPage: `showShuffle = false`) */
  showShuffle?: boolean
  onPlay: (shuffle: boolean) => void
}

/**
 * `MusicExpandableButtons` (W/ui/detail/music/MusicExpandableButtons.kt): Play, Shuffle, Instant mix,
 * Favorite (red heart when on), Delete (with confirmation) and More, 16dp apart with 8dp padding.
 */
export function MusicButtons({ item, menu, showShuffle = true, onPlay }: MusicButtonsProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const actions = useItemActions()
  const manageMedia = usePrefs('manageMedia')
  const userDto = useSession()?.userDto
  const title = item.Name ?? ''
  const favorite = item.UserData?.IsFavorite ?? false
  const [confirm, setConfirm] = useState(false)
  const playRef = useRef<HTMLElement>(null)
  // Upstream requests focus on Play when the page opens. Only with a hover pointer (keyboard / remote), and only
  // when nothing else holds focus yet (Back focus restore and AlbumPage's initial song win).
  useEffect(() => {
    if (!mayTakeInitialFocus()) return
    if (noHover()) return
    playRef.current?.focus({ preventScroll: true })
  }, [])
  return (
    <PlayButtons label={title}>
      <ExpandableButton
        icon={<MaterialIcon name="play_arrow" size={28} />}
        label={t('play')}
        labelOnTouch
        onClick={() => onPlay(false)}
        ref={playRef}
      />
      {showShuffle && <ExpandableButton icon={<FaIcon name="shuffle" />} iconKind="fa" label={t('shuffle')} onClick={() => onPlay(true)} />}
      <ExpandableButton
        icon={<FaIcon name="compass" />}
        iconKind="fa"
        label={t('instant_mix')}
        onClick={() => {
          void startInstantMix(item.Id ?? '')
          setTimeout(() => void navigate(nav.nowPlaying()), INSTANT_MIX_NAV_DELAY_MS)
        }}
      />
      <ExpandableButton
        icon={<FaIcon name="heart" />}
        iconKind="fa"
        label={t(favorite ? 'remove_favorite' : 'add_favorite')}
        iconColor={favorite ? 'var(--fx-favorite-active)' : undefined}
        onClick={() => void actions.setFavorite(item, !favorite)}
      />
      {canDeleteItem(item, manageMedia, userDto) && (
        <ExpandableButton icon={<MaterialIcon name="delete" size={28} />} label={t('delete')} destructive onClick={() => setConfirm(true)} />
      )}
      <ExpandableButton icon={<MaterialIcon name="more_vert" size={28} />} label={t('more')} onClick={(e) => menu.open(item, menuFrom(e.currentTarget), { index: 0 })} />
      {confirm && (
        <DeleteConfirm
          body={title}
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            setConfirm(false)
            void actions.deleteItem(item).then(() => navigate(-1))
          }}
        />
      )}
    </PlayButtons>
  )
}
