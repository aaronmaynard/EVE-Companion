import { formatIsk } from "../../domain/wallet";
import type {
  CharacterDetailPanel,
  CharacterDetailEntry,
  CharacterDetailPanelContent,
  CharacterDetailRecord,
  CharacterDetailSection,
  CharacterDetailsProfile,
  CharacterDetailsRepo,
  Clock,
} from "../ports/repositories";
import { createLocalPageCache } from "../cache/localPageCache";
import { fetchEsiJson, fetchEsiPages, fetchEsiPostJson } from "./esiClient";
import { getLatestSdeRelease, getPiSchematic } from "../sde/planetarySchematics";
import type {
  PiMaterialReading,
  PiPinReading,
  PiSchematicReading,
} from "../../domain/piReadings";

type EsiRecord = Record<string, unknown>;

function isRecord(value: unknown): value is EsiRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function capturePanel(
  label: string,
  signal: AbortSignal,
  load: () => Promise<CharacterDetailPanelContent>,
): Promise<CharacterDetailPanelContent> {
  try {
    return await load();
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    return { records: [], warnings: [`${label}: ${responseError(error)}`] };
  }
}

function requireRecord(value: unknown, source: string): EsiRecord {
  if (!isRecord(value)) {
    throw new Error(`ESI returned an invalid ${source} response.`);
  }
  return value;
}

function requireRecords(value: unknown, source: string): EsiRecord[] {
  if (!Array.isArray(value) || !value.every(isRecord)) {
    throw new Error(`ESI returned an invalid ${source} response.`);
  }
  return value;
}

function display(value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not reported";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return `${value.length} entries`;
  return "Present";
}

function entries(fields: readonly (readonly [string, unknown])[]): CharacterDetailEntry[] {
  return fields.map(([label, value]) => ({ label, value: display(value) }));
}

function record(
  title: string,
  fields: readonly (readonly [string, unknown])[],
  metadata: Pick<
    CharacterDetailRecord,
    | "kind"
    | "groupId"
    | "recordId"
    | "activityId"
    | "typeId"
    | "ownerType"
    | "divisionId"
    | "installerId"
    | "amountHundredths"
    | "piPin"
  > = {},
): CharacterDetailRecord {
  return { ...metadata, title, entries: entries(fields) };
}

function responseError(error: unknown): string {
  return error instanceof Error ? error.message : "The ESI request failed.";
}

function isAbortError(error: unknown, signal: AbortSignal): boolean {
  return signal.aborted || (error instanceof DOMException && error.name === "AbortError");
}

async function capture(
  label: string,
  signal: AbortSignal,
  load: () => Promise<CharacterDetailRecord[]>,
): Promise<CharacterDetailPanelContent> {
  try {
    return { records: await load(), warnings: [] };
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    return { records: [], warnings: [`${label}: ${responseError(error)}`] };
  }
}

async function captureValue<T>(
  label: string,
  signal: AbortSignal,
  warnings: string[],
  load: () => Promise<T>,
): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    warnings.push(`${label}: ${responseError(error)}`);
    return null;
  }
}

function mergePanels(
  panels: readonly CharacterDetailPanelContent[],
): CharacterDetailPanelContent {
  return {
    records: panels.flatMap(({ records }) => records),
    warnings: panels.flatMap(({ warnings }) => warnings),
  };
}

function requireNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`ESI returned an invalid ${label}.`);
  }
  return value;
}

function numericId(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) ? value : null;
}

function optionalNonnegativeNumber(value: unknown, label: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(`ESI returned an invalid ${label}.`);
  }
  return value;
}

function presentFields(
  fields: readonly (readonly [string, unknown])[],
): readonly (readonly [string, unknown])[] {
  return fields.filter(([, value]) => value !== null && value !== undefined && value !== "");
}

function toHundredths(value: unknown, label: string): bigint {
  const amount = requireNumber(value, label);
  const hundredths = Math.round(amount * 100);
  if (!Number.isSafeInteger(hundredths)) {
    throw new Error(`ESI ${label} is outside the supported ISK precision range.`);
  }
  return BigInt(hundredths);
}

function isk(value: unknown, label: string): string {
  return value === undefined || value === null
    ? "Not reported"
    : formatIsk(toHundredths(value, label));
}

function pathId(value: string): string {
  return encodeURIComponent(value);
}

async function loadStatus(
  characterId: string,
  token: string,
  signal: AbortSignal,
): Promise<CharacterDetailPanelContent> {
  const characterPath = `/characters/${pathId(characterId)}`;
  const [location, ship, online] = await Promise.all([
    fetchEsiJson(`${characterPath}/location`, token, signal),
    fetchEsiJson(`${characterPath}/ship`, token, signal),
    fetchEsiJson(`${characterPath}/online`, token, signal),
  ]);
  const locationRecord = requireRecord(location, "character location");
  const shipRecord = requireRecord(ship, "character ship");
  const onlineRecord = requireRecord(online, "character online status");
  const statusPanel: CharacterDetailPanelContent = {
    records: [
      record("Location", [
        ["Solar system ID", locationRecord.solar_system_id],
        ["Station ID", locationRecord.station_id],
        ["Structure ID", locationRecord.structure_id],
      ]),
      record("Current ship", [
        ["Ship", shipRecord.ship_name],
        ["Ship type ID", shipRecord.ship_type_id],
      ]),
      record("Online status", [
        ["Online", onlineRecord.online],
        ["Last login", onlineRecord.last_login],
        ["Last logout", onlineRecord.last_logout],
      ]),
    ],
    warnings: [],
  };
  if (locationRecord.structure_id === undefined || locationRecord.structure_id === null) {
    return statusPanel;
  }
  const structure = await capture("Current structure", signal, async () => {
    const structureValue = await fetchEsiJson(
      `/universe/structures/${pathId(display(locationRecord.structure_id))}`,
      token,
      signal,
    );
    const structureRecord = requireRecord(structureValue, "current structure");
    return [record("Current structure details", [
      ["Name", structureRecord.name],
      ["Type ID", structureRecord.type_id],
      ["Solar system ID", structureRecord.solar_system_id],
    ])];
  });
  return mergePanels([statusPanel, structure]);
}

