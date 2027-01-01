# ESI planetary colony data

The planetary-industry UI uses read-only GET endpoints documented in the
[official ESI OpenAPI document](https://esi.evetech.net/meta/openapi.json).
The `GET /characters/{character_id}/planets` response identifies a character's
colonies. `GET /characters/{character_id}/planets/{planet_id}` (“Get colony
layout”) returns the layout fields the app renders:

- Pins: `pin_id`, `type_id`, coordinates, contents, expiry/cycle timestamps,
  optional `extractor_details`, and optional `factory_details`.
- `extractor_details`: `product_type_id`, `qty_per_cycle`, `cycle_time`,
  `head_radius`, and `heads` containing ESI-returned head IDs and coordinates.
- `factory_details`: `schematic_id`.
- Links: source/destination pin IDs and link level.
- Routes: source/destination pin IDs, `content_type_id`, quantity, and
  optional waypoints.

The endpoint requires `esi-planets.manage_planets.v1`, which is part of the
app's approved SSO scope set. This app uses that scope only for documented GET
requests; it does not call ESI write endpoints or change game state. Fields are
shown only when returned by ESI. The UI does not calculate extractor output,
predict future output, or reconstruct a colony map.

## Read-only structure indicators

The PI screen uses official static and type metadata to make the returned
snapshot easier to read:

- `GET /universe/types/{type_id}/` provides each stored item's `volume` and a
  launchpad or storage facility's `capacity`. The displayed fill bar sums only
  ESI-reported `contents`; it is an observed volume/capacity comparison, not a
  future inventory estimate.
- Extractor progress is derived from the layout's `install_time` and
  `expiry_time`, compared with the injected application clock. It represents
  the whole program duration, not an extractor cycle, and is labeled as a
  time-based estimate.
- Factory inputs and configured outputs are resolved from
  `planetSchematics/{schematic_id}.json` in the official SDE. A configured
  output does not establish that a facility is currently running.
- A "likely waiting for resources" indicator compares a configured
  schematic's inputs with the facility's ESI-reported contents only when the
  planet `last_update` is within seven days. This is a UI heuristic over a
  snapshot, not an ESI facility status; other stall reasons cannot be
  diagnosed from this response.

ESI's colony-layout schema has `contents`, `install_time`, `expiry_time`,
`last_cycle_start`, `extractor_details`, and `factory_details`, but no PI
facility running-state or fault-reason field. When required ESI or SDE data is
missing, the corresponding bar or status is shown as unavailable rather than
estimated from unrelated fields. The EVE Image Server's type icons are used
for stored, input, and output materials.

For readable labels, `POST /universe/names` resolves the numeric type and solar
system IDs returned by ESI. This request only looks up names; its JSON body is
the list of IDs and it does not mutate game state. `GET /universe/planets/{planet_id}`
provides the planet name and type ID.

Planetary Industry portraits use the EVE Image Server's documented type icon
variation at
`https://images.evetech.net/types/{type_id}/icon?size=64` (or `size=128` for
the detail hero). Character portraits use its documented
`characters/{character_id}/portrait` variation. The Image Server documentation
lists `types` and `characters` as supported categories, not `planets`; planet
icons therefore use the ESI-returned planet type ID rather than an invented
planet-image route. The page Content Security Policy explicitly allows
`https://images.evetech.net` for images; without that source, browsers block
the portraits even when the image URLs are valid.

Colony pins are displayed in a stable presentation order based only on each
pin's ESI-resolved type name: command center, launchpad, storage facility,
extractor, then industry facilities (basic before advanced, followed by other
industry-facility names). This ordering does not infer the colony's layout,
operation, or production state.

Sources:

- [ESI OpenAPI](https://esi.evetech.net/meta/openapi.json)
- [Official SDE documentation](https://developers.eveonline.com/docs/services/static-data/)
- [Official SDE release API](https://sde.evetech.net/tranquility/latest/)
- [ESI endpoint documentation](https://developers.eveonline.com/docs/services/esi/endpoints/)
- [EVE Image Server documentation](https://developers.eveonline.com/docs/services/image-server/)
