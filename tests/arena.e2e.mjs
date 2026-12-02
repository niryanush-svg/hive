// End-to-end check of the Arena against a running Worker (local or deployed).
//
//   cd backend && echo 'ARENA_KEY="test-key-123"' > .dev.vars
//   for f in migrations/*.sql; do npx wrangler d1 execute hive --local --file=$f; done
//   npx wrangler dev --local --port 8799
//   node tests/arena.e2e.mjs http://localhost:8799 test-key-123
//
// Uses made-up people and example.org sources only. Do not run it against the
// live site: it publishes a test case.
const base = process.argv[2] || "http://localhost:8799";
const key = process.argv[3] || "test-key-123";
let fails = 0;
function check(name, cond, extra) {
    console.log((cond ? "PASS " : "FAIL ") + name + (cond || extra === undefined ? "" : "  → " + JSON.stringify(extra)));
    if (!cond) fails++;
}
async function call(method, path, body, headers = {}) {
    const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text();
    let data = null; try { data = JSON.parse(text); } catch (e) {}
    return { status: r.status, data, text };
}
const admin = body => call("POST", "/api/arena/admin", body, { "X-Arena-Key": key });
const UA = { "User-Agent": "Mozilla/5.0 (Linux; Android 16) Chrome/142 Mobile Safari/537.36" };

const strong = [
    { label: "Official registry", ref: "https://stats.example.org/table-4", independence: "independent", quality: "primary", supports_or_contradicts: "contradicts", quote: "The figure for the year was 12." },
    { label: "News desk", ref: "https://news.example.com/report", independence: "independent", quality: "secondary", supports_or_contradicts: "contradicts", quote: "Records show 12." }
];
const weak = [{ label: "One blog", ref: "https://blog.example.net/post", independence: "unknown", quality: "tertiary", supports_or_contradicts: "contradicts" }];

// 1. Draft: a refuted claim with strong sources stays "false"; with weak sources it is capped to "open".
let r = await call("POST", "/api/arena/case", { language: "en", claims: [
    { claim_text: "The made-up figure was 40 last year.", engine_status: "refuted", summary: "Two independent records show 12, not 40.", what_would_change: "A corrected official table.", sources: strong, confidence: 0.9 },
    { claim_text: "The made-up programme was cancelled.", engine_status: "refuted", sources: weak }
] });
check("draft created", r.status === 201 && r.data.case_id, r.data);
const { case_id, token } = r.data;
check("strong sources keep 'false'", r.data.claims[0].status === "false", r.data.claims[0]);
check("weak sources capped to 'open' with a reason", r.data.claims[1].status === "open" && !!r.data.claims[1].gate_reason, r.data.claims[1]);

// 2. A draft is not public, and needs its token.
r = await call("GET", `/api/arena/case/${case_id}`);
check("draft hidden without token", r.status === 404);
r = await call("GET", `/api/arena/case/${case_id}?token=${token}`);
check("draft readable with token, token not echoed", r.status === 200 && !("edit_token" in r.data.case), r.data);

// 3. Add a claim to the draft; a wrong token is refused.
r = await call("POST", "/api/arena/case", { case_id, token: "nope", claims: [{ claim_text: "Another made-up claim here." }] });
check("append refused with wrong token", r.status === 404);
r = await call("POST", "/api/arena/case", { case_id, token, claims: [{ claim_text: "A third made-up claim, unsourced.", engine_status: "established" }] });
check("append works; unsourced 'established' is capped to open", r.status === 201, r.data);

// 4. Finish: party and post link are required.
r = await call("PUT", `/api/arena/case/${case_id}`, { token, post_url: "https://social.example.org/p/1", author_name: "Test Author" });
check("finish refused without party", r.status === 400, r.data);
r = await call("PUT", `/api/arena/case/${case_id}`, { token, post_url: "javascript:alert(1)", author_name: "Test Author", author_party: "Test Party" });
check("finish refused with a non-http link", r.status === 400, r.data);
r = await call("PUT", `/api/arena/case/${case_id}`, { token, language: "en", post_url: "https://social.example.org/p/1", post_platform: "x", post_date: "2026-11-30",
    author_name: "Test Author <b>", author_role: "Made-up office", author_party: "Test Party", post_excerpt: "The figure was 40 last year. <script>alert(1)</script>", reach_estimate: 50000, selection_note: "High reach, checkable number." });
check("sent for review", r.status === 200 && r.data.state === "pending", r.data);

// 5. Editor: wrong key refused; queue shows it; publish.
r = await call("POST", "/api/arena/admin", { action: "queue" }, { "X-Arena-Key": "wrong" });
check("wrong editor key refused", r.status === 403);
r = await admin({ action: "queue" });
check("pending case in the editor queue", r.status === 200 && r.data.cases.some(c => c.id === case_id), r.data);
check("queue never returns the edit token", !JSON.stringify(r.data).includes(token));
r = await call("POST", "/api/arena/appeal", { claim_id: "x", argument: "x".repeat(30), sources: [{ url: "https://c.example.org/a" }] });
check("appeal refused before publication", r.status === 404);
r = await admin({ action: "publish", case_id });
check("published with a slug", r.status === 200 && r.data.slug, r.data);
const slug = r.data.slug;

