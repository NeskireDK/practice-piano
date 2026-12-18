import type { SpelledPitch } from '@/features/theory'
import type { Onset } from './onsets'

export const UNITS_PER_QUARTER = 24

export type TimedNote = { midiNote: number; start: number; end: number; spelling?: SpelledPitch }

export type SheetMeasure = {
  start: number
  length: number
  numerator: number
  denominator: number
}

export type VoiceEntry = { start: number; end: number; midiNotes: number[] }

export type StaffRhythm = {
  voices: [VoiceEntry[], VoiceEntry[]]
  tripletCells: Set<number>
  onsets: Onset[]
  spellings: Map<string, SpelledPitch>
}

type Grid = { step: number; isTriplet: boolean; complexity: number }
type Cell = { start: number; length: number; grid: Grid }

const COARSEST_GRID: Grid = { step: 12, isTriplet: false, complexity: 0 }
const GRIDS: Grid[] = [
  COARSEST_GRID,
  { step: 6, isTriplet: false, complexity: 0.1 },
  { step: 8, isTriplet: true, complexity: 0.3 },
  { step: 3, isTriplet: false, complexity: 0.8 },
  { step: 4, isTriplet: true, complexity: 0.8 },
]
const MERGED_ONSETS_COST = 1
const SAME_ONSET_TOLERANCE = 1.5
const SHORTEST_NOTE = 3
const LONGEST_FILLED_GAP = 12
const LEGATO_OVERLAP_SHARE = 0.2
const PLAYED_LENGTH_SHARES = [1, 0.95]

/** Find a written note's spelling by where it starts on the sheet and its MIDI note. */
export function getSpellingKey(start: number, midiNote: number) {
  return `${start}:${midiNote}`
}

export function isCompoundMeter({ numerator, denominator }: SheetMeasure) {
  return denominator >= 8 && numerator % 3 === 0
}

/** Length of one felt beat: a dotted quarter in 6/8, otherwise a quarter. */
export function getBeatLength(measure: SheetMeasure) {
  const pulse = (UNITS_PER_QUARTER * 4) / measure.denominator
  return isCompoundMeter(measure) ? pulse * 3 : UNITS_PER_QUARTER
}

export function getCellLength(measure: SheetMeasure) {
  return measure.denominator >= 8 ? UNITS_PER_QUARTER / 2 : UNITS_PER_QUARTER
}

function roundTo(value: number, step: number) {
  return Math.round(value / step) * step
}

function getGridCost(offsets: number[], grid: Grid) {
  let cost = grid.complexity
  offsets.forEach((offset, i) => {
    const snapped = roundTo(offset, grid.step)
    cost += Math.abs(offset - snapped)
    const previous = offsets[i - 1]
    const isSeparateOnset = i > 0 && offset - previous > SAME_ONSET_TOLERANCE
    if (isSeparateOnset && roundTo(previous, grid.step) === snapped) {
      cost += MERGED_ONSETS_COST
    }
  })
  return cost
}

function chooseGrid(offsets: number[], cellLength: number): Grid {
  return GRIDS.filter((grid) => cellLength % grid.step === 0).reduce((best, grid) =>
    getGridCost(offsets, grid) < getGridCost(offsets, best) ? grid : best,
  )
}

function buildCells(notes: TimedNote[], measures: SheetMeasure[]): Cell[] {
  const cells: Cell[] = []
  let noteIndex = 0
  for (const measure of measures) {
    const measureEnd = measure.start + measure.length
    const cellLength = getCellLength(measure)
    for (let start = measure.start; start < measureEnd; start += cellLength) {
      const length = Math.min(cellLength, measureEnd - start)
      const offsets: number[] = []
      while (noteIndex < notes.length && notes[noteIndex].start < start + length) {
        offsets.push(Math.max(0, notes[noteIndex].start - start))
        noteIndex++
      }
      const grid = length === cellLength ? chooseGrid(offsets, length) : COARSEST_GRID
      cells.push({ start, length, grid })
    }
  }
  return cells
}

function createCellFinder(cells: Cell[]) {
  return (position: number): Cell => {
    let low = 0
    let high = cells.length - 1
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if (cells[middle].start <= position) {
        low = middle
      } else {
        high = middle - 1
      }
    }
    return cells[low]
  }
}

/** MuseScore exports notes at 95% of their written length; other programs use the full length. */
function detectPlayedLengthShare(notes: TimedNote[]) {
  const getError = (share: number) =>
    notes.reduce((total, note) => {
      const length = (note.end - note.start) / share
      return (
        total +
        Math.min(Math.abs(length - roundTo(length, 6)), Math.abs(length - roundTo(length, 8)))
      )
    }, 0)
  return PLAYED_LENGTH_SHARES.reduce((best, share) =>
    getError(share) < getError(best) ? share : best,
  )
}

function snapStart(position: number, cell: Cell) {
  const snapped = cell.start + roundTo(position - cell.start, cell.grid.step)
  return Math.min(snapped, cell.start + cell.length)
}

function snapEnd(position: number, cell: Cell) {
  const step = cell.grid.isTriplet ? cell.grid.step : Math.min(cell.grid.step, 6)
  return Math.min(cell.start + roundTo(position - cell.start, step), cell.start + cell.length)
}

function getBeatEnd(position: number, measures: SheetMeasure[]) {
  const measure = measures.findLast(({ start }) => start <= position) ?? measures[0]
  const beatLength = getBeatLength(measure)
  const beats = Math.ceil((position - measure.start) / beatLength)
  return measure.start + Math.min(beats * beatLength, measure.length)
}