async function loadSkills(
  characterId: string,
  token: string,
  signal: AbortSignal,
): Promise<CharacterDetailPanelContent> {
  const path = `/characters/${pathId(characterId)}`;
  const [skillsValue, queueValue, attributesValue, clonesValue, implantsValue] = await Promise.all([
    fetchEsiJson(`${path}/skills`, token, signal),
    fetchEsiJson(`${path}/skillqueue`, token, signal),
    fetchEsiJson(`${path}/attributes`, token, signal),
    fetchEsiJson(`${path}/clones`, token, signal),
    fetchEsiJson(`${path}/implants`, token, signal),
  ]);
  const skills = requireRecord(skillsValue, "character skills");
  const queue = requireRecords(queueValue, "skill queue");
  const attributes = requireRecord(attributesValue, "character attributes");
  const clones = requireRecord(clonesValue, "character clones");
  if (!Array.isArray(implantsValue) || !implantsValue.every((item) => typeof item === "number")) {
    throw new Error("ESI returned an invalid active implants response.");
  }
  const activeQueue = queue.filter((item) => item.finish_date !== undefined);
  return {
    records: [
      record("Skills", [
        ["Trained skills", requireRecords(skills.skills, "trained skills").length],
        ["Total skill points", skills.total_sp],
        ["Unallocated skill points", skills.unallocated_sp],
      ]),
      record("Attributes", [
        ["Intelligence", attributes.intelligence],
        ["Memory", attributes.memory],
        ["Perception", attributes.perception],
        ["Willpower", attributes.willpower],
        ["Charisma", attributes.charisma],
      ]),
      record("Skill queue", [
        ["Queued skills", queue.length],
        ["Timed entries", activeQueue.length],
        ["Next skill finish", activeQueue[0]?.finish_date],
      ]),
      record("Clones and implants", [
        ["Home location", isRecord(clones.home_location) ? clones.home_location.location_id : undefined],
        ["Jump clones", Array.isArray(clones.jump_clones) ? clones.jump_clones.length : undefined],
        ["Active implants", implantsValue.join(", ") || "None"],
      ]),
    ],
    warnings: [],
  };
}

async function loadWallets(
  characterId: string,
  corporationId: string | null,
  token: string,
  signal: AbortSignal,
): Promise<CharacterDetailPanelContent> {
  const personalBalance = await capture("Character wallet", signal, async () => {
    const balance = await fetchEsiJson(
      `/characters/${pathId(characterId)}/wallet`,
      token,
      signal,
    );
    const balanceHundredths = toHundredths(balance, "character wallet balance");
    return [record(
      "Character wallet",
      [["Balance", formatIsk(balanceHundredths)]],
      {
        kind: "wallet",
        groupId: characterId,
        recordId: `${characterId}:wallet`,
        ownerType: "character",
        amountHundredths: balanceHundredths,
      },
    )];
  });
  const personalJournal = await capture("Character wallet journal", signal, async () => {
    const pages = await fetchEsiPages(
      `/characters/${pathId(characterId)}/wallet/journal`,
      token,
      signal,
    );
    const journal = pages.flatMap((page) => requireRecords(page, "character wallet journal"));
    return journal.map((entry) => {
      const amountHundredths = toHundredths(entry.amount, "wallet journal amount");
      return record(
        `Journal entry ${display(entry.id)}`,
        [
          ["Date", entry.date],
          ["Type", entry.ref_type],
          ["Description", entry.description],
          ["Amount", formatIsk(amountHundredths)],
          ["First party ID", entry.first_party_id],
          ["Second party ID", entry.second_party_id],
          ["Context ID", entry.context_id],
        ],
        {
          kind: "journal",
          groupId: characterId,
          recordId: String(entry.id),
          ownerType: "character",
          amountHundredths,
        },
      );
    });
  });
  if (corporationId === null) return mergePanels([personalBalance, personalJournal]);

  const accessibleDivisions: number[] = [];
  const corporation = await capture("Corporation wallets", signal, async () => {
    const walletValue = await fetchEsiJson(
      `/corporations/${pathId(corporationId)}/wallets`,
      token,
      signal,
    );
    const wallets = requireRecords(walletValue, "corporation wallets");
    return wallets.map((wallet) => {
      const division = requireNumber(wallet.division, "wallet division");
      accessibleDivisions.push(division);
      return record(
        `Corporation wallet ${division}`,
        [
          ["Division", division],
          ["Balance", isk(wallet.balance, "corporation wallet balance")],
        ],
        {
          kind: "wallet",
          groupId: corporationId,
          recordId: `${corporationId}:division:${division}`,
          divisionId: division,
          ownerType: "corporation",
          amountHundredths: toHundredths(wallet.balance, "corporation wallet balance"),
        },
      );
    });
  });
  const divisions = await capture("Corporation wallet divisions", signal, async () => {
    const divisionValue = await fetchEsiJson(
      `/corporations/${pathId(corporationId)}/divisions`,
      token,
      signal,
    );
    const divisions = requireRecord(divisionValue, "corporation divisions");
    const walletDivisions = requireRecords(divisions.wallet, "corporation wallet divisions");
    return walletDivisions.map((division) =>
      record(
        `Wallet division ${display(division.division)}`,
        [["Name", division.name]],
        {
          kind: "other",
          groupId: corporationId,
          divisionId: typeof division.division === "number" ? division.division : undefined,
          ownerType: "corporation",
        },
      ),
    );
  });
  const corporationJournals: CharacterDetailPanelContent[] = [];
  for (const division of accessibleDivisions) {
    corporationJournals.push(await capture(
      `Corporation wallet ${division} journal`,
      signal,
      async () => {
        const pages = await fetchEsiPages(
          `/corporations/${pathId(corporationId)}/wallets/${division}/journal`,
          token,
          signal,
        );
        const journal = pages.flatMap((page) =>
          requireRecords(page, "corporation wallet journal"),
        );
        return journal.map((entry) => record(
          `Corporation wallet ${division} journal entry ${display(entry.id)}`,
          [
            ["Date", entry.date],
            ["Type", entry.ref_type],
            ["Description", entry.description],
            ["Amount", isk(entry.amount, "corporation wallet journal amount")],
            ["First party ID", entry.first_party_id],
            ["Second party ID", entry.second_party_id],
            ["Context ID", entry.context_id],
          ],
          {
            kind: "journal",
            groupId: corporationId,
            recordId: String(entry.id),
            divisionId: division,
            ownerType: "corporation",
            amountHundredths: toHundredths(entry.amount, "corporation wallet journal amount"),
          },
        ));
      },
    ));
  }
  return mergePanels([personalBalance, personalJournal, corporation, divisions, ...corporationJournals]);
}

