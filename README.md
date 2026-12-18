# Practice Piano

A free web app for practising piano with a MIDI keyboard. Load any MIDI file, read it as sheet music or watch it as falling notes, slow it down, loop it, and let it wait for you to hit the right key.

<img alt="Music sheet with Für Elise" src="./public/images/mode_music_sheet_readme.png" style="max-width: 100%"/>

Three views, one tab each:

- **Music sheet**: the whole song as sheet music, made from the MIDI file in your browser. Click anywhere to move there. The page can follow you: while playback is paused, play on your keyboard and it finds your place from the last 20 keys, and goes back when you repeat a passage. It allows 8% wrong keys; change that with Precision under Settings, Display. **Bass chords** (beta, off by default) writes the chord the left hand plays above the staff: the simplest chord that explains at least 80% of its notes.
- **Smart sheet**: notes scrolling by on a staff.
- **Piano roll**: notes falling onto a keyboard.

A MIDI file holds only notes, timing, key and meter, so the music sheet has no fingering, slurs or dynamics, and looser recordings look messier than songs exported from a notation program.

## Relationship to Sightread

This is a **modified version** of [Sightread](https://github.com/sightread/sightread), forked on 2026-12-15 from commit `3836a79`, the last public release before its development moved to a private repository. It is an independent project, not affiliated with or endorsed by Sightread Studio, LLC.

Changes so far: new name and icon, Google Analytics and affiliate links removed, soundfonts served from this repository's releases, third-party license notices added, build and hosting scripts, your own song folder, the Music sheet view that follows your playing, Sightread's scrolling staff view renamed to Smart sheet, and one way of naming notes in every view that follows the key changes written in the song. What is planned is in [TODO.md](TODO.md). The git history has the details.

## Run it locally

Needs [Bun](https://bun.sh), version in `.bun-version`.

```
bun install
bun run dev
```

The first run downloads about 275 MB of instrument sounds into `public/soundfonts`.

## Host it

Every change to `main` is built by GitHub Actions into a signed [release](https://github.com/NeskireDK/practice-piano/releases) of plain static files. The server pulls it; GitHub needs no access to your network.

Needs Linux with systemd, `sudo`, `git`, `caddy`, `jq`, `curl`, `iptables` (with `ip6tables`), and `gh` (logged in, used to verify the build's signature).

```
git clone https://github.com/NeskireDK/practice-piano && cd practice-piano
cp ops/.env.example ops/.env                      # then edit it
sudo install -d -o "$USER" /srv/practice-piano    # the APP_ROOT you chose
ops/deploy.sh                                     # fetch the newest build and the instrument sounds
ops/install.sh                                    # web server and port firewall
sudo loginctl enable-linger "$USER"               # keep it running when you log out
```

If your system's own Caddy service starts on install and you don't use it, turn it off with `sudo systemctl disable --now caddy`.

| Setting | Meaning |
|---|---|
| `PORT` | Port the web server listens on (plain HTTP) |
| `APP_ROOT` | Absolute path of a folder for builds and instrument sounds, writable by your user |
| `TRAEFIK_ADDR` | IP of your reverse proxy, the only other machine allowed to connect |
| `MIDI_LIBRARY_DIR` | Optional. Absolute path of a folder with your own MIDI files |

### Use your own songs

Set `MIDI_LIBRARY_DIR` and run `ops/install.sh` again. The song list and the home page then show the `.mid` and `.midi` files in that folder and its subfolders **instead of** the built-in songs. Leave the line out to get the built-in songs back.

- `Yiruma/Kiss the Rain.mid` is listed as "Kiss the Rain - Yiruma". A file added later shows up when the page is reloaded.
- The folder is shared read-only. Other file types can't be opened, though their names are visible. Names starting with `_` or `.` are hidden.
- The path itself must not go through a folder starting with `_` or `.`. Links inside the folder are followed, even when they lead outside it.
- Everyone who can open the app can download these files, so only share songs you are allowed to share.

Update the app with `ops/deploy.sh`, go back with `ops/deploy.sh --rollback`. Run `ops/install.sh` again after changing `ops/.env`, or after `git pull` brings changes under `ops/`. `/version.txt` shows the commit being served.

Browsers only allow MIDI keyboards on HTTPS pages (or `localhost`), so put it behind a reverse proxy with a certificate. The app has no login of its own, and songs you import stay in your browser.

## Licenses

- The app: [GPL-3.0](LICENSE), © 2025 Sightread Studio, LLC and contributors, with changes © 2026 André Eriksen and contributors.
- Sheet music drawing: [OpenSheetMusicDisplay](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay) (BSD-3-Clause), which includes VexFlow (MIT). MP3 export: [LAME](https://lame.sourceforge.io) (LGPL). All third-party notices ship with the app in `/third-party-licenses.txt`.
- Instrument sounds: FluidR3_GM by Frank Wen (CC BY 3.0 US) and SalC5Light2 by 陈俊豪, based on Salamander Grand Piano by Alexander Holm (CC BY 3.0).
- Built-in songs: source and license for each in [`src/manifest.json`](src/manifest.json), also shown on the About page. The short practice patterns in `public/music/irish` come from Sightread, which does not state their origin.
- Music fonts: SIL Open Font License, see `src/styles/fonts`.