/** Absorb small overlaps and the short silences of detached playing into the written length. */
function tidyEnd(start: number, end: number, nextStart: number, beatEnd: number) {
  const overlap = end - nextStart
  if (overlap > 0) {
    const isLegato = overlap <= Math.max(SHORTEST_NOTE, LEGATO_OVERLAP_SHARE * (nextStart - start))
    return isLegato ? nextStart : end
  }
  const target = Math.min(nextStart, beatEnd)
  const gap = target - end
  return gap <= Math.min(LONGEST_FILLED_GAP, end - start) ? target : end
}

function groupBy<T>(items: T[], getGroup: (item: T) => number): Map<number, T[]> {
  const groups = new Map<number, T[]>()
  for (const item of items) {
    const group = getGroup(item)
    groups.set(group, [...(groups.get(group) ?? []), item])
  }
  return groups
}

function average(values: number[]) {
  return values.reduce((total, value) => total + value, 0) / values.length
}

function mergeEntries(entries: VoiceEntry[]): VoiceEntry {
  return {
    start: entries[0].start,
    end: Math.min(...entries.map((entry) => entry.end)),
    midiNotes: entries.flatMap((entry) => entry.midiNotes).sort((a, b) => a - b),
  }
}

/** Notes struck together become at most two chords: one per length, highest first. */
function splitIntoChords(notes: TimedNote[]): VoiceEntry[] {
  const chords = [...groupBy(notes, (note) => note.end).entries()]
    .map(([end, group]) => ({
      start: group[0].start,
      end,
      midiNotes: [...new Set(group.map((note) => note.midiNote))].sort((a, b) => a - b),
    }))
    .sort((a, b) => average(b.midiNotes) - average(a.midiNotes))
  return chords.length <= 2 ? chords : [chords[0], mergeEntries(chords.slice(1))]
}

function assignVoices(chordsByStart: VoiceEntry[][]): [VoiceEntry[], VoiceEntry[]] {
  const voices: [VoiceEntry[], VoiceEntry[]] = [[], []]
  const getFreeFrom = (voice: number) => voices[voice].at(-1)?.end ?? 0

  const isBelowUpcomingNotes = (chord: VoiceEntry, index: number) => {
    const notesWhileHeld: number[] = []
    for (let i = index + 1; chordsByStart[i]?.[0].start < chord.end; i++) {
      notesWhileHeld.push(...chordsByStart[i].flatMap((upcoming) => upcoming.midiNotes))
    }
    return notesWhileHeld.length > 0 && average(notesWhileHeld) > average(chord.midiNotes)
  }

  chordsByStart.forEach((chords, index) => {
    const start = chords[0].start
    const freeVoices = [0, 1].filter((voice) => getFreeFrom(voice) <= start)
    if (freeVoices.length === 2 && chords.length === 2) {
      voices[0].push(chords[0])
      voices[1].push(chords[1])
      return
    }
    const chord = mergeEntries(chords)
    if (freeVoices.length === 2) {
      voices[isBelowUpcomingNotes(chord, index) ? 1 : 0].push(chord)
      return
    }
    const soonestFree = getFreeFrom(0) <= getFreeFrom(1) ? 0 : 1
    const voice = freeVoices[0] ?? soonestFree
    const held = voices[voice].at(-1)
    if (held && held.end > start) {
      held.end = start
    }
    voices[voice].push(chord)
  })
  return voices
}

/** Turn played notes into written rhythm: on the beat grid, in one or two voices. */
export function buildStaffRhythm(notes: TimedNote[], measures: SheetMeasure[]): StaffRhythm {
  if (measures.length === 0) {
    return { voices: [[], []], tripletCells: new Set(), onsets: [], spellings: new Map() }
  }
  const sorted = [...notes].sort((a, b) => a.start - b.start)
  const cells = buildCells(sorted, measures)
  const findCell = createCellFinder(cells)
  const playedLengthShare = detectPlayedLengthShare(sorted)
  const lastMeasure = measures[measures.length - 1]
  const sheetEnd = lastMeasure.start + lastMeasure.length

  const snapped = sorted
    .map((note) => {
      const start = snapStart(note.start, findCell(note.start))
      const writtenEnd = start + (note.end - note.start) / playedLengthShare
      const end = Math.min(snapEnd(writtenEnd, findCell(writtenEnd)), sheetEnd)
      const { step } = findCell(start).grid
      return { ...note, recorded: note.start, start, end: Math.max(end, start + Math.min(step, 6)) }
    })
    .filter((note) => note.start < sheetEnd)

  const notesByStart = [...groupBy(snapped, (note) => note.start).entries()].sort(
    ([a], [b]) => a - b,
  )
  const chordsByStart = notesByStart.map(([start, group], i) => {
    const nextStart = notesByStart[i + 1]?.[0] ?? sheetEnd
    const tidied = group.map((note) => ({
      ...note,
      end: Math.min(sheetEnd, tidyEnd(start, note.end, nextStart, getBeatEnd(note.end, measures))),
    }))
    return splitIntoChords(tidied)
  })

  return {
    voices: assignVoices(chordsByStart),
    tripletCells: new Set(cells.filter((cell) => cell.grid.isTriplet).map((cell) => cell.start)),
    onsets: snapped.map((note) => ({ written: note.start, recorded: note.recorded })),
    spellings: new Map(
      snapped
        .filter((note) => note.spelling)
        .map((note) => [getSpellingKey(note.start, note.midiNote), note.spelling!]),
    ),
  }
}