async function loadPlanets(
  characterId: string,
  token: string,
  signal: AbortSignal,
): Promise<CharacterDetailPanelContent> {
  interface EsiTypeData {
    readonly volumeM3?: number;
    readonly capacityM3?: number;
  }

  const planetsValue = await fetchEsiJson(
    `/characters/${pathId(characterId)}/planets`,
    token,
    signal,
  );
  const planets = requireRecords(planetsValue, "character planets");
  const records: CharacterDetailRecord[] = [];
  const warnings: string[] = [];
  let sdeReleaseRequest: Promise<string> | null = null;
  const schematicRequests = new Map<number, Promise<PiSchematicReading>>();
  const typeRequests = new Map<number, Promise<EsiTypeData>>();
  const getSchematic = (schematicId: number): Promise<PiSchematicReading> => {
    const existing = schematicRequests.get(schematicId);
    if (existing) return existing;
    sdeReleaseRequest ??= getLatestSdeRelease(signal);
    const request = sdeReleaseRequest.then((release) =>
      getPiSchematic(release, schematicId, signal),
    );
    schematicRequests.set(schematicId, request);
    return request;
  };
  const getTypeData = (typeId: number): Promise<EsiTypeData> => {
    const existing = typeRequests.get(typeId);
    if (existing) return existing;
    const request = fetchEsiJson(`/universe/types/${pathId(String(typeId))}/`, null, signal)
      .then((value) => {
        const type = requireRecord(value, "universe type");
        return {
          volumeM3: optionalNonnegativeNumber(type.volume, "type volume"),
          capacityM3: optionalNonnegativeNumber(type.capacity, "type capacity"),
        };
      });
    typeRequests.set(typeId, request);
    return request;
  };
  const loadedPlanets = await Promise.all(planets.map(async (planet) => {
    const planetId = display(planet.planet_id);
    const planetRecords: CharacterDetailRecord[] = [];
    const [planetInfo, layout] = await Promise.all([
      captureValue(`Planet ${planetId} details`, signal, warnings, async () =>
        requireRecord(
          await fetchEsiJson(`/universe/planets/${pathId(planetId)}`, null, signal),
          "planet details",
        ),
      ),
      captureValue(`Planet ${planetId} layout`, signal, warnings, async () =>
        requireRecord(
          await fetchEsiJson(
            `/characters/${pathId(characterId)}/planets/${pathId(planetId)}`,
            token,
            signal,
          ),
          "colony layout",
        ),
      ),
    ]);

    let pins: EsiRecord[] = [];
    let links: EsiRecord[] = [];
    let routes: EsiRecord[] = [];
    if (layout !== null) {
      try {
        const layoutPins = requireRecords(layout.pins, "colony pins");
        const layoutLinks = requireRecords(layout.links, "colony links");
        const layoutRoutes = requireRecords(layout.routes, "colony routes");
        pins = layoutPins;
        links = layoutLinks;
        routes = layoutRoutes;
      } catch (error) {
        if (isAbortError(error, signal)) throw error;
        warnings.push(`Planet ${planetId} layout: ${responseError(error)}`);
      }
    }

    const schematicById = new Map<number, PiSchematicReading>();
    const schematicIds = new Set<number>();
    for (const pin of pins) {
      const factory = isRecord(pin.factory_details) ? pin.factory_details : null;
      const schematicId = numericId(factory?.schematic_id);
      if (schematicId !== null) schematicIds.add(schematicId);
    }
    await Promise.all([...schematicIds].map(async (schematicId) => {
      const schematic = await captureValue(
        `Planet ${planetId} schematic ${schematicId}`,
        signal,
        warnings,
        () => getSchematic(schematicId),
      );
      if (schematic) schematicById.set(schematicId, schematic);
    }));

    const planetTypeId = numericId(planetInfo?.type_id);
    const systemId = numericId(planet.solar_system_id);
    const ids = new Set<number>();
    if (planetTypeId !== null) ids.add(planetTypeId);
    if (systemId !== null) ids.add(systemId);
    for (const pin of pins) {
      const pinTypeId = numericId(pin.type_id);
      if (pinTypeId !== null) ids.add(pinTypeId);
      const extractor = isRecord(pin.extractor_details) ? pin.extractor_details : null;
      const productTypeId = numericId(extractor?.product_type_id);
      if (productTypeId !== null) ids.add(productTypeId);
      for (const content of Array.isArray(pin.contents) ? pin.contents.filter(isRecord) : []) {
        const contentTypeId = numericId(content.type_id);
        if (contentTypeId !== null) ids.add(contentTypeId);
      }
      const factory = isRecord(pin.factory_details) ? pin.factory_details : null;
      const schematicId = numericId(factory?.schematic_id);
      for (const material of schematicById.get(schematicId ?? -1)?.inputs ?? []) {
        ids.add(material.typeId);
      }
      for (const material of schematicById.get(schematicId ?? -1)?.outputs ?? []) {
        ids.add(material.typeId);
      }
    }
    for (const route of routes) {
      const contentTypeId = numericId(route.content_type_id);
      if (contentTypeId !== null) ids.add(contentTypeId);
    }

    const names = new Map<number, string>();
    if (ids.size > 0) {
      const namedEntries = await captureValue(
        `Planet ${planetId} labels`,
        signal,
        warnings,
        async () => requireRecords(
          await fetchEsiPostJson("/universe/names", [...ids], null, signal),
          "universe names",
        ),
      );
      for (const item of namedEntries ?? []) {
        if (typeof item.id === "number" && typeof item.name === "string") {
          names.set(item.id, item.name);
        }
      }
    }
    const typeName = (id: unknown): string => {
      const resolvedId = numericId(id);
      return resolvedId === null ? "Not reported" : names.get(resolvedId) ?? `Type ${resolvedId}`;
    };

    const typeIds = new Set<number>();
    for (const pin of pins) {
      const pinTypeId = numericId(pin.type_id);
      if (pinTypeId !== null) typeIds.add(pinTypeId);
      for (const content of Array.isArray(pin.contents) ? pin.contents.filter(isRecord) : []) {
        const contentTypeId = numericId(content.type_id);
        if (contentTypeId !== null) typeIds.add(contentTypeId);
      }
    }
    const typeData = new Map<number, EsiTypeData>();
    await Promise.all([...typeIds].map(async (typeId) => {
      const result = await captureValue(
        `Planet ${planetId} type ${typeId} details`,
        signal,
        warnings,
        () => getTypeData(typeId),
      );
      if (result) typeData.set(typeId, result);
    }));
    const namedSchematic = (schematic: PiSchematicReading): PiSchematicReading => ({
      ...schematic,
      inputs: schematic.inputs.map((material) => ({
        ...material,
        name: typeName(material.typeId),
      })),
      outputs: schematic.outputs.map((material) => ({
        ...material,
        name: typeName(material.typeId),
      })),
    });

    planetRecords.push(record(
      typeof planetInfo?.name === "string" ? planetInfo.name : `Planet ${planetId}`,
      presentFields([
        ["Type", planet.planet_type],
        ["Planet type name", planetTypeId === null ? null : names.get(planetTypeId)],
        ["Type ID", planetTypeId],
        ["Solar system", systemId === null
          ? null
          : `${names.get(systemId) ?? `System ${systemId}`} (${systemId})`],
        ["Solar system ID", systemId],
        ["Last update", planet.last_update],
        ["Pins", planet.num_pins],
        ["Upgrade level", planet.upgrade_level],
      ]),
      {
        kind: "planet",
        groupId: planetId,
        recordId: planetId,
        typeId: planetTypeId ?? undefined,
      },
    ));

    for (const pin of pins) {
      let contentsLabel = "Not reported";
      let piContents: PiMaterialReading[] | null = null;
      if (pin.contents !== undefined) {
        try {
          const contents = requireRecords(pin.contents, "pin contents");
          piContents = contents.map((content) => {
            const typeId = numericId(content.type_id);
            if (typeId === null) {
              throw new Error("ESI returned an invalid pin content type ID.");
            }
            const amount = requireNumber(content.amount, "pin content amount");
            return {
              typeId,
              name: typeName(typeId),
              quantity: amount,
              volumeM3: typeData.get(typeId)?.volumeM3,
            };
          });
          contentsLabel = contents.map((content) =>
            `${typeName(content.type_id)} × ${display(content.amount)}`,
          ).join(", ") || "None";
        } catch (error) {
          if (isAbortError(error, signal)) throw error;
          warnings.push(`Planet ${planetId} pin ${display(pin.pin_id)} contents: ${responseError(error)}`);
          contentsLabel = "Unavailable";
        }
      }
      const extractor = isRecord(pin.extractor_details) ? pin.extractor_details : null;
      const factory = isRecord(pin.factory_details) ? pin.factory_details : null;
      const pinTypeId = numericId(pin.type_id);
      const extractorProductId = numericId(extractor?.product_type_id);
      const extractorQuantity = optionalNonnegativeNumber(
        extractor?.qty_per_cycle,
        "extractor output",
      );
      const schematicId = numericId(factory?.schematic_id);
      const resolvedSchematic = schematicId === null
        ? undefined
        : schematicById.get(schematicId);
      const piPin: PiPinReading = {
        contents: piContents,
        capacityM3: pinTypeId === null
          ? undefined
          : typeData.get(pinTypeId)?.capacityM3,
        extractorProgram: extractor
          ? {
            installedAt: typeof pin.install_time === "string" ? pin.install_time : undefined,
            expiresAt: typeof pin.expiry_time === "string" ? pin.expiry_time : undefined,
            product: extractorProductId === null
              ? undefined
              : {
                typeId: extractorProductId,
                name: typeName(extractorProductId),
              },
            quantityPerCycle: extractorQuantity,
            cycleTimeSeconds: optionalNonnegativeNumber(extractor.cycle_time, "extractor cycle time"),
          }
          : undefined,
        schematic: resolvedSchematic ? namedSchematic(resolvedSchematic) : undefined,
      };
      const extractorHeads = Array.isArray(extractor?.heads)
        ? extractor.heads.filter(isRecord).map((head) =>
          `#${display(head.head_id)} (${display(head.latitude)}, ${display(head.longitude)})`,
        ).join("; ")
        : undefined;
      planetRecords.push(record(
        typeName(pin.type_id),
        presentFields([
          ["Pin ID", pin.pin_id],
          ["Type ID", pin.type_id],
          ["Contents", contentsLabel],
          ["Production schematic ID", factory?.schematic_id],
          ["Extractor product", extractor ? typeName(extractor.product_type_id) : null],
          ["Output per cycle", extractor?.qty_per_cycle],
          ["Cycle time (seconds)", extractor?.cycle_time],
          ["Extractor head radius", extractor?.head_radius],
          ["Extractor heads", extractorHeads],
          ["Last cycle start", pin.last_cycle_start],
          ["Expiry", pin.expiry_time],
          ["Latitude", pin.latitude],
          ["Longitude", pin.longitude],
        ]),
        {
          kind: "pin",
          groupId: planetId,
          recordId: display(pin.pin_id),
          typeId: numericId(pin.type_id) ?? undefined,
          piPin,
        },
      ));
    }
    for (const link of links) {
      planetRecords.push(record(
        "Colony link",
        presentFields([
          ["Source pin", link.source_pin_id],
          ["Destination pin", link.destination_pin_id],
          ["Link level", link.link_level],
        ]),
        { kind: "link", groupId: planetId },
      ));
    }
    for (const route of routes) {
      const waypoints = Array.isArray(route.waypoints)
        ? route.waypoints.map(display).join(" → ")
        : route.waypoints;
      planetRecords.push(record(
        "Colony route",
        presentFields([
          ["Source pin", route.source_pin_id],
          ["Destination pin", route.destination_pin_id],
          ["Resource", typeName(route.content_type_id)],
          ["Content type ID", route.content_type_id],
          ["Quantity", route.quantity],
          ["Waypoints", waypoints],
        ]),
        { kind: "route", groupId: planetId },
      ));
    }
    return planetRecords;
  }));
  records.push(...loadedPlanets.flat());
  if (planets.length === 0) records.push(record("Planetary industry", [["Colonies", "None"]]));
  return { records, warnings };
}

