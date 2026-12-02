// Arena rules, run on the real module:  node tests/arena.test.mjs
import {
    gateStatus, normalizeSources, proposedFromEngineStatus, appealAdmissible,
    makeSlug, isBotUserAgent, caseMetrics, isHttpUrl
} from "../backend/src/arena-logic.js";

let fails = 0;
function eq(name, got, want) {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`));
    if (!ok) fails++;
}
const src = (url, stance, independence = "independent", quality = "secondary") => ({ url, stance, independence, quality });

// The bar for "false".
const two = normalizeSources([src("https://a.example.org/1", "contradicts", "independent", "primary"), src("https://b.example.com/1", "contradicts")]);
eq("false: two independent contradicting, one primary", gateStatus("false", two).status, "false");
eq("false: no primary source → open", gateStatus("false", normalizeSources([src("https://a.example.org/1", "contradicts"), src("https://b.example.com/1", "contradicts")])).status, "open");
eq("false: two pages of ONE site count once → open",
   gateStatus("false", normalizeSources([src("https://a.example.org/1", "contradicts", "independent", "primary"), src("https://www.a.example.org/2", "contradicts")])).status, "open");
eq("false: sources of unknown independence do not count → open",
   gateStatus("false", normalizeSources([src("https://a.example.org/1", "contradicts", "unknown", "primary"), src("https://b.example.com/1", "contradicts", "orbit")])).status, "open");
eq("false: supporting sources cannot carry a refutation → open",
   gateStatus("false", normalizeSources([src("https://a.example.org/1", "supports", "independent", "primary"), src("https://b.example.com/1", "supports")])).status, "open");
eq("a capped status always says why", typeof gateStatus("false", []).reason, "string");

// Other statuses.
const sup = normalizeSources([src("https://a.example.org/1", "supports"), src("https://b.example.com/1", "supports")]);
eq("supported: two independent supporting", gateStatus("supported", sup).status, "supported");
eq("supported: one source → open", gateStatus("supported", sup.slice(0, 1)).status, "open");
eq("misleading: needs a written explanation", [gateStatus("misleading", sup, "").status, gateStatus("misleading", sup, "True number, but for a different year than the post implies.").status], ["open", "misleading"]);
eq("unknown status → open", gateStatus("destroyed", two).status, "open");
eq("open stays open, no reason", gateStatus("open", two), { status: "open", reason: null });

// A panel never proposes "misleading", and a soft result never proposes a verdict.
eq("panel status → proposal", ["established", "well-supported", "refuted", "disputed", "self-attested", "unverifiable", ""].map(proposedFromEngineStatus),
   ["supported", "supported", "false", "open", "open", "open", "open"]);

// Sources.
eq("only http(s) links are kept", normalizeSources([{ url: "javascript:alert(1)" }, { ref: "data:text/html,x" }, { ref: "a book title" }, { url: "https://ok.example.org/" }]).map(s => s.url), ["https://ok.example.org/"]);
eq("duplicate links collapse; record shape is read", normalizeSources([{ label: "L", ref: "https://x.example.org/a", supports_or_contradicts: "contradicts" }, { url: "https://x.example.org/a" }]).map(s => [s.title, s.stance]), [["L", "contradicts"]]);
eq("unknown stance becomes context, not support", normalizeSources([{ url: "https://x.example.org/a", stance: "partial" }])[0].stance, "context");
eq("isHttpUrl", [isHttpUrl("https://a.b"), isHttpUrl("ftp://a.b"), isHttpUrl(null), isHttpUrl("x")], [true, false, false, false]);

// Appeals.
eq("appeal with no source is refused", appealAdmissible([], two).ok, false);
eq("appeal repeating the claim's sources is refused", appealAdmissible(two.slice(0, 1), two).ok, false);
eq("appeal with one new source is admitted", appealAdmissible(normalizeSources([src("https://new.example.org/x", "supports")]), two).ok, true);

// Slugs, bots, metrics.
eq("slug keeps Hebrew letters and ends with the id tail", makeSlug("פלוני אלמוני", "המספר היה 40!", "acs_abc123xyz789"), "פלוני-אלמוני-המספר-היה-40-xyz789");
eq("bots and link previews are not readers", ["WhatsApp/2.23", "facebookexternalhit/1.1", "Googlebot/2.1", "", null, "Mozilla/5.0 (Linux; Android 16) Chrome/142 Mobile"].map(isBotUserAgent), [true, true, true, true, true, false]);
const m = caseMetrics([
    { kind: "view", channel: "", count: 120 }, { kind: "arrival", channel: "whatsapp", count: 30 }, { kind: "arrival", channel: "x", count: 10 },
    { kind: "share", channel: "whatsapp", count: 12 }, { kind: "appeal_filed", channel: "", count: 3 }
]);
eq("metrics: K = arrivals / seeded readers", [m.views, m.arrivals, m.k_factor, m.share_rate, m.appeal_rate, m.by_channel.whatsapp], [120, 40, 0.5, 0.1, 0.025, { shares: 12, arrivals: 30 }]);
eq("metrics: empty input does not divide by zero", [caseMetrics([]).k_factor, caseMetrics(null).share_rate], [0, 0]);

console.log(fails ? `\nFAILED ${fails}` : "\nALL PASS");
process.exit(fails ? 1 : 0);
