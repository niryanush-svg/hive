// ═══════════════════════════════════════════════════════════════
// Enhanced Truth (the Arena): pure rules. No DB, no fetch, so the same
// functions run in the Worker and in tests/arena.test.mjs.
//
// The rule that matters most: a status is EARNED from sources, never taken
// from what a submitter or a model says. "false" about a named person is the
// strongest thing this site can say, so it has the highest bar.
// ═══════════════════════════════════════════════════════════════

export const ARENA_STATUSES = ["supported", "misleading", "false", "open"];
export const PLATFORMS = ["x", "facebook", "instagram", "telegram", "tiktok", "youtube", "other"];
export const SHARE_CHANNELS = ["whatsapp", "x", "facebook", "telegram", "copy", "native"];
export const EVENT_KINDS = ["share", "appeal_open", "source_click"];

export const LIMITS = {
    claim: 400, summary: 900, change: 400, excerpt: 500, argument: 1500,
    name: 80, note: 600, sources: 12, claims: 6, quote: 400, title: 160
};

export function clip(value, max) {
    return String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);
}

export function isHttpUrl(u) {
    if (typeof u !== "string" || u.length > 600) return false;
    try { const p = new URL(u); return p.protocol === "http:" || p.protocol === "https:"; }
    catch (e) { return false; }
}

// "www.gov.il" and "gov.il" are one publisher; so are two pages of one site.
export function hostKey(u) {
    try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); }
    catch (e) { return ""; }
}

// Accepts the fact-check record's source shape (label/ref/independence/quality/
// supports_or_contradicts/quote) and the plain form shape (title/url/stance).
// A source with no http(s) link is dropped: a reader must be able to open it.
export function normalizeSources(list) {
    const out = [];
    const seen = new Set();
    for (const s of Array.isArray(list) ? list : []) {
        if (!s || typeof s !== "object") continue;
        const url = isHttpUrl(s.url) ? s.url : (isHttpUrl(s.ref) ? s.ref : null);
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const stanceRaw = String(s.stance || s.supports_or_contradicts || s.supports || "").toLowerCase();
        const stance = stanceRaw === "supports" ? "supports" : stanceRaw === "contradicts" ? "contradicts" : "context";
        const indep = ["independent", "orbit", "unknown"].includes(s.independence) ? s.independence : "unknown";
        const quality = ["primary", "secondary", "tertiary"].includes(s.quality) ? s.quality : "secondary";
        out.push({
            url,
            title: clip(s.title || s.label || hostKey(url), LIMITS.title),
            stance, independence: indep, quality,
            quote: clip(s.quote, LIMITS.quote)
        });
        if (out.length >= LIMITS.sources) break;
    }
    return out;
}

// Independent sources on one side, counted once per publisher.
function independentHosts(sources, stance) {
    const hosts = new Set();
    let primary = 0;
    for (const s of sources) {
        if (s.independence !== "independent") continue;
        if (stance && s.stance !== stance) continue;
        const h = hostKey(s.url);
        if (!h || hosts.has(h)) continue;
        hosts.add(h);
        if (s.quality === "primary") primary++;
    }
    return { count: hosts.size, primary };
}

// Fact-check panel status → the status it PROPOSES here. Nothing a panel says
// maps to "misleading": that is an editorial reading and needs a written note.
export function proposedFromEngineStatus(engineStatus) {
    switch (String(engineStatus || "").toLowerCase()) {
        case "established":
        case "well-supported": return "supported";
        case "refuted": return "false";
        default: return "open";
    }
}

// The gate. Returns the status the sources actually carry, and why.
//   false       two independent publishers contradicting, at least one primary
//   supported   two independent publishers supporting
//   misleading  two independent publishers and a written explanation
//   open        everything else; never an insult, never a verdict
export function gateStatus(proposed, sources, note) {
    const p = ARENA_STATUSES.includes(proposed) ? proposed : "open";
    if (p === "open") return { status: "open", reason: null };
    if (p === "false") {
        const c = independentHosts(sources, "contradicts");
        if (c.count >= 2 && c.primary >= 1) return { status: "false", reason: null };
        return { status: "open", reason: `"false" needs two independent contradicting sources, one of them primary; found ${c.count} (${c.primary} primary).` };
    }
    if (p === "supported") {
        const c = independentHosts(sources, "supports");
        if (c.count >= 2) return { status: "supported", reason: null };
        return { status: "open", reason: `"supported" needs two independent supporting sources; found ${c.count}.` };
    }
    const any = independentHosts(sources, null);
    if (any.count >= 2 && clip(note, 50).length >= 20) return { status: "misleading", reason: null };
    return { status: "open", reason: `"misleading" needs two independent sources and a written explanation; found ${any.count}.` };
}

// An appeal is admitted when a reader can check it: one linked source that is
// not already on the claim, or a different link than every existing one.
export function appealAdmissible(sources, existing) {
    if (!sources.length) return { ok: false, reason: "An appeal needs at least one linked source." };
    const have = new Set((existing || []).map(s => s.url));
    if (!sources.some(s => !have.has(s.url))) return { ok: false, reason: "These sources are already on the claim. Bring a new one." };
    return { ok: true };
}

export function makeSlug(authorName, claimText, id) {
    const base = clip(`${authorName || ""} ${claimText || ""}`, 70)
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
    const tail = String(id || "").replace(/[^a-z0-9]/gi, "").slice(-6).toLowerCase();
    return (base ? base + "-" : "") + tail;
}

// Crawlers and link-preview fetchers are not readers. Counting them would make
// every WhatsApp share look like a visit.
export function isBotUserAgent(ua) {
    return !ua || /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|discord|curl|wget|python|headless|lighthouse|uptime/i.test(ua);
}

// Pilot read-out for one case. All ratios guard against a zero denominator.
//   share_rate     shares pressed per reader
//   k_factor       readers brought in by shares, per reader who did not come from a share
//   appeal_rate    appeals filed per reader
export function caseMetrics(rows) {
    const m = { views: 0, arrivals: 0, shares: 0, appeal_opens: 0, appeals_filed: 0, source_clicks: 0, by_channel: {} };
    for (const r of rows || []) {
        const n = Number(r.count) || 0;
        const ch = r.channel || "";
        if (r.kind === "view") m.views += n;
        else if (r.kind === "arrival") { m.arrivals += n; bump(m.by_channel, ch, "arrivals", n); }
        else if (r.kind === "share") { m.shares += n; bump(m.by_channel, ch, "shares", n); }
        else if (r.kind === "appeal_open") m.appeal_opens += n;
        else if (r.kind === "appeal_filed") m.appeals_filed += n;
        else if (r.kind === "source_click") m.source_clicks += n;
    }
    const seeded = Math.max(0, m.views - m.arrivals);
    m.share_rate = m.views ? round(m.shares / m.views) : 0;
    m.k_factor = seeded ? round(m.arrivals / seeded) : 0;
    m.appeal_rate = m.views ? round(m.appeals_filed / m.views) : 0;
    m.source_click_rate = m.views ? round(m.source_clicks / m.views) : 0;
    return m;
}
function bump(obj, ch, key, n) {
    if (!ch) return;
    obj[ch] = obj[ch] || { shares: 0, arrivals: 0 };
    obj[ch][key] += n;
}
function round(x) { return Math.round(x * 1000) / 1000; }
