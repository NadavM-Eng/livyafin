// The Server page's Restart and Shut down strips (board P-Server): Restart says how many people are watching, each asks first, and both wait while either is under way.
import { useIsMutating } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toNowPlayingRows } from '../api/nowPlaying'
import { useSessions } from '../api/queries'
import { POWER_MUTATION_KEY, useRestartServer, useShutdownServer } from '../api/serverActions'
import { RestartDialog, ShutdownDialog } from '../shell/PowerDialogs'
import { DangerStrip } from '../ui/DangerStrip'

export function ServerPowerStrips() {
  const { t } = useTranslation()
  const sessions = useSessions()
  const restart = useRestartServer()
  const shutdown = useShutdownServer()
  const powerBusy = useIsMutating({ mutationKey: POWER_MUTATION_KEY }) > 0
  const [asking, setAsking] = useState<null | 'restart' | 'shutdown'>(null)
  const playing = toNowPlayingRows(sessions.data).length
  return (
    <>
      <DangerStrip
        name="restart"
        title={t('web_admin_server_restart_title')}
        body={playing > 0 ? t('web_admin_server_restart_body', { count: playing }) : t('web_admin_server_restart_body_none')}
        action={t('web_admin_api_restart')}
        onAction={() => setAsking('restart')}
        disabled={powerBusy}
      />
      <DangerStrip name="shutdown" title={t('web_admin_server_shutdown_title')} body={t('web_admin_server_shutdown_body')} action={t('web_admin_shell_qa_shutdown_confirm')} onAction={() => setAsking('shutdown')} disabled={powerBusy} />
      <RestartDialog
        open={asking === 'restart'}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null)
          restart.mutate()
        }}
      />
      <ShutdownDialog
        open={asking === 'shutdown'}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null)
          shutdown.mutate()
        }}
      />
    </>
  )
}
