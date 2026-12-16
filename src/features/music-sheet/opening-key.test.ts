import type { Song, SongNote } from '@/types'
import { transposeKeySignature } from '../theory'
import { getKeyName, getOpeningKey } from './opening-key'

const D_MAJOR_SCALE = [62, 64, 66, 67, 69, 71, 73, 74]

function songWith(details: Partial<Song>) {
  const notes = D_MAJOR_SCALE.map((midiNote, time) => ({ midiNote, time }) as SongNote)
  return { notes, ...details } as Song
}

describe('getOpeningKey', () => {
  it('trusts the key in the file', () => {
    expect(getOpeningKey(songWith({ keySignature: 'G' }))).toBe('G')
  })

  it('works the key out from the notes when the file has none', () => {
    expect(getOpeningKey(songWith({}))).toBe('D')
  })
})

describe('getKeyName', () => {
  it('names the major and minor key', () => {
    expect(getKeyName('F')).toBe('F / Dm')
    expect(getKeyName('Bb')).toBe('B♭ / Gm')
    expect(getKeyName('E')).toBe('E / C♯m')
  })
})

describe('transposeKeySignature', () => {
  it('avoids seven sharps or flats when a simpler key sounds the same', () => {
    expect(transposeKeySignature('C', 1)).toBe('Db')
    expect(transposeKeySignature('F', 6)).toBe('B')
  })
})
