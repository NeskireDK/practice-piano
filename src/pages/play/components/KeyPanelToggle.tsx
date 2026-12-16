import { getKeyName, getOpeningKey } from '@/features/music-sheet/opening-key'
import { transposeKeySignature } from '@/features/theory'
import type { Song, SongConfig } from '@/types'
import clsx from 'clsx'
import { ChevronDown } from 'lucide-react'
import { useMemo } from 'react'
import { ToggleButton } from 'react-aria-components'
import KeyPanel from './KeyPanel'
import { returnShortcutsToPage } from './return-shortcuts-to-page'

type KeyPanelToggleProps = {
  song: Song
  config: SongConfig
  isOpen: boolean
  onToggle: (isOpen: boolean) => void
  onChange: (config: SongConfig) => void
}

/** Names the key the song is shown in, and opens the panel to change it. */
export default function KeyPanelToggle({
  song,
  config,
  isOpen,
  onToggle,
  onChange,
}: KeyPanelToggleProps) {
  const openingKey = useMemo(() => getOpeningKey(song), [song])
  const shownKey = transposeKeySignature(config.keySignature ?? openingKey, config.transpose ?? 0)
  return (
    <div className="relative">
      <ToggleButton
        aria-label={`Key and transpose, now ${getKeyName(shownKey)}`}
        aria-expanded={isOpen}
        isSelected={isOpen}
        onChange={onToggle}
        onPress={returnShortcutsToPage}
        className={({ isFocusVisible }) =>
          clsx(
            'flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[#2b2a33] px-1 text-xs font-semibold whitespace-nowrap outline-none hover:text-white sm:px-3 sm:text-sm',
            isOpen ? 'bg-[#322e3b] text-white' : 'bg-[#0f1014] text-gray-400',
            isFocusVisible && 'ring-2 ring-violet-400',
          )
        }
      >
        <span className="hidden sm:inline">{getKeyName(shownKey)}</span>
        <ChevronDown size={16} className={clsx('transition-transform', isOpen && 'rotate-180')} />
      </ToggleButton>
      {isOpen && <KeyPanel song={song} config={config} onChange={onChange} />}
    </div>
  )
}
