import midiState from '@/features/midi'
import { Player } from '@/features/player'
import type { HandSettings, MidiStateEvent, Song } from '@/types'
import { useAtomValue } from 'jotai'
import { useEffect } from 'react'
import { getNotesByHand, secondsToUnits, unitsToSeconds } from '../music-sheet/song-to-music-sheet'
import { allowedWrongKeysAtom } from './settings'
import { SmartSheet } from './smart-sheet'

type SmartSheetOptions = {
  player: Player
  song: Song
  hands: HandSettings
  transpose: number
  isEnabled: boolean
}

const SAME_TIME_TOLERANCE = 0.001

/** While playback is paused, move the song position along with what is played on the keyboard. */
export function useSmartSheet({ player, song, hands, transpose, isEnabled }: SmartSheetOptions) {
  const allowedWrongKeys = useAtomValue(allowedWrongKeysAtom)
  useEffect(() => {
    if (!isEnabled) {
      return
    }
    const smartSheet = new SmartSheet(getNotesByHand(song, hands, transpose), allowedWrongKeys)
    let followedTime: number | undefined

    const isInsideLoop = (time: number) => {
      const loop = player.store.get(player.range)
      return !loop || (loop[0] <= time && time <= loop[1])
    }

    const handleKey = ({ type, note }: MidiStateEvent) => {
      if (type !== 'down' || player.isPlaying() || player.isCountingDown()) {
        return
      }
      const time = player.getTime()
      const wasMovedElsewhere =
        followedTime === undefined || Math.abs(time - followedTime) > SAME_TIME_TOLERANCE
      if (wasMovedElsewhere) {
        smartSheet.moveTo(secondsToUnits(song, time))
        followedTime = time
      }
      const nextTime = unitsToSeconds(song, smartSheet.press(note))
      if (nextTime !== time && isInsideLoop(nextTime)) {
        player.seek(nextTime)
        followedTime = nextTime
      }
    }

    midiState.subscribe(handleKey)
    return () => midiState.unsubscribe(handleKey)
  }, [player, song, hands, transpose, isEnabled, allowedWrongKeys])
}
