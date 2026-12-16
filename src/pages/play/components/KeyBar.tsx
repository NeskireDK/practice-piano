import { getKeyName, getOpeningKey } from '@/features/music-sheet/opening-key'
import { transposeKeySignature } from '@/features/theory'
import type { Song, SongConfig } from '@/types'
import { Minus, Plus } from 'lucide-react'
import { useMemo } from 'react'
import { Button } from 'react-aria-components'
import KeySelect from './KeySelect'
import { returnShortcutsToPage } from './return-shortcuts-to-page'

const MAX_TRANSPOSE = 12
const BUTTON_STYLE =
  'flex h-6 min-w-6 cursor-pointer items-center justify-center rounded-md border border-zinc-700 text-zinc-200 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:text-zinc-600'

type KeyBarProps = { song: Song; config: SongConfig; onChange: (config: SongConfig) => void }

/** Key signature and transpose, within reach of the sheet music. */
export default function KeyBar({ song, config, onChange }: KeyBarProps) {
  const { keySignature, transpose = 0 } = config
  const openingKey = useMemo(() => getOpeningKey(song), [song])
  const resultingKey = transposeKeySignature(keySignature ?? openingKey, transpose)
  const setTranspose = (semitones: number) => onChange({ ...config, transpose: semitones })

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-[#2b2a33] bg-[#15161b] px-3 py-1.5 text-xs text-gray-400">
      <div className="flex items-center gap-2">
        Key
        <KeySelect
          song={song}
          selected={keySignature}
          onSelect={(key) => onChange({ ...config, keySignature: key })}
        />
      </div>
      <div className="flex items-center gap-2">
        Transpose
        <Button
          aria-label="One semitone down"
          className={BUTTON_STYLE}
          isDisabled={transpose <= -MAX_TRANSPOSE}
          onPress={(event) => {
            setTranspose(transpose - 1)
            returnShortcutsToPage(event)
          }}
        >
          <Minus size={12} />
        </Button>
        <span data-testid="transpose" className="w-6 text-center font-semibold text-white">
          {transpose > 0 ? `+${transpose}` : transpose}
        </span>
        <Button
          aria-label="One semitone up"
          className={BUTTON_STYLE}
          isDisabled={transpose >= MAX_TRANSPOSE}
          onPress={(event) => {
            setTranspose(transpose + 1)
            returnShortcutsToPage(event)
          }}
        >
          <Plus size={12} />
        </Button>
        {transpose !== 0 && (
          <>
            <span role="status">Now in {getKeyName(resultingKey)}</span>
            <Button className={`${BUTTON_STYLE} px-2`} onPress={() => setTranspose(0)}>
              Reset
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
