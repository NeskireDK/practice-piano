import { describe, expect, test } from 'bun:test'
import { fetchMidiLibrary, librarySongTitle, midiLibraryUrl } from './midi-library'

const MODIFIED = '2026-12-14T07:26:00Z'
const folder = (name: string) => ({ name: `${name}/`, is_dir: true, mod_time: MODIFIED })
const file = (name: string) => ({ name, is_dir: false, mod_time: MODIFIED })

function serverWith(responses: Record<string, unknown>) {
  return async (url: string) => {
    const body = responses[url]
    if (body === undefined) return new Response('', { status: 404 })
    return body instanceof Response ? body : Response.json(body)
  }
}
const oneMinute = () => 60

describe('MIDI library', () => {
  test('is absent when the server shares no folder', async () => {
    expect(await fetchMidiLibrary(serverWith({}), oneMinute)).toBeUndefined()
  })

  test('is absent when the server answers with the app page', async () => {
    const page = new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } })
    expect(await fetchMidiLibrary(serverWith({ '/library/': page }), oneMinute)).toBeUndefined()
  })

  test('is empty, not absent, when the shared folder is empty', async () => {
    const empty = new Response('null', { headers: { 'content-type': 'application/json' } })
    expect(await fetchMidiLibrary(serverWith({ '/library/': empty }), oneMinute)).toEqual([])
  })

  test('reports a server error instead of hiding it', async () => {
    const broken = new Response('', { status: 500 })
    expect(fetchMidiLibrary(serverWith({ '/library/': broken }), oneMinute)).rejects.toThrow('500')
  })

  test('lists songs in subfolders and ignores other files', async () => {
    const server = serverWith({
      '/library/': [folder('Yiruma'), file('notes.txt')],
      '/library/Yiruma/': [file('Kiss the Rain.mid'), file('Kiss the Rain.json')],
      '/library/Yiruma/Kiss%20the%20Rain.mid': new Response('midi'),
    })
    expect(await fetchMidiLibrary(server, oneMinute)).toEqual([
      {
        id: 'Yiruma/Kiss the Rain.mid',
        file: 'Yiruma/Kiss the Rain.mid',
        title: 'Kiss the Rain - Yiruma',
        source: 'library',
        difficulty: 0,
        duration: 60,
        lastModified: Date.parse(MODIFIED),
      },
    ])
  })

  test('keeps the other songs when a subfolder cannot be read', async () => {
    const server = serverWith({
      '/library/': [folder('private'), file('good.mid')],
      '/library/private/': new Response('', { status: 403 }),
      '/library/good.mid': new Response('midi'),
    })
    const songs = await fetchMidiLibrary(server, oneMinute)
    expect(songs?.map((song) => song.id)).toEqual(['good.mid'])
  })

  test('keeps the known songs of a subfolder that fails', async () => {
    const known = {
      id: 'Yiruma/known.mid',
      file: 'Yiruma/known.mid',
      title: 'known - Yiruma',
      source: 'library' as const,
      difficulty: 0,
      duration: 5,
      lastModified: Date.parse(MODIFIED),
    }
    const server = serverWith({
      '/library/': [folder('Yiruma')],
      '/library/Yiruma/': new Response('', { status: 500 }),
    })
    expect(await fetchMidiLibrary(server, oneMinute, [known])).toEqual([known])
  })

  test('skips a song that cannot be read', async () => {
    const server = serverWith({
      '/library/': [file('good.mid'), file('gone.mid')],
      '/library/good.mid': new Response('midi'),
    })
    const songs = await fetchMidiLibrary(server, oneMinute)
    expect(songs?.map((song) => song.id)).toEqual(['good.mid'])
  })

  test('downloads only songs that changed since last time', async () => {
    const server = serverWith({
      '/library/': [file('same.mid'), file('changed.mid')],
      '/library/changed.mid': new Response('midi'),
    })
    const known = (id: string, lastModified: number) => ({
      id,
      file: id,
      title: id,
      source: 'library' as const,
      difficulty: 0,
      duration: 5,
      lastModified,
    })
    const songs = await fetchMidiLibrary(server, oneMinute, [
      known('same.mid', Date.parse(MODIFIED)),
      known('changed.mid', 0),
      known('deleted.mid', 0),
    ])
    expect(songs?.map((song) => [song.id, song.duration])).toEqual([
      ['same.mid', 5],
      ['changed.mid', 60],
    ])
  })

  test('stops at a folder that contains itself', async () => {
    const endless = async () => Response.json([folder('loop')])
    expect(await fetchMidiLibrary(endless, oneMinute)).toEqual([])
  })

  test('escapes special characters in file names', () => {
    expect(midiLibraryUrl("Céline/100% #1? It's.mid")).toBe(
      "/library/C%C3%A9line/100%25%20%231%3F%20It's.mid",
    )
  })

  test('titles a song with its folder last', () => {
    expect(librarySongTitle('Naruto/Wind.MID')).toBe('Wind - Naruto')
  })
})
