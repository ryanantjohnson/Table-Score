# Happy Hour publisher intake

This is a standalone, bounded intake tool—not an app user search. It reads a
publisher's own city directory and location pages, checks robots rules,
requires an explicit matching offer and location-specific structured coordinates,
and writes candidate JSON. It does not use Google Places, paid AI, or inferred
specials. It is deliberately read-only. The existing catalog and app access
rules remain unchanged.

Run the tests:
```
cd tools/happy-hour-intake
python -m unittest -v
```

Example:
```
python chilis_catalog.py --city texas/georgetown=America/Chicago --city texas/fort-worth=America/Chicago --limit 30 --out candidates.json
```

Check each accepted record against existing source_url and address before
inserting. Preserve existing IDs and richer verified offer details. Never
duplicate a venue or extend an expiry for a failed check. Only import records
whose coordinates, source and published offer are valid; record checks and
expiry. This adapter is specific to one publisher; other publishers need
independently tested adapters. This is not a complete nationwide data source.
