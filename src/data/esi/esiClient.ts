const esiBaseUrl = "https://esi.evetech.net/latest";
export const esiCompatibilityDate = "2026-11-19";

async function requestEsi(
  path: string,
  accessToken: string | null,
  signal: AbortSignal,
  query: Readonly<Record<string, string>> = {},
  body?: unknown,
): Promise<Response> {
  const url = new URL(`${esiBaseUrl}${path}`);
  url.searchParams.set("datasource", "tranquility");
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, value);
  }

  const headers: Record<string, string> = {
    "X-Compatibility-Date": esiCompatibilityDate,
  };
  if (accessToken !== null) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const request: RequestInit = { headers, signal };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    request.method = "POST";
    request.body = JSON.stringify(body);
  }
  const response = await fetch(url.toString(), request);
  if (!response.ok) {
    throw new Error(`ESI ${path} request returned HTTP ${response.status}.`);
  }
  return response;
}

export async function fetchEsiJson(
  path: string,
  accessToken: string | null,
  signal: AbortSignal,
  query: Readonly<Record<string, string>> = {},
): Promise<unknown> {
  const response = await requestEsi(path, accessToken, signal, query);
  return response.json();
}

export async function fetchEsiPostJson(
  path: string,
  body: unknown,
  accessToken: string | null,
  signal: AbortSignal,
  query: Readonly<Record<string, string>> = {},
): Promise<unknown> {
  const response = await requestEsi(path, accessToken, signal, query, body);
  return response.json();
}

export async function fetchEsiPages(
  path: string,
  accessToken: string,
  signal: AbortSignal,
  query: Readonly<Record<string, string>> = {},
): Promise<unknown[]> {
  const firstPage = await requestEsi(path, accessToken, signal, { ...query, page: "1" });
  const pageCountHeader = firstPage.headers.get("X-Pages");
  const pageCount = pageCountHeader === null ? 1 : Number(pageCountHeader);
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    throw new Error(`ESI ${path} returned an invalid page count.`);
  }
  const results: unknown[] = [await firstPage.json()];
  for (let page = 2; page <= pageCount; page += 1) {
    const response = await requestEsi(path, accessToken, signal, {
      ...query,
      page: String(page),
    });
    results.push(await response.json());
  }
  return results;
}
