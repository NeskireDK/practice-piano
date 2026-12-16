import { getRangeBands, MusicSheetLayout } from './music-sheet-layout'
import { keepInOrder, mergeOnsets, toRecordedPosition, toWrittenPosition } from './onsets'
import { buildStaffRhythm } from './rhythm'

const COMMON_TIME = { start: 0, length: 96, numerator: 4, denominator: 4 }

describe('onsets', () => {
  const played = [0, 22.5, 49, 71].map((start) => ({ midiNote: 60, start, end: start + 23 }))
  const onsets = mergeOnsets([buildStaffRhythm(played, [COMMON_TIME]).onsets])

  it('goes to the moment a written note was played, early or late', () => {
    expect([0, 24, 48, 72].map((written) => toRecordedPosition(onsets, written))).toEqual([
      0, 22.5, 49, 71,
    ])
  })

  it('uses the first note of a chord spread over both hands', () => {
    const chord = [[{ written: 24, recorded: 25 }], [{ written: 24, recorded: 23 }]]
    expect(toRecordedPosition(mergeOnsets(chord), 24)).toBe(23)
  })

  it('shows every note at its written place when it sounds', () => {
    const written = played.map(({ start }) => toWrittenPosition(keepInOrder(onsets), start))
    expect(written).toEqual([0, 24, 48, 72])
  })

  it('never moves back while time goes on', () => {
    const crossed = keepInOrder([
      { written: 0, recorded: 0 },
      { written: 6, recorded: 9 },
      { written: 12, recorded: 8 },
      { written: 24, recorded: 24 },
    ])
    const positions = Array.from({ length: 60 }, (_, i) => toWrittenPosition(crossed, i / 2))
    expect(positions).toEqual(positions.toSorted((a, b) => a - b))
  })
})

describe('getRangeBands', () => {
  const measure = (index: number, systemIndex: number, left: number) => ({
    start: index * 96,
    end: (index + 1) * 96,
    left,
    right: left + 100,
    systemIndex,
    anchors: [{ position: index * 96, x: left + 10 }],
    notes: [],
  })
  const layout: MusicSheetLayout = {
    measures: [measure(0, 0, 0), measure(1, 0, 100), measure(2, 1, 0), measure(3, 1, 100)],
    systems: [
      { top: 0, bottom: 50 },
      { top: 100, bottom: 150 },
    ],
  }

  it('covers whole bars across a line break', () => {
    expect(getRangeBands(layout, { start: 96, end: 288 })).toEqual([
      { top: 0, bottom: 50, left: 100, right: 200, hasStart: true, hasEnd: false },
      { top: 100, bottom: 150, left: 0, right: 100, hasStart: false, hasEnd: true },
    ])
  })

  it('starts and ends inside a bar', () => {
    expect(getRangeBands(layout, { start: 48, end: 72 })).toEqual([
      { top: 0, bottom: 50, left: 55, right: 77.5, hasStart: true, hasEnd: true },
    ])
  })
})
