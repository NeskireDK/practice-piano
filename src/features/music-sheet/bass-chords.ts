import { getFifths, MAJOR_SCALE } from '../theory/pitch-spelling'
import { getBeatLength, SheetMeasure, TimedNote } from './rhythm'
import type { KeyedMeasure } from './song-to-music-sheet'

export type ChordQuality =
  | 'major'
  | 'minor'
  | 'dominant'
  | 'major-seventh'
  | 'minor-seventh'
  | 'diminished'
  | 'half-diminished'
  | 'diminished-seventh'
  | 'augmented'
  | 'suspended-fourth'
  | 'suspended-second'

/** Root and bass are pitch classes: 0 for C up to 11 for B. */
export type BassChord = { start: number; root: number; quality: ChordQuality; bass: number }

type ChordShape = { quality: ChordQuality; tones: number[]; mustHear: number[]; cost: number }
type Candidate = Omit<BassChord, 'start'> & { tones: number[]; score: number }
type Segment = { cost: number; chords: (BassChord | undefined)[] }

const SHAPES: ChordShape[] = [
  { quality: 'major', tones: [0, 4, 7], mustHear: [], cost: 0 },
  { quality: 'minor', tones: [0, 3, 7], mustHear: [], cost: 0 },
  { quality: 'dominant', tones: [0, 4, 7, 10], mustHear: [10], cost: 0.1 },
  { quality: 'major-seventh', tones: [0, 4, 7, 11], mustHear: [11], cost: 0.1 },
  { quality: 'minor-seventh', tones: [0, 3, 7, 10], mustHear: [10], cost: 0.1 },
  { quality: 'diminished', tones: [0, 3, 6], mustHear: [3, 6], cost: 0.1 },
  { quality: 'half-diminished', tones: [0, 3, 6, 10], mustHear: [3, 6, 10], cost: 0.15 },
  { quality: 'diminished-seventh', tones: [0, 3, 6, 9], mustHear: [3, 6, 9], cost: 0.15 },
  { quality: 'augmented', tones: [0, 4, 8], mustHear: [4, 8], cost: 0.15 },
  { quality: 'suspended-fourth', tones: [0, 5, 7], mustHear: [5, 7], cost: 0.15 },
  { quality: 'suspended-second', tones: [0, 2, 7], mustHear: [2, 7], cost: 0.15 },
]

const MIN_SHARE_OF_BASS_IN_CHORD = 0.8
const MIN_SHARE_TO_COUNT_AS_HEARD = 0.12
const ROOT_IN_BASS_BONUS = 0.3
const MELODY_WEIGHT = 0.25
const IN_KEY_BONUS = 0.1
const SCORE_WEIGHT = 0.2
const PREFER_TWO_PLAIN_CHORDS_COST = 0.72
const IGNORED_BASS_CHANGE_COST = 0.75
const PLAIN_QUALITIES: ChordQuality[] = ['major', 'minor', 'diminished']
const SAME_CHORD_SHARE = 0.95
const ONSET_TOLERANCE = 2
const UNKNOWN_BEAT_COST = 1.6

function getOverlap(note: TimedNote, start: number, end: number) {
  return Math.max(0, Math.min(note.end, end) - Math.max(note.start, start))
}

/** Share of the sounding time taken by each of the twelve pitch classes. */
function getPitchClassShares(notes: TimedNote[], start: number, end: number): number[] {
  const durations = new Array<number>(12).fill(0)
  notes.forEach((note) => (durations[note.midiNote % 12] += getOverlap(note, start, end)))
  const total = durations.reduce((sum, duration) => sum + duration, 0)
  return total === 0 ? durations : durations.map((duration) => duration / total)
}

function getScale(measure: KeyedMeasure): Set<number> {
  const tonic = getFifths(measure.key) * 7
  return new Set(MAJOR_SCALE.map((degree) => (((tonic + degree) % 12) + 12) % 12))
}

function findLowestNote(notes: TimedNote[], start: number, end: number): number | undefined {
  const sounding = notes.filter((note) => getOverlap(note, start, end) > 0)
  return sounding.length === 0 ? undefined : Math.min(...sounding.map((note) => note.midiNote))
}

function findBestChord(
  bassShares: number[],
  melodyShares: number[],
  lowest: number,
  scale: Set<number>,
): Candidate | undefined {
  const pitchClassCount = bassShares.filter((share) => share > 0).length
  const candidates = bassShares.flatMap((rootShare, root) =>
    SHAPES.map((shape): Candidate | undefined => {
      const tones = shape.tones.map((tone) => (root + tone) % 12)
      const coverage = tones.reduce((sum, tone) => sum + bassShares[tone], 0)
      const isHeard = shape.mustHear.every(
        (tone) => bassShares[(root + tone) % 12] >= MIN_SHARE_TO_COUNT_AS_HEARD,
      )
      const isBackedUp = PLAIN_QUALITIES.includes(shape.quality) || pitchClassCount >= 3
      if (!isBackedUp || rootShare === 0 || coverage < MIN_SHARE_OF_BASS_IN_CHORD || !isHeard) {
        return undefined
      }
      const melodyFit = tones.reduce((sum, tone) => sum + melodyShares[tone], 0)
      const score =
        coverage +
        (root === lowest ? ROOT_IN_BASS_BONUS : 0) +
        MELODY_WEIGHT * melodyFit +
        (tones.every((tone) => scale.has(tone)) ? IN_KEY_BONUS : 0) -
        shape.cost
      return {
        root,
        quality: shape.quality,
        bass: tones.includes(lowest) ? lowest : root,
        tones,
        score,
      }
    }),
  )
  return candidates
    .filter((candidate) => candidate !== undefined)
    .reduce<Candidate | undefined>((a, b) => (a && a.score >= b.score ? a : b), undefined)
}

