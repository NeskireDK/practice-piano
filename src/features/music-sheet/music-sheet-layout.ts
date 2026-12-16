import type { GraphicalMeasure, GraphicalNote, OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
import { UNITS_PER_QUARTER } from './rhythm'
import type { MusicSheet } from './song-to-music-sheet'

export type DrawnNote = {
  start: number
  end: number
  staffIndex: number
  elements: HTMLElement[]
}
type Anchor = { position: number; x: number }
export type DrawnMeasure = {
  start: number
  end: number
  left: number
  right: number
  systemIndex: number
  anchors: Anchor[]
  notes: DrawnNote[]
}
export type DrawnSystem = { top: number; bottom: number }
export type RangeBand = DrawnSystem & {
  left: number
  right: number
  hasStart: boolean
  hasEnd: boolean
}
export type MusicSheetLayout = { measures: DrawnMeasure[]; systems: DrawnSystem[] }

const PIXELS_PER_STAFF_SPACE = 10
const STAFF_HEIGHT = 4
const BAR_LINE_TOLERANCE = 1
const UNITS_PER_WHOLE_NOTE = UNITS_PER_QUARTER * 4

type VexFlowNote = GraphicalNote & { getNoteheadSVGs(): HTMLElement[] }

function getDrawnNotes(measure: GraphicalMeasure, measureStart: number, staffIndex: number) {
  return measure.staffEntries.flatMap((entry) =>
    entry.graphicalVoiceEntries.flatMap((voiceEntry) =>
      voiceEntry.notes
        .filter((note) => !note.sourceNote.isRest())
        .map((note): DrawnNote => {
          const start = measureStart + entry.relInMeasureTimestamp.RealValue * UNITS_PER_WHOLE_NOTE
          return {
            start,
            end: start + note.sourceNote.Length.RealValue * UNITS_PER_WHOLE_NOTE,
            staffIndex,
            elements: (note as VexFlowNote).getNoteheadSVGs(),
          }
        }),
    ),
  )
}

function getAnchors(staves: GraphicalMeasure[], measureStart: number, scale: number): Anchor[] {
  const xByPosition = new Map<number, number>()
  const entries = staves.flatMap((measure) => measure.staffEntries)
  const withNotes = entries.filter((entry) => !entry.hasOnlyRests())
  for (const entry of withNotes.length > 0 ? withNotes : entries) {
    const position = measureStart + entry.relInMeasureTimestamp.RealValue * UNITS_PER_WHOLE_NOTE
    if (!xByPosition.has(position)) {
      xByPosition.set(position, entry.PositionAndShape.AbsolutePosition.x * scale)
    }
  }
  return [...xByPosition]
    .map(([position, x]) => ({ position, x }))
    .sort((a, b) => a.position - b.position)
}

/** Record where everything was drawn, so a moment in the song can be found on the page. */
export function readMusicSheetLayout(
  osmd: OpenSheetMusicDisplay,
  musicSheet: MusicSheet,
): MusicSheetLayout {
  const scale = PIXELS_PER_STAFF_SPACE * osmd.Zoom
  const systems: DrawnSystem[] = []
  const systemIndexById = new Map<number, number>()

  const measures = osmd.GraphicSheet.MeasureList.map((staves, i): DrawnMeasure => {
    const { start, length } = musicSheet.measures[i]
    const system = staves[0].ParentMusicSystem
    if (!systemIndexById.has(system.Id)) {
      const staffTops = system.StaffLines.map((line) => line.PositionAndShape.AbsolutePosition.y)
      systemIndexById.set(system.Id, systems.length)
      systems.push({
        top: Math.min(...staffTops) * scale,
        bottom: (Math.max(...staffTops) + STAFF_HEIGHT) * scale,
      })
    }
    const { AbsolutePosition, Size } = staves[0].PositionAndShape
    return {
      start,
      end: start + length,
      left: AbsolutePosition.x * scale,
      right: (AbsolutePosition.x + Size.width) * scale,
      systemIndex: systemIndexById.get(system.Id)!,
      anchors: getAnchors(staves, start, scale),
      notes: staves.flatMap((measure, staffIndex) => getDrawnNotes(measure, start, staffIndex)),
    }
  })
  return { measures, systems }
}

export function findMeasure(layout: MusicSheetLayout, position: number): DrawnMeasure | undefined {
  return layout.measures.findLast((measure) => measure.start <= position) ?? layout.measures[0]
}

/** Horizontal place of a moment, gliding between the notes around it. */
export function getPlayheadX(measure: DrawnMeasure, position: number): number {
  const measureEnd = { position: measure.end, x: measure.right }
  const points = [...measure.anchors, measureEnd]
  const nextIndex = points.findIndex((point) => point.position > position)
  if (nextIndex === -1) {
    return measure.right
  }
  const next = points[nextIndex]
  const previous = points[nextIndex - 1]
  if (!previous) {
    return next.x
  }
  const progress = (position - previous.position) / (next.position - previous.position)
  return previous.x + progress * (next.x - previous.x)
}

/** The parts of the page covered by a stretch of the song, one band per line of music. */
export function getRangeBands(
  layout: MusicSheetLayout,
  range: { start: number; end: number },
): RangeBand[] {
  return layout.systems.flatMap((system, systemIndex) => {
    const covered = layout.measures.filter(
      (measure) =>
        measure.systemIndex === systemIndex &&
        measure.end - BAR_LINE_TOLERANCE > range.start &&
        measure.start + BAR_LINE_TOLERANCE < range.end,
    )
    const first = covered[0]
    const last = covered.at(-1)
    if (!first || !last) {
      return []
    }
    const startsAtBarLine = range.start <= first.start + BAR_LINE_TOLERANCE
    const endsAtBarLine = range.end >= last.end - BAR_LINE_TOLERANCE
    return [
      {
        ...system,
        left: startsAtBarLine ? first.left : getPlayheadX(first, range.start),
        right: endsAtBarLine ? last.right : getPlayheadX(last, range.end),
        hasStart: range.start >= first.start - BAR_LINE_TOLERANCE,
        hasEnd: range.end <= last.end + BAR_LINE_TOLERANCE,
      },
    ]
  })
}

/** The moment in the song drawn closest to a point on the page. */
export function getPositionAt(layout: MusicSheetLayout, x: number, y: number): number | undefined {
  const getDistance = ({ top, bottom }: DrawnSystem) => Math.max(top - y, y - bottom, 0)
  const distances = layout.systems.map(getDistance)
  const systemIndex = distances.indexOf(Math.min(...distances))
  const inSystem = layout.measures.filter((measure) => measure.systemIndex === systemIndex)
  const measure = inSystem.find((candidate) => x < candidate.right) ?? inSystem.at(-1)
  return measure?.anchors.reduce((best, anchor) =>
    Math.abs(anchor.x - x) < Math.abs(best.x - x) ? anchor : best,
  ).position
}

/**
 * Where to scroll so the current line of music and the next one are readable.
 * Returns undefined when they already are, so the page stays still.
 */
export function getScrollTarget(
  systems: DrawnSystem[],
  systemIndex: number,
  viewport: { top: number; height: number },
  margin: number,
): number | undefined {
  const current = systems[systemIndex]
  const next = systems[systemIndex + 1] ?? current
  const bothFit = next.bottom - current.top + 2 * margin <= viewport.height
  const needed = bothFit ? next : current
  const isReadable = current.top >= viewport.top && needed.bottom <= viewport.top + viewport.height
  return isReadable ? undefined : Math.max(0, current.top - margin)
}
