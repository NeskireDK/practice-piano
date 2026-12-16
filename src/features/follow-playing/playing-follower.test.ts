import { readFileSync } from 'node:fs'
import type { TimedNote } from '../music-sheet/rhythm'
import { getNotesByHand } from '../music-sheet/song-to-music-sheet'
import parseMidi from '../parsers/parse-midi'
import { getDefaultSongSettings, getHandSettings } from '../SongVisualization/utils'
import { PlayingFollower } from './playing-follower'

function loadNotes(file: string) {
  const song = parseMidi(new Uint8Array(readFileSync(`public/music/songs/${file}`)))
  return getNotesByHand(song, getHandSettings(getDefaultSongSettings(song)), 0)
}

function inOrder(notes: TimedNote[]) {
  return [...notes].sort((a, b) => a.start - b.start)
}

function createRandom(seed: number) {
  let state = seed
  return () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
}

const BAR = 72

function getPitchesBefore(notes: TimedNote[], position: number) {
  return notes
    .filter((note) => note.start > position - BAR / 2 && note.start <= position)
    .map((note) => note.midiNote)
    .sort()
    .join()
}

/** Whether a position is the true one, or in a passage that sounds exactly the same. */
function isRightPlace(notes: TimedNote[], position: number, truth: number) {
  return (
    Math.abs(position - truth) < BAR ||
    getPitchesBefore(notes, position) === getPitchesBefore(notes, truth)
  )
}

function getFollowedShare(
  follower: PlayingFollower,
  played: TimedNote[],
  song = played,
  getPressedKey = (note: TimedNote) => note.midiNote,
) {
  const followed = played.filter((note) =>
    isRightPlace(song, follower.press(getPressedKey(note)), note.start),
  )
  return followed.length / played.length
}

const songs = ['fur-elise.mid', 'canon-in-d.mid', 'minuet-in-g-major.mid', 'gymnopedie-no1.mid']

const songsWithDistinctPassages = songs.filter((file) => file !== 'canon-in-d.mid')

describe('PlayingFollower', () => {
  for (const file of songs) {
    const hands = loadNotes(file)
    const bothHands = inOrder([...hands.left, ...hands.right])

    it(`follows ${file} from start to end`, () => {
      expect(getFollowedShare(new PlayingFollower(hands), bothHands)).toBe(1)
    })

    it(`follows only the right hand of ${file}`, () => {
      const rightHand = inOrder(hands.right)
      expect(getFollowedShare(new PlayingFollower(hands), rightHand)).toBeGreaterThan(0.95)
    })

    it.each([
      { slips: 0.04, allowed: 0.08 },
      { slips: 0.1, allowed: 0.2 },
    ])(`keeps up with slips in ${file}: %o`, ({ slips, allowed }) => {
      const random = createRandom(7)
      const slip = (note: TimedNote) => note.midiNote + (random() < slips ? 1 : 0)
      const share = getFollowedShare(
        new PlayingFollower(hands, allowed),
        bothHands,
        bothHands,
        slip,
      )
      expect(share).toBeGreaterThan(0.95)
    })
  }

  for (const file of songsWithDistinctPassages) {
    const hands = loadNotes(file)
    const bothHands = inOrder([...hands.left, ...hands.right])

    it(`goes back when a passage of ${file} is repeated`, () => {
      const follower = new PlayingFollower(hands)
      const passage = bothHands.slice(40, 80)
      const keysToRecognize = 12
      follower.moveTo(passage[0].start)
      for (let repetition = 0; repetition < 4; repetition++) {
        getFollowedShare(follower, passage.slice(0, keysToRecognize), bothHands)
        const share = getFollowedShare(follower, passage.slice(keysToRecognize), bothHands)
        expect(share).toBeGreaterThan(0.9)
      }
    })
  }

  it('stays put while unrelated keys are pressed', () => {
    const hands = loadNotes('fur-elise.mid')
    const follower = new PlayingFollower(hands, 0.3)
    const random = createRandom(3)
    follower.moveTo(500)
    const positions = Array.from({ length: 200 }, () =>
      follower.press(30 + Math.floor(random() * 60)),
    )
    expect(Math.max(...positions.map((position) => Math.abs(position - 500)))).toBeLessThan(BAR * 2)
  })

  it('forgives more wrong keys when allowed to', () => {
    const hands = loadNotes('fur-elise.mid')
    const notes = inOrder([...hands.left, ...hands.right]).slice(0, 300)
    const getShare = (allowedWrongKeys: number) => {
      const random = createRandom(11)
      const slip = (note: TimedNote) => note.midiNote + (random() < 0.2 ? 1 : 0)
      return getFollowedShare(new PlayingFollower(hands, allowedWrongKeys), notes, notes, slip)
    }
    expect(getShare(0.3)).toBeGreaterThan(0.95)
    expect(getShare(0.04)).toBeLessThan(getShare(0.3))
  })

  it('is stricter at every step down in allowed wrong keys', () => {
    const hands = loadNotes('fur-elise.mid')
    const notes = inOrder([...hands.left, ...hands.right]).slice(0, 500)
    const countPauses = (allowedWrongKeys: number) => {
      const random = createRandom(5)
      const follower = new PlayingFollower(hands, allowedWrongKeys)
      let previous = -1
      return notes.filter((note) => {
        const position = follower.press(note.midiNote + (random() < 0.03 ? 1 : 0))
        const isPaused = position === previous
        previous = position
        return isPaused
      }).length
    }
    const pauses = [0, 0.01, 0.02, 0.04, 0.08].map(countPauses)
    expect(pauses).toEqual(pauses.toSorted((a, b) => b - a))
    expect(new Set(pauses).size).toBe(pauses.length)
  }, 30_000)

  it('finds a far passage after a handful of keys', () => {
    const hands = loadNotes('fur-elise.mid')
    const follower = new PlayingFollower(hands)
    const notes = inOrder([...hands.left, ...hands.right])
    const passage = notes.slice(600, 630)
    getFollowedShare(follower, passage.slice(0, 10), notes)
    expect(getFollowedShare(follower, passage.slice(10), notes)).toBe(1)
  })

  it('handles a song without notes', () => {
    expect(new PlayingFollower({ left: [], right: [] }).press(60)).toBe(0)
  })
})
