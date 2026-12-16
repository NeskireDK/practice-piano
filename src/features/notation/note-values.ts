import { getBeatLength, getCellLength, ScoreMeasure, UNITS_PER_QUARTER } from './rhythm'

export type NoteValue = { length: number; type: string; dots: number; isTriplet: boolean }
export type PlacedValue = NoteValue & { start: number }

const plain = (length: number, type: string, dots = 0): NoteValue => ({
  length,
  type,
  dots,
  isTriplet: false,
})
const triplet = (length: number, type: string): NoteValue => ({
  length,
  type,
  dots: 0,
  isTriplet: true,
})

const PLAIN_VALUES = [
  plain(144, 'whole', 1),
  plain(96, 'whole'),
  plain(72, 'half', 1),
  plain(48, 'half'),
  plain(36, 'quarter', 1),
  plain(24, 'quarter'),
  plain(18, 'eighth', 1),
  plain(12, 'eighth'),
  plain(9, '16th', 1),
  plain(6, '16th'),
  plain(3, '32nd'),
]
const TRIPLET_VALUES = [triplet(16, 'quarter'), triplet(8, 'eighth'), triplet(4, '16th')]
const SMALLEST_VALUE = plain(3, '32nd')
const SYNCOPATED_LENGTHS = [24, 36]

export function getTripletCellStart(
  position: number,
  tripletCells: Set<number>,
  measure: ScoreMeasure,
): number | undefined {
  const cellLength = getCellLength(measure)
  const offset = position - measure.start
  const cellStart = measure.start + Math.floor(offset / cellLength) * cellLength
  return tripletCells.has(cellStart) ? cellStart : undefined
}

/** Split a stretch of one measure into values that exist in notation, keeping beats visible. */
export function splitIntoNoteValues(
  start: number,
  end: number,
  measure: ScoreMeasure,
  tripletCells: Set<number>,
): PlacedValue[] {
  const placed: PlacedValue[] = []
  const beatLength = getBeatLength(measure)
  const cellLength = getCellLength(measure)
  let position = start

  while (position < end) {
    const remaining = end - position
    const cellStart = getTripletCellStart(position, tripletCells, measure)
    const toCellEnd = cellStart === undefined ? Infinity : cellStart + cellLength - position
    const isInsideTriplet =
      toCellEnd < cellLength || (toCellEnd === cellLength && remaining < cellLength)
    const value = isInsideTriplet
      ? TRIPLET_VALUES.find((candidate) => candidate.length <= Math.min(remaining, toCellEnd))
      : PLAIN_VALUES.find((candidate) => fitsPlainly(candidate.length, position, remaining))
    const chosen = value ?? {
      ...SMALLEST_VALUE,
      length: Math.min(remaining, SMALLEST_VALUE.length),
    }
    placed.push({ ...chosen, start: position })
    position += chosen.length
  }
  return placed

  function fitsPlainly(length: number, from: number, remaining: number) {
    if (length > remaining) {
      return false
    }
    const endsAt = from + length
    const endCell = getTripletCellStart(endsAt, tripletCells, measure)
    if (endCell !== undefined && endCell !== endsAt && endsAt < measure.start + measure.length) {
      return false
    }
    const offsetInBeat = (from - measure.start) % beatLength
    const fillsWholeBeats = length < beatLength || length % beatLength === 0
    const isOnBeat = offsetInBeat === 0 && (fillsWholeBeats || beatLength === UNITS_PER_QUARTER)
    const isSyncopation =
      beatLength === UNITS_PER_QUARTER &&
      offsetInBeat === beatLength / 2 &&
      length === remaining &&
      SYNCOPATED_LENGTHS.includes(length)
    return isOnBeat || isSyncopation || length <= beatLength - offsetInBeat
  }
}
