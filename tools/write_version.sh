#!/bin/bash
# Zapíše js/version.js: číslo verze = počet commitů + 1, datum a čas.
# Spouštět před každým commitem:  bash tools/write_version.sh && git add -A && git commit …
cd "$(dirname "$0")/.."
n=$(( $(git rev-list --count HEAD 2>/dev/null || echo 0) + 1 ))
d=$(date '+%Y-%m-%d %H:%M')
printf "// Generuje tools/write_version.sh před každým commitem – needitovat ručně.\nexport const VERSION = { n: %s, date: '%s' };\n" "$n" "$d" > js/version.js
echo "Verze $n ($d)"
