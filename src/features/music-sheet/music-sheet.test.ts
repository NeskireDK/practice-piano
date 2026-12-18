import { readdirSync, readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import parseMidi from '../parsers/parse-midi'
import { getDefaultSongSettings, getHandSettings } from '../SongVisualization/utils'
import { inferKeySignature, spellPitch } from '../theory/pitch-spelling'
import { DrawnSystem, getScrollTarget } from './music-sheet-layout'
import { musicSheetToXml } from './musicxml'
import { splitIntoNoteValues } from './note-values'
import { buildStaffRhythm, SheetMeasure } from './rhythm'
import { spellSong } from './song-spelling'
import { songToMusicSheet } from './song-to-music-sheet'

const COMMON_TIME: SheetMeasure = { start: 0, length: 96, numerator: 4, denominator: 4 }
const SONG_DIR = 'public/music/songs'

function play(midiNote: number, start: number, end: number) {
  return { midiNote, start, end }
}

describe('spellPitch', () => {
  it('uses the sharps and flats of the key', () => {
    expect(spellPitch(66, 1)).toEqual({ step: 'F', alter: 1, octave: 4 })
    expect(spellPitch(70, -2)).toEqual({ step: 'B', alter: -1, octave: 4 })
    expect(spellPitch(71, -6)).toEqual({ step: 'C', alter: -1, octave: 5 })
  })

  it('writes D sharp between two E notes and E flat next to D', () => {
    expect(spellPitch(75, 0, [76, 76]).step).toBe('D')
    expect(spellPitch(75, 0, [74, 74]).step).toBe('E')
  })
})

describe('inferKeySignature', () => {
  it('finds the key with the fewest accidentals', () => {
    expect(inferKeySignature([62, 64, 66, 67, 69, 71, 73])).toBe('D')
    expect(inferKeySignature([60, 62, 64, 65, 67, 69, 71])).toBe('C')
  })
})

describe('buildStaffRhythm', () => {
  it('restores the written length of notes exported at 95 percent', () => {
    const notes = [play(60, 0, 22.8), play(62, 24, 46.8), play(64, 48, 93.6)]
    const [melody] = buildStaffRhythm(notes, [COMMON_TIME]).voices
    expect(melody.map(({ start, end }) => [start, end])).toEqual([
      [0, 24],
      [24, 48],
      [48, 96],
    ])
  })

  it('recognizes triplets', () => {
    const notes = [play(60, 0, 8), play(62, 8, 16), play(64, 16, 24), play(65, 24, 96)]
    expect([...buildStaffRhythm(notes, [COMMON_TIME]).tripletCells]).toEqual([0])
  })

  it('gives a held bass note its own voice', () => {
    const notes = [play(48, 0, 96), play(60, 24, 48), play(62, 48, 72), play(64, 72, 96)]
    const [upper, lower] = buildStaffRhythm(notes, [COMMON_TIME]).voices
    expect(upper.map((entry) => entry.midiNotes[0])).toEqual([60, 62, 64])
    expect(lower).toEqual([{ start: 0, end: 96, midiNotes: [48] }])
  })
})

describe('splitIntoNoteValues', () => {
  it('ties over the beat instead of hiding it', () => {
    const values = splitIntoNoteValues(18, 48, COMMON_TIME, new Set())
    expect(values.map((value) => value.length)).toEqual([6, 24])
  })
})

describe('musicSheetToXml', () => {
  for (const file of readdirSync(SONG_DIR).filter((name) => name.endsWith('.mid'))) {
    it(`fills every bar of ${file} exactly`, () => {
      const song = parseMidi(new Uint8Array(readFileSync(`${SONG_DIR}/${file}`)))
      const hands = getHandSettings(getDefaultSongSettings(song))
      const musicSheet = songToMusicSheet(song, { hands, transpose: 0 })
      const { window } = new JSDOM(musicSheetToXml(musicSheet), { contentType: 'text/xml' })
      const measures = [...window.document.querySelectorAll('measure')]

      expect(measures.length).toBe(song.measures.length)
      measures.forEach((measure, i) => {
        const lengthByVoice = new Map<string, number>()
        for (const note of measure.querySelectorAll('note:not(:has(chord))')) {
          const voice = note.querySelector('voice')!.textContent!
          const length = Number(note.querySelector('duration')!.textContent)
          lengthByVoice.set(voice, (lengthByVoice.get(voice) ?? 0) + length)
        }
        expect(new Set(lengthByVoice.values())).toEqual(new Set([musicSheet.measures[i].length]))
      })
    })
  }
})

describe('spellSong', () => {
  for (const file of readdirSync(SONG_DIR).filter((name) => name.endsWith('.mid'))) {
    it(`writes ${file} on the music sheet as every other view names it`, () => {
      const song = parseMidi(new Uint8Array(readFileSync(`${SONG_DIR}/${file}`)))
      const hands = getHandSettings(getDefaultSongSettings(song))
      const options = { hands, transpose: 3 }
      const namesBySong = new Set(
        [...spellSong(song, options).values()].map((p) => `${p.step}${p.alter}${p.octave}`),
      )
      const { window } = new JSDOM(musicSheetToXml(songToMusicSheet(song, options)), {
        contentType: 'text/xml',
      })
      const namesOnSheet = [...window.document.querySelectorAll('note pitch')].map((pitch) => {
        const read = (tag: string) => pitch.querySelector(tag)?.textContent ?? '0'
        return `${read('step')}${read('alter')}${read('octave')}`
      })
      expect(namesOnSheet.filter((name) => !namesBySong.has(name))).toEqual([])
    })
  }
})

describe('getScrollTarget', () => {
  const systems: DrawnSystem[] = [0, 200, 400, 600].map((top) => ({ top, bottom: top + 150 }))

  it('stays still while this line and the next are visible', () => {
    expect(getScrollTarget(systems, 0, { top: 0, height: 500 }, 20)).toBeUndefined()
  })

  it('moves on before the next line runs off the screen', () => {
    expect(getScrollTarget(systems, 2, { top: 0, height: 560 }, 20)).toBe(380)
  })

  it('goes back up for an earlier line', () => {
    expect(getScrollTarget(systems, 1, { top: 380, height: 500 }, 20)).toBe(180)
  })
})
