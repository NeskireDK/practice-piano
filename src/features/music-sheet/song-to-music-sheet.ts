import { KEY_SIGNATURE, transposeKeySignature, transposeMidi } from '@/features/theory'
import type { Hand, HandSettings, Song } from '@/types'
import { inferKeySignature } from './pitch-spelling'
import { buildStaffRhythm, SheetMeasure, StaffRhythm, TimedNote, UNITS_PER_QUARTER } from './rhythm'

export type Clef = 'treble' | 'bass'
export type KeyedMeasure = SheetMeasure & { key: KEY_SIGNATURE }
export type Staff = StaffRhythm & { clefs: Clef[] }

export type MusicSheet = {
  measures: KeyedMeasure[]
  staves: [Staff, Staff]
  quarterBpm?: number
}

export type MusicSheetOptions = {
  hands: HandSettings
  transpose: number
  keySignature?: KEY_SIGNATURE
}

const MIDDLE_C = 60
const MIN_NOTES_TO_INFER_KEY = 8
const COMFORTABLE_PITCHES: Record<Clef, { own: number; other: number }> = {
  bass: { own: 64, other: 59 },
  treble: { own: 55, other: 60 },
}

export function secondsToUnits(song: Song, seconds: number) {
  return (song.secondsToTicks(seconds) * UNITS_PER_QUARTER) / song.ppq
}

export function unitsToSeconds(song: Song, units: number) {
  return song.ticksToSeconds((units * song.ppq) / UNITS_PER_QUARTER)
}

function findLatest<T extends { time: number }>(events: T[], time: number): T | undefined {
  const toleranceSeconds = 0.001
  return events.findLast((event) => event.time <= time + toleranceSeconds)
}

function getNotesBeforeKnownKey({ notes, keySignatures = [] }: Song) {
  const firstKnownKey = keySignatures[0]
  const before = firstKnownKey ? notes.filter((note) => note.time < firstKnownKey.time) : []
  return before.length >= MIN_NOTES_TO_INFER_KEY ? before : notes
}

function buildMeasures(song: Song, { keySignature, transpose }: MusicSheetOptions): KeyedMeasure[] {
  const inferredKey = inferKeySignature(getNotesBeforeKnownKey(song).map((note) => note.midiNote))
  const starts = song.measures.map((measure) => Math.round(secondsToUnits(song, measure.time)))
  const measures = song.measures.map((measure, i) => {
    const { numerator, denominator } = findLatest(song.timeSignatures ?? [], measure.time) ??
      song.timeSignature ?? { numerator: 4, denominator: 4 }
    const fullLength = Math.round((numerator * 4 * UNITS_PER_QUARTER) / denominator)
    const key =
      keySignature ??
      findLatest(song.keySignatures ?? [], measure.time)?.key ??
      song.keySignature ??
      inferredKey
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

/** Notes per hand. A song with only one hand is divided at middle C. */
export function getNotesByHand(
  song: Song,
  hands: HandSettings,
  transpose: number,
): { left: TimedNote[]; right: TimedNote[] } {
  const toTimedNotes = (hand: Hand) =>
    song.notes
      .filter((note) => hands[note.track]?.hand === hand)
      .map((note) => ({
        midiNote: transposeMidi(note.midiNote, transpose),
        start: secondsToUnits(song, note.time),
        end: secondsToUnits(song, note.time + note.duration),
      }))
  const left = toTimedNotes('left')
  const right = toTimedNotes('right')
  if (left.length > 0 && right.length > 0) {
    return { left, right }
  }
  const all = [...left, ...right]
  return {
    left: all.filter((note) => note.midiNote < MIDDLE_C),
    right: all.filter((note) => note.midiNote >= MIDDLE_C),
  }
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
  const { left, right } = getNotesByHand(song, options.hands, options.transpose)
  const buildStaff = (notes: TimedNote[], initialClef: Clef): Staff => ({
    ...buildStaffRhythm(notes, measures),
    clefs: chooseClefs(notes, measures, initialClef),
  })
  return {
    measures,
    staves: [buildStaff(right, 'treble'), buildStaff(left, 'bass')],
    quarterBpm: song.bpms[0]?.bpm,
  }
}
