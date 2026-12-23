# Planetary Industry simulator

# Runtime status

The simulator described below is retained as historical design and test material only. It is not wired into the production application. Runtime Planetary Industry renders only planet, pin, link, route, and contents data directly returned by ESI; do not use simulator output as live gameplay information.

`src/domain/piSimulator.ts` is a pure, event-driven projection. It accepts a sanitized colony snapshot, commodity and schematic definitions, and a target timestamp. It returns the projected inventory state, timestamped simulation events, the net quantity of each commodity produced over the next 24 simulated hours, warnings, colony health, and a per-commodity accounting ledger.

The simulator advances extractor cycles, factory completions, and route transfers in timestamp order. A factory consumes a complete recipe before starting a cycle. Routes are direct pin-to-pin paths over a link; multiple routes due on a link share its capacity. Capacity is applied in cubic meters per hour and converted to whole commodity units using the SDE volume. Goods that cannot fit at a route destination or factory output are recorded as lost overflow, not silently discarded. For every commodity, the accounting identity is:

```text
initial + produced = final inventory + consumed by factories + lost to overflow
```

Snapshot age is measured from the original capture timestamp, even as the projected state advances. Storage at or above 80% capacity raises a warning. Health priority is critical (expired extractor, stopped factory, or lost goods), warning (near expiry or saturated storage), stale (snapshot older than seven days), then healthy.

## Extractor-output estimate

The output model reproduces the extractor formula in the [EVE developers' `esi-docs` repository](https://github.com/esi/esi-docs/blob/a7d5ffc555711dd7a8a76f8c5e38c6bceed5abe3/snippets/formulae/pi-extraction.kt). That snippet uses ESI's `qty_per_cycle` as its base value, then applies a decay curve and a three-cosine noise term. The repository snippet is a reference implementation, not a normative statement that the formula is the server's complete implementation.

For cycle index `i` (starting at zero), base quantity `B = qty_per_cycle`, and cycle duration `C` in seconds:

```text
w = C / 900
t = (i + 0.5) * w
decay = B / (1 + 0.012 * t)
phase = B ^ 0.7
noise = max(0, (
  cos(phase + t / 12)
  + cos(phase / 2 + t / 5)
  + cos(t / 2)
) / 3)
estimated output = w * decay * (1 + 0.8 * noise)
```

The result is rounded down to a whole unit. The reference snippet subtracts one when the computed value is exactly an integer; that edge behavior is preserved. `estimateExtractorCycleOutput` implements this rule. Its results are marked `approximate-esi-docs-decay-v1` and must not be presented as observed game data.

The project accepts the published ESI docs implementation as the source of truth for the extractor estimate. This is a project decision to rely on that reference; it is not a claim that the snippet is a normative guarantee of server behavior. The [EVE University extractor-head guide](https://wiki.eveuniversity.org/Planetary_buildings#Extractor_Heads) describes hotspot placement and the trade-off between program duration and cycle frequency, but it does not specify this equation and currently carries a notice that it needs updating after Equinox. It is not used as evidence for the numerical formula.

Real in-game readings are not required for M4 under this accepted-source decision. The estimate remains explicitly approximate, and no empirical within-1% accuracy claim is made.

## Limits

- The simulation is a projection from one snapshot. Manual hauling, program restarts, or other in-game changes after capture cannot be inferred; use the returned snapshot age to communicate this uncertainty.
- Chained routing is represented by multiple direct routes. Transfers are scheduled independently, and integer units that do not fit at a destination are accounted as overflow loss.
- The test fixtures use synthetic commodities and schematics across P0–P4; they are not a substitute for sanitized real-colony readings.
- Static commodity and schematic data is injected into the simulator. The SDE importer output is not bundled because CCP SDE data has separate licensing requirements.
