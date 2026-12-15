#!/usr/bin/env bash
# Pack build/client into practice-piano.tar.gz, without soundfonts; ops/deploy.sh fetches those separately.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${COMMIT:?set COMMIT to the git commit that was built}"
echo "$COMMIT" > build/client/version.txt
{
  printf '\n## Leland music font\n\n'
  cat src/styles/fonts/Leland/OFL.txt
} >> build/client/third-party-licenses.txt
cp LICENSE build/client/LICENSE.txt
cp scripts/soundfonts.json build/client/soundfonts.json
tar -czf practice-piano.tar.gz --exclude=./soundfonts -C build/client .
