#!/usr/bin/env bash
# Pack build/client into practice-piano.tar.gz, without soundfonts; ops/deploy.sh fetches those separately.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${COMMIT:?set COMMIT to the git commit that was built}"
echo "$COMMIT" > build/client/version.txt
{
  printf '\n## Leland music font\n\n'
  cat src/styles/fonts/Leland/OFL.txt
  printf '\n## tailwindcss (generated styles)\n\n'
  cat node_modules/tailwindcss/LICENSE
  printf '\n## Bundled inside opensheetmusicdisplay: VexFlow\n\n'
  cat ops/licenses/vexflow.txt
  printf '\n## Bundled inside opensheetmusicdisplay: JSZip\n\n'
  cat node_modules/jszip/LICENSE.markdown
  printf '\n## Bundled inside opensheetmusicdisplay: pako\n\n'
  cat node_modules/pako/LICENSE
  printf '\n## Bundled inside opensheetmusicdisplay: loglevel\n\n'
  cat ops/licenses/loglevel.txt
  printf '\n## Bundled inside opensheetmusicdisplay: typescript-collections\n\n'
  cat node_modules/typescript-collections/LICENSE
  printf '\n## Bundled inside opensheetmusicdisplay: Bravura music font\n\n'
  cat src/styles/fonts/Bravura/OFL.txt
  printf '\n## Bundled inside wasm-media-encoders: LAME\n\n'
  cat ops/licenses/lame.txt
} >> build/client/third-party-licenses.txt
cp LICENSE build/client/LICENSE.txt
cp scripts/soundfonts.json build/client/soundfonts.json
tar -czf practice-piano.tar.gz --exclude=./soundfonts -C build/client .