function contractRecord(
  contract: EsiRecord,
  ownerType: "character" | "corporation",
  groupId: string,
): CharacterDetailRecord {
  const ownerLabel = ownerType === "character" ? "Character" : "Corporation";
  return record(
    `${ownerLabel} contract ${display(contract.contract_id)}`,
    [
      ["Type", contract.type],
      ["Status", contract.status],
      ["Availability", contract.availability],
      ["Title", contract.title],
      ["Start location ID", contract.start_location_id],
      ["End location ID", contract.end_location_id],
      ["Issued by ID", contract.issuer_id],
      ["Assigned to ID", contract.assignee_id],
      ["Accepted by ID", contract.acceptor_id],
      ["Reward", isk(contract.reward, "contract reward")],
      ["Collateral", isk(contract.collateral, "contract collateral")],
      ["Volume m³", contract.volume],
      ["Issued", contract.date_issued],
      ["Accepted", contract.date_accepted],
      ["Completed", contract.date_completed],
      ["Expires", contract.date_expired],
    ],
    {
      kind: "contract",
      groupId,
      recordId: String(contract.contract_id),
      ownerType,
    },
  );
}

async function loadContracts(
  characterId: string,
  corporationId: string | null,
  token: string,
  signal: AbortSignal,
): Promise<CharacterDetailPanelContent> {
  const personal = await capture("Character contracts", signal, async () => {
    const value = await fetchEsiPages(
      `/characters/${pathId(characterId)}/contracts`,
      token,
      signal,
    );
    const contracts = value.flatMap((page) => requireRecords(page, "character contracts"));
    return contracts.map((contract) => contractRecord(contract, "character", characterId));
  });
  if (corporationId === null) return personal;
  const corporation = await capture("Corporation contracts", signal, async () => {
    const value = await fetchEsiPages(
      `/corporations/${pathId(corporationId)}/contracts`,
      token,
      signal,
    );
    const contracts = value.flatMap((page) => requireRecords(page, "corporation contracts"));
    return contracts.map((contract) => contractRecord(contract, "corporation", corporationId));
  });
  return mergePanels([personal, corporation]);
}

