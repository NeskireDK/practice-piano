# Practice Piano

A free web app for practising piano with a MIDI keyboard, in the browser.

Practice Piano continues [Sightread](https://github.com/sightread/sightread) as open source after Sightread's development moved to a private repository. The aim is an app anyone can host themselves, with no tracking, that teaches reading real sheet music while you play.

<img alt="Music sheet with Für Elise" src="./public/images/mode_music_sheet_readme.png" style="max-width: 100%"/>

## Features

- **Music sheet**: the whole song as sheet music, made from the MIDI file in your browser. Click a note to start there. The loop range is marked on the page.
- **Follow my playing**: while paused, play on your keyboard and the page finds your place. **Precision** sets how many wrong keys it allows (8% by default).
- **Bass chords** (beta, off by default): the chord the left hand plays, written above the staff.
- **Smart sheet**: notes scrolling by on a staff. **Piano roll**: notes falling onto a keyboard.
- **Key and transpose**: the key is found automatically and can be chosen by hand. Key changes in the song are followed in every view, and notes are named the same way in all of them.
- **Practice tools**: wait for the right key, slow down, loop, metronome and count-in.
- **Your own songs**: point the app at a folder of MIDI files.
- **Self-hosting**: signed builds, a firewall-limited web server, no analytics.

A MIDI file holds only notes, timing, key and meter, so the music sheet has no fingering, slurs or dynamics, and loosely played recordings look messier than songs exported from a notation program.

Changes are listed in [CHANGELOG.md](CHANGELOG.md), plans in [TODO.md](TODO.md).

## Relationship to Sightread

This is a **modified version** of Sightread, forked on 2026-12-15 from commit `3836a79`, its last public release. It is an independent project, not affiliated with or endorsed by Sightread Studio, LLC.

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
