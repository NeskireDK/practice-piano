import type { TimedNote } from '../music-sheet/rhythm'

type Chord = { position: number; midiNotes: Set<number> }
type KeyPress = { midiNote: number; positionBefore: number }
type Alignment = {
  position: number
  fit: number
  wrongKeys: number
  judgedPresses: number
  lastWrongPress: number
  hasJumped: boolean
}

const WINDOWS = [20, 10]
export const DEFAULT_ALLOWED_WRONG_KEYS = 0.08
const MIN_PRESSES_AFTER_JUMP = 6
const SAME_SLIP_TOLERANCE = 2
const JUMP_COST = 3
const FAR_JUMP_COST = 1
const FAR_DISTANCE = 96 * 8
const SKIPPED_CHORD_COST = 0.5
const MAX_SKIPPED_CHORDS = 2
const WRONG_NOTE_COST = 0.25
const UNPLAYED_NOTE_COST = 0.5
const SAME_CHORD_TOLERANCE = 1.5

function groupIntoChords(notes: TimedNote[]): Chord[] {
  const chords: Chord[] = []
  for (const note of [...notes].sort((a, b) => a.start - b.start)) {
    const current = chords.at(-1)
    if (current && note.start - current.position <= SAME_CHORD_TOLERANCE) {
      current.midiNotes.add(note.midiNote)
    } else {
      chords.push({ position: note.start, midiNotes: new Set([note.midiNote]) })
    }
  }
  return chords
}

function getJumpCost(from: number, to: number) {
  return JUMP_COST + FAR_JUMP_COST * Math.min(1, Math.abs(to - from) / FAR_DISTANCE)
}

function indexOfMax(values: Float64Array) {
  let best = 0
  for (let i = 1; i < values.length; i++) {
    if (values[i] > values[best]) {
      best = i
    }
  }
  return best
}

/** Find where the pressed keys fit the chords best, allowing slips, skips and restarts. */
function align(presses: KeyPress[], chords: Chord[]): Alignment | undefined {
  if (chords.length === 0) {
    return undefined
  }
  const origin = presses[0].positionBefore
  const originIndex = Math.max(
    0,
    chords.findLastIndex((chord) => chord.position <= origin + SAME_CHORD_TOLERANCE),
  )
  let fits = Float64Array.from(chords, (chord, i) =>
    i === originIndex ? 0 : -getJumpCost(origin, chord.position),
  )
  let hits = new Uint8Array(chords.length)
  let jumpedAt = Int8Array.from(chords, (_, i) => (i === originIndex ? -1 : 0))
  let arrivedAt = new Int8Array(chords.length).fill(-1)
  let lastWrongPress = new Int8Array(chords.length).fill(-1)

  const isPressedSince = (midiNote: number, since: number, until: number) => {
    for (let i = Math.max(0, since); i < until; i++) {
      if (presses[i].midiNote === midiNote) {
        return true
      }
    }
    return false
  }
  const getUnplayedCost = (chordIndex: number, pressIndex: number) => {
    if (arrivedAt[chordIndex] === -1) {
      return 0
    }
    const pressed = pressIndex - arrivedAt[chordIndex]
    return UNPLAYED_NOTE_COST * Math.max(0, chords[chordIndex].midiNotes.size - pressed)
  }

  presses.forEach(({ midiNote }, pressIndex) => {
    const bestBefore = indexOfMax(fits)
    const nextFits = new Float64Array(chords.length)
    const nextHits = new Uint8Array(chords.length)
    const nextJumpedAt = new Int8Array(chords.length)
    const nextArrivedAt = new Int8Array(chords.length)
    const nextLastWrongPress = new Int8Array(chords.length)

    for (let i = 0; i < chords.length; i++) {
      let from = i
      let fit = fits[i] - WRONG_NOTE_COST
      let isHit = false
      let isJump = false
      if (chords[i].midiNotes.has(midiNote)) {
        const furthestBack = Math.max(0, i - 1 - MAX_SKIPPED_CHORDS)
        if (!isPressedSince(midiNote, arrivedAt[i], pressIndex)) {
          fit = fits[i] + 1
          isHit = true
        }
        for (let candidate = i - 1; candidate >= furthestBack; candidate--) {
          const skipped = i - 1 - candidate
          const candidateFit =
            fits[candidate] +
            1 -
            skipped * SKIPPED_CHORD_COST -
            getUnplayedCost(candidate, pressIndex)
          if (candidateFit > fit) {
            from = candidate
            fit = candidateFit
            isHit = true
          }
        }
        const jumpFit =
          fits[bestBefore] + 1 - getJumpCost(chords[bestBefore].position, chords[i].position)
        if (jumpFit > fit) {
          from = bestBefore
          fit = jumpFit
          isHit = true
          isJump = true
        }
      }
      nextFits[i] = fit
      nextHits[i] = (isJump ? 0 : hits[from]) + (isHit ? 1 : 0)
      nextJumpedAt[i] = isJump ? pressIndex : jumpedAt[from]
      nextLastWrongPress[i] = isHit ? (isJump ? -1 : lastWrongPress[from]) : pressIndex
      nextArrivedAt[i] = from === i && !isJump ? arrivedAt[i] : pressIndex
    }
    fits = nextFits
    hits = nextHits
    jumpedAt = nextJumpedAt
    arrivedAt = nextArrivedAt
    lastWrongPress = nextLastWrongPress
  })

  const best = indexOfMax(fits)
  const hasJumped = jumpedAt[best] !== -1
  const judgedPresses = presses.length - Math.max(0, jumpedAt[best])
  return {
    position: chords[best].position,
    fit: fits[best],
    wrongKeys: judgedPresses - hits[best],
    judgedPresses,
    lastWrongPress: lastWrongPress[best],
    hasJumped,
  }
}

