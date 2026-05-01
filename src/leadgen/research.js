import * as cheerio from "cheerio";
import {
  emailMatchesWebsite,
  getRegistrableDomain,
  isLikelyBusinessEmail,
  normalizeUrl
} from "../utils/domain.js";

const CONTACT_PATHS = ["/contact", "/contact-us", "/over-ons", "/about"];

export async function researchCandidates(candidates, config, targetCount) {
  const researched = [];

  for (const item of candidates) {
    if (researched.length >= targetCount) break;
    const lead = await inspectCandidate(item, config);
    if (!lead) continue;
    researched.push(lead);
  }

  return researched;
}

async function inspectCandidate(candidate, config) {
  const pages = [candidate.website];
  const base = normalizeUrl(candidate.website);
  if (!base) return null;

  for (const contactPath of CONTACT_PATHS) {
    pages.push(`${base}${contactPath}`);
  }

  const pageSnapshots = [];
  for (const pageUrl of pages.slice(0, config.leadGeneration.maxPagesPerCompany + 1)) {
    try {
      const page = await fetchPage(pageUrl, config.leadGeneration.requestTimeoutMs);
      if (page.status >= 400) continue;
      const snapshot = extractPageSignals(pageUrl, page.html);
      pageSnapshots.push(snapshot);
    } catch {
      continue;
    }
  }

  if (pageSnapshots.length === 0) return null;

  const allEmails = [...new Set([
    ...(candidate.providedEmail ? [candidate.providedEmail] : []),
    ...pageSnapshots.flatMap((p) => p.emails)
  ])];
  const validEmails = allEmails.filter((email) => isLikelyBusinessEmail(email));
  const matchingEmails = validEmails.filter((email) =>
    emailMatchesWebsite(email, candidate.website)
  );

  let chosenEmail = matchingEmails[0] || validEmails[0] || null;
  let emailSource = matchingEmails[0] ? "discovered-domain-match" : validEmails[0] ? "discovered" : "generated-domain";
  if (!chosenEmail) {
    const domain = getRegistrableDomain(candidate.website);
    if (!domain) return null;
    chosenEmail = `info@${domain}`;
    emailSource = "generated-domain";
  }

  const mergedText = pageSnapshots.map((p) => p.textSnippet).join(" ").slice(0, 1200);
  const companyName = extractCompanyName(
    pageSnapshots,
    candidate.companyNameGuess,
    candidate.website,
    mergedText
  );
  const city = detectCity(mergedText);
  if (isInvalidCompanySignal(companyName, mergedText)) return null;

  const score = scoreLead({
    website: candidate.website,
    email: chosenEmail,
    emailSource,
    hasDomainEmailMatch: matchingEmails.length > 0,
    pageText: mergedText,
    query: candidate.query,
    city
  }, config);

  return {
    companyName,
    website: candidate.website,
    intendedCompanyEmail: chosenEmail,
    city,
    query: candidate.query,
    industryTag: candidate.tagType || null,
    domain: getRegistrableDomain(candidate.website),
    emailSource,
    personalizationContext: mergedText,
    score
  };
}

function extractPageSignals(url, html) {
  const $ = cheerio.load(html);
  const text = $("body").text().replace(/\s+/g, " ").trim();
  const links = $("a[href]")
    .map((_, el) => String($(el).attr("href")))
    .get();

  const fromText = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/g) ?? [];
  const fromMailto = links
    .filter((href) => href.toLowerCase().startsWith("mailto:"))
    .map((href) => href.replace(/^mailto:/i, "").split("?")[0]);

  return {
    url,
    emails: [...new Set([...fromText, ...fromMailto])].map((e) => e.toLowerCase()),
    textSnippet: text.slice(0, 1800),
    title: $("title").text().trim()
  };
}

function extractCompanyName(pageSnapshots, fallback, website, mergedText) {
  const title = pageSnapshots.find((p) => p.title)?.title ?? "";
  const titleParts = title
    .split(/[-–—•·|]/g)
    .map((part) => part.trim())
    .filter(Boolean);
  const candidates = [...titleParts, title, fallback].filter(Boolean);

  for (const raw of candidates) {
    const cleaned = normalizeCompanyName(raw);
    if (!cleaned) continue;
    if (isGenericCompanyName(cleaned)) continue;
    if (isAddressLikeName(cleaned)) continue;
    if (isLocationOnlyName(cleaned)) continue;
    return cleaned;
  }

  return deriveNameFromWebsite(website);
}

function detectCity(text) {
  const cities = ["Tilburg", "Breda", "Den Bosch", "Eindhoven"];
  const found = cities.find((city) => new RegExp(`\\b${city}\\b`, "i").test(text));
  return found || "Onbekend";
}

function scoreLead(lead, config) {
  let score = 0;
  if (lead.hasDomainEmailMatch) score += config.scoring.domainEmailMatchWeight;
  if (lead.emailSource === "generated-domain") score -= 1;
  if (/contact|over ons|diensten|service/i.test(lead.pageText)) {
    score += config.scoring.contactKeywordWeight;
  }
  if (lead.city !== "Onbekend") score += config.scoring.cityMentionWeight;
  return score;
}

function isInvalidCompanySignal(companyName, text) {
  if (!companyName || companyName.length < 2) return true;
  if (/^(404|error|not found|pagina niet gevonden|restaurant|home)$/i.test(companyName.trim())) return true;
  if (/404|page not found|niet gevonden/i.test(text)) return true;
  return false;
}

function normalizeCompanyName(input) {
  const cleaned = String(input)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^(over|home|welkom bij)\s+/i, "")
    .replace(/\b(scroll naar bovenzijde|scroll to top|klik hier).*/i, "")
    .replace(/\s*[-|].*$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || null;
}

function isGenericCompanyName(name) {
  const lower = name.toLowerCase();
  const generic = [
    "restaurant",
    "home",
    "homepage",
    "welkom",
    "menu",
    "contact",
    "about",
    "over ons",
    "404",
    "error",
    "pagina niet gevonden",
    "login",
    "mijn account"
  ];
  return generic.includes(lower);
}

function isAddressLikeName(name) {
  return /,\s*.+\d+/i.test(name);
}

function isLocationOnlyName(name) {
  const lower = name.toLowerCase().trim();
  const locations = [
    "tilburg",
    "breda",
    "eindhoven",
    "den bosch",
    "berkel",
    "berkel-enschot",
    "enschot",
    "centrum"
  ];
  return locations.includes(lower);
}

function deriveNameFromWebsite(website) {
  try {
    const host = new URL(website).hostname
      .replace(/^www\./i, "")
      .toLowerCase();
    const firstLabel = host.split(".")[0] || "Onbekend bedrijf";
    const pretty = firstLabel
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
    return pretty;
  } catch {
    return "Onbekend bedrijf";
  }
}

async function fetchPage(url, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
      },
      signal: controller.signal
    });
    return {
      status: res.status,
      html: await res.text()
    };
  } finally {
    clearTimeout(timeout);
  }
}
