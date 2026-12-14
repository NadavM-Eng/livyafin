// The hidden file input: the chosen file goes on, and the input is cleared so choosing the same file again still counts.
// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import type { ChangeEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useFilePicker } from './useFilePicker'

describe('useFilePicker', () => {
  it('hands on the chosen file and clears the input', () => {
    const onFile = vi.fn()
    const { result } = renderHook(() => useFilePicker('image/*', onFile))
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    const target = { files: [file], value: 'C:\\fakepath\\a.png' }
    result.current.props.onChange({ target } as unknown as ChangeEvent<HTMLInputElement>)
    expect(onFile).toHaveBeenCalledWith(file)
    expect(target.value).toBe('')
    expect(result.current.props).toMatchObject({ type: 'file', accept: 'image/*', hidden: true })
  })
})
