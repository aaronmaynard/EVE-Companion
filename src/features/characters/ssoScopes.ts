export const requestedScopes = [
  "esi-location.read_location.v1",
  "esi-location.read_ship_type.v1",
  "esi-skills.read_skills.v1",
  "esi-skills.read_skillqueue.v1",
  "esi-wallet.read_character_wallet.v1",
  "esi-clones.read_clones.v1",
  "esi-universe.read_structures.v1",
  "esi-planets.manage_planets.v1",
  "esi-corporations.read_structures.v1",
  "esi-industry.read_character_jobs.v1",
  "esi-location.read_online.v1",
  "esi-contracts.read_character_contracts.v1",
  "esi-clones.read_implants.v1",
  "esi-wallet.read_corporation_wallets.v1",
  "esi-contracts.read_corporation_contracts.v1",
  "esi-industry.read_corporation_jobs.v1",
  "esi-industry.read_character_mining.v1",
  "esi-industry.read_corporation_mining.v1",
  "esi-planets.read_customs_offices.v1",
  "esi-corporations.read_divisions.v1",
] as const;

export type EveEsiScope = (typeof requestedScopes)[number];
