# Berg River Farms — project notes

Project notes kept in the repo so later sessions can pick up the context.
(Moved here from `kgolomoleba/INSTANT-HUB`'s `docs/berg-river-project.md` on
2026-12-01, when the app moved into this repository of its own.)

## What it is

A system for farms along the Berg River (Western Cape, South Africa). It checks
farm coverage and the things that matter about each farm, and compares them with
weather effects across different time periods.

## Core ideas (as described so far)

- **Area:** farms in the Berg River catchment.
- **Coverage:** track coverage per farm over time.
- **Weather vs. farms:** relate weather (rainfall, temperature, drought, floods)
  to farm conditions, and compare one period with another (e.g. season vs.
  season, year vs. year, before vs. after an event).
- **Time comparison:** the main view is "how did farm X look at time A vs.
  time B, and what was the weather doing in between?"

## Open questions

- Users: farmers, insurers, co-ops, government or researchers.
- Real farm locations and boundaries (the app currently has sample points
  near towns plus farms users add on the map).
- Which time ranges matter most (default is the May–October winter grain season).
- ~~Whether the Western Cape government's boundary ArcGIS services are~~
  ~~genuinely open to an external app~~ — resolved 2026-12-01: the farm
  boundary lookup (`server3/.../DOA-SG`) does need a token, but a *different*
  service on the same host, the government's own public Spatial Data
  Warehouse (`server2/.../SG_PlanningCadastre`), has the same Surveyor-General
  farm data with no token and correct CORS headers. The app now uses that one
  by default.
