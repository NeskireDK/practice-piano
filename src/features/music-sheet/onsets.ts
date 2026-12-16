/** A moment where notes start: the place they are written, and when the first of them was recorded. */
export type Onset = { written: number; recorded: number }

/** Combine the onsets of both hands, in written order. */
export function mergeOnsets(onsetsByStaff: Onset[][]): Onset[] {
  const recordedByWritten = new Map<number, number>()
  for (const { written, recorded } of onsetsByStaff.flat()) {
    recordedByWritten.set(written, Math.min(recorded, recordedByWritten.get(written) ?? Infinity))
  }
  return [...recordedByWritten]
    .map(([written, recorded]) => ({ written, recorded }))
    .sort((a, b) => a.written - b.written)
}

/** Keep only onsets recorded in the order they are written, so time never runs backwards. */
export function keepInOrder(onsets: Onset[]): Onset[] {
  let latest = -Infinity
  return onsets.filter(({ recorded }) => {
    const isLater = recorded > latest
    latest = Math.max(latest, recorded)
    return isLater
  })
}

/** When the notes written at a position were really played. */
export function toRecordedPosition(onsets: Onset[], written: number): number {
  return onsets.find((onset) => onset.written === written)?.recorded ?? written
}

/** Where a moment in the recording belongs on the page, given onsets in order. */
export function toWrittenPosition(orderedOnsets: Onset[], recorded: number): number {
  const nextIndex = orderedOnsets.findIndex((onset) => onset.recorded > recorded)
  const previous = orderedOnsets.at(nextIndex === -1 ? -1 : Math.max(nextIndex - 1, 0))
  if (!previous || recorded < previous.recorded) {
    return Math.min(recorded, previous?.written ?? recorded)
  }
  if (nextIndex === -1) {
    return previous.written + recorded - previous.recorded
  }
  const next = orderedOnsets[nextIndex]
  const progress = (recorded - previous.recorded) / (next.recorded - previous.recorded)
  return previous.written + progress * (next.written - previous.written)
}
