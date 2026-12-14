import { itemQuery } from '../../../api/itemQuery'
import { useQuery } from '@tanstack/react-query'
import { useApi, useSession } from '../../../api/session'

/** `GET /Items/{id}` of the library / folder (CollectionFolderViewModel.init). */
export function useFolderItem(itemId: string | undefined) {
  const api = useApi()
  const session = useSession()
  return useQuery({ ...itemQuery(api, session?.user.id, itemId ?? ''), enabled: !!itemId && !!session, staleTime: 5 * 60_000 })
}
