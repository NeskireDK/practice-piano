import { atomWithStorage } from 'jotai/utils'

/** Whether chord names are written above Music sheet, for all songs. */
export const showBassChordsAtom = atomWithStorage('music-sheet-bass-chords', false, undefined, {
  getOnInit: true,
})
