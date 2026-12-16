import { Tooltip } from '@/components'
import { ArrowLeft, BarChart2, KeyboardMusic, Settings } from '@/icons'
import type { VisualizationMode } from '@/types'
import clsx from 'clsx'
import React, { MouseEvent, PropsWithChildren, ReactNode } from 'react'
import { Button, TooltipTrigger } from 'react-aria-components'
import ViewTabs from './ViewTabs'

type TopBarProps = {
  title?: string
  subtitle?: string
  onClickBack: () => void
  onClickMidi: (e: MouseEvent<any>) => void
  onClickStats: (e: MouseEvent<any>) => void
  statsVisible: boolean
  isSettingsOpen: boolean
  onToggleSettings: () => void
  view: VisualizationMode
  onSelectView: (view: VisualizationMode) => void
  viewOptions?: ReactNode
}

export default function TopBar({
  onClickBack,
  title,
  subtitle,
  onClickMidi,
  statsVisible,
  onClickStats,
  isSettingsOpen,
  onToggleSettings,
  view,
  onSelectView,
  viewOptions,
}: TopBarProps) {
  return (
    <div className="relative z-10 h-14 w-screen border-b border-[#20222a] bg-[#15161b] px-2 sm:px-4">
      <div className="grid h-full grid-cols-[auto_1fr_auto] items-center gap-2 md:grid-cols-[1fr_auto_1fr]">
        <div className="flex min-w-0 items-center gap-3">
          <ButtonWithTooltip tooltip="Back" onClick={onClickBack}>
            <ArrowLeft size={24} />
          </ButtonWithTooltip>
          <div className="hidden min-w-0 flex-col md:flex">
            {title && (
              <span
                className="max-w-[320px] truncate text-sm font-semibold text-white"
                title={title}
              >
                {title}
              </span>
            )}
            {subtitle && (
              <span className="text-xs font-medium tracking-wider text-gray-500 uppercase">
                {subtitle}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 justify-self-center sm:gap-2">
          <ViewTabs selected={view} onSelect={onSelectView} />
          {viewOptions}
        </div>
        <div className="flex items-center justify-end gap-2 sm:gap-3 md:gap-8">
          <ButtonWithTooltip
            tooltip={statsVisible ? 'Hide Stats' : 'Show Stats'}
            isActive={statsVisible}
            onClick={onClickStats}
          >
            <BarChart2 size={20} />
          </ButtonWithTooltip>
          <ButtonWithTooltip tooltip="Choose a MIDI device" onClick={onClickMidi}>
            <KeyboardMusic size={24} />
          </ButtonWithTooltip>
          <ButtonWithTooltip
            tooltip="Settings"
            isActive={isSettingsOpen}
            onClick={onToggleSettings}
          >
            <Settings size={24} />
          </ButtonWithTooltip>
        </div>
      </div>
    </div>
  )
}

type ButtonWithTooltipProps = PropsWithChildren<
  React.ComponentProps<typeof Button> & { tooltip: string; isActive?: boolean }
>

export function ButtonWithTooltip({
  tooltip,
  children,
  isActive,
  className,
  ...rest
}: ButtonWithTooltipProps) {
  return (
    <TooltipTrigger delay={0}>
      <Button
        {...rest}
        aria-label={rest['aria-label'] ?? tooltip}
        aria-pressed={typeof isActive === 'boolean' ? isActive : undefined}
        className={clsx(
          className,
          isActive ? 'fill-purple-primary text-purple-primary' : 'fill-white text-white',
          'hover:fill-purple-hover hover:text-purple-hover',
        )}
      >
        {children}
      </Button>
      <Tooltip> {tooltip} </Tooltip>
    </TooltipTrigger>
  )
}
