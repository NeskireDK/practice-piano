import midiState from '@/features/midi'
import { Player } from '@/features/player'
import type { HandSettings, MidiStateEvent, Song } from '@/types'
import { useAtomValue } from 'jotai'
import { useEffect } from 'react'
import { getNotesByHand, secondsToUnits, unitsToSeconds } from '../music-sheet/song-to-music-sheet'
import { PlayingFollower } from './playing-follower'
import { allowedWrongKeysAtom } from './settings'

type FollowPlayingOptions = {
  player: Player
  song: Song
  hands: HandSettings
  transpose: number
  isEnabled: boolean
}

const SAME_TIME_TOLERANCE = 0.001

/** While playback is paused, move the song position along with what is played on the keyboard. */
export function useFollowPlaying({
  player,
  song,
  hands,
  transpose,
  isEnabled,
}: FollowPlayingOptions) {
  const allowedWrongKeys = useAtomValue(allowedWrongKeysAtom)
  useEffect(() => {
    if (!isEnabled) {
      return
    }
    const follower = new PlayingFollower(getNotesByHand(song, hands, transpose), allowedWrongKeys)
    let followedTime: number | undefined

    const isInsideLoop = (time: number) => {
      const loop = player.store.get(player.range)
      return !loop || (loop[0] <= time && time <= loop[1])
    }

    const follow = (note: number) => {
      if (player.isPlaying() || player.isCountingDown()) {
        return
      }
      const time = player.getTime()
      const wasMovedElsewhere =
        followedTime === undefined || Math.abs(time - followedTime) > SAME_TIME_TOLERANCE
      if (wasMovedElsewhere) {
        follower.moveTo(secondsToUnits(song, time))
        followedTime = time
      }
      const nextTime = unitsToSeconds(song, follower.press(note))
      if (nextTime !== time && isInsideLoop(nextTime)) {
        player.seek(nextTime)
        followedTime = nextTime
      }
    }

    const pendingKeys = new Set<ReturnType<typeof setTimeout>>()
    const followAfterSound = ({ type, note }: MidiStateEvent) => {
      if (type !== 'down') {
        return
      }
      const pendingKey = setTimeout(() => {
        pendingKeys.delete(pendingKey)
        follow(note)
      })
      pendingKeys.add(pendingKey)
    }

    midiState.subscribe(followAfterSound)
    return () => {
      midiState.unsubscribe(followAfterSound)
      pendingKeys.forEach(clearTimeout)
    }
  }, [player, song, hands, transpose, isEnabled, allowedWrongKeys])
}
