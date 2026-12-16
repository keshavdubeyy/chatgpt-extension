#!/bin/sh
# Builds the release zip: dist/mell-<version>.zip. The download site adds each
# user's config.json (their token) to it, inside a "Mell" folder.
# Contains only what the extension needs to run.
set -e
cd "$(dirname "$0")"

VERSION=$(python3 -c "import json; print(json.load(open('manifest.json'))['version'])")
OUT="dist/mell-$VERSION.zip"

# ./build.sh --dev: a zip for local testing (dist/mell-<version>-dev.zip),
# without the release checks below. Never hand it to users.
if [ "$1" = "--dev" ]; then
  OUT="dist/mell-$VERSION-dev.zip"
else
  # Safety checks before packaging.
  grep -q 'const DRY_RUN = false;' content.js || { echo "DRY_RUN must be false in content.js"; exit 1; }
  grep -q 'const DEBUG = false;' content.js   || { echo "DEBUG must be false in content.js"; exit 1; }
  grep -q 'const DEBUG = false;' background.js || { echo "DEBUG must be false in background.js"; exit 1; }
  grep -q '^const API_BASE = "https://[^"]*[^/]";' background.js || { echo "Set API_BASE in background.js to the dashboard's https address (no trailing slash)"; exit 1; }
fi
# The fixed "key" keeps Mell's extension ID the same wherever users unzip it.
# Without it, a new folder means a new extension and lost local data.
EXPECTED_ID="dnjbeinbfafcbcddegibejgjdjhlppjo"
ACTUAL_ID=$(python3 -c "
import json, base64, hashlib
key = json.load(open('manifest.json')).get('key', '')
h = hashlib.sha256(base64.b64decode(key)).hexdigest()[:32] if key else ''
print(''.join(chr(97 + int(c, 16)) for c in h))
")
[ "$ACTUAL_ID" = "$EXPECTED_ID" ] || { echo "manifest.json key is missing or changed (ID '$ACTUAL_ID', expected $EXPECTED_ID)"; exit 1; }
for f in manifest.json background.js content.js styles.css icons/icon-16.png icons/icon-32.png icons/icon-48.png icons/icon-128.png; do
  [ -f "$f" ] || { echo "Missing $f"; exit 1; }
done

mkdir -p dist
rm -f "$OUT"
zip -q -X "$OUT" manifest.json background.js content.js styles.css icons/icon-16.png icons/icon-32.png icons/icon-48.png icons/icon-128.png
echo "Built $OUT"
unzip -l "$OUT"
# Attach dist/mell.zip to the GitHub release too: the download site fetches
# it by that fixed name (releases/latest/download/mell.zip).
if [ "$1" != "--dev" ]; then
  cp "$OUT" dist/mell.zip
  echo "Copied to dist/mell.zip: attach both files to the GitHub release."
fi
