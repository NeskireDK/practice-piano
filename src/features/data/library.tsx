import builtinSongManifest from '@/manifest.json'
import { SongMetadata, SongSource } from '@/types'
import { getKey, isBrowser } from '@/utils'
import { atom, getDefaultStore, useAtomValue } from 'jotai'
import { parseMidi } from '../parsers'
import { localSongsAtom } from '../persist'
import { isInitializedAtom } from '../persist/persistence'
import Storage from '../persist/storage'
import { fetchMidiLibrary } from './midi-library'

const builtinMetadata: Array<[string, SongMetadata]> = Object.values(builtinSongManifest).map(
  (metadata) => {
    const key = getKey(metadata.id, metadata.source as SongSource)
    return [key, metadata as SongMetadata]
  },
)

const FEATURED_COUNT = 3
const KNOWN_LIBRARY_SONGS_KEY = 'midi-library-songs'
const FEATURED_BUILTIN_IDS = ['ode-to-joy.mid', 'canon-in-d.mid', 'gymnopedie-no1.mid']

type ServerSongs = { loaded: false } | { loaded: true; library?: SongMetadata[] }
const serverSongsAtom = atom<ServerSongs>({ loaded: false })

async function loadServerSongs() {
  const store = getDefaultStore()
  try {
    const library = await fetchMidiLibrary(
      fetch,
      (midi) => parseMidi(midi).duration,
      Storage.get<SongMetadata[]>(KNOWN_LIBRARY_SONGS_KEY) ?? [],
    )
    Storage.set(KNOWN_LIBRARY_SONGS_KEY, library ?? [])
    store.set(serverSongsAtom, { loaded: true, library })
  } catch (error) {
    console.error('Could not load the MIDI library, showing the built-in songs:', error)
    store.set(serverSongsAtom, { loaded: true })
  }
}
if (isBrowser()) {
  loadServerSongs()
}

const serverMetadataAtom = atom((get): Array<[string, SongMetadata]> => {
  const serverSongs = get(serverSongsAtom)
  if (!serverSongs.loaded) {
    return []
  }
  return serverSongs.library?.map((song) => [getKey(song.id, song.source), song]) ?? builtinMetadata
})

const featuredSongsAtom = atom((get): SongMetadata[] | undefined => {
  const serverSongs = get(serverSongsAtom)
  if (!serverSongs.loaded) {
    return undefined
  }
  if (serverSongs.library) {
    return serverSongs.library
      .toSorted((a, b) => b.lastModified! - a.lastModified!)
      .slice(0, FEATURED_COUNT)
  }
  const builtinSongs = new Map(builtinMetadata.map(([_key, song]) => [song.id, song]))
  return FEATURED_BUILTIN_IDS.map((id) => builtinSongs.get(id)!)
})

const isSongListReadyAtom = atom((get) => get(isInitializedAtom) && get(serverSongsAtom).loaded)
const storageMetadataAtom = atom((get) => {
  const songs = Array.from(get(localSongsAtom).values()).flatMap((x) => x)
  return songs.map((x) => [getKey(x.id, x.source), x]) as [string, SongMetadata][]
})

export const songManifestAtom = atom<Map<string, SongMetadata>>((get) => {
  const serverMetadata = get(serverMetadataAtom)
  const storageMetadata = get(storageMetadataAtom)
  return new Map([...serverMetadata, ...storageMetadata])
})

const songManifestAsListAtom = atom<Array<SongMetadata>>((get) => {
  const songManifest = get(songManifestAtom)
  return Array.from(songManifest.values())
})

export function useSongManifest(): SongMetadata[] {
  const songManifestAsList = useAtomValue(songManifestAsListAtom)
  return songManifestAsList
}

/** Songs for the home page preview, or undefined while they load. */
export function useFeaturedSongs(): SongMetadata[] | undefined {
  return useAtomValue(featuredSongsAtom)
}

export function useIsSongListReady(): boolean {
  return useAtomValue(isSongListReadyAtom)
}

export function useSongMetadata(id: string, source: SongSource): SongMetadata | undefined {
  const key = getKey(id, source)
  const songManifest = useAtomValue(songManifestAtom)
  return songManifest.get(key)
}
