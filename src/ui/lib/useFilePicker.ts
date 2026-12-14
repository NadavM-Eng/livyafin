// A hidden file input opened by the page's own button: the chosen file goes to `onFile`, and the input is cleared so the same file can be chosen again.
import { useRef, type ChangeEvent } from 'react'

/** Spread `props` on an `<input>` (with any data-* marker), call `open()` from the button. */
export function useFilePicker(accept: string, onFile: (file: File | undefined) => void) {
  const ref = useRef<HTMLInputElement>(null)
  return {
    open: () => ref.current?.click(),
    props: {
      ref,
      type: 'file',
      accept,
      hidden: true,
      onChange: (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        onFile(file)
      },
    },
  }
}
