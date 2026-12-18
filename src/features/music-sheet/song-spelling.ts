import {
  getFifths,
  KEY_SIGNATURE,
  SpelledPitch,
  spellNotes,
  transposeKeySignature,
  transposeMidi,
} from '@/features/theory'
import type { Hand, HandSettings, Song, SongNote } from '@/types'
import { getKeyAt, getKeySections } from './opening-key'

export type SpellingOptions = {
  hands: HandSettings
  transpose: number
  keySignature?: KEY_SIGNATURE
}

const MIDDLE_C = 60
const UNASSIGNED_PART = 'none'

/** The hand that plays each note. A song with only one hand is divided at middle C. */
export function getNoteHands(
  song: Song,
  hands: HandSettings,
  transpose: number,
): Map<SongNote, Hand> {
  const assigned = song.notes.filter((note) => {
    const hand = hands[note.track]?.hand
    return hand === 'left' || hand === 'right'
  })
  const usesBothHands = new Set(assigned.map((note) => hands[note.track].hand)).size === 2
  const byPitch = (note: SongNote): Hand =>
    transposeMidi(note.midiNote, transpose) < MIDDLE_C ? 'left' : 'right'
  return new Map(
    assigned.map((note) => [
      note,
      usesBothHands ? (hands[note.track].hand as Hand) : byPitch(note),
    ]),
  )
}

/** How every note of the song is written, the same in every view. */
export function spellSong(song: Song, options: SpellingOptions): Map<SongNote, SpelledPitch> {
  const sections = getKeySections(song, options.keySignature)
  const noteHands = getNoteHands(song, options.hands, options.transpose)
  const spellable = song.notes.map((note) => ({
    midiNote: transposeMidi(note.midiNote, options.transpose),
    start: note.time,
    part: noteHands.get(note) ?? UNASSIGNED_PART,
  }))
  const keyFifthsAt = (time: number) =>
    getFifths(transposeKeySignature(getKeyAt(sections, time), options.transpose))
  const spellings = spellNotes(spellable, (note) => keyFifthsAt(note.start))
  return new Map(song.notes.map((note, i) => [note, spellings[i]]))
}