/** A short stretch needs more different notes before a chord is worth naming. */
function hasEnoughEvidence(bassShares: number[], beats: number, beatsInMeasure: number) {
  const pitchClasses = bassShares.filter((share) => share > 0).length
  const isLong = beats >= Math.min(2, beatsInMeasure)
  return pitchClasses >= 3 || (isLong && pitchClasses > 0)
}

/** Divide a measure into as few chords as possible that each explain most of the bass. */
function findChordsInMeasure(bass: TimedNote[], melody: TimedNote[], measure: KeyedMeasure) {
  const end = measure.start + measure.length
  const beatLength = getBeatLength(measure)
  const beatCount = Math.max(1, Math.ceil(measure.length / beatLength))
  const scale = getScale(measure)
  const getBeatStart = (beat: number) => Math.min(measure.start + beat * beatLength, end)

  const halfway = beatCount % 2 === 0 ? beatCount / 2 : undefined
  const ignoresBassChange = ({ root, tones }: Candidate, firstBeat: number, endBeat: number) => {
    if (halfway === undefined || firstBeat >= halfway || endBeat <= halfway) {
      return false
    }
    const half = getBeatStart(halfway)
    const newNotes = bass.filter((note) => note.start >= half - ONSET_TOLERANCE)
    const lowest = findLowestNote(newNotes, half, getBeatStart(halfway + 1))
    const shares = getPitchClassShares(newNotes, half, getBeatStart(endBeat))
    const isMoreThanOneNote = shares.filter((share) => share > 0).length >= 2
    const stillFits = tones.reduce((sum, tone) => sum + shares[tone], 0) > SAME_CHORD_SHARE
    return lowest !== undefined && isMoreThanOneNote && lowest % 12 !== root && !stillFits
  }

  const findChord = (firstBeat: number, endBeat: number): Segment => {
    const from = getBeatStart(firstBeat)
    const to = getBeatStart(endBeat)
    const unknown = { cost: UNKNOWN_BEAT_COST * (endBeat - firstBeat), chords: [undefined] }
    const bassShares = getPitchClassShares(bass, from, to)
    if (!hasEnoughEvidence(bassShares, endBeat - firstBeat, beatCount)) {
      return unknown
    }
    const lowest =
      findLowestNote(bass, from, getBeatStart(firstBeat + 1)) ?? findLowestNote(bass, from, to)!
    const best = findBestChord(
      bassShares,
      getPitchClassShares(melody, from, to),
      lowest % 12,
      scale,
    )
    if (!best) {
      return unknown
    }
    const { root, quality, bass: lowestTone, score } = best
    const richnessCost = PLAIN_QUALITIES.includes(best.quality) ? 0 : PREFER_TWO_PLAIN_CHORDS_COST
    const bassChangeCost = ignoresBassChange(best, firstBeat, endBeat)
      ? IGNORED_BASS_CHANGE_COST
      : 0
    const cost = 1 + richnessCost + bassChangeCost - SCORE_WEIGHT * score
    return { cost, chords: [{ start: from, root, quality, bass: lowestTone }] }
  }

  const bestUntil: Segment[] = [{ cost: 0, chords: [] }]
  for (let endBeat = 1; endBeat <= beatCount; endBeat++) {
    const options = bestUntil.map((before, firstBeat): Segment => {
      const last = findChord(firstBeat, endBeat)
      return { cost: before.cost + last.cost, chords: [...before.chords, ...last.chords] }
    })
    bestUntil.push(options.reduce((a, b) => (b.cost < a.cost ? b : a)))
  }
  return bestUntil[beatCount].chords
}

function createMeasureFilter(notes: TimedNote[]) {
  const longest = notes.reduce((length, note) => Math.max(length, note.end - note.start), 0)
  const sorted = [...notes].sort((a, b) => a.start - b.start)
  return ({ start, length }: SheetMeasure) => {
    const first = sorted.findIndex((note) => note.start > start - longest)
    const nearby: TimedNote[] = []
    for (let i = first; i !== -1 && i < sorted.length && sorted[i].start < start + length; i++) {
      nearby.push(sorted[i])
    }
    return nearby.filter((note) => note.end > start)
  }
}

function isSameChord(a: BassChord | undefined, b: BassChord | undefined) {
  return a?.root === b?.root && a?.quality === b?.quality && a?.bass === b?.bass
}

/**
 * Name the chords the left hand plays, each where it starts. A chord explains at least 80% of the
 * bass; the melody and the key only settle what the bass leaves open, such as major or minor.
 */
export function findBassChords(
  { left, right }: { left: TimedNote[]; right: TimedNote[] },
  measures: KeyedMeasure[],
): BassChord[] {
  const getBass = createMeasureFilter(left)
  const getMelody = createMeasureFilter(right)
  const chords = measures.flatMap((measure) =>
    findChordsInMeasure(getBass(measure), getMelody(measure), measure),
  )
  return chords.filter(
    (chord, i): chord is BassChord => chord !== undefined && !isSameChord(chord, chords[i - 1]),
  )
}
