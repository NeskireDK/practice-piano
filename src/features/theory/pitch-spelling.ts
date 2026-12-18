import { getKeySignatures, KEY_SIGNATURE } from './key-signature'

export type SpelledPitch = { step: string; alter: number; octave: number }
export type SpellableNote = { midiNote: number; start: number; part: string }

const STEPS_BY_FIFTHS = ['F', 'C', 'G', 'D', 'A', 'E', 'B']
const STEP_SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const ACCIDENTAL_SYMBOLS: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯', 2: '𝄪' }
const FLATTEST_CHROMATIC_FIFTH = -3
const FLATTEST_CHORD_ROOT_FIFTH = -5
const FLATTEST_TONIC_FIFTH = -5
const FLATTEST_SCALE_FIFTH = -1
const SHARPEST_SCALE_FIFTH = 5
const FLATTEST_RAISED_FIFTH = 6
const KEY_CENTER_FIFTH = 2
const NOTES_BEFORE_IN_CONTEXT = 10
const NOTES_AFTER_IN_CONTEXT = 42
const FIFTHS_ABOVE_TONIC = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5]
export const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11]

function modulo(value: number, divisor: number) {
  return ((value % divisor) + divisor) % divisor
}

/** Position on the circle of fifths: -7 (Cb) to 7 (C#), with C at 0. */
export function getFifths(key: KEY_SIGNATURE): number {
  return getKeySignatures().indexOf(key) - 7
}

function toPitch(noteFifth: number, midiNote: number): SpelledPitch {
  const step = STEPS_BY_FIFTHS[modulo(noteFifth + 1, 7)]
  const alter = Math.floor((noteFifth + 1) / 7)
  const octave = (midiNote - alter - STEP_SEMITONES[step]) / 12 - 1
  return { step, alter, octave }
}

function fifthInRange(midiNote: number, flattestFifth: number) {
  return flattestFifth + modulo(midiNote * 7 - flattestFifth, 12)
}

/**
 * Name a MIDI note the way a musician would write it in the given key, without other notes to go by.
 * The neighbors decide the one tone that goes both ways: D sharp beside E, but E flat beside D.
 */
export function spellPitch(
  midiNote: number,
  fifths: number,
  neighbors: number[] = [],
): SpelledPitch {
  const leansUp = neighbors.includes(midiNote + 1) && !neighbors.includes(midiNote - 1)
  const flattestFifth = fifths + FLATTEST_CHROMATIC_FIFTH + (leansUp ? 1 : 0)
  return toPitch(fifthInRange(midiNote, flattestFifth), midiNote)
}

/** Name a chord root or bass note, from the key's flat side to its sharp side: Bb and F# in C. */
export function spellChordRoot(pitchClass: number, fifths: number): SpelledPitch {
  return toPitch(fifthInRange(pitchClass, fifths + FLATTEST_CHORD_ROOT_FIFTH), pitchClass)
}

/** The alteration the key signature gives a step: 1 for F in G major, -1 for B in F major. */
export function getKeyAlter(step: string, fifths: number): number {
  return Math.floor((6 - STEPS_BY_FIFTHS.indexOf(step) + fifths) / 7)
}

/** A note name with its accidental: F♯4 is "F♯". */
export function getPitchName({ step, alter }: SpelledPitch): string {
  return step + ACCIDENTAL_SYMBOLS[alter]
}

function countPitchClassesAround(pitchClasses: number[]): number[][] {
  const counts = new Array(12).fill(0)
  let windowStart = 0
  let windowEnd = 0
  return pitchClasses.map((_, position) => {
    const wantedStart = Math.max(0, position - NOTES_BEFORE_IN_CONTEXT)
    const wantedEnd = Math.min(pitchClasses.length, position + NOTES_AFTER_IN_CONTEXT + 1)
    for (; windowEnd < wantedEnd; windowEnd++) {
      counts[pitchClasses[windowEnd]]++
    }
    for (; windowStart < wantedStart; windowStart++) {
      counts[pitchClasses[windowStart]]--
    }
    return [...counts]
  })
}

