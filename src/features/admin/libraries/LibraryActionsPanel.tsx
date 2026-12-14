// A library's Actions panel (board P-Library): Refresh metadata (the shared dialog, with its extra check before replacing all of the library) and the library's own pictures.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshDialog } from '../../common/RefreshDialog'
import { FormRow, RowAction } from '../../../ui/web/FormRow'
import { Panel } from '../ui/Panel'
import { LibraryPicturesDialog } from './LibraryPicturesDialog'

/** `titles`: how many titles the library holds (said before Replace all), once the counts are read. */
export function LibraryActionsPanel({ itemId, name, titles }: { itemId: string; name: string; titles: number | undefined }) {
  const { t } = useTranslation()
  const [dialog, setDialog] = useState<null | 'refresh' | 'pictures'>(null)
  return (
    <Panel name="actions" title={t('web_admin_library_actions')}>
      <div>
        <FormRow label={t('web_admin_library_refresh')} field="refresh">
          <RowAction onClick={() => setDialog('refresh')} name="refresh">
            {t('web_admin_library_refresh_open')}
          </RowAction>
        </FormRow>
        <FormRow label={t('web_admin_library_pictures')} field="pictures">
          <RowAction onClick={() => setDialog('pictures')} name="pictures">
            {t('web_admin_library_pictures_edit')}
          </RowAction>
        </FormRow>
      </div>
      {dialog === 'refresh' && <RefreshDialog target={{ id: itemId, name, libraryCount: titles ?? 0 }} onClose={() => setDialog(null)} />}
      <LibraryPicturesDialog open={dialog === 'pictures'} itemId={itemId} name={name} onClose={() => setDialog(null)} />
    </Panel>
  )
}
