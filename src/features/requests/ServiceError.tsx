// "The request service didn't answer" with Try again (the Seerr connection, the search or the list failed).
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../ui/web/WebButton'
import { RequestState } from './RequestState'
import { LineIcon } from '../../ui/web/LineIcon'

export function ServiceError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <RequestState icon="warn" tone="error" title={t('web_request_error_title')} body={t('web_request_error_body')} state="error">
      <WebButton kind="primary" onClick={onRetry} data-request-retry>
        <LineIcon name="refresh" size={16} />
        {t('web_request_try_again')}
      </WebButton>
    </RequestState>
  )
}
