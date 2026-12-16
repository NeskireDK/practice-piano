import { getKeySignatures, KEY_SIGNATURE } from '../theory'

export type SpelledPitch = { step: string; alter: number; octave: number }

const STEPS_BY_FIFTHS = ['F', 'C', 'G', 'D', 'A', 'E', 'B']
const STEP_SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const FLATTEST_CHROMATIC_FIFTH = -3
export const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11]

function modulo(value: number, divisor: number) {
  return ((value % divisor) + divisor) % divisor
}

/** Position on the circle of fifths: -7 (Cb) to 7 (C#), with C at 0. */
export function getFifths(key: KEY_SIGNATURE): number {
  return getKeySignatures().indexOf(key) - 7
}

/**
 * Name a MIDI note the way a musician would write it in the given key.
 * The neighbors decide the one tone that goes both ways: D sharp beside E, but E flat beside D.
 */
export function spellPitch(
  midiNote: number,
  fifths: number,
  neighbors: number[] = [],
): SpelledPitch {
  const leansUp = neighbors.includes(midiNote + 1) && !neighbors.includes(midiNote - 1)
  const flattestFifth = fifths + FLATTEST_CHROMATIC_FIFTH + (leansUp ? 1 : 0)
  const noteFifth = flattestFifth + modulo(midiNote * 7 - flattestFifth, 12)
  const step = STEPS_BY_FIFTHS[modulo(noteFifth + 1, 7)]
  const alter = Math.floor((noteFifth + 1) / 7)
  const octave = (midiNote - alter - STEP_SEMITONES[step]) / 12 - 1
  return { step, alter, octave }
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