/** Every likely tonic votes for a spelling, weighted by how often that tonic sounds nearby. */
function voteForFifth(pitchClass: number, countsAround: number[], fifths: number): number {
  const votes = new Map<number, number>()
  countsAround.forEach((count, tonic) => {
    if (count === 0) {
      return
    }
    const tonicFifth = fifthInRange(tonic, fifths + FLATTEST_TONIC_FIFTH)
    const candidate = tonicFifth + FIFTHS_ABOVE_TONIC[modulo(pitchClass - tonic, 12)]
    votes.set(candidate, (votes.get(candidate) ?? 0) + count)
  })
  const distanceFromKey = (fifth: number) => Math.abs(fifth - fifths - KEY_CENTER_FIFTH)
  return [...votes.entries()].reduce((best, entry) => {
    const isMoreVotes = entry[1] > best[1]
    const isCloserTie = entry[1] === best[1] && distanceFromKey(entry[0]) < distanceFromKey(best[0])
    return isMoreVotes || isCloserTie ? entry : best
  })[0]
}

function groupBy<T, K>(items: T[], getGroup: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  items.forEach((item) => groups.set(getGroup(item), [...(groups.get(getGroup(item)) ?? []), item]))
  return groups
}

function findNotesLeaningUp(notes: SpellableNote[]): Set<SpellableNote> {
  const leaningUp = new Set<SpellableNote>()
  const parts = groupBy(notes, (note) => note.part)
  parts.forEach((partNotes) => {
    const onsets = [...groupBy(partNotes, (note) => note.start).entries()]
      .sort(([a], [b]) => a - b)
      .map(([, group]) => group)
    onsets.forEach((group, i) => {
      const neighbors = [...(onsets[i - 1] ?? []), ...(onsets[i + 1] ?? [])].map(
        (note) => note.midiNote,
      )
      group
        .filter((note) => neighbors.includes(note.midiNote + 1))
        .filter((note) => !neighbors.includes(note.midiNote - 1))
        .forEach((note) => leaningUp.add(note))
    })
  })
  return leaningUp
}

function raiseIfLeaningUp(noteFifth: number, fifths: number, isLeaningUp: boolean) {
  const fromKey = noteFifth - fifths
  const isInScale = fromKey >= FLATTEST_SCALE_FIFTH && fromKey <= SHARPEST_SCALE_FIFTH
  if (!isLeaningUp || isInScale) {
    return noteFifth
  }
  return fifths + FLATTEST_RAISED_FIFTH + modulo(fromKey - FLATTEST_RAISED_FIFTH, 12)
}

/**
 * Name every note from the notes around it (Meredith's ps13), so a song in C minor gets B natural
 * and E flat even under a key signature that says otherwise. A note stepping up to its neighbor
 * is written sharp. Returns the spellings in the order of the notes given.
 */
export function spellNotes(
  notes: SpellableNote[],
  getKeyFifths: (note: SpellableNote) => number,
): SpelledPitch[] {
  const inTimeOrder = [...notes].sort((a, b) => a.start - b.start || a.midiNote - b.midiNote)
  const pitchClasses = inTimeOrder.map((note) => modulo(note.midiNote, 12))
  const countsAround = countPitchClassesAround(pitchClasses)
  const leaningUp = findNotesLeaningUp(notes)
  const spellings = new Map<SpellableNote, SpelledPitch>()
  inTimeOrder.forEach((note, position) => {
    const fifths = getKeyFifths(note)
    const contextFifth = voteForFifth(pitchClasses[position], countsAround[position], fifths)
    const noteFifth = raiseIfLeaningUp(contextFifth, fifths, leaningUp.has(note))
    spellings.set(note, toPitch(noteFifth, note.midiNote))
  })
  return notes.map((note) => spellings.get(note)!)
}

/** Pick the key that needs the fewest accidentals, preferring simple keys on a tie. */
export function inferKeySignature(midiNotes: number[]): KEY_SIGNATURE {
  const countByPitchClass = new Array(12).fill(0)
  midiNotes.forEach((midiNote) => countByPitchClass[modulo(midiNote, 12)]++)
  const simplestFirst = getKeySignatures()
    .filter((key) => Math.abs(getFifths(key)) <= 6)
    .sort((a, b) => Math.abs(getFifths(a)) - Math.abs(getFifths(b)))
  const countInKey = (key: KEY_SIGNATURE) =>
    MAJOR_SCALE.reduce(
      (total, degree) => total + countByPitchClass[modulo(getFifths(key) * 7 + degree, 12)],
      0,
    )
  return simplestFirst.reduce((best, key) => (countInKey(key) > countInKey(best) ? key : best))
}
