import { getFifths, spellChordRoot, SpelledPitch, spellPitch } from '../theory/pitch-spelling'
import type { BassChord } from './bass-chords'
import { PlacedValue, splitIntoNoteValues } from './note-values'
import {
  getBeatLength,
  getCellLength,
  getSpellingKey,
  isCompoundMeter,
  UNITS_PER_QUARTER,
  VoiceEntry,
} from './rhythm'
import type { Clef, KeyedMeasure, MusicSheet, Staff } from './song-to-music-sheet'

type Stem = 'up' | 'down' | undefined
type BeamState = 'begin' | 'continue' | 'end'

type WrittenNote = PlacedValue & {
  midiNotes: number[]
  spellings: SpelledPitch[]
  isTiedFromPrevious: boolean
  isTiedToNext: boolean
  isHidden: boolean
  beam?: BeamState
  tuplet?: 'start' | 'stop'
}

type VoiceSlice = { entries: VoiceEntry[]; number: number; staffNumber: number; stem: Stem }

const CLEF_XML: Record<Clef, string> = {
  treble: '<sign>G</sign><line>2</line>',
  bass: '<sign>F</sign><line>4</line>',
}
const CHORD_VOICE = 4
const BEAMED_TYPES = ['eighth', '16th', '32nd']

function overlaps(entry: VoiceEntry, start: number, end: number) {
  return entry.start < end && entry.end > start
}

function writeVoice(
  entries: VoiceEntry[],
  otherEntries: VoiceEntry[],
  measure: KeyedMeasure,
  staff: Staff,
): WrittenNote[] {
  const { tripletCells } = staff
  const measureEnd = measure.start + measure.length
  const split = (start: number, end: number) =>
    splitIntoNoteValues(start, end, measure, tripletCells)
  const writeRest = (start: number, end: number): WrittenNote[] =>
    split(start, end).map((value) => ({
      ...value,
      midiNotes: [],
      spellings: [],
      isTiedFromPrevious: false,
      isTiedToNext: false,
      isHidden: otherEntries.some((entry) => overlaps(entry, start, end)),
    }))

  const written: WrittenNote[] = []
  let position = measure.start
  const spell = (entry: VoiceEntry) =>
    entry.midiNotes.map(
      (midiNote) =>
        staff.spellings.get(getSpellingKey(entry.start, midiNote)) ??
        spellPitch(midiNote, getFifths(measure.key)),
    )
  entries.forEach((entry) => {
    const spellings = spell(entry)
    const start = Math.max(entry.start, measure.start)
    const end = Math.min(entry.end, measureEnd)
    written.push(...writeRest(position, start))
    split(start, end).forEach((value) =>
      written.push({
        ...value,
        midiNotes: entry.midiNotes,
        spellings,
        isTiedFromPrevious: value.start > entry.start,
        isTiedToNext: value.start + value.length < entry.end,
        isHidden: false,
      }),
    )
    position = end
  })
  written.push(...writeRest(position, measureEnd))
  addBeams(written, measure)
  addTuplets(written, measure)
  return written
}

function isEighthPairMeter({ numerator, denominator }: KeyedMeasure) {
  return denominator === 4 && numerator % 2 === 0
}

function addBeams(notes: WrittenNote[], measure: KeyedMeasure) {
  const beatLength = getBeatLength(measure)
  const halfMeasure = beatLength * 2
  const getHalf = (note: WrittenNote) => Math.floor((note.start - measure.start) / halfMeasure)
  const isPlainEighth = (note: WrittenNote) => note.type === 'eighth' && !note.isTriplet
  const halvesWithOnlyEighths = new Set(
    isCompoundMeter(measure) || !isEighthPairMeter(measure)
      ? []
      : notes
          .map(getHalf)
          .filter((half) => notes.filter((note) => getHalf(note) === half).every(isPlainEighth)),
  )
  const getGroup = (note: WrittenNote) =>
    halvesWithOnlyEighths.has(getHalf(note))
      ? `half-${getHalf(note)}`
      : `beat-${Math.floor((note.start - measure.start) / beatLength)}`
  const isBeamable = (note?: WrittenNote) =>
    note !== undefined && note.midiNotes.length > 0 && BEAMED_TYPES.includes(note.type)
  const isBeamed = (a?: WrittenNote, b?: WrittenNote) =>
    isBeamable(a) && isBeamable(b) && getGroup(a!) === getGroup(b!)

  notes.forEach((note, i) => {
    const joinsPrevious = isBeamed(notes[i - 1], note)
    const joinsNext = isBeamed(note, notes[i + 1])
    if (joinsPrevious || joinsNext) {
      note.beam = joinsPrevious ? (joinsNext ? 'continue' : 'end') : 'begin'
    }
  })
}

