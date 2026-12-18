import { KEY_SIGNATURE, transposeKeySignature, transposeMidi } from '@/features/theory'
import type { HandSettings, Song } from '@/types'
import { BassChord, findBassChords } from './bass-chords'
import { mergeOnsets, Onset } from './onsets'
import { getKeyAt, getKeySections } from './opening-key'
import { buildStaffRhythm, SheetMeasure, StaffRhythm, TimedNote, UNITS_PER_QUARTER } from './rhythm'
import { getNoteHands, spellSong } from './song-spelling'

export type Clef = 'treble' | 'bass'
export type KeyedMeasure = SheetMeasure & { key: KEY_SIGNATURE }
export type Staff = StaffRhythm & { clefs: Clef[] }

export type MusicSheet = {
  measures: KeyedMeasure[]
  staves: [Staff, Staff]
  onsets: Onset[]
  bassChords: BassChord[]
  quarterBpm?: number
}

export type MusicSheetOptions = {
  hands: HandSettings
  transpose: number
  keySignature?: KEY_SIGNATURE
  showBassChords?: boolean
}

const COMFORTABLE_PITCHES: Record<Clef, { own: number; other: number }> = {
  bass: { own: 64, other: 59 },
  treble: { own: 55, other: 60 },
}

export function secondsToUnits(song: Song, seconds: number) {
  return (song.secondsToTicks(seconds) * UNITS_PER_QUARTER) / song.ppq
}

export function unitsToSeconds(song: Song, units: number) {
  return song.ticksToSeconds(Math.round((units * song.ppq) / UNITS_PER_QUARTER))
}

function findLatest<T extends { time: number }>(events: T[], time: number): T | undefined {
  const toleranceSeconds = 0.001
  return events.findLast((event) => event.time <= time + toleranceSeconds)
}

function buildMeasures(song: Song, { keySignature, transpose }: MusicSheetOptions): KeyedMeasure[] {
  const sections = getKeySections(song, keySignature)
  const starts = song.measures.map((measure) => Math.round(secondsToUnits(song, measure.time)))
  const measures = song.measures.map((measure, i) => {
    const { numerator, denominator } = findLatest(song.timeSignatures ?? [], measure.time) ??
      song.timeSignature ?? { numerator: 4, denominator: 4 }
    const fullLength = Math.round((numerator * 4 * UNITS_PER_QUARTER) / denominator)
    const key = getKeyAt(sections, measure.time)
    return {
      start: starts[i],
      length: i + 1 < starts.length ? starts[i + 1] - starts[i] : fullLength,
      numerator,
      denominator,
      key: transposeKeySignature(key, transpose),
    }
  })
  return measures.filter((measure) => measure.length > 0)
}

/** Notes per hand, each with its spelling when spellings are given. */
export function getNotesByHand(
  song: Song,
  hands: HandSettings,
  transpose: number,
  spellings?: ReturnType<typeof spellSong>,
): { left: TimedNote[]; right: TimedNote[] } {
  const noteHands = getNoteHands(song, hands, transpose)
  const toTimedNotes = (hand: 'left' | 'right') =>
    song.notes
      .filter((note) => noteHands.get(note) === hand)
      .map((note) => ({
        midiNote: transposeMidi(note.midiNote, transpose),
        start: secondsToUnits(song, note.time),
        end: secondsToUnits(song, note.time + note.duration),
        spelling: spellings?.get(note),
      }))
  return { left: toTimedNotes('left'), right: toTimedNotes('right') }
}

function getAveragePitch(notes: TimedNote[]) {
  return notes.length === 0
    ? undefined
    : notes.reduce((total, note) => total + note.midiNote, 0) / notes.length
}

/** Change clef only when two measures in a row with notes would sit far off the staff. */
export function chooseClefs(
  notes: TimedNote[],
  measures: SheetMeasure[],
  initialClef: Clef,
): Clef[] {
  const averages = measures.map(({ start, length }) =>
    getAveragePitch(notes.filter((note) => note.start >= start && note.start < start + length)),
  )
  const leavesClef = (pitch: number, clef: Clef) => {
    const limits = COMFORTABLE_PITCHES[initialClef]
    const limit = clef === initialClef ? limits.own : limits.other
    return clef === 'bass' ? pitch > limit : pitch < limit
  }
  let clef = initialClef
  return averages.map((pitch, i) => {
    const nextPitch = averages.slice(i + 1).find((average) => average !== undefined) ?? pitch
    if (pitch !== undefined && leavesClef(pitch, clef) && leavesClef(nextPitch!, clef)) {
      clef = clef === 'bass' ? 'treble' : 'bass'
    }
    return clef
  })
}

/** Work out the written music for a song: measures, keys, clefs and rhythm for both hands. */
export function songToMusicSheet(song: Song, options: MusicSheetOptions): MusicSheet {
  const measures = buildMeasures(song, options)
  const spellings = spellSong(song, options)
  const { left, right } = getNotesByHand(song, options.hands, options.transpose, spellings)
  const buildStaff = (notes: TimedNote[], initialClef: Clef): Staff => ({
    ...buildStaffRhythm(notes, measures),
    clefs: chooseClefs(notes, measures, initialClef),
  })
  const staves: [Staff, Staff] = [buildStaff(right, 'treble'), buildStaff(left, 'bass')]
  return {
    measures,
    staves,
    bassChords: options.showBassChords ? findBassChords({ left, right }, measures) : [],
    onsets: mergeOnsets(staves.map((staff) => staff.onsets)),
    quarterBpm: song.bpms[0]?.bpm,
  }
}