/** Works out where in a song someone is playing from the keys they press. */
export class PlayingFollower {
  private readonly parts: Chord[][]
  private presses: KeyPress[] = []
  private position = 0
  private pressCount = 0
  private forgivenSlip = -Infinity

  constructor(
    { left, right }: { left: TimedNote[]; right: TimedNote[] },
    private readonly allowedWrongKeys = DEFAULT_ALLOWED_WRONG_KEYS,
  ) {
    this.parts = [[...left, ...right], right, left].map(groupIntoChords)
  }

  /** Start over from a known position, for example after a click in the sheet. */
  moveTo(position: number) {
    this.position = position
    this.presses = []
    this.forgivenSlip = -Infinity
  }

  /** Take in one key press and return the position in the song, unchanged when unsure. */
  press(midiNote: number): number {
    this.pressCount++
    this.presses.push({ midiNote, positionBefore: this.position })
    this.presses = this.presses.slice(-WINDOWS[0])
    for (const window of WINDOWS) {
      const found = this.findPosition(this.presses.slice(-window))
      if (found !== undefined) {
        this.position = found
        break
      }
    }
    return this.position
  }

  private findPosition(presses: KeyPress[]): number | undefined {
    const alignments = this.parts
      .map((chords) => align(presses, chords))
      .filter((alignment) => alignment !== undefined)
    if (alignments.length === 0) {
      return undefined
    }
    const best = alignments.reduce((a, b) => (b.fit > a.fit ? b : a))
    const allowedByJump = best.hasJumped
      ? Math.floor(best.judgedPresses / MIN_PRESSES_AFTER_JUMP)
      : Infinity
    const allowedBySetting = Math.ceil(this.allowedWrongKeys * best.judgedPresses)
    const isAccurate = best.wrongKeys <= Math.min(allowedBySetting, allowedByJump)
    const isSettled = !best.hasJumped || best.judgedPresses >= MIN_PRESSES_AFTER_JUMP
    if (!isAccurate || !isSettled || !this.isWithinLongRunShare(best, presses.length)) {
      return undefined
    }
    return best.position
  }

  /** A share too small to show within one window, such as 1%, means one slip per 100 keys. */
  private isWithinLongRunShare({ wrongKeys, lastWrongPress }: Alignment, windowLength: number) {
    const isJudgedByWindow = this.allowedWrongKeys * WINDOWS[0] >= 1
    if (isJudgedByWindow || wrongKeys === 0) {
      return true
    }
    const slip = this.pressCount - windowLength + lastWrongPress
    const distance = slip - this.forgivenSlip
    const isSameSlip = Math.abs(distance) <= SAME_SLIP_TOLERANCE
    if (!isSameSlip && distance < 1 / this.allowedWrongKeys) {
      return false
    }
    this.forgivenSlip = slip
    return true
  }
}
