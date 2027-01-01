# ESI industry job names and progress

The app reads character and corporation jobs from the official ESI
`GET /characters/{character_id}/industry/jobs` and
`GET /corporations/{corporation_id}/industry/jobs` endpoints. Job responses
provide `activity_id`, `blueprint_type_id`, `facility_id`, `installer_id`, and
reported start/end dates. Character jobs may include `station_id`; corporation
jobs may include `location_id`.

Names come from authoritative ESI lookups, not local guesses:

- `POST /universe/names` accepts up to 1,000 unique IDs and returns each
  resolved entity's category, ID, and name. The app batches type, installer,
  and location IDs through this endpoint.
- If a blueprint type is not returned by the bulk name lookup, the app uses
  `GET /universe/types/{type_id}/` for its authoritative ESI type name. If an
  installer character is not returned, it uses `GET /characters/{character_id}`
  for the character name. A 404 leaves the name explicitly unavailable; other
  failures are reported as panel warnings.
- `GET /universe/stations/{station_id}` provides a station name when the
  station is not resolved in the bulk lookup.
- `GET /universe/structures/{structure_id}` provides a structure name and
  requires `esi-universe.read_structures.v1`, already included in the approved
  scope set.

The current official SDE release used to verify activity labels is
`20261217T111834Z`: activity 9 is **Reactions** (activity 8 is Invention).
That release identifies type 46210 as **Phenolic Composites Reaction Formula**
and type 4313 as **Oxygen Fuel Block Blueprint**. In the UI, blueprint,
installer, and facility labels are displayed only when ESI resolves their
names. Otherwise, the UI states that the name is unavailable rather than
presenting the numeric ID as a name.

The job progress bar is a time-derived estimate for active jobs only. It uses
the ESI-reported `start_date` and `end_date` with the injected application
clock, clamps the result to 0–100%, and is labeled as an estimate rather than
ESI telemetry. Missing or invalid intervals do not produce a bar.

Sources:

- [ESI OpenAPI](https://esi.evetech.net/meta/openapi.json)
- [Industry activity 9 in the official SDE](https://sde.evetech.net/tranquility/20261217T111834Z/industryActivities/9.json)
- [SDE type 46210](https://sde.evetech.net/tranquility/20261217T111834Z/types/46210.json)
- [SDE type 4313](https://sde.evetech.net/tranquility/20261217T111834Z/types/4313.json)
