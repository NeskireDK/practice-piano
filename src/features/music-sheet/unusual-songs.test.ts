import * as tonejs from '@tonejs/midi'
import { parseMidi as readMidiFile, writeMidi } from 'midi-file'
import parseMidi from '../parsers/parse-midi'
import type { KEY_SIGNATURE } from '../theory'
import { musicSheetToXml } from './musicxml'
import { songToMusicSheet } from './song-to-music-sheet'

type UnusualSong = {
  notes: { midi: number; beat: number }[]
  meters?: { beat: number; timeSignature: [number, number] }[]
  keys?: { beat: number; sharps: number }[]
  chosenKey?: KEY_SIGNATURE
}

/** The tonejs writer stores wrong key numbers, so they are corrected in the written file. */
function withKeySignatures(midi: Uint8Array, keys: { sharps: number }[]) {
  const file = readMidiFile(midi)
  file.tracks[0]
    .filter((event) => event.type === 'keySignature')
    .forEach((event, i) => (event.key = keys[i].sharps))
  return new Uint8Array(writeMidi(file))
}

function toMusicSheet({ notes, meters = [], keys = [], chosenKey }: UnusualSong) {
  const midi = new tonejs.Midi()
  const { ppq } = midi.header
  midi.header.timeSignatures = meters.map(({ beat, timeSignature }) => ({
    ticks: Math.round(beat * ppq),
    timeSignature,
  }))
  midi.header.keySignatures = keys.map(({ beat }) => ({
    ticks: beat * ppq,
    key: 'C',
    scale: 'major',
  }))
  const track = midi.addTrack()
  notes.forEach(({ midi, beat }) =>
    track.addNote({ midi, ticks: beat * ppq, durationTicks: ppq, velocity: 0.8 }),
  )
  const song = parseMidi(withKeySignatures(midi.toArray(), keys))
  return songToMusicSheet(song, {
    hands: { 0: { hand: 'right' } },
    transpose: 0,
    keySignature: chosenKey,
  })
}

function countWrittenNotes(song: UnusualSong) {
  return musicSheetToXml(toMusicSheet(song)).match(/<pitch>/g)?.length ?? 0
}

describe('unusual songs', () => {
  it('accepts a song without notes', () => {
    expect(() => musicSheetToXml(toMusicSheet({ notes: [] }))).not.toThrow()
  })

  it('keeps notes played before the first time signature', () => {
    const notes = [0, 1, 2, 3, 4].map((beat) => ({ midi: 60 + beat, beat }))
    const meters = [{ beat: 2, timeSignature: [3, 4] as [number, number] }]
    expect(countWrittenNotes({ notes, meters })).toBe(5)
    expect(toMusicSheet({ notes, meters }).measures[1]).toMatchObject({ start: 48, numerator: 3 })
  })

  it('follows later key changes when the opening C is doubtful', () => {
    const opening = [60, 70, 65, 69, 60, 70, 65, 69]
    const notes = [...opening, 64, 68, 71, 75].map((midi, beat) => ({ midi, beat }))
    const keys = [
      { beat: 0, sharps: 0 },
      { beat: 8, sharps: 4 },
    ]
    expect(toMusicSheet({ notes, keys }).measures.map(({ key }) => key)).toEqual(['F', 'F', 'E'])
  })

  it('lets a chosen key replace only the opening key', () => {
    const notes = [60, 62, 64, 65, 67, 69, 71, 72, 64, 68, 71, 75].map((midi, beat) => ({
      midi,
      beat,
    }))
    const keys = [
      { beat: 0, sharps: 0 },
      { beat: 8, sharps: 4 },
    ]
    const keysByMeasure = toMusicSheet({ notes, keys, chosenKey: 'G' }).measures.map(
      ({ key }) => key,
    )
    expect(keysByMeasure).toEqual(['G', 'G', 'E'])
  })

  it('does not guess the opening key from a few notes', () => {
    const notes = [61, 63, 61, 63, 64, 68, 71, 75].map((midi, beat) => ({ midi, beat }))
    const keys = [
      { beat: 0, sharps: 0 },
      { beat: 4, sharps: 4 },
    ]
    expect(toMusicSheet({ notes, keys }).measures[0].key).toBe('E')
  })

  it('does not add a bar when the first time signature is a tick late', () => {
    const notes = [0, 1, 2].map((beat) => ({ midi: 60, beat }))
    const meters = [{ beat: 1 / 480, timeSignature: [3, 4] as [number, number] }]
    const { measures } = toMusicSheet({ notes, meters })
    expect(measures).toHaveLength(1)
    expect(measures[0]).toMatchObject({ start: 0, length: 72, numerator: 3 })
  })

  it('leaves out bars too short to write', () => {
    const notes = [{ midi: 60, beat: 0 }]
    const meters = [
      { beat: 0, timeSignature: [4, 4] as [number, number] },
      { beat: 1 / 480, timeSignature: [3, 4] as [number, number] },
    ]
    expect(toMusicSheet({ notes, meters }).measures).toHaveLength(1)
  })
})
