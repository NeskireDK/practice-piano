import type { SongMetadata } from '@/types'

const LIBRARY_ROOT = '/library/'
const MAX_FOLDER_DEPTH = 5

interface ListingEntry {
  name: string
  is_dir: boolean
  mod_time: string
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>
type SongDuration = (midi: Uint8Array) => number

export function midiLibraryUrl(id: string): string {
  return LIBRARY_ROOT + id.split('/').map(encodeURIComponent).join('/')
}

export function librarySongTitle(id: string): string {
  const folders = id.split('/')
  const songName = folders.pop()!.replace(/\.midi?$/i, '')
  return [songName, ...folders.reverse()].join(' - ')
}

/**
 * Lists the songs the server shares from MIDI_LIBRARY_DIR, or undefined when it shares none.
 * Songs in knownSongs whose file has not changed are reused without downloading them.
 */
export async function fetchMidiLibrary(
  fetchUrl: Fetch,
  songDuration: SongDuration,
  knownSongs: SongMetadata[] = [],
): Promise<SongMetadata[] | undefined> {
  const rootListing = await fetchListing(fetchUrl, '')
  if (!rootListing) {
    return undefined
  }
  const files = await collectFiles(fetchUrl, '', rootListing, MAX_FOLDER_DEPTH, knownSongs)
  const knownById = new Map(knownSongs.map((song) => [song.id, song]))
  const songs = await Promise.all(
    files.map((file) => {
      const known = knownById.get(file.id)
      return known?.lastModified === file.lastModified
        ? known
        : readSong(fetchUrl, songDuration, file)
    }),
  )
  return songs.filter((song) => song !== undefined)
}

async function fetchListing(fetchUrl: Fetch, folder: string): Promise<ListingEntry[] | undefined> {
  const response = await fetchUrl(midiLibraryUrl(folder), {
    headers: { Accept: 'application/json' },
  })
  const isListing = response.headers.get('content-type')?.startsWith('application/json')
  if (response.status === 404 || (response.ok && !isListing)) {
    return undefined
  }
  if (!response.ok) {
    throw new Error(`Listing the MIDI library failed with HTTP ${response.status}`)
  }
  return (await response.json()) ?? []
}

interface LibraryFile {
  id: string
  lastModified: number
}

async function collectSubfolder(
  fetchUrl: Fetch,
  folder: string,
  depthLeft: number,
  knownSongs: SongMetadata[],
): Promise<LibraryFile[]> {
  try {
    const listing = await fetchListing(fetchUrl, folder)
    return await collectFiles(fetchUrl, folder, listing ?? [], depthLeft, knownSongs)
  } catch (error) {
    console.error(`Library folder ${folder} is unreadable, keeping its known songs:`, error)
    return knownSongs
      .filter((song) => song.id.startsWith(folder))
      .map((song) => ({ id: song.id, lastModified: song.lastModified! }))
  }
}

async function collectFiles(
  fetchUrl: Fetch,
  folder: string,
  entries: ListingEntry[],
  depthLeft: number,
  knownSongs: SongMetadata[],
): Promise<LibraryFile[]> {
  const nested = await Promise.all(
    entries.map(async (entry) => {
      if (!entry.is_dir) {
        return [{ id: folder + entry.name, lastModified: Date.parse(entry.mod_time) }]
      }
      const subfolder = `${folder}${entry.name.replace(/\/$/, '')}/`
      return depthLeft > 0 ? collectSubfolder(fetchUrl, subfolder, depthLeft - 1, knownSongs) : []
    }),
  )
  return nested.flat().filter((file) => /\.midi?$/i.test(file.id))
}

async function readSong(
  fetchUrl: Fetch,
  songDuration: SongDuration,
  { id, lastModified }: LibraryFile,
): Promise<SongMetadata | undefined> {
  try {
    const response = await fetchUrl(midiLibraryUrl(id))
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }
    const duration = songDuration(new Uint8Array(await response.arrayBuffer()))
    const title = librarySongTitle(id)
    return { id, file: id, title, source: 'library', difficulty: 0, duration, lastModified }
  } catch (error) {
    console.error(`Skipping unreadable library song ${id}:`, error)
    return undefined
  }
}