interface IndustryJob {
  readonly job: EsiRecord;
  readonly ownerType: "character" | "corporation";
  readonly groupId: string;
}

function jobEntityIds(job: EsiRecord): number[] {
  return [
    job.blueprint_type_id,
    job.installer_id,
    job.facility_id,
    job.station_id,
    job.location_id,
  ].flatMap((value) => {
    const id = numericId(value);
    return id === null ? [] : [id];
  });
}

function jobFacilityName(job: EsiRecord, names: ReadonlyMap<number, string>): string | undefined {
  const ids = [job.facility_id, job.station_id, job.location_id]
    .map(numericId)
    .filter((id): id is number => id !== null);
  return ids.map((id) => names.get(id)).find((name) => name !== undefined);
}

async function optionalEntityName(
  path: string,
  source: string,
  token: string,
  signal: AbortSignal,
  warnings: string[],
): Promise<string | null> {
  try {
    const result = requireRecord(await fetchEsiJson(path, token, signal), source);
    return typeof result.name === "string" ? result.name : null;
  } catch (error) {
    if (isAbortError(error, signal)) throw error;
    if (error instanceof Error && error.message.includes("HTTP 404")) return null;
    warnings.push(`${source}: ${responseError(error)}`);
    return null;
  }
}

async function resolveIndustryJobNames(
  jobs: readonly IndustryJob[],
  token: string,
  signal: AbortSignal,
  warnings: string[],
): Promise<Map<number, string>> {
  const ids = [...new Set(jobs.flatMap(({ job }) => jobEntityIds(job)))];
  const names = new Map<number, string>();
  for (let offset = 0; offset < ids.length; offset += 1_000) {
    const batch = ids.slice(offset, offset + 1_000);
    const resolved = await captureValue(
      "Industry job name lookup",
      signal,
      warnings,
      async () => requireRecords(
        await fetchEsiPostJson("/universe/names", batch, null, signal),
        "industry job names",
      ),
    );
    for (const item of resolved ?? []) {
      if (typeof item.id === "number" && typeof item.name === "string") {
        names.set(item.id, item.name);
      }
    }
  }

  const blueprintIds = [...new Set(jobs
    .map(({ job }) => numericId(job.blueprint_type_id))
    .filter((id): id is number => id !== null && !names.has(id)))];
  for (const id of blueprintIds) {
    const name = await optionalEntityName(
      `/universe/types/${id}/`,
      "Industry job blueprint type name",
      token,
      signal,
      warnings,
    );
    if (name !== null) names.set(id, name);
  }

  const installerIds = [...new Set(jobs
    .map(({ job }) => numericId(job.installer_id))
    .filter((id): id is number => id !== null && !names.has(id)))];
  for (const id of installerIds) {
    const name = await optionalEntityName(
      `/characters/${id}`,
      "Industry job installer name",
      token,
      signal,
      warnings,
    );
    if (name !== null) names.set(id, name);
  }

  const stationIds = [...new Set(jobs
    .map(({ job }) => numericId(job.station_id))
    .filter((id): id is number => id !== null && !names.has(id)))];
  for (const id of stationIds) {
    const name = await optionalEntityName(
      `/universe/stations/${id}`,
      "Industry job station name",
      token,
      signal,
      warnings,
    );
    if (name !== null) names.set(id, name);
  }

  const structureIds = [...new Set(jobs.flatMap(({ job }) =>
    [job.facility_id, job.location_id]
      .map(numericId)
      .filter((id): id is number => id !== null && !names.has(id)),
  ))];
  for (const id of structureIds) {
    const name = await optionalEntityName(
      `/universe/structures/${id}`,
      "Industry job structure name",
      token,
      signal,
      warnings,
    );
    if (name !== null) names.set(id, name);
  }
  return names;
}