function addTuplets(notes: WrittenNote[], measure: KeyedMeasure) {
  const getCell = (note?: WrittenNote) =>
    note?.isTriplet ? Math.floor((note.start - measure.start) / getCellLength(measure)) : undefined
  notes.forEach((note, i) => {
    if (!note.isTriplet) {
      return
    }
    if (getCell(notes[i - 1]) !== getCell(note)) {
      note.tuplet = 'start'
    } else if (getCell(notes[i + 1]) !== getCell(note)) {
      note.tuplet = 'stop'
    }
  })
}

function noteToXml(note: WrittenNote, slice: VoiceSlice): string {
  const isRest = note.midiNotes.length === 0
  const pitches = isRest ? [undefined] : note.midiNotes
  const tieTypes = [
    ...(note.isTiedFromPrevious ? ['stop'] : []),
    ...(note.isTiedToNext ? ['start'] : []),
  ]
  return pitches
    .map((midiNote, chordIndex) => {
      const isFirst = chordIndex === 0
      const tuplet = isFirst && note.tuplet ? `<tuplet type="${note.tuplet}" bracket="no"/>` : ''
      const tied = tieTypes.map((type) => `<tied type="${type}"/>`).join('')
      return [
        note.isHidden ? '<note print-object="no">' : '<note>',
        isFirst ? '' : '<chord/>',
        midiNote === undefined ? '<rest/>' : pitchToXml(note.spellings[chordIndex]),
        `<duration>${note.length}</duration>`,
        tieTypes.map((type) => `<tie type="${type}"/>`).join(''),
        `<voice>${slice.number}</voice>`,
        `<type>${note.type}</type>`,
        '<dot/>'.repeat(note.dots),
        note.isTriplet
          ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>'
          : '',
        slice.stem && !isRest ? `<stem>${slice.stem}</stem>` : '',
        `<staff>${slice.staffNumber}</staff>`,
        isFirst && note.beam ? `<beam number="1">${note.beam}</beam>` : '',
        tied || tuplet ? `<notations>${tied}${tuplet}</notations>` : '',
        '</note>',
      ].join('')
    })
    .join('')
}

function pitchToXml({ step, alter, octave }: SpelledPitch) {
  const alterXml = alter === 0 ? '' : `<alter>${alter}</alter>`
  return `<pitch><step>${step}</step>${alterXml}<octave>${octave}</octave></pitch>`
}

function sliceVoices(staff: Staff, staffIndex: number, measure: KeyedMeasure): VoiceSlice[] {
  const measureEnd = measure.start + measure.length
  const [upper, lower] = staff.voices.map((entries) =>
    entries.filter((entry) => overlaps(entry, measure.start, measureEnd)),
  )
  const hasTwoVoices = upper.length > 0 && lower.length > 0
  const toSlice = (entries: VoiceEntry[], voice: number, stem: Stem): VoiceSlice => ({
    entries,
    number: staffIndex * 4 + voice + 1,
    staffNumber: staffIndex + 1,
    stem: hasTwoVoices ? stem : undefined,
  })
  const slices = [toSlice(upper, 0, 'up'), toSlice(lower, 1, 'down')]
  const used = slices.filter((slice) => slice.entries.length > 0)
  return used.length > 0 ? used : [slices[0]]
}

function emptyMeasureXml(slice: VoiceSlice, measure: KeyedMeasure) {
  return `<note><rest measure="yes"/><duration>${measure.length}</duration><voice>${slice.number}</voice><staff>${slice.staffNumber}</staff></note>`
}

function staffToXml(staff: Staff, staffIndex: number, measure: KeyedMeasure): string {
  const slices = sliceVoices(staff, staffIndex, measure)
  return slices
    .map((slice) => {
      if (slice.entries.length === 0) {
        return emptyMeasureXml(slice, measure)
      }
      const otherEntries = slices.filter((other) => other !== slice).flatMap((o) => o.entries)
      return writeVoice(slice.entries, otherEntries, measure, staff)
        .map((note) => noteToXml(note, slice))
        .join('')
    })
    .join(`<backup><duration>${measure.length}</duration></backup>`)
}

