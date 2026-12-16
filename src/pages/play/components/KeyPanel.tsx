import { getKeyName, getOpeningKey } from '@/features/music-sheet/opening-key'
import { showBassChordsAtom } from '@/features/music-sheet/settings'
import { transposeKeySignature } from '@/features/theory'
import type { Song, SongConfig } from '@/types'
import { useAtom } from 'jotai'
import { Minus, Plus } from 'lucide-react'
import { useMemo } from 'react'
import { Button } from 'react-aria-components'
import KeySelect from './KeySelect'
import { returnShortcutsToPage } from './return-shortcuts-to-page'
import SidebarSwitch from './SidebarSwitch'

const MAX_TRANSPOSE = 12
const BUTTON_STYLE =
  'flex h-6 min-w-6 cursor-pointer items-center justify-center rounded-md border border-zinc-700 text-zinc-200 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:text-zinc-600'

type KeyPanelProps = { song: Song; config: SongConfig; onChange: (config: SongConfig) => void }

/** Key signature and transpose, laid over the sheet music. */
export default function KeyPanel({ song, config, onChange }: KeyPanelProps) {
  const { keySignature, transpose = 0 } = config
  const [showBassChords, setShowBassChords] = useAtom(showBassChordsAtom)
  const openingKey = useMemo(() => getOpeningKey(song), [song])
  const resultingKey = transposeKeySignature(keySignature ?? openingKey, transpose)
  const setTranspose = (semitones: number) => onChange({ ...config, transpose: semitones })

  return (
    <div
      role="group"
      aria-label="Key and transpose"
      className="absolute top-full -right-20 mt-3 flex w-72 flex-col gap-3 rounded-lg border border-[#2b2a33] bg-[#15161b] p-3 text-xs text-gray-400 shadow-2xl sm:right-0"
    >
      <div className="flex items-center justify-between">
        Key
        <KeySelect
          song={song}
          selected={keySignature}
          onSelect={(key) => onChange({ ...config, keySignature: key })}
        />
      </div>
      <div className="flex items-center justify-between">
        Transpose
        <div className="flex items-center gap-2">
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
        </div>
      </div>
      {transpose !== 0 && (
        <div className="flex items-center justify-between">
          <span role="status">Now in {getKeyName(resultingKey)}</span>
          <Button className={`${BUTTON_STYLE} px-2`} onPress={() => setTranspose(0)}>
            Reset
          </Button>
        </div>
      )}
      {config.visualization === 'music-sheet' && (
        <div className="flex items-center justify-between">
          Bass chords (beta)
          <SidebarSwitch
            size="sm"
            label="Bass chords (beta)"
            isSelected={showBassChords}
            onChange={setShowBassChords}
          />
        </div>
      )}
    </div>
  )
}
