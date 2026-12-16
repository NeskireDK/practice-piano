import { usePlayer } from '@/features/player'
import { HAND_COLORS } from '@/features/SongVisualization/handColors'
import { useRAFLoop, useSize } from '@/hooks'
import type { HandSettings, Song, SongConfig } from '@/types'
import clsx from 'clsx'
import { useAtomValue } from 'jotai'
import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
import { MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFollowPlaying } from '../follow-playing'
import {
  DrawnNote,
  findMeasure,
  getPlayheadX,
  getPositionAt,
  getRangeBands,
  getScrollTarget,
  MusicSheetLayout,
  readMusicSheetLayout,
} from './music-sheet-layout'
import { musicSheetToXml } from './musicxml'
import { keepInOrder, toRecordedPosition, toWrittenPosition } from './onsets'
import { showBassChordsAtom } from './settings'
import { secondsToUnits, songToMusicSheet, unitsToSeconds } from './song-to-music-sheet'

type MusicSheetViewProps = {
  song: Song
  config: SongConfig
  hands: HandSettings
  loopRange?: { start: number; end: number }
}
type Status = 'drawing' | 'ready' | 'failed'

const NARROW_SCREEN = 640
const SIDE_PADDING = 16
const SCROLL_MARGIN = 48
const PLAYHEAD_WIDTH = 14
const LOOP_MARGIN = 12
const RESIZE_SETTLE_MS = 200
const STAFF_COLORS = [HAND_COLORS.right.black, HAND_COLORS.left.black]

async function createSheetDisplay(container: HTMLElement): Promise<OpenSheetMusicDisplay> {
  const { OpenSheetMusicDisplay } = await import('opensheetmusicdisplay')
  return new OpenSheetMusicDisplay(container, {
    autoGenerateMultipleRestMeasuresFromRestMeasures: false,
    autoResize: false,
    backend: 'svg',
    disableCursor: true,
    drawTitle: false,
    drawSubtitle: false,
    drawComposer: false,
    drawLyricist: false,
    drawPartNames: false,
    setWantedStemDirectionByXml: true,
  })
}

function colorNote(note: DrawnNote, color: string) {
  note.elements.forEach((element) => {
    element.style.fill = color
    element.style.stroke = color
  })
}

