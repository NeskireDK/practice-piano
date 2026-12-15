import { describe, expect, test } from 'bun:test'
import { parseMidiJsNotes } from './parse-midi-js'

const HEADER = `if (typeof(MIDI) === 'undefined') var MIDI = {};
if (typeof(MIDI.Soundfont) === 'undefined') MIDI.Soundfont = {};
MIDI.Soundfont.woodblock = {
`
const NOTES = { A0: 'data:audio/mp3;base64,AAA=', Bb0: 'data:audio/mp3;base64,BBB=' }
const BODY = `  "A0": "${NOTES.A0}",\n  "Bb0": "${NOTES.Bb0}"`

describe('parseMidiJsNotes', () => {
  test('reads a file without a trailing comma', () => {
    expect(parseMidiJsNotes(`${HEADER}${BODY}\n};\n`)).toEqual(NOTES)
  })

  test('reads a file with a trailing comma', () => {
    expect(parseMidiJsNotes(`${HEADER}${BODY},\n\n}`)).toEqual(NOTES)
  })

  test('rejects anything else', () => {
    expect(() => parseMidiJsNotes('<!doctype html>')).toThrow('Invalid MIDI.js Soundfont format')
  })
})
