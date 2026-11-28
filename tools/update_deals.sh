#!/bin/bash
# Stáhne aktuální akce z Kupi.cz a nahraje je na GitHub (appka si je pak načte).
# Spouští ho macOS (launchd) každou středu a sobotu ráno – viz tools/cz.woknroll.deals.plist.
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
cd "$(dirname "$0")/.."

echo "=== $(date '+%Y-%m-%d %H:%M') ==="
git pull --rebase --quiet
python3 -I tools/kupi_deals.py | tail -1
if git diff --quiet -- data/deals.json; then
  echo "Žádná změna v akcích."
  exit 0
fi
git add data/deals.json
git commit --quiet -m "Aktualizace akcí z Kupi.cz ($(date '+%d. %m. %Y'))"
git push --quiet
echo "Nahráno na GitHub."