/** The whole song as sheet music, with a marker that moves along and lines that stay in view. */
export default function MusicSheetView({ song, config, hands, loopRange }: MusicSheetViewProps) {
  const player = usePlayer()
  const { width, measureRef } = useSize()
  const scrollerRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)
  const layoutRef = useRef<MusicSheetLayout>(null)
  const soundingRef = useRef<Set<DrawnNote>>(new Set())
  const drawnWidthRef = useRef<number>(undefined)
  const lastSystemRef = useRef<number>(undefined)
  const [drawnLayout, setDrawnLayout] = useState<MusicSheetLayout>()
  const [status, setStatus] = useState<Status>('drawing')

  const handsKey = JSON.stringify(hands)
  const stableHands = useMemo<HandSettings>(() => JSON.parse(handsKey), [handsKey])
  const { keySignature, transpose, musicSheetZoom = 1, followPlaying = true } = config
  const zoom = musicSheetZoom * (width < NARROW_SCREEN ? 0.7 : 1)
  const showBassChords = useAtomValue(showBassChordsAtom)
  const sheetWidth = Math.floor(width)
  const isEmpty = song.notes.length === 0

  const musicSheet = useMemo(
    () => songToMusicSheet(song, { hands: stableHands, transpose, keySignature, showBassChords }),
    [song, stableHands, transpose, keySignature, showBassChords],
  )
  const orderedOnsets = useMemo(() => keepInOrder(musicSheet.onsets), [musicSheet])
  const musicXml = useMemo(() => musicSheetToXml(musicSheet), [musicSheet])

  useFollowPlaying({ player, song, hands: stableHands, transpose, isEnabled: followPlaying })

  useEffect(() => {
    const sheet = sheetRef.current
    if (!sheet || sheetWidth === 0 || isEmpty) {
      return
    }
    let isCancelled = false

    const draw = async () => {
      setStatus('drawing')
      layoutRef.current = null
      setDrawnLayout(undefined)
      soundingRef.current.clear()
      const container = document.createElement('div')
      container.style.width = `${sheetWidth - 2 * SIDE_PADDING}px`
      container.style.visibility = 'hidden'
      sheet.replaceChildren(container)
      const display = await createSheetDisplay(container)
      await display.load(musicXml)
      if (isCancelled) {
        return
      }
      drawnWidthRef.current = sheetWidth
      display.Zoom = zoom
      display.render()
      layoutRef.current = readMusicSheetLayout(display, musicSheet)
      setDrawnLayout(layoutRef.current)
      lastSystemRef.current = undefined
      container.style.visibility = 'visible'
      setStatus('ready')
    }

    const drawOrReport = () =>
      draw().catch((error) => {
        console.error('Could not draw the sheet music', error)
        if (!isCancelled) {
          setStatus('failed')
        }
      })
    const isResizing = drawnWidthRef.current !== undefined && drawnWidthRef.current !== sheetWidth
    const scheduledDraw = setTimeout(drawOrReport, isResizing ? RESIZE_SETTLE_MS : 0)
    return () => {
      isCancelled = true
      clearTimeout(scheduledDraw)
    }
  }, [musicXml, musicSheet, sheetWidth, zoom, isEmpty])

  const keepInView = useCallback((systemIndex: number) => {
    const scroller = scrollerRef.current
    const layout = layoutRef.current
    if (!scroller || !layout) {
      return
    }
    const viewport = { top: scroller.scrollTop, height: scroller.clientHeight }
    const target = getScrollTarget(layout.systems, systemIndex, viewport, SCROLL_MARGIN)
    if (target !== undefined) {
      scroller.scrollTo({ top: target, behavior: 'smooth' })
    }
  }, [])

  const updatePlayhead = useCallback(() => {
    const layout = layoutRef.current
    const playhead = playheadRef.current
    if (!layout || !playhead) {
      return
    }
    const position = toWrittenPosition(orderedOnsets, secondsToUnits(song, player.getTime()))
    const measure = findMeasure(layout, position)
    if (!measure) {
      return
    }
    const system = layout.systems[measure.systemIndex]
    const x = getPlayheadX(measure, position) + SIDE_PADDING - PLAYHEAD_WIDTH / 2
    playhead.style.transform = `translate(${x}px, ${system.top}px)`
    playhead.style.height = `${system.bottom - system.top}px`

    const sounding = new Set(
      measure.notes.filter((note) => note.start <= position && position < note.end),
    )
    soundingRef.current.forEach((note) => {
      if (!sounding.has(note)) {
        colorNote(note, '')
      }
    })
    sounding.forEach((note) => {
      if (!soundingRef.current.has(note)) {
        colorNote(note, STAFF_COLORS[note.staffIndex])
      }
    })
    soundingRef.current = sounding

    if (lastSystemRef.current !== measure.systemIndex) {
      lastSystemRef.current = measure.systemIndex
      keepInView(measure.systemIndex)
    }
  }, [keepInView, orderedOnsets, player, song])
  useRAFLoop(updatePlayhead)

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    const layout = layoutRef.current
    if (!layout) {
      return
    }
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - bounds.left - SIDE_PADDING
    const position = getPositionAt(layout, x, event.clientY - bounds.top)
    if (position !== undefined) {
      player.seek(unitsToSeconds(song, toRecordedPosition(musicSheet.onsets, position)))
    }
  }

  const loopBands = useMemo(
    () =>
      drawnLayout && loopRange
        ? getRangeBands(drawnLayout, {
            start: secondsToUnits(song, loopRange.start),
            end: secondsToUnits(song, loopRange.end),
          })
        : [],
    [drawnLayout, loopRange, song],
  )

  return (
    <div
      ref={scrollerRef}
      className="absolute inset-0 overflow-x-hidden overflow-y-auto bg-white [scrollbar-gutter:stable]"
    >
      <div ref={measureRef} className="relative min-h-full cursor-pointer" onClick={handleClick}>
        {loopBands.map((band) => (
          <div
            key={band.top}
            data-testid="music-sheet-loop"
            className={clsx(
              'pointer-events-none absolute border-violet-500 bg-violet-500/10',
              band.hasStart && 'border-l-4',
              band.hasEnd && 'border-r-4',
            )}
            style={{
              top: band.top - LOOP_MARGIN,
              height: band.bottom - band.top + 2 * LOOP_MARGIN,
              left: band.left + SIDE_PADDING,
              width: band.right - band.left,
            }}
          />
        ))}
        <div
          ref={playheadRef}
          data-testid="music-sheet-playhead"
          className="pointer-events-none absolute top-0 left-0 rounded-sm bg-violet-500/25"
          style={{ width: PLAYHEAD_WIDTH, visibility: status === 'ready' ? 'visible' : 'hidden' }}
        />
        <div ref={sheetRef} style={{ padding: `0 ${SIDE_PADDING}px` }} />
      </div>
      {(isEmpty || status !== 'ready') && (
        <p role="status" className="absolute inset-x-0 top-1/3 text-center text-sm text-gray-500">
          {isEmpty
            ? 'This song has no notes to show.'
            : status === 'failed'
              ? 'The sheet music could not be drawn. Try Smart sheet or Piano roll instead.'
              : 'Drawing the sheet music…'}
        </p>
      )}
    </div>
  )
}