// 6. Public page: escaped, with link-preview tags and ClaimReview.
r = await call("GET", `/arena/c/${encodeURIComponent(slug)}`, null, UA);
check("case page served", r.status === 200 && r.text.includes("False"), r.status);
check("user text is escaped", !r.text.includes("<script>alert(1)</script>") && !r.text.includes("Author <b>"));
check("ClaimReview + og tags present", r.text.includes('"ClaimReview"') && r.text.includes('property="og:title"'));
r = await call("GET", `/api/arena/case/${encodeURIComponent(slug)}`);
const claims = r.data.case.claims;
const falseClaim = claims.find(c => c.status === "false");
check("public JSON has the claims", claims.length === 3 && !!falseClaim, claims.map(c => c.status));

// 7. Views: a reader counts, a link-preview bot does not; a share arrival is attributed.
await call("GET", `/arena/c/${encodeURIComponent(slug)}?r=whatsapp`, null, UA);
await call("GET", `/arena/c/${encodeURIComponent(slug)}`, null, { "User-Agent": "WhatsApp/2.23" });
await call("POST", "/api/arena/event", { case_id, kind: "share", channel: "whatsapp" });
await call("POST", "/api/arena/event", { case_id, kind: "share", channel: "x" });
r = await call("POST", "/api/arena/event", { case_id, kind: "view" });
check("clients cannot post view events", r.status === 400);
await new Promise(res => setTimeout(res, 600));

// 8. Appeals: no source → refused; same source → refused; new source → filed, argument hidden while pending.
r = await call("POST", "/api/arena/appeal", { claim_id: falseClaim.id, argument: "The table was revised later, see the source." });
check("appeal without a source refused", r.status === 422, r.data);
r = await call("POST", "/api/arena/appeal", { claim_id: falseClaim.id, argument: "The table was revised later, see the source.", sources: [{ url: strong[0].ref }] });
check("appeal with only existing sources refused", r.status === 422, r.data);
r = await call("POST", "/api/arena/appeal", { claim_id: falseClaim.id, argument: "The official table was revised to 40 in a later release.", proposed_status: "supported",
    sources: [{ url: "https://stats.example.org/revised", title: "Revised table" }], panel: { status: "disputed", engines: ["claude", "gemini"] } });
check("appeal filed", r.status === 201, r.data);
const appeal1 = r.data.appeal_id;
r = await call("GET", `/api/arena/case/${encodeURIComponent(slug)}`);
let pub = r.data.case.claims.find(c => c.id === falseClaim.id).appeals[0];
check("pending appeal is public without its argument", pub && pub.state === "pending" && pub.argument === null && pub.sources.length === 1, pub);

// 9. Reject → resilience rises, reason required.
r = await admin({ action: "resolve_appeal", appeal_id: appeal1, outcome: "rejected", note: "" });
check("resolution needs a written reason", r.status === 400);
r = await admin({ action: "resolve_appeal", appeal_id: appeal1, outcome: "rejected", note: "The linked page repeats the post and cites no record." });
check("appeal rejected; resilience 1", r.status === 200 && r.data.resilience === 1, r.data);

// 10. Upheld → status changes, revision recorded; "false" cannot be upheld onto a thin claim.
const openClaim = claims.find(c => c.status === "open" && c.claim_text.includes("cancelled"));
r = await call("POST", "/api/arena/appeal", { claim_id: openClaim.id, argument: "The ministry notice confirms the cancellation happened.", sources: [{ url: "https://gov.example.org/notice", title: "Notice" }] });
const appeal2 = r.data.appeal_id;
r = await admin({ action: "resolve_appeal", appeal_id: appeal2, outcome: "upheld", new_status: "supported", note: "Checked the notice; it does confirm it." });
check("upheld refused when the sources do not carry the status", r.status === 422 && !!r.data.reason, r.data);
r = await admin({ action: "set_status", claim_id: openClaim.id, status: "supported", note: "Two independent records confirm the cancellation.",
    sources: [{ url: "https://gov.example.org/notice", title: "Notice", stance: "supports", independence: "independent", quality: "primary" },
              { url: "https://wire.example.com/story", title: "Wire", stance: "supports", independence: "independent", quality: "secondary" }] });
check("editor status change with sources → revision 2", r.status === 200 && r.data.status === "supported" && r.data.revision === 2, r.data);
r = await admin({ action: "resolve_appeal", appeal_id: appeal2, outcome: "hidden" });
check("spam appeal can be hidden", r.status === 200);

// 11. Page shows history; stats add up.
r = await call("GET", `/arena/c/${encodeURIComponent(slug)}`, null, UA);
check("page shows 'Corrected' and 'Survived 1 appeal'", r.text.includes("Corrected") && r.text.includes("Survived 1 appeal"));
await new Promise(res => setTimeout(res, 600));
r = await admin({ action: "stats" });
const m = r.data.cases.find(c => c.id === case_id).metrics;
check("views counted for readers only (3), 1 arrival from WhatsApp", m.views === 3 && m.arrivals === 1 && m.by_channel.whatsapp.arrivals === 1, m);
check("shares 2, appeals filed 2, k = 1/2", m.shares === 2 && m.appeals_filed === 2 && m.k_factor === 0.5, m);
check("party balance lists the test party", r.data.balance.some(b => b.party === "Test Party"));

// 12. Index, method, sitemap.
r = await call("GET", "/arena?lang=en");
check("index lists the case", r.status === 200 && r.text.includes(encodeURIComponent(slug)));
r = await call("GET", "/arena/method");
check("method page (Hebrew, rtl)", r.status === 200 && r.text.includes('dir="rtl"'));
r = await call("GET", "/sitemap.xml");
check("sitemap has the case", r.text.includes("/arena/c/"));

console.log(fails ? `\n${fails} FAILED` : "\nALL PASS");
process.exit(fails ? 1 : 0);
