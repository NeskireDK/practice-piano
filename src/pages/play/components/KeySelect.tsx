import { Select } from '@/components'
import { SelectItem } from '@/components/Select'
import { getKeyName, getOpeningKey } from '@/features/music-sheet/opening-key'
import { getKeySignatures, KEY_SIGNATURE } from '@/features/theory'
import type { Song } from '@/types'
import { useMemo } from 'react'

const AUTOMATIC = 'automatic'
const KEYS = getKeySignatures().map((key) => ({ id: key as string, name: getKeyName(key) }))

type KeySelectProps = {
  song?: Song
  selected?: KEY_SIGNATURE
  onSelect: (key: KEY_SIGNATURE | undefined) => void
}

/** Choose the key the song is written in before transposing, or leave it to the app. */
export default function KeySelect({ song, selected, onSelect }: KeySelectProps) {
  const automaticName = useMemo(
    () => (song ? `Automatic (${getKeyName(getOpeningKey(song))})` : 'Automatic'),
    [song],
  )
  return (
    <Select
      aria-label="Key signature"
      className="w-40"
      size="sm"
      selectedKey={selected ?? AUTOMATIC}
      onSelectionChange={(key) => onSelect(key === AUTOMATIC ? undefined : (key as KEY_SIGNATURE))}
      items={[{ id: AUTOMATIC, name: automaticName }, ...KEYS]}
    >
      {(item) => <SelectItem>{item.name}</SelectItem>}
    </Select>
  )
}
