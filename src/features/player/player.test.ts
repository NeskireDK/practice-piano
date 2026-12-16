import type { Song } from '@/types'
import { Player } from './player'

describe('getTimeSignatureForTime', () => {
  it('uses the latest time signature that has started', () => {
    const timeSignatures = [
      { time: 0, numerator: 4, denominator: 4 },
      { time: 1, numerator: 3, denominator: 4 },
    ]
    const player = new Player(undefined as never)
    player.getSong = () => ({ timeSignatures }) as Song
    expect([0.5, 1, 60].map((time) => player.getTimeSignatureForTime(time).numerator)).toEqual([
      4, 3, 3,
    ])
  })
})
