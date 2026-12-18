import {
  getKeyAlter,
  getPitchName,
  SpellableNote,
  spellChordRoot,
  spellNotes,
} from './pitch-spelling'

function melody(midiNotes: number[], part = 'right'): SpellableNote[] {
  return midiNotes.map((midiNote, start) => ({ midiNote, start, part }))
}

function spellNames(midiNotes: number[], fifths: number) {
  return spellNotes(melody(midiNotes), () => fifths).map(getPitchName)
}

describe('spellNotes', () => {
  it('writes C natural, not B sharp, in E major', () => {
    const eMajor = [64, 66, 68, 69, 71, 73, 75, 76]
    expect(spellNames([...eMajor, 72, 71], 4).at(-2)).toBe('C')
  })

  it('writes G natural, not F double sharp, in B major', () => {
    const bMajor = [71, 73, 75, 76, 78, 80, 82, 83]
    expect(spellNames([...bMajor, 79, 78], 5).at(-2)).toBe('G')
  })

  it('writes the leading tone of C minor as B natural under three flats', () => {
    const cMinor = [60, 62, 63, 65, 67, 68, 71, 72, 71, 72]
    const names = spellNames(cMinor, -3)
    expect(names[6]).toBe('B')
    expect(names[2]).toBe('E♭')
  })

  it('writes a note stepping up to its neighbor as a sharp', () => {
    expect(spellNames([64, 63, 64, 60, 67], 0)[1]).toBe('D♯')
  })

  it('keeps each spelling in the order the notes were given', () => {
    const notes = melody([62, 60, 64]).reverse()
    expect(spellNotes(notes, () => 0).map((pitch) => pitch.octave)).toEqual([4, 4, 4])
  })
})

describe('spellChordRoot', () => {
  it('names roots from the flat side to the sharp side of the key', () => {
    expect(getPitchName(spellChordRoot(10, 0))).toBe('B♭')
    expect(getPitchName(spellChordRoot(6, 0))).toBe('F♯')
    expect(getPitchName(spellChordRoot(8, 0))).toBe('A♭')
    expect(getPitchName(spellChordRoot(0, 4))).toBe('C')
  })
})

describe('getKeyAlter', () => {
  it('gives the alteration from the key signature', () => {
    expect(getKeyAlter('F', 1)).toBe(1)
    expect(getKeyAlter('C', 1)).toBe(0)
    expect(getKeyAlter('B', -1)).toBe(-1)
    expect(getKeyAlter('F', -7)).toBe(-1)
    expect(getKeyAlter('B', 7)).toBe(1)
  })
})
