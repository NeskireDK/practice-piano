import type { VisualizationMode } from '@/types'
import clsx from 'clsx'
import { PressEvent, ToggleButton, ToggleButtonGroup } from 'react-aria-components'

const VIEWS: { id: VisualizationMode; name: string }[] = [
  { id: 'music-sheet', name: 'Music sheet' },
  { id: 'sheet', name: 'Smart sheet' },
  { id: 'falling-notes', name: 'Piano roll' },
]

type ViewTabsProps = {
  selected: VisualizationMode
  onSelect: (view: VisualizationMode) => void
}

const DIRECT_POINTERS = ['mouse', 'touch', 'pen']

function returnShortcutsToPage({ pointerType, target }: PressEvent) {
  if (DIRECT_POINTERS.includes(pointerType) && target instanceof HTMLElement) {
    target.blur()
  }
}

export default function ViewTabs({ selected, onSelect }: ViewTabsProps) {
  return (
    <ToggleButtonGroup
      aria-label="View"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[selected]}
      onSelectionChange={(keys) => onSelect([...keys][0] as VisualizationMode)}
      className="flex rounded-lg border border-[#2b2a33] bg-[#0f1014] p-0.5"
    >
      {VIEWS.map(({ id, name }) => (
        <ToggleButton
          key={id}
          id={id}
          onPress={returnShortcutsToPage}
          className={({ isSelected, isFocusVisible }) =>
            clsx(
              'cursor-pointer rounded-md px-2 py-1 text-xs leading-tight font-semibold outline-none sm:px-4 sm:py-1.5 sm:text-sm sm:whitespace-nowrap',
              isSelected ? 'bg-[#322e3b] text-white' : 'text-gray-400 hover:text-white',
              isFocusVisible && 'ring-2 ring-violet-400',
            )
          }
        >
          {name}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}
