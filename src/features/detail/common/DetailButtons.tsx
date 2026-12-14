// The favorite and delete buttons that the movie, episode and series button rows share.
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { ExpandableButton, FaIcon, MaterialIcon } from '../../../ui'
import { useItemActions } from '../../common/useItemActions'
import { useTranslate } from '../../common/useTranslate'

const RED = 'var(--fx-favorite-active)'

export function FavoriteButton({ item }: { item: BaseItemDto }) {
  const { t } = useTranslate()
  const actions = useItemActions()
  const favorite = item.UserData?.IsFavorite ?? false
  return (
    <ExpandableButton
      icon={<FaIcon name="heart" />}
      iconKind="fa"
      iconColor={favorite ? RED : undefined}
      label={favorite ? t('remove_favorite') : t('add_favorite')}
      onClick={() => void actions.setFavorite(item, !favorite)}
    />
  )
}

export function DeleteButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslate()
  return <ExpandableButton icon={<MaterialIcon name="delete" size={24} />} label={t('delete')} destructive onClick={onClick} />
}
