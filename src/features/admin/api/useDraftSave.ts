// The save of a draft page: busy while it runs, the server's reason in the Save bar when it fails (the changes stay), the draft emptied and a notice when it worked.
import { useState } from 'react'
import { notice } from '../ui/notices'
import { describeAdminError } from './useAdminMutation'

/** Call it next to `useDraft` (before the page's early returns); `save(run, saved)` runs the page's own writes and refreshes. */
export function useDraftSave(draft: { reset: () => void }): { saving: boolean; error: string | null; save: (run: () => Promise<void>, saved: string) => Promise<void> } {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async (run: () => Promise<void>, saved: string) => {
    setSaving(true)
    setError(null)
    try {
      await run()
      draft.reset()
      notice(saved)
    } catch (e) {
      setError(describeAdminError(e))
    } finally {
      setSaving(false)
    }
  }
  return { saving, error, save }
}