function jobRecord(
  { job, ownerType, groupId }: IndustryJob,
  names: ReadonlyMap<number, string>,
): CharacterDetailRecord {
  const blueprintId = numericId(job.blueprint_type_id);
  const installerId = numericId(job.installer_id);
  const facilityName = jobFacilityName(job, names);
  return record(
    `${ownerType === "character" ? "Character" : "Corporation"} job ${display(job.job_id)}`,
    [
      ["Activity ID", job.activity_id],
      ["Status", job.status],
      ["Runs", job.runs],
      ["Facility", facilityName ?? "Facility name unavailable"],
      ["Blueprint", (blueprintId === null ? undefined : names.get(blueprintId))
        ?? "Blueprint name unavailable"],
      ["Installer", (installerId === null ? undefined : names.get(installerId))
        ?? "Installer name unavailable"],
      ["Start", job.start_date],
      ["End", job.end_date],
    ],
    {
      kind: "job",
      groupId,
      recordId: String(job.job_id),
      ownerType,
      activityId: typeof job.activity_id === "number" ? job.activity_id : undefined,
      installerId: installerId === null ? undefined : String(installerId),
    },
  );
}

async function loadJobs(
  characterId: string,
  corporationId: string | null,
  token: string,
  signal: AbortSignal,
): Promise<CharacterDetailPanelContent> {
  const warnings: string[] = [];
  const personal = await captureValue(
    "Character industry jobs",
    signal,
    warnings,
    async () => {
      const value = await fetchEsiJson(
        `/characters/${pathId(characterId)}/industry/jobs`,
        token,
        signal,
        { include_completed: "false" },
      );
      return requireRecords(value, "character industry jobs");
    },
  );
  const corporation = corporationId === null
    ? []
    : (await captureValue(
      "Corporation industry jobs",
      signal,
      warnings,
      async () => {
        const value = await fetchEsiPages(
          `/corporations/${pathId(corporationId)}/industry/jobs`,
          token,
          signal,
          { include_completed: "false" },
        );
        return value.flatMap((page) => requireRecords(page, "corporation industry jobs"));
      },
    ) ?? []).map((job) => ({ job, ownerType: "corporation" as const, groupId: corporationId }));
  const jobs: IndustryJob[] = [
    ...(personal ?? []).map((job) => ({ job, ownerType: "character" as const, groupId: characterId })),
    ...corporation,
  ];
  const names = await resolveIndustryJobNames(jobs, token, signal, warnings);
  const records = jobs.map((job) => jobRecord(job, names));
  const unresolvedCount = jobs.filter(({ job }) =>
    jobFacilityName(job, names) === undefined ||
    !names.has(numericId(job.blueprint_type_id) ?? -1) ||
    !names.has(numericId(job.installer_id) ?? -1),
  ).length;
  if (unresolvedCount > 0) {
    warnings.push(`Industry job names were unavailable for ${unresolvedCount} record(s).`);
  }
  return { records, warnings };
}

