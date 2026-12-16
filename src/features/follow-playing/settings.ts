import { atomWithStorage } from 'jotai/utils'
import { DEFAULT_ALLOWED_WRONG_KEYS } from './playing-follower'

/** Share of wrong keys, 0 to 1, with which the found place is still trusted. */
export const allowedWrongKeysAtom = atomWithStorage(
  'follow-playing-allowed-wrong-keys',
  DEFAULT_ALLOWED_WRONG_KEYS,
  undefined,
  { getOnInit: true },
)
