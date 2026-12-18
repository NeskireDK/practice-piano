import type { Song } from '@/types'
import { getFifths, inferKeySignature, KEY_SIGNATURE } from '../theory'

const MIN_NOTES_TO_INFER_KEY = 8
const MINOR_KEYS_FLATTEST_FIRST = [
  'Ab',
  'Eb',
  'Bb',
  'F',
  'C',
  'G',
  'D',
  'A',
  'E',
  'B',
  'F#',
  'C#',
  'G#',
  'D#',
  'A#',
]
const TIME_TOLERANCE_SECONDS = 0.001

export type KeySection = { time: number; key: KEY_SIGNATURE }

function getNotesBeforeKnownKey({ notes, keySignatures = [] }: Song) {
  const firstKnownKey = keySignatures[0]
  const before = firstKnownKey ? notes.filter((note) => note.time < firstKnownKey.time) : []
  return before.length >= MIN_NOTES_TO_INFER_KEY ? before : notes
}

/** The key a song starts in: from the MIDI file, or worked out from the notes. */
export function getOpeningKey(song: Song): KEY_SIGNATURE {
  const keyAtStart = song.keySignatures?.findLast(({ time }) => time <= TIME_TOLERANCE_SECONDS)
  return (
    keyAtStart?.key ??
    song.keySignature ??
    inferKeySignature(getNotesBeforeKnownKey(song).map((note) => note.midiNote))
  )
}

/** A key signature fits a major and a minor key, so name both: "F / Dm". */
export function getKeyName(key: KEY_SIGNATURE): string {
  const toReadable = (name: string) => name.replace('b', '♭').replace('#', '♯')
  return `${toReadable(key)} / ${toReadable(MINOR_KEYS_FLATTEST_FIRST[getFifths(key) + 7])}m`
}

/** The song's keys by section. A chosen key replaces only the opening one, up to the next key change. */
export function getKeySections(song: Song, chosenKey?: KEY_SIGNATURE): KeySection[] {
  const laterKeys = (song.keySignatures ?? []).filter(({ time }) => time > TIME_TOLERANCE_SECONDS)
  return [{ time: 0, key: chosenKey ?? getOpeningKey(song) }, ...laterKeys]
}

export function getKeyAt(sections: KeySection[], time: number): KEY_SIGNATURE {
  return (
    sections.findLast((section) => section.time <= time + TIME_TOLERANCE_SECONDS) ?? sections[0]
  ).key
}
