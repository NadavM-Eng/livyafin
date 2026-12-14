// Tests that the music service loads on first use: not when the app starts, and a Play key on a song before anything
// has played (PlaylistDetails calls the item menu's playMusic handler that MusicHost installs) loads it and plays.
// @vitest-environment jsdom
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { getItemMenuHandlers } from '../common/itemMenuHandlers'
import { MusicHost } from './MusicHost'

const service = vi.hoisted(() => ({ loads: 0, playItem: vi.fn(), addToQueue: vi.fn() }))
vi.mock('./service/musicService', () => {
  service.loads++
  return { playItem: service.playItem, addToQueue: service.addToQueue, stop: vi.fn(), pause: vi.fn() }
})

describe('MusicHost', () => {
  it('loads the music service on the first play, not before', async () => {
    render(
      <MemoryRouter>
        <MusicHost />
      </MemoryRouter>,
    )
    expect(service.loads).toBe(0)
    const song: BaseItemDto = { Id: 's', Type: 'Audio' }
    getItemMenuHandlers().playMusic(song, { startIndex: 0, shuffle: false })
    await vi.waitFor(() => expect(service.playItem).toHaveBeenCalledWith(song, { startIndex: 0, shuffle: false }))
    expect(service.loads).toBe(1)
  })
})
