import { atomWithStorage } from 'jotai/utils'
import { DEFAULT_ALLOWED_WRONG_KEYS } from './smart-sheet'

/** Share of wrong keys, 0 to 1, with which Smart sheet still trusts the place it found. */
export const allowedWrongKeysAtom = atomWithStorage(
  'smart-sheet-allowed-wrong-keys',
  DEFAULT_ALLOWED_WRONG_KEYS,
  undefined,
  { getOnInit: true },
)
