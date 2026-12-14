// The "Delete item?" confirmation that every delete button and menu entry opens, with the item's name as its body.
import { useTranslation } from 'react-i18next'
import { Confirm } from '../../ui/web/Confirm'

export function DeleteConfirm({ body, onCancel, onConfirm }: { body: string | null | undefined; onCancel: () => void; onConfirm: () => void }) {
  const { t } = useTranslation()
  return (
    <Confirm
      open
      tone="danger"
      title={t('delete_item')}
      body={body}
      cancelLabel={t('cancel')}
      confirmLabel={t('confirm')}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  )
}