async function loadMining(
  characterId: string,
  corporationId: string | null,
  token: string,
  signal: AbortSignal,
): Promise<CharacterDetailPanelContent> {
  const personal = await capture("Character mining ledger", signal, async () => {
    const value = await fetchEsiPages(
      `/characters/${pathId(characterId)}/mining`,
      token,
      signal,
    );
    const entries = value.flatMap((page) => requireRecords(page, "character mining ledger"));
    return entries.map((entry) => record(
      `Mining ${display(entry.date)}`,
      [
        ["Solar system ID", entry.solar_system_id],
        ["Ore type ID", entry.type_id],
        ["Quantity", entry.quantity],
      ],
      { kind: "mining", groupId: characterId, ownerType: "character" },
    ));
  });
  if (corporationId === null) return personal;

  const extractionsPanel = await capture("Corporation moon extractions", signal, async () => {
    const extractionPages = await fetchEsiPages(
      `/corporation/${pathId(corporationId)}/mining/extractions`,
      token,
      signal,
    );
    const extractions = extractionPages.flatMap((page) =>
      requireRecords(page, "corporation mining extractions"),
    );
    return extractions.map((extraction) =>
      record(
        `Extraction ${display(extraction.moon_id)}`,
        [
          ["Structure ID", extraction.structure_id],
          ["Start", extraction.extraction_start_time],
          ["Chunk arrival", extraction.chunk_arrival_time],
          ["Natural decay", extraction.natural_decay_time],
        ],
        { kind: "extraction", groupId: corporationId, ownerType: "corporation" },
      ),
    );
  });
  const observersPanel = await capturePanel("Corporation mining observers", signal, async () => {
    const observerPages = await fetchEsiPages(
      `/corporation/${pathId(corporationId)}/mining/observers`,
      token,
      signal,
    );
    const observers = observerPages.flatMap((page) =>
      requireRecords(page, "corporation mining observers"),
    );
    const records: CharacterDetailRecord[] = [
      record(
        "Corporation mining observers",
        [["Observers", observers.length]],
        { kind: "observer", groupId: corporationId, ownerType: "corporation" },
      ),
    ];
    const warnings: string[] = [];
    for (const observer of observers) {
      let observationPages: unknown[];
      try {
        observationPages = await fetchEsiPages(
          `/corporation/${pathId(corporationId)}/mining/observers/${pathId(display(observer.observer_id))}`,
          token,
          signal,
        );
      } catch (error) {
        if (isAbortError(error, signal)) throw error;
        warnings.push(`Mining observer ${display(observer.observer_id)}: ${responseError(error)}`);
        continue;
      }
      const observations = observationPages.flatMap((page) =>
        requireRecords(page, "observed corporation mining"),
      );
      for (const observation of observations) {
        records.push(record(
          `Observer ${display(observer.observer_id)} · ${display(observation.type_id)}`,
          [
            ["Character ID", observation.character_id],
            ["Quantity", observation.quantity],
            ["Recorded corporation ID", observation.recorded_corporation_id],
            ["Last updated", observation.last_updated ?? observer.last_updated],
          ],
          { kind: "observer", groupId: corporationId, ownerType: "corporation" },
        ));
      }
    }
    return { records, warnings };
  });
  return mergePanels([personal, extractionsPanel, observersPanel]);
}

async function loadCorporation(
  corporationId: string | null,
  token: string,
  signal: AbortSignal,
): Promise<CharacterDetailPanelContent> {
  if (corporationId === null) {
    return { records: [], warnings: ["This character has no current corporation."] };
  }
  const structuresPanel = await capture("Corporation structures", signal, async () => {
    const structurePages = await fetchEsiPages(
      `/corporations/${pathId(corporationId)}/structures`,
      token,
      signal,
    );
    const structures = structurePages.flatMap((page) =>
      requireRecords(page, "corporation structures"),
    );
    return structures.map((structure) => record(
      `Structure ${display(structure.name)}`,
      [
        ["Structure ID", structure.structure_id],
        ["System ID", structure.system_id],
        ["Type ID", structure.type_id],
        ["State", structure.state],
        ["Fuel expiry", structure.fuel_expires],
      ],
      { kind: "structure", groupId: corporationId, ownerType: "corporation" },
    ));
  });
  const officesPanel = await capture("Corporation customs offices", signal, async () => {
    const officePages = await fetchEsiPages(
      `/corporations/${pathId(corporationId)}/customs_offices`,
      token,
      signal,
    );
    const offices = officePages.flatMap((page) =>
      requireRecords(page, "corporation customs offices"),
    );
    const officeRecords = offices.map((office) => record(
      `Customs office ${display(office.office_id)}`,
      [
        ["System ID", office.system_id],
        ["Type ID", office.type_id],
        ["Corporation tax rate", office.corporation_tax_rate],
        ["Alliance tax rate", office.alliance_tax_rate],
      ],
      { kind: "customs-office", groupId: corporationId, ownerType: "corporation" },
    ));
    return officeRecords;
  });
  return mergePanels([structuresPanel, officesPanel]);
}

