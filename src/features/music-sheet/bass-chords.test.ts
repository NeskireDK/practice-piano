import { readFileSync } from 'node:fs'
import parseMidi from '../parsers/parse-midi'
import { getDefaultSongSettings, getHandSettings } from '../SongVisualization/utils'
import { findBassChords } from './bass-chords'
import { musicSheetToXml } from './musicxml'
import type { TimedNote } from './rhythm'
import { KeyedMeasure, songToMusicSheet } from './song-to-music-sheet'

const MEASURE: KeyedMeasure = { start: 0, length: 96, numerator: 4, denominator: 4, key: 'C' }

function playInTurn(midiNotes: number[], length: number): TimedNote[] {
  return midiNotes.map((midiNote, i) => ({ midiNote, start: i * length, end: (i + 1) * length }))
}

function nameChords(left: TimedNote[], right: TimedNote[] = []) {
  return findBassChords({ left, right }, [MEASURE]).map(
    ({ start, root, quality, bass }) => `${start}: ${root} ${quality}/${bass}`,
  )
}

describe('findBassChords', () => {
  it('names a broken chord', () => {
    expect(nameChords(playInTurn([48, 55, 52, 55], 24))).toEqual(['0: 0 major/0'])
  })

  it('ignores a passing note that takes less than a fifth of the bar', () => {
    expect(nameChords(playInTurn([48, 52, 55, 53, 55, 52, 48, 55], 12))).toEqual(['0: 0 major/0'])
  })

  it('divides a bar with two chords', () => {
    expect(nameChords(playInTurn([48, 52, 55, 52, 43, 47, 50, 47], 12))).toEqual([
      '0: 0 major/0',
      '48: 7 major/7',
    ])
  })

  it('follows a new bass note halfway, but not the fifth of the same chord', () => {
    expect(nameChords(playInTurn([45, 52, 57, 60, 40, 47, 52, 56], 12))).toEqual([
      '0: 9 minor/9',
      '48: 4 major/4',
    ])
    expect(nameChords(playInTurn([48, 52, 43, 52], 24))).toEqual(['0: 0 major/0'])
  })

  it('names an inversion by its lowest note', () => {
    expect(nameChords(playInTurn([52, 55, 60, 55], 24))).toEqual(['0: 0 major/4'])
  })

  it('lets the melody settle major or minor under a bare bass note', () => {
    const bass = playInTurn([45], 96)
    expect(nameChords(bass, playInTurn([72, 76], 48))).toEqual(['0: 9 minor/9'])
    expect(nameChords(bass, playInTurn([73, 76], 48))).toEqual(['0: 9 major/9'])
  })

  it('stays silent when nothing fits', () => {
    expect(nameChords(playInTurn([48, 49, 50, 51], 24))).toEqual([])
    expect(nameChords([])).toEqual([])
  })
})

describe('bass chords on the sheet', () => {
  const song = parseMidi(new Uint8Array(readFileSync('public/music/songs/canon-in-d.mid')))
  const hands = getHandSettings(getDefaultSongSettings(song))
  const D_A_BM_FSM_G_D_G_A = [2, 9, 11, 6, 7, 2, 7, 9]

  it('finds the famous progression of the Canon in D', () => {
    const { bassChords } = songToMusicSheet(song, { hands, transpose: 0, showBassChords: true })
    expect(bassChords.slice(0, 8).map((chord) => chord.root)).toEqual(D_A_BM_FSM_G_D_G_A)
  })

  it('moves along when transposed', () => {
    const options = { hands, transpose: 2, showBassChords: true }
    const { bassChords } = songToMusicSheet(song, options)
    expect(bassChords[0].root).toBe(4)
  })

  it('is only written when asked for', () => {
    const toXml = (showBassChords: boolean) =>
      musicSheetToXml(songToMusicSheet(song, { hands, transpose: 0, showBassChords }))
    expect(toXml(false)).not.toContain('<harmony>')
    expect(toXml(true)).toContain('<root-step>D</root-step>')
  })
})
