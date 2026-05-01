import { parse as parseDomain } from "tldts";

export function normalizeUrl(url) {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

export function getRegistrableDomain(input) {
  try {
    const url = input.startsWith("http://") || input.startsWith("https://")
      ? new URL(input)
      : new URL(`https://${input}`);
    const parsed = parseDomain(url.hostname);
    return parsed.domain || url.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isLikelyBusinessEmail(email) {
  if (!email || typeof email !== "string") return false;
  const cleaned = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) return false;
  if (/\.(png|jpg|jpeg|webp|gif|svg)$/i.test(cleaned)) return false;
  if (cleaned.includes("example.com")) return false;
  if (cleaned.includes("noreply") || cleaned.includes("no-reply")) return false;
  return true;
}

export function emailMatchesWebsite(email, websiteUrl) {
  const emailDomain = getRegistrableDomain(email.split("@")[1] ?? "");
  const siteDomain = getRegistrableDomain(websiteUrl);
  if (!emailDomain || !siteDomain) return false;
  return emailDomain === siteDomain;
}
