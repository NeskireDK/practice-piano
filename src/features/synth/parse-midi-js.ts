/** Reads a MIDI.js soundfont script and returns its note name to data URI map. */
export function parseMidiJsNotes(script: string): Record<string, string> {
  const assignment = script.search(/MIDI\.Soundfont\.\w+\s*=\s*\{/)
  if (assignment < 0) throw Error('Invalid MIDI.js Soundfont format')
  const objectLiteral = script.slice(script.indexOf('{', assignment), script.lastIndexOf('}'))
  return JSON.parse(objectLiteral.trimEnd().replace(/,$/, '') + '}')
}