- ~~Catchment/river services~~ — resolved 2026-12-01 the same way: found
  `server2/.../SpatialDataWarehouse/Hydrology/MapServer` (layer 21 "Tertiary
  Drainage Region (DWS)" for G10, layer 2 "DWS Rivers" for the river line),
  open, no token, real geometry confirmed. The app now uses it by default.
- **Crop census: no open equivalent found.** Searched every open folder on
  `server2` and `server4` (the same host's other ArcGIS instances) for an
  agriculture/crop dataset the way the boundary and water data had open
  twins — found none. The crop census (`server3/.../DOA-Agric-Census`)
  still needs a token; `CropsPanel` and `guessSeason()` fail quietly and the
  app falls back to asking the user for the farm's season, same as before.
  Not pursued further without contacting the department directly.
- **Cape Farm Mapper** (https://gis.elsenburg.com/apps/cfm/, Western Cape Dept. of
  Agriculture): candidate source for real farm portions (Surveyor-General layer)
  and crop types (Agriculture Census 2013 / 2017 / 2023 layers). Still to confirm:
  its ArcGIS REST service URLs and layer IDs, whether browsers can call them
  directly, and the terms for reusing the data. A related national service is
  https://ndagis.nda.agric.za/arcgis/rest/services/Western_Cape/MapServer
  (Agric. Census 2018, cultivated fields).

## Decisions log

- **2026-11-23 — "Coverage" means crop/vegetation cover**, measured from
  satellite imagery.
- **2026-11-23 — Separate app**, not part of Instant Hub. Lived in `berg-river/`
  inside the Instant Hub repo at first.
- **2026-11-23 — First version built**: NASA MODIS NDVI via ORNL
  for vegetation, Open-Meteo ERA5 for weather, compare period A vs B per farm and
  across all farms. No backend. See `README.md`.
- **2026-11-23 — Farm boundaries from Cape Farm Mapper.** The app takes a pasted
  ArcGIS layer address and looks up the farm boundary at a clicked spot; green
  cover is then measured only inside the boundary. KML / GeoJSON import is the
  backup.
- **2026-11-23 — Real CFM service found** (from CFM's own code,
  `cfm-identify.js`): Surveyor-General parcels at
  `https://gis.westerncape.gov.za/server3/rest/services/DOA-SG/WC_All_Layers/MapServer`,
  layers 7, 8, 9, 10, 11, 3, 4, 6, queried with `identify`. Now the app's default.
  Crop census services on the same server:
  `DOA-Agric-Census/Census_2013_Crops`, `Census_2017_Crops`, `Census_2023_Crops`
  (MapServer). Next step: show each field's crop type.

- **2026-11-24 — Users:** farmers, insurers/banks, government/co-ops, and the
  owner. **Sample points removed**; only real farms the user adds.
- **2026-11-24 — Accounts with Supabase** (email sign-in link). Table
  `berg_farms`, owner-only row-level security (`supabase/migrations/`).
  Without Supabase settings the app keeps farms in the browser. Not yet run
  against a real Supabase project.

- **2026-11-24 — Version 2** (focus: looks, reliability, features, speed):
  period presets, tabs, rename, satellite map, phone-first layout, farm diary
  (Supabase table `berg_farm_diary`, markers on charts), CSV export, print
  report, share links, retries/timeouts, on-device cache, partial results,
  all-farms in parallel with sorting.

- **2026-11-24 — Installable + online-ready, Sentinel-2, Explain.** Phone
  "Add to Home Screen" and offline app shell; Vercel/Netlify config.
  Sentinel-2 (10 m) via Copernicus Statistical API in Supabase function
  `sentinel-ndvi`, used for both periods when available, else NASA MODIS.
  "Explain this season" via Supabase function `farm-explain` (Claude Opus 5.5,
  low effort, refusal fallback on, signed-in users only). Keep it simple for
  users: extras appear automatically when configured, no new settings.

- **2026-11-24 — For any farm in the Berg River area; English + Afrikaans.**
  Farms of any kind (grain, vineyards/orchards, grazing); each farm's default
  season from the crop census. Official G10 catchment + DWS river line from
  the Western Cape DoA Water MapServer; farms outside the catchment need a
  confirmation. Simpler screen for non-technical users: verdict first, four
  figures, find-my-farm, welcome steps, in-app dialogs, big touch targets.
  Afrikaans text to be checked by a native speaker.

- **2026-12-01 — Map readability without the government layers.** Added a
  place-name reference overlay over the satellite view, and permanent labels
  for the valley's towns (the app's own "go to a town" list), so the map reads
  as "the Berg River valley" at a glance even while the boundary/catchment
  services stay unresolved. Towns that sit close together only label once
  zoomed in, to avoid clutter.
- **2026-12-01 — Accessibility pass.** Muted text colour was under WCAG AA
  contrast in light mode (fixed); the "All your farms" comparison table could
  only be selected with a mouse, no keyboard path (fixed — real `<button>`
  per row, confirmed focusable).
- **2026-12-01 — Sign-in explains itself.** Replaced the cramped inline email
  field in the header with a proper dialog that states the three real benefits
  of signing in up front (keep farms across devices, share a season with a
  bank/insurer/co-op, diary + AI summary) and says plainly that it's optional.
- **2026-12-01 — Moved into its own repository**
  ([kgolomoleba/Berg_river_farms](https://github.com/kgolomoleba/Berg_river_farms)),
  via `git subtree split` so the real commit history came with it, rather than
  staying a subfolder of the Instant Hub repo.
- **2026-12-01 — Working farm-boundary lookup, no token.** The default
  boundary service (`server3/.../DOA-SG`, Cape Farm Mapper's own) needs a
  token its site fetches for itself. Found that the Western Cape
  Government's public Spatial Data Warehouse exposes the same
  Surveyor-General data with no token at
  `server2/.../SpatialDataWarehouse/SG_PlanningCadastre/MapServer`
  (layers "Farm Portions" / id 2 and "Farms" / id 3); confirmed real polygon
  geometry and `Access-Control-Allow-Origin` reflecting the request's Origin
  (so it works from any browser). `SG_SERVICE`/`SG_LAYERS` in
  `src/boundaries.ts` now point at it by default.

## Verified against real services

- **Open-Meteo**: real response checked, format matches; sends CORS `*`.
- **gis.elsenburg.com**: sends CORS `*`.
- **modis.ornl.gov** (NDVI): reachable and returns real data, confirmed with a
  live farm boundary mask against NASA's own grid metadata (289 MODIS pixels,
  77 correctly identified as inside a test farm outline).
- **gis.westerncape.gov.za/server2/.../SG_PlanningCadastre** (farm
  boundaries): reachable, no token, real farm-portion polygons confirmed
  (e.g. near Paarl and Tulbagh), correct CORS. This is what the app uses now.
- **gis.westerncape.gov.za/server2/.../Hydrology** (catchment, river line):
  reachable, no token, correct CORS. Layer 21 "Tertiary Drainage Region
  (DWS)" returns the real G10 catchment (13,533-point ring, `where=Tertiary
  = 'G10'` works). Layer 2 "DWS Rivers" returns the real Berg River course
  (408 segments, `where=Riv_Name='Berg'`, exact title-case match). Its web
  application firewall (Microsoft-Azure-Application-Gateway) returns a bare
  403 with no JSON body for `where` clauses using `UPPER()` or `LIKE` —
  confirmed a plain `=` against the field's real stored casing avoids it.
  This is what the app uses now.
- **gis.westerncape.gov.za/server3/.../DOA-SG** and **DOA-Natural_Resources**
  (the services Cape Farm Mapper itself uses for boundaries and water):
  every endpoint returns either an HTTP 200 "Token Required" JSON error or
  an HTTP 403 — needs a token CFM's own site fetches for itself. No longer
  used by this app.
- **gis.westerncape.gov.za/server3/.../DOA-Agric-Census** (crop census):
  same "Token Required" problem. Checked every open folder on `server2` and
  `server4` (the same host's other public ArcGIS instances) for an
  agriculture dataset the way the boundary and water data had open twins —
  found none. Unresolved; the app's crop-based season guess fails quietly
  and falls back to asking the user.
