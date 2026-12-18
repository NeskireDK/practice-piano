import { KEY_SIGNATURE, NOTE_LABELS, SpelledPitch } from '@/features/theory'
import { Hand, HandSettings, SongNote, VisualizationMode } from '@/types'
import { Player } from '../player'
import { renderFallingVis } from './falling-notes'
import { renderSheetVis } from './sheet'
import { CanvasItem } from './utils'

export type GivenState = {
  time: number
  noteLabels: NOTE_LABELS
  coloredNotes: boolean
  visualization: VisualizationMode
  transpose: number
  windowWidth: number
  height: number
  pps: number // pixels per second
  hand: Hand
  hands: HandSettings
  ctx: CanvasRenderingContext2D
  items: CanvasItem[]
  constrictView?: boolean
  keyAt: (time: number) => KEY_SIGNATURE
  mostKeyAccidentals: number
  spellings: Map<SongNote, SpelledPitch>
  timeSignature?: { numerator: number; denominator: number }
  canvasRect: DOMRect
  // TODO: snap to measures
  selectedRange?: { start: number; end: number }
  game: boolean
  player: Player
}

export function render(state: Readonly<GivenState>) {
  if (state.visualization === 'falling-notes') {
    renderFallingVis(state)
  } else {
    renderSheetVis(state)
  }
}
