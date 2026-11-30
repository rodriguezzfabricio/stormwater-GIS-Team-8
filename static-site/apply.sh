#!/usr/bin/env bash
set -euo pipefail
if [[ ! -f index.html ]]; then
  echo 'Error: run this script inside the website static-site folder (index.html not found).' >&2
  exit 1
fi
python3 - <<'PY'
from pathlib import Path
import re
p = Path('index.html')
s = p.read_text(encoding='utf-8')
pattern = r'(<h[1-6]\b[^>]*\bid=["\']facility-details-title["\'][^>]*>\s*)Facility details(\s*</h[1-6]>)'
updated, count = re.subn(pattern, r'\1BMP details\2', s, flags=re.IGNORECASE)
if count == 0:
    if re.search(r'id=["\']facility-details-title["\'][^>]*>\s*BMP details', s, flags=re.I):
        print('Already updated: BMP details')
    else:
        raise SystemExit('Could not find the expected Facility details heading; no changes made.')
else:
    p.write_text(updated, encoding='utf-8')
    print(f'Updated {count} heading(s): Facility details → BMP details')
PY