export function createEsiCharacterDetailsRepo(clock: Clock): CharacterDetailsRepo {
  const profileCache = createLocalPageCache<CharacterDetailsProfile>(clock);
  const panelCache = createLocalPageCache<CharacterDetailPanel>(clock);

  async function loadProfile(
    characterId: string,
    signal: AbortSignal,
  ): Promise<CharacterDetailsProfile> {
    const characterValue = await fetchEsiJson(
      `/characters/${pathId(characterId)}`,
      null,
      signal,
    );
    const character = requireRecord(characterValue, "character profile");
    if (typeof character.name !== "string" || character.name.length === 0) {
      throw new Error("ESI returned an invalid character name.");
    }
    if (
      character.corporation_id !== undefined &&
      character.corporation_id !== null &&
      typeof character.corporation_id !== "number"
    ) {
      throw new Error("ESI returned an invalid character corporation ID.");
    }
    const corporationId = typeof character.corporation_id === "number"
      ? String(character.corporation_id)
      : null;
    if (corporationId === null) {
      return {
        characterId,
        characterName: character.name,
        corporationId: null,
        corporationName: null,
        corporationTicker: null,
        warnings: [],
        source: "esi",
        observedAt: clock.now().toISOString(),
      };
    }
    try {
      const corporationValue = await fetchEsiJson(
        `/corporations/${pathId(corporationId)}`,
        null,
        signal,
      );
      const corporation = requireRecord(corporationValue, "corporation profile");
      return {
        characterId,
        characterName: character.name,
        corporationId,
        corporationName: typeof corporation.name === "string" ? corporation.name : null,
        corporationTicker: typeof corporation.ticker === "string" ? corporation.ticker : null,
        warnings: [],
        source: "esi",
        observedAt: clock.now().toISOString(),
      };
    } catch (error) {
      if (isAbortError(error, signal)) throw error;
      return {
        characterId,
        characterName: character.name,
        corporationId,
        corporationName: null,
        corporationTicker: null,
        warnings: [`Corporation profile: ${responseError(error)}`],
        source: "esi",
        observedAt: clock.now().toISOString(),
      };
    }
  }

  async function getProfile(
    characterId: string,
    signal: AbortSignal,
    forceRefresh = false,
  ): Promise<CharacterDetailsProfile> {
    if (signal.aborted) throw new DOMException("The request was aborted.", "AbortError");
    if (!forceRefresh) {
      const cached = profileCache.get(characterId);
      if (cached) return cached;
    }
    const profile = await loadProfile(characterId, signal);
    if (profile.warnings.length === 0) profileCache.set(characterId, profile);
    return profile;
  }

  async function loadPanelUncached(
    section: CharacterDetailSection,
    characterId: string,
    corporationId: string | null,
    accessToken: string,
    signal: AbortSignal,
  ) {
    let panel: CharacterDetailPanelContent;
    switch (section) {
      case "status":
        panel = await loadStatus(characterId, accessToken, signal);
        break;
      case "skills":
        panel = await loadSkills(characterId, accessToken, signal);
        break;
      case "wallet":
        panel = await loadWallets(characterId, corporationId, accessToken, signal);
        break;
      case "pi":
        panel = await capturePanel("Planetary industry", signal, () =>
          loadPlanets(characterId, accessToken, signal),
        );
        break;
      case "contracts":
        panel = await loadContracts(characterId, corporationId, accessToken, signal);
        break;
      case "jobs":
        panel = await loadJobs(characterId, corporationId, accessToken, signal);
        break;
      case "mining":
        panel = await loadMining(characterId, corporationId, accessToken, signal);
        break;
      case "corporation":
        panel = await loadCorporation(corporationId, accessToken, signal);
        break;
      default: {
        const exhaustive: never = section;
        throw new Error(`Unsupported character detail section: ${exhaustive}`);
      }
    }
    return { ...panel, source: "esi" as const, observedAt: clock.now().toISOString() };
  }

  async function loadPanel(
    section: CharacterDetailSection,
    characterId: string,
    corporationId: string | null,
    accessToken: string,
    signal: AbortSignal,
    forceRefresh = false,
  ): Promise<CharacterDetailPanel> {
    if (signal.aborted) throw new DOMException("The request was aborted.", "AbortError");
    const cacheKey = JSON.stringify([section, characterId, corporationId]);
    if (!forceRefresh) {
      const cached = panelCache.get(cacheKey);
      if (cached) return cached;
    }
    const panel = await loadPanelUncached(
      section,
      characterId,
      corporationId,
      accessToken,
      signal,
    );
    if (panel.warnings.length === 0) panelCache.set(cacheKey, panel);
    return panel;
  }

  return { getProfile, loadPanel };
}
