import { normalizeUrl } from "../utils/domain.js";

export async function searchCandidateWebsites(config, limit, excludedWebsites = new Set()) {
  const unique = new Map();
  const cityBuckets = [];

  for (const city of config.targeting.cities) {
    const osmRows = await fetchOsmBusinesses(city, config).catch(() => []);
    const bucket = [];
    for (const row of osmRows) {
      const normalized = row.website ? normalizeUrl(row.website) : null;
      if (!normalized || !row.name) continue;
      if (!normalized.startsWith("http")) continue;
      if (isBlockedHost(normalized, config.leadGeneration.blockedHosts)) continue;
      if (isBlockedBusinessWebsite(normalized)) continue;
      if (!looksLikeSmallBusiness(row.name)) continue;
      if (!isPreferredIndustryTag(row.tagType, row.name)) continue;
      if (excludedWebsites.has(normalized.toLowerCase())) continue;

      bucket.push({
        companyNameGuess: row.name.replace(/\s*[-|].*$/, "").trim(),
        website: normalized,
        query: `osm:${city}`,
        city,
        providedEmail: row.email || null,
        tagType: row.tagType
      });
    }
    cityBuckets.push(shuffle(bucket));
  }

  const targetCandidates = Math.max(limit * 6, 18);
  let added = true;
  while (unique.size < targetCandidates && added) {
    added = false;
    for (const bucket of cityBuckets) {
      const next = bucket.pop();
      if (!next) continue;
      if (!unique.has(next.website)) {
        unique.set(next.website, next);
        added = true;
      }
      if (unique.size >= targetCandidates) break;
    }
  }

  return Array.from(unique.values()).slice(0, targetCandidates);
}

async function fetchOsmBusinesses(city, config) {
  const relation = await getCityRelationId(city, config.leadGeneration.requestTimeoutMs);
  if (!relation) return [];

  const query = [
    "[out:json][timeout:25];",
    `area(${relation})->.searchArea;`,
    "(",
    "  nwr(area.searchArea)[website][shop];",
    "  nwr(area.searchArea)[website][craft];",
    "  nwr(area.searchArea)[website][office];",
    "  nwr(area.searchArea)[website][amenity];",
    ");",
    "out tags 120;"
  ].join("\n");

  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter"
  ];
  let data = null;
  for (const endpoint of endpoints) {
    try {
      data = await fetchJsonDirect(endpoint, config.leadGeneration.requestTimeoutMs, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "builders-lab-outreach-tool/1.0"
        },
        body: `data=${encodeURIComponent(query)}`
      });
      break;
    } catch {
      continue;
    }
  }
  if (!data) {
    return [];
  }

  return (data.elements || [])
    .map((el) => ({
      name: el.tags?.name,
      website: el.tags?.website || el.tags?.["contact:website"],
      email: el.tags?.email || el.tags?.["contact:email"],
      tagType: el.tags?.shop || el.tags?.craft || el.tags?.office || el.tags?.amenity || null
    }))
    .filter((row) => row.name && row.website);
}

async function getCityRelationId(city, timeoutMs) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&city=${encodeURIComponent(city)}&country=Netherlands&limit=1`;
  const rows = await fetchJsonDirect(url, timeoutMs, {
    headers: {
      "User-Agent": "builders-lab-outreach-tool/1.0"
    }
  });

  const first = rows?.[0];
  const osmId = Number(first?.osm_id);
  if (!first || !Number.isFinite(osmId) || first.osm_type !== "relation") {
    return null;
  }
  return 3600000000 + osmId;
}

function isBlockedHost(url, blockedHosts) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return blockedHosts.some((blocked) => host.includes(blocked));
  } catch {
    return true;
  }
}

function looksLikeSmallBusiness(name) {
  const lower = name.toLowerCase();
  const blocked = [
    "albert heijn",
    "jumbo",
    "lidl",
    "etos",
    "kruidvat",
    "action",
    "hema",
    "shell",
    "bp",
    "esso",
    "avia",
    "gemeente",
    "municipality",
    "universiteit",
    "university",
    "rabobank",
    "ing",
    "kpn",
    "vodafone",
    "ministerie"
  ];
  return !blocked.some((word) => lower.includes(word));
}

function isBlockedBusinessWebsite(url) {
  const blockedDomains = [
    "ah.nl",
    "jumbo.com",
    "lidl.nl",
    "etos.nl",
    "kruidvat.nl",
    "hema.nl",
    "shell.nl",
    "bp.com",
    "esso.nl"
  ];
  return blockedDomains.some((domain) => url.includes(domain));
}

function isPreferredIndustryTag(tagType, name) {
  const preferred = [
    "bakery",
    "florist",
    "hairdresser",
    "beauty",
    "laundry",
    "butcher",
    "tailor",
    "car_repair",
    "plumber",
    "electrician",
    "caterer",
    "optician",
    "dentist",
    "physiotherapist",
    "restaurant",
    "cafe",
    "pub"
  ];
  if (tagType && preferred.includes(tagType)) return true;

  const lower = name.toLowerCase();
  const keywordPreferred = [
    "loodgieter",
    "elektr",
    "fysio",
    "kapper",
    "cafe",
    "bakker",
    "slager",
    "wasserette",
    "autoservice",
    "schilders",
    "timmer"
  ];
  return keywordPreferred.some((k) => lower.includes(k));
}

async function fetchJsonDirect(url, timeoutMs, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for ${url}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