function rootToXml(pitchClass: number, fifths: number, part: 'root' | 'bass') {
  const { step, alter } = spellChordRoot(pitchClass, fifths)
  const alterXml = alter === 0 ? '' : `<${part}-alter>${alter}</${part}-alter>`
  return `<${part}><${part}-step>${step}</${part}-step>${alterXml}</${part}>`
}

function chordToXml({ root, quality, bass }: BassChord, fifths: number) {
  const bassXml = bass === root ? '' : rootToXml(bass, fifths, 'bass')
  return `<harmony>${rootToXml(root, fifths, 'root')}<kind>${quality}</kind>${bassXml}<staff>1</staff></harmony>`
}

/** A voice of hidden rests, so a chord name can stand where no note starts. */
function bassChordsToXml(musicSheet: MusicSheet, measure: KeyedMeasure): string {
  const end = measure.start + measure.length
  const chords = musicSheet.bassChords.filter(
    (chord) => chord.start >= measure.start && chord.start < end,
  )
  if (chords.length === 0) {
    return ''
  }
  const restsToXml = (from: number, to: number) =>
    splitIntoNoteValues(from, to, measure, new Set())
      .map(
        ({ length, type, dots }) =>
          `<note print-object="no"><rest/><duration>${length}</duration><voice>${CHORD_VOICE}</voice><type>${type}</type>${'<dot/>'.repeat(dots)}<staff>1</staff></note>`,
      )
      .join('')
  const chordsXml = chords
    .map((chord, i) => {
      const nextStart = chords[i + 1]?.start ?? end
      return chordToXml(chord, getFifths(measure.key)) + restsToXml(chord.start, nextStart)
    })
    .join('')
  return `<backup><duration>${measure.length}</duration></backup>${restsToXml(measure.start, chords[0].start)}${chordsXml}`
}

function attributesToXml(musicSheet: MusicSheet, index: number): string {
  const measure = musicSheet.measures[index]
  const previous = musicSheet.measures[index - 1]
  const keyXml =
    measure.key === previous?.key ? '' : `<key><fifths>${getFifths(measure.key)}</fifths></key>`
  const isSameTime =
    measure.numerator === previous?.numerator && measure.denominator === previous?.denominator
  const timeXml = isSameTime
    ? ''
    : `<time><beats>${measure.numerator}</beats><beat-type>${measure.denominator}</beat-type></time>`
  const clefXml = musicSheet.staves
    .map(({ clefs }, i) =>
      clefs[index] === clefs[index - 1]
        ? ''
        : `<clef number="${i + 1}">${CLEF_XML[clefs[index]]}</clef>`,
    )
    .join('')
  const firstMeasureOnly = (xml: string) => (index === 0 ? xml : '')
  const content = [
    firstMeasureOnly(`<divisions>${UNITS_PER_QUARTER}</divisions>`),
    keyXml,
    timeXml,
    firstMeasureOnly('<staves>2</staves>'),
    clefXml,
  ].join('')
  return content && `<attributes>${content}</attributes>`
}

function tempoToXml(musicSheet: MusicSheet): string {
  if (!musicSheet.quarterBpm) {
    return ''
  }
  const isCompound = isCompoundMeter(musicSheet.measures[0])
  const beatsPerMinute = Math.round(musicSheet.quarterBpm / (isCompound ? 1.5 : 1))
  return `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit>${isCompound ? '<beat-unit-dot/>' : ''}<per-minute>${beatsPerMinute}</per-minute></metronome></direction-type><staff>1</staff></direction>`
}

function isShortened({ length, numerator, denominator }: KeyedMeasure) {
  return length < (numerator * 4 * UNITS_PER_QUARTER) / denominator
}

/** Write a music sheet as MusicXML, the format sheet music programs read. */
export function musicSheetToXml(musicSheet: MusicSheet): string {
  const measuresXml = musicSheet.measures
    .map((measure, i) => {
      const implicit = isShortened(measure) ? ' implicit="yes"' : ''
      const staves = musicSheet.staves
        .map((staff, staffIndex) => staffToXml(staff, staffIndex, measure))
        .join(`<backup><duration>${measure.length}</duration></backup>`)
      return `<measure number="${i + 1}"${implicit}>${attributesToXml(musicSheet, i)}${i === 0 ? tempoToXml(musicSheet) : ''}${staves}${bassChordsToXml(musicSheet, measure)}</measure>`
    })
    .join('')
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measuresXml}</part></score-partwise>`
}
