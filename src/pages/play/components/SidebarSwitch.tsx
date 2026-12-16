import clsx from 'clsx'
import { Switch } from 'react-aria-components'

type SidebarSwitchProps = {
  isSelected: boolean
  onChange: (value: boolean) => void
  size?: 'sm' | 'md'
  label?: string
}

export default function SidebarSwitch({
  isSelected,
  onChange,
  size = 'md',
  label,
}: SidebarSwitchProps) {
  const trackClass = size === 'sm' ? 'h-5 w-9' : 'h-6 w-11'
  const thumbClass = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'
  const translateClass = size === 'sm' ? 'translate-x-4' : 'translate-x-5'

  return (
    <Switch
      aria-label={label}
      isSelected={isSelected}
      onChange={onChange}
      className="group inline-flex"
    >
      {({ isSelected }) => (
        <div
          className={clsx(
            'relative inline-flex items-center rounded-full border border-transparent transition',
            trackClass,
            isSelected ? 'bg-violet-500' : 'bg-[#322e3b]',
          )}
        >
          <span
            className={clsx(
              'absolute left-1 rounded-full bg-white transition-transform',
              thumbClass,
              isSelected && translateClass,
            )}
          />
        </div>
      )}
    </Switch>
  )
}
