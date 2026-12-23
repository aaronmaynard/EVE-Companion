# ESI planetary colony data

The current official ESI OpenAPI document is available at
[`https://esi.evetech.net/meta/openapi.json`](https://esi.evetech.net/meta/openapi.json).
Its `GET /characters/{character_id}/planets/{planet_id}` operation is named
“Get colony layout.” The response includes:

- Pins with `pin_id`, `type_id`, `latitude`, and `longitude`, plus available
  contents and facility details.
- Links with `source_pin_id`, `destination_pin_id`, and `link_level`.
- Routes with source/destination pin IDs, `content_type_id`, `quantity`, and
  optional `waypoints`.

The current specification requires the OAuth scope
`esi-planets.manage_planets.v1` for this endpoint. Although this route is a
`GET`, the scope is outside the app's current minimum-scope, read-only SSO
configuration; the app must not request it without a separate scope decision.
The [official ESI endpoint documentation](https://developers.eveonline.com/docs/services/esi/endpoints/)
directs developers to the API Explorer for endpoint details.

The PI screen currently renders simulated demo snapshots, not this ESI response.
Its former “Colony layout map” displayed simulated link capacity and route
transfer timing, which are not fields in the ESI response, and did not use the
ESI pin coordinates. That panel has been removed rather than implying those
values are observed colony layout. A future ESI-backed view should render only
the returned coordinates, links, and routes, and distinguish any separately
calculated estimates from observed fields.
