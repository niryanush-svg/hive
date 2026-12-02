// ═══════════════════════════════════════════════════════════════
// Enhanced Truth (the Arena): public pages.
//
//   /arena            recent verdicts + the balance of who gets checked
//   /arena/c/:slug    one post: its claims, verdicts, sources, appeals, share bar
//   /arena/method     the rules, in plain words
//   /arena/submit     finish a draft sent from the HIVE app
//   /arena/admin      editor queue and pilot numbers (needs the editor key)
//
// Own shell (not layout.js): these pages are Hebrew-first and right-to-left,
// and a shared case page is the product, so it carries its own link-preview
// tags and ClaimReview structured data.
// ═══════════════════════════════════════════════════════════════

import { escapeHtml } from "./layout.js";
import { loadCase, listPublished, partyBalance, bumpEvent } from "../routes/arena.js";
import { isBotUserAgent, SHARE_CHANNELS } from "../arena-logic.js";

const SITE_ORIGIN = "https://hive.niryanush.workers.dev";
const APP_ORIGIN = "https://hive-ny.pages.dev/";
const OG_IMAGE = "https://hive-ny.pages.dev/og-image.png";

const T = {
    he: {
        brand: "Enhanced Truth", by: "זירת האמת של HIVE",
        tagline: "פוסטים פוליטיים נבדקים טענה אחר טענה. כל פסק דין פתוח לערעור.",
        st: { supported: "נתמך", misleading: "מטעה", false: "שקרי", open: "פתוח — לא הוכרע" },
        stPlain: {
            supported: "מקורות בלתי תלויים תומכים בטענה.",
            misleading: "יש בטענה גרעין נכון, אבל היא מוצגת באופן שמטעה.",
            false: "מקורות בלתי תלויים, אחד מהם ראשוני, סותרים את הטענה.",
            open: "אין עדיין מספיק ראיות בלתי תלויות כדי להכריע."
        },
        claim: "הטענה", post: "הפוסט המקורי", openPost: "לפוסט המקורי", why: "למה",
        change: "מה ישנה את פסק הדין", sources: "מקורות", noSources: "אין מקורות מקושרים.",
        stance: { supports: "תומך", contradicts: "סותר", context: "הקשר" },
        primary: "ראשוני", independent: "בלתי תלוי",
        survived: n => n === 1 ? "עמד בערעור אחד" : `עמד ב-${n} ערעורים`,
        rev: n => `גרסה ${n}`, history: "היסטוריית פסק הדין", corrected: "תוקן",
        appeals: "ערעורים", appealPending: "ערעור ממתין", appealUpheld: "הערעור התקבל", appealRejected: "הערעור נדחה",
        appealSrc: n => `${n} מקורות הוגשו`, resolution: "הכרעה",
        disagree: "חולק על הניתוח?", disagreeSub: "הבא מקורות. ערעור שמתקבל משנה את פסק הדין, והשינוי נשאר מתועד.",
        appealAi: "ערער עם הבינות שלך", appealForm: "ערער עם מקורות",
        fArg: "מה שגוי בפסק הדין? (משפט או שניים)", fUrl: "קישור למקור", fTitle: "שם המקור", fAdd: "עוד מקור",
        fSend: "הגש ערעור", fOk: "הערעור הוגש. המקורות מוצגים כבר עכשיו, והטיעון יוצג אחרי ההכרעה.",
        fProposed: "מה הסטטוס הנכון לדעתך?",
        share: "שתף את הבדיקה", copy: "העתק קישור", copied: "הועתק", more: "עוד",
        shareTail: "הבדיקה המלאה, המקורות ואפשרות לערער:",
        recent: "בדיקות אחרונות", none: "עדיין אין בדיקות שפורסמו.",
        balance: "מי נבדק עד עכשיו", balanceSub: "פוסטים נבחרים לפי חשיפה והאם יש בהם טענה שאפשר לבדוק, לפי אותם כללים לכל המפלגות.",
        method: "איך זה עובד", all: "כל הבדיקות", views: "צפיות",
        notFound: "הבדיקה לא נמצאה", gate: "הסטטוס הוגבל",
        footer: "שלושה מודלים שמסכימים אינם הוכחה. הסטטוס נקבע לפי מקורות שאפשר לפתוח, לא לפי הצבעה."
    },
    en: {
        brand: "Enhanced Truth", by: "the HIVE arena",
        tagline: "Political posts, checked claim by claim. Every verdict is open to appeal.",
        st: { supported: "Supported", misleading: "Misleading", false: "False", open: "Open — not yet resolved" },
        stPlain: {
            supported: "Independent sources support the claim.",
            misleading: "There is a true core, presented in a way that misleads.",
            false: "Independent sources, one of them primary, contradict the claim.",
            open: "Not enough independent evidence yet to decide."
        },
        claim: "The claim", post: "The original post", openPost: "Open the original post", why: "Why",
        change: "What would change this verdict", sources: "Sources", noSources: "No linked sources.",
        stance: { supports: "supports", contradicts: "contradicts", context: "context" },
        primary: "primary", independent: "independent",
        survived: n => n === 1 ? "Survived 1 appeal" : `Survived ${n} appeals`,
        rev: n => `Version ${n}`, history: "Verdict history", corrected: "Corrected",
        appeals: "Appeals", appealPending: "Appeal pending", appealUpheld: "Appeal upheld", appealRejected: "Appeal rejected",
        appealSrc: n => `${n} sources filed`, resolution: "Resolution",
        disagree: "Disagree with this?", disagreeSub: "Bring sources. An appeal that is upheld changes the verdict, and the change stays on the record.",
        appealAi: "Challenge it with your own AIs", appealForm: "Appeal with sources",
        fArg: "What does the verdict get wrong? (a sentence or two)", fUrl: "Link to a source", fTitle: "Source name", fAdd: "Another source",
        fSend: "File appeal", fOk: "Filed. The sources are public now; the argument is shown once the appeal is resolved.",
        fProposed: "What should the status be?",
        share: "Share this check", copy: "Copy link", copied: "Copied", more: "More",
        shareTail: "Full check, sources, and how to appeal:",
        recent: "Recent checks", none: "No published checks yet.",
        balance: "Who has been checked so far", balanceSub: "Posts are picked by reach and by whether they hold a checkable claim, under the same rules for every party.",
        method: "How it works", all: "All checks", views: "views",
        notFound: "Check not found", gate: "Status was capped",
        footer: "Three models agreeing is not proof. A status comes from sources you can open, never from a vote."
    }
};

const STATUS_COLOR = { supported: "#1f7a3d", misleading: "#a86400", false: "#b3261e", open: "#4f6478" };
const STATUS_ICON = { supported: "✓", misleading: "!", false: "✕", open: "?" };

function attr(s) { return escapeHtml(s); }
function tr(lang) { return T[lang === "en" ? "en" : "he"]; }
function badge(status, t, big) {
    const st = STATUS_COLOR[status] ? status : "open";
    return `<span class="badge${big ? " badge--big" : ""}" style="--c:${STATUS_COLOR[st]}"><span class="badge-i" aria-hidden="true">${STATUS_ICON[st]}</span>${escapeHtml(t.st[st])}</span>`;
}
function fmtDate(v) { return v ? escapeHtml(String(v).slice(0, 10)) : ""; }

function shell({ lang, title, description, canonical, body, jsonLd, noindex, script }) {
    const t = tr(lang);
    const he = lang !== "en";
    const url = canonical ? SITE_ORIGIN + canonical : null;
    const ld = jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).split("<").join("\\u003c")}</script>` : "";
    return `<!DOCTYPE html>
<html lang="${he ? "he" : "en"}" dir="${he ? "rtl" : "ltr"}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${attr(description)}">
<meta name="robots" content="${noindex ? "noindex, nofollow" : "index, follow, max-snippet:-1"}">
${url ? `<link rel="canonical" href="${attr(url)}">` : ""}
<meta name="theme-color" content="#064C77">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Enhanced Truth · HIVE">
<meta property="og:title" content="${attr(title)}">
<meta property="og:description" content="${attr(description)}">
${url ? `<meta property="og:url" content="${attr(url)}">` : ""}
<meta property="og:image" content="${OG_IMAGE}">
<meta property="og:locale" content="${he ? "he_IL" : "en_US"}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${attr(title)}">
<meta name="twitter:description" content="${attr(description)}">
<meta name="twitter:image" content="${OG_IMAGE}">
${ld}
<style>
:root{--bg:#F3F1EE;--fg:#16202a;--muted:#5d6b78;--line:#dedad3;--card:#fff;--navy:#064C77;--gold:#e8b64c}
@media (prefers-color-scheme:dark){:root{--bg:#111316;--fg:#e8eaed;--muted:#9aa5b1;--line:#2b3038;--card:#1c1f24;--navy:#4db8e8}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Arial,"Noto Sans Hebrew",sans-serif}
a{color:var(--navy)}
.wrap{max-width:720px;margin:0 auto;padding:0 16px 56px}
header.top{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;padding:18px 0 14px;border-bottom:1px solid var(--line);margin-bottom:20px}
.brand{font-weight:800;letter-spacing:.5px;font-size:1.15rem;color:var(--navy);text-decoration:none}
.brand small{font-weight:500;color:var(--muted);letter-spacing:0;margin-inline-start:6px;font-size:.8rem}
header.top nav{margin-inline-start:auto;display:flex;gap:14px;font-size:.9rem}
h1{font-size:1.5rem;line-height:1.3;margin:0 0 6px}
h2{font-size:1.05rem;margin:28px 0 10px}
.muted{color:var(--muted)}.small{font-size:.86rem}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:14px 0}
.post blockquote{margin:10px 0 8px;padding-inline-start:12px;border-inline-start:3px solid var(--line);color:var(--fg)}
.badge{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font-weight:700;font-size:.85rem;color:#fff;background:var(--c)}
.badge--big{font-size:1.05rem;padding:6px 14px}
.badge-i{display:inline-grid;place-items:center;width:1.25em;height:1.25em;border-radius:50%;background:rgba(255,255,255,.22);font-size:.85em}
.claim{border-inline-start:5px solid var(--c)}
.claim-text{font-size:1.15rem;font-weight:650;line-height:1.45;margin:10px 0 4px}
.meta{display:flex;gap:10px;flex-wrap:wrap;align-items:center;font-size:.82rem;color:var(--muted);margin-top:8px}
.chip{border:1px solid var(--line);border-radius:999px;padding:1px 9px;white-space:nowrap;display:inline-block}
.chip--fix{border-color:#a86400;color:#a86400;font-weight:600}
ul.src{list-style:none;margin:6px 0 0;padding:0}
ul.src li{padding:8px 0;border-top:1px solid var(--line);font-size:.92rem}
ul.src li:first-child{border-top:0}
.tag{font-size:.72rem;font-weight:700;border-radius:4px;padding:1px 6px;margin-inline-end:6px;border:1px solid currentColor}
.tag--supports{color:#1f7a3d}.tag--contradicts{color:#b3261e}.tag--context{color:var(--muted)}
.q{display:block;color:var(--muted);font-size:.86rem;margin-top:2px}
details{margin-top:10px}summary{cursor:pointer;font-weight:600;font-size:.92rem}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--navy);background:var(--navy);color:#fff;font:inherit;font-weight:650;text-decoration:none;cursor:pointer}
.btn--ghost{background:transparent;color:var(--navy)}
.btn--wa{background:#128c4a;border-color:#128c4a}
.row{display:flex;gap:8px;flex-wrap:wrap}
.share{position:sticky;bottom:0;background:var(--bg);border-top:1px solid var(--line);padding:10px 0;margin-top:26px}
.share .row .btn{flex:1 1 auto}
form.appeal{display:none;margin-top:12px}form.appeal.open{display:block}
input,textarea,select{width:100%;font:inherit;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--fg);margin:5px 0}
textarea{min-height:90px}
.msg{font-size:.9rem;margin-top:8px}.msg.err{color:#b3261e}.msg.ok{color:#1f7a3d}
.list a.item{display:block;text-decoration:none;color:inherit}
.bar{height:8px;border-radius:4px;background:var(--navy);min-width:4px}
table{width:100%;border-collapse:collapse;font-size:.86rem}td,th{padding:6px 8px;border-bottom:1px solid var(--line);text-align:start;vertical-align:top}
footer{margin-top:34px;padding-top:14px;border-top:1px solid var(--line);font-size:.84rem;color:var(--muted)}
</style>
</head>
<body>
<div class="wrap">
<header class="top">
  <a class="brand" href="/arena${he ? "" : "?lang=en"}">${t.brand}<small>${escapeHtml(t.by)}</small></a>
  <nav><a href="/arena${he ? "" : "?lang=en"}">${escapeHtml(t.all)}</a><a href="/arena/method${he ? "" : "?lang=en"}">${escapeHtml(t.method)}</a></nav>
</header>
${body}
<footer>${escapeHtml(t.footer)} · <a href="${APP_ORIGIN}">HIVE</a></footer>
</div>
${script ? `<script>${script}</script>` : ""}
</body>
</html>`;
}

function html(body, status = 200, cache = "public, max-age=60") {
    return new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": cache } });
}

function sourceList(sources, t) {
    if (!sources || !sources.length) return `<p class="muted small">${escapeHtml(t.noSources)}</p>`;
    return `<ul class="src">` + sources.map(s => {
        const stance = ["supports", "contradicts", "context"].includes(s.stance) ? s.stance : "context";
        return `<li><span class="tag tag--${stance}">${escapeHtml(t.stance[stance])}</span>` +
            `<a href="${attr(s.url)}" target="_blank" rel="noopener nofollow ugc" data-src>${escapeHtml(s.title || s.url)}</a>` +
            (s.quality === "primary" ? ` <span class="chip small">${escapeHtml(t.primary)}</span>` : "") +
            (s.independence === "independent" ? ` <span class="chip small">${escapeHtml(t.independent)}</span>` : "") +
            (s.quote ? `<span class="q">“${escapeHtml(s.quote)}”</span>` : "") + `</li>`;
    }).join("") + `</ul>`;
}

function leadClaim(c) {
    return c.claims.find(x => x.status === "false") || c.claims.find(x => x.status === "misleading") || c.claims[0];
}

// ── /arena/c/:slug ───────────────────────────────────────────────
export async function arenaCasePage(slug, env, request, ctx) {
    const url = new URL(request.url);
    const c = await loadCase(env.DB, slug);
    if (!c || c.state !== "published" || !c.claims.length) {
        const t = tr(url.searchParams.get("lang"));
        return html(shell({ lang: url.searchParams.get("lang") || "he", title: t.notFound, description: t.tagline, noindex: true,
            body: `<h1>${escapeHtml(t.notFound)}</h1><p><a href="/arena">${escapeHtml(t.all)}</a></p>` }), 404);
    }
    const lang = c.language === "en" ? "en" : "he";
    const t = tr(lang);
    const lead = leadClaim(c);
    const canonical = `/arena/c/${encodeURIComponent(c.slug)}`;

    // Count a reader once per page load; link previews and crawlers are not readers.
    if (!isBotUserAgent(request.headers.get("User-Agent"))) {
        const ref = url.searchParams.get("r");
        const work = (async () => {
            await env.DB.prepare(`UPDATE arena_cases SET views = views + 1 WHERE id = ?`).bind(c.id).run().catch(() => {});
            await bumpEvent(env.DB, c.id, "view");
            if (SHARE_CHANNELS.includes(ref)) await bumpEvent(env.DB, c.id, "arrival", ref);
        })();
        if (ctx && ctx.waitUntil) ctx.waitUntil(work); else await work;
    }

    const title = `${t.st[lead.status]}: “${lead.claim_text}” — ${c.author_name}`;
    const description = (lead.summary || t.stPlain[lead.status]) + " · " + t.disagree;

    const claimsHtml = c.claims.map(cl => {
        const color = STATUS_COLOR[cl.status] || STATUS_COLOR.open;
        const corrected = (cl.revisions || []).length > 0;
        const appealUrl = `${APP_ORIGIN}#q=${encodeURIComponent(cl.claim_text)}&mode=factcheck&arena=${encodeURIComponent(cl.id)}`;
        const revs = (cl.revisions || []).map(r =>
            `<li>${escapeHtml(t.rev(r.revision))} · ${fmtDate(r.created_at)} · ${escapeHtml(t.st[r.status_before] || r.status_before || "")} → <strong>${escapeHtml(t.st[r.status_after] || r.status_after)}</strong><span class="q">${escapeHtml(r.reason || "")}</span></li>`).join("");
        const appeals = (cl.appeals || []).map(a => {
            const label = a.state === "upheld" ? t.appealUpheld : a.state === "rejected" ? t.appealRejected : t.appealPending;
            return `<li><strong>${escapeHtml(label)}</strong> · ${fmtDate(a.created_at)} · ${escapeHtml(t.appealSrc((a.sources || []).length))}` +
                (a.state !== "pending" && a.argument ? `<span class="q">${escapeHtml(a.argument)}</span>` : "") +
                (a.resolution_note ? `<span class="q"><strong>${escapeHtml(t.resolution)}:</strong> ${escapeHtml(a.resolution_note)}</span>` : "") +
                sourceList(a.sources, t) + `</li>`;
        }).join("");
        return `
<section class="card claim" style="--c:${color}" id="${attr(cl.id)}">
  ${badge(cl.status, t, true)}
  <p class="claim-text">“${escapeHtml(cl.claim_text)}”</p>
  <p class="muted small">${escapeHtml(t.stPlain[cl.status] || "")}</p>
  ${cl.summary ? `<p><strong>${escapeHtml(t.why)}:</strong> ${escapeHtml(cl.summary)}</p>` : ""}
  ${cl.what_would_change ? `<p class="small"><strong>${escapeHtml(t.change)}:</strong> ${escapeHtml(cl.what_would_change)}</p>` : ""}
  <div class="meta">
    <span class="chip">${escapeHtml(t.rev(cl.revision))}</span>
    ${corrected ? `<span class="chip chip--fix">${escapeHtml(t.corrected)}</span>` : ""}
    ${cl.resilience > 0 ? `<span class="chip">${escapeHtml(t.survived(cl.resilience))}</span>` : ""}
  </div>
  <details open><summary>${escapeHtml(t.sources)} (${(cl.sources || []).length})</summary>${sourceList(cl.sources, t)}</details>
  ${revs ? `<details><summary>${escapeHtml(t.history)}</summary><ul class="src">${revs}</ul></details>` : ""}
  ${appeals ? `<details><summary>${escapeHtml(t.appeals)} (${cl.appeals.length})</summary><ul class="src">${appeals}</ul></details>` : ""}
  <div style="margin-top:14px">
    <strong>${escapeHtml(t.disagree)}</strong> <span class="muted small">${escapeHtml(t.disagreeSub)}</span>
    <div class="row" style="margin-top:8px">
      <a class="btn" href="${attr(appealUrl)}" data-appeal-open>${escapeHtml(t.appealAi)}</a>
      <button class="btn btn--ghost" type="button" data-appeal-toggle="${attr(cl.id)}">${escapeHtml(t.appealForm)}</button>
    </div>
    <form class="appeal" data-claim="${attr(cl.id)}">
      <textarea name="argument" maxlength="1500" required placeholder="${attr(t.fArg)}"></textarea>
      <label class="small muted">${escapeHtml(t.fProposed)}
        <select name="proposed_status"><option value="">—</option>${["supported", "misleading", "false", "open"].map(s => `<option value="${s}">${escapeHtml(t.st[s])}</option>`).join("")}</select>
      </label>
      <div data-rows>
        <input name="url" type="url" required placeholder="${attr(t.fUrl)}"><input name="title" maxlength="160" placeholder="${attr(t.fTitle)}">
      </div>
      <div class="row" style="margin-top:6px">
        <button class="btn btn--ghost" type="button" data-add>${escapeHtml(t.fAdd)}</button>
        <button class="btn" type="submit">${escapeHtml(t.fSend)}</button>
      </div>
      <div class="msg" role="status"></div>
    </form>
  </div>
</section>`;
    }).join("");

    const who = [c.author_role, c.author_party].filter(Boolean).map(escapeHtml).join(" · ");
    const body = `
<article>
  <section class="card post">
    <div class="small muted">${escapeHtml(t.post)}${c.post_date ? " · " + fmtDate(c.post_date) : ""}</div>
    <h1>${escapeHtml(c.author_name)}</h1>
    ${who ? `<div class="muted small">${who}</div>` : ""}
    ${c.post_excerpt ? `<blockquote>${escapeHtml(c.post_excerpt)}</blockquote>` : ""}
    <a href="${attr(c.post_url)}" target="_blank" rel="noopener nofollow">${escapeHtml(t.openPost)} ↗</a>
  </section>
  ${claimsHtml}
  <div class="share" id="share">
    <div class="small muted" style="margin-bottom:6px">${escapeHtml(t.share)}</div>
    <div class="row">
      <button class="btn btn--wa" type="button" data-share="whatsapp">WhatsApp</button>
      <button class="btn btn--ghost" type="button" data-share="x">X</button>
      <button class="btn btn--ghost" type="button" data-share="facebook">Facebook</button>
      <button class="btn btn--ghost" type="button" data-share="telegram">Telegram</button>
      <button class="btn btn--ghost" type="button" data-share="copy">${escapeHtml(t.copy)}</button>
      <button class="btn btn--ghost" type="button" data-share="native" hidden>${escapeHtml(t.more)}</button>
    </div>
  </div>
</article>`;

    const jsonLd = {
        "@context": "https://schema.org", "@type": "ClaimReview",
        url: SITE_ORIGIN + canonical,
        datePublished: String(c.published_at || "").slice(0, 10),
        claimReviewed: lead.claim_text,
        author: { "@type": "Organization", name: "Enhanced Truth · HIVE", url: SITE_ORIGIN + "/arena" },
        itemReviewed: { "@type": "Claim", author: { "@type": "Person", name: c.author_name }, appearance: { "@type": "CreativeWork", url: c.post_url }, datePublished: c.post_date || undefined },
        reviewRating: { "@type": "Rating", alternateName: t.st[lead.status] }
    };

    const cfg = {
        id: c.id, base: SITE_ORIGIN + canonical,
        text: `${t.st[lead.status]}: “${lead.claim_text}” — ${c.author_name}.\n${t.shareTail}`,
        ok: t.fOk, copied: t.copied, urlPh: t.fUrl, titlePh: t.fTitle
    };
    return html(shell({ lang, title, description, canonical, body, jsonLd, script: caseScript(cfg) }));
}

function caseScript(cfg) {
    return `
const A=${JSON.stringify(cfg).split("<").join("\\u003c")};
function ev(kind,channel){try{const b=JSON.stringify({case_id:A.id,kind,channel:channel||""});
 if(navigator.sendBeacon){navigator.sendBeacon("/api/arena/event",new Blob([b],{type:"application/json"}));}
 else{fetch("/api/arena/event",{method:"POST",headers:{"Content-Type":"application/json"},body:b,keepalive:true});}}catch(e){}}
function link(ch){return A.base+"?r="+ch;}
const nat=document.querySelector('[data-share="native"]');if(nat&&navigator.share)nat.hidden=false;
document.querySelectorAll("[data-share]").forEach(b=>b.addEventListener("click",async()=>{
 const ch=b.dataset.share,u=link(ch),t=A.text;ev("share",ch);
 if(ch==="whatsapp")window.open("https://wa.me/?text="+encodeURIComponent(t+" "+u),"_blank","noopener");
 else if(ch==="x")window.open("https://twitter.com/intent/tweet?text="+encodeURIComponent(t)+"&url="+encodeURIComponent(u),"_blank","noopener");
 else if(ch==="facebook")window.open("https://www.facebook.com/sharer/sharer.php?u="+encodeURIComponent(u),"_blank","noopener");
 else if(ch==="telegram")window.open("https://t.me/share/url?url="+encodeURIComponent(u)+"&text="+encodeURIComponent(t),"_blank","noopener");
 else if(ch==="native"){try{await navigator.share({text:t,url:u});}catch(e){}}
 else{try{await navigator.clipboard.writeText(t+" "+u);const o=b.textContent;b.textContent=A.copied;setTimeout(()=>b.textContent=o,1500);}catch(e){}}
}));
document.querySelectorAll("a[data-src]").forEach(a=>a.addEventListener("click",()=>ev("source_click")));
document.querySelectorAll("[data-appeal-open]").forEach(a=>a.addEventListener("click",()=>ev("appeal_open")));
document.querySelectorAll("[data-appeal-toggle]").forEach(b=>b.addEventListener("click",()=>{
 const f=document.querySelector('form.appeal[data-claim="'+b.dataset.appealToggle+'"]');
 if(f&&!f.classList.contains("open")){f.classList.add("open");ev("appeal_open");f.querySelector("textarea").focus();}else if(f){f.classList.remove("open");}
}));
document.querySelectorAll("form.appeal").forEach(f=>{
 f.querySelector("[data-add]").addEventListener("click",()=>{
  const rows=f.querySelector("[data-rows]");if(rows.querySelectorAll('input[name="url"]').length>=6)return;
  const u=document.createElement("input");u.name="url";u.type="url";u.placeholder=A.urlPh;
  const n=document.createElement("input");n.name="title";n.maxLength=160;n.placeholder=A.titlePh;rows.append(u,n);});
 f.addEventListener("submit",async e=>{e.preventDefault();
  const msg=f.querySelector(".msg");msg.className="msg";msg.textContent="…";
  const urls=[...f.querySelectorAll('input[name="url"]')],titles=[...f.querySelectorAll('input[name="title"]')];
  const sources=urls.map((u,i)=>({url:u.value.trim(),title:(titles[i]&&titles[i].value.trim())||""})).filter(s=>s.url);
  const body={claim_id:f.dataset.claim,argument:f.argument.value,proposed_status:f.proposed_status.value||null,sources};
  try{const r=await fetch("/api/arena/appeal",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   const d=await r.json().catch(()=>({}));
   if(r.ok){msg.className="msg ok";msg.textContent=A.ok;f.querySelector('button[type="submit"]').disabled=true;}
   else{msg.className="msg err";msg.textContent=d.error||"Error";}
  }catch(err){msg.className="msg err";msg.textContent="Network error";}
 });
});`;
}

// ── /arena ───────────────────────────────────────────────────────
export async function arenaIndexPage(env, url) {
    const lang = url.searchParams.get("lang") === "en" ? "en" : "he";
    const t = tr(lang);
    const cases = await listPublished(env.DB, 40);
    const balance = await partyBalance(env.DB);
    const max = Math.max(1, ...balance.map(b => b.cases));
    const items = cases.map(c => {
        const lead = c.claims.find(x => x.status === "false") || c.claims.find(x => x.status === "misleading") || c.claims[0];
        if (!lead) return "";
        return `<a class="item card claim" style="--c:${STATUS_COLOR[lead.status] || STATUS_COLOR.open}" href="/arena/c/${encodeURIComponent(c.slug)}">
  ${badge(lead.status, t)}
  <p class="claim-text">“${escapeHtml(lead.claim_text)}”</p>
  <div class="meta"><span>${escapeHtml(c.author_name || "")}${c.author_party ? " · " + escapeHtml(c.author_party) : ""}</span><span>${fmtDate(c.published_at)}</span>
  ${c.appeal_count ? `<span class="chip">${escapeHtml(t.appeals)}: ${c.appeal_count}</span>` : ""}
  ${lead.resilience ? `<span class="chip">${escapeHtml(t.survived(lead.resilience))}</span>` : ""}</div>
</a>`;
    }).join("");
    const bal = balance.length ? `<h2>${escapeHtml(t.balance)}</h2><p class="muted small">${escapeHtml(t.balanceSub)}</p>
<div class="card"><table>${balance.map(b => `<tr><td style="width:40%">${escapeHtml(b.party)}</td><td><div class="bar" style="width:${Math.round(b.cases / max * 100)}%"></div></td><td style="width:3em">${b.cases}</td></tr>`).join("")}</table></div>` : "";
    const body = `<h1>${escapeHtml(t.brand)}</h1><p class="muted">${escapeHtml(t.tagline)}</p>
<h2>${escapeHtml(t.recent)}</h2><div class="list">${items || `<p class="muted">${escapeHtml(t.none)}</p>`}</div>${bal}`;
    return html(shell({ lang, title: `${t.brand} — ${t.tagline}`, description: t.tagline, canonical: "/arena", body }));
}

// ── /arena/method ────────────────────────────────────────────────
export function arenaMethodPage(url) {
    const lang = url.searchParams.get("lang") === "en" ? "en" : "he";
    const t = tr(lang);
    const he = lang === "he";
    const rows = ["supported", "misleading", "false", "open"].map(s => `<tr><td style="white-space:nowrap">${badge(s, t)}</td><td>${escapeHtml(t.stPlain[s])}</td></tr>`).join("");
    const body = he ? `
<h1>איך הזירה עובדת</h1>
<h2>מה נבדק</h2>
<p>פוסטים ציבוריים של נבחרי ציבור ושל מי שמשפיע על הדיון הציבורי. פוסט נבחר לפי שני דברים בלבד: כמה אנשים ראו אותו, והאם יש בו טענה עובדתית שאפשר לבדוק. הכללים זהים לכל המפלגות, ומאזן הבדיקות לפי מפלגה מפורסם בדף הראשי.</p>
<p>רק עובדות נבדקות. דעה, הערכה או תחזית אינן "שקר" ואינן מקבלות פסק דין.</p>
<h2>הסטטוסים</h2><div class="card"><table>${rows}</table></div>
<p>"שקרי" הוא הדבר החמור ביותר שהזירה אומרת, ולכן הרף שלו הגבוה ביותר: שני מקורות בלתי תלויים שסותרים את הטענה, ולפחות אחד מהם ראשוני. בלי זה הסטטוס נשאר "פתוח", גם אם שלושה מודלים בטוחים.</p>
<h2>איך נקבע פסק דין</h2>
<p>כמה מודלי AI בודקים את הטענה בנפרד: אחד מחפש ראיות, אחד תוקף את המסקנה, ואחד מחפש סתירות. הסכמה ביניהם אינה הוכחה, כי הם למדו מאותם טקסטים. מה שקובע הוא המקורות שאפשר לפתוח ולקרוא. עורך אנושי קורא כל בדיקה לפני הפרסום.</p>
<h2>ערעור</h2>
<p>כל אחד יכול לערער על כל פסק דין, בתנאי אחד: להביא מקור מקושר שעוד לא מופיע בבדיקה. אפשר לחבר את הבינות שלך ב-HIVE, להריץ בדיקה משלך ולהגיש אותה. ערעור שמתקבל משנה את הסטטוס, והשינוי נשאר גלוי עם תג "תוקן". ערעור שנדחה מוצג גם הוא, עם הנימוק, ומעלה את מספר הערעורים שפסק הדין עמד בהם.</p>
<h2>טעינו?</h2><p>הגישו ערעור. תיקון גלוי עדיף על טעות שקטה.</p>` : `
<h1>How the arena works</h1>
<h2>What gets checked</h2>
<p>Public posts by elected officials and people who shape public debate. A post is picked on two things only: how many people saw it, and whether it holds a factual claim that can be checked. The rules are the same for every party, and the balance of checks by party is published on the front page.</p>
<p>Only facts are checked. An opinion, a judgment or a forecast is not a "lie" and gets no verdict.</p>
<h2>The statuses</h2><div class="card"><table>${rows}</table></div>
<p>"False" is the strongest thing this site says, so it has the highest bar: two independent sources contradicting the claim, at least one of them primary. Without that the status stays "open", even when three models are sure.</p>
<h2>How a verdict is reached</h2>
<p>Several AI models check the claim separately: one looks for evidence, one attacks the conclusion, one looks for contradictions. Their agreement is not proof, since they learned from the same text. What decides is sources you can open and read. A human editor reads every check before it is published.</p>
<h2>Appeals</h2>
<p>Anyone can appeal any verdict on one condition: bring a linked source that is not already in the check. You can connect your own AIs in HIVE, run your own check and file it. An upheld appeal changes the status, and the change stays visible with a "Corrected" tag. A rejected appeal is shown too, with the reason, and raises the count of appeals the verdict has survived.</p>
<h2>Did we get it wrong?</h2><p>File an appeal. A visible correction beats a quiet mistake.</p>`;
    return html(shell({ lang, title: `${t.method} — ${t.brand}`, description: t.tagline, canonical: "/arena/method", body }), 200, "public, max-age=600");
}

// ── /arena/submit ────────────────────────────────────────────────
export function arenaSubmitPage() {
    const body = `
<h1>שליחת בדיקה לזירה</h1>
<p class="muted">הטענות הגיעו מהבדיקה שהרצת ב-HIVE. הוסף את פרטי הפוסט ושלח לעיון. הבדיקה מתפרסמת רק אחרי שעורך קרא אותה.</p>
<div id="claims" class="card muted">טוען…</div>
<form id="f" class="card" hidden>
  <label>קישור לפוסט המקורי<input name="post_url" type="url" required placeholder="https://"></label>
  <label>פלטפורמה<select name="post_platform"><option value="x">X</option><option value="facebook">Facebook</option><option value="instagram">Instagram</option><option value="telegram">Telegram</option><option value="tiktok">TikTok</option><option value="youtube">YouTube</option><option value="other">אחר</option></select></label>
  <label>תאריך הפוסט<input name="post_date" type="date"></label>
  <label>מי פרסם<input name="author_name" required maxlength="80"></label>
  <label>תפקיד<input name="author_role" maxlength="80" placeholder="חבר/ת כנסת, שר/ה…"></label>
  <label>מפלגה<input name="author_party" required maxlength="80"></label>
  <label>ציטוט קצר מהפוסט (עד 500 תווים)<textarea name="post_excerpt" maxlength="500"></textarea></label>
  <label>חשיפה משוערת (צפיות / שיתופים)<input name="reach_estimate" type="number" min="0"></label>
  <label>למה הפוסט הזה נבחר<textarea name="selection_note" maxlength="600" placeholder="חשיפה גבוהה, טענה עובדתית שאפשר לבדוק"></textarea></label>
  <label>שפת הדף<select name="language"><option value="he">עברית</option><option value="en">English</option></select></label>
  <button class="btn" type="submit">שלח לעיון</button>
  <div class="msg" id="m" role="status"></div>
</form>`;
    const script = `
const q=new URLSearchParams(location.search),id=q.get("id"),tok=q.get("token"),box=document.getElementById("claims"),f=document.getElementById("f"),m=document.getElementById("m");
const L={supported:"נתמך",misleading:"מטעה",false:"שקרי",open:"פתוח — לא הוכרע"};
function esc(s){const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML;}
(async()=>{
 if(!id||!tok){box.innerHTML='כדי לשלוח בדיקה: הרץ Fact-check ב-<a href="${APP_ORIGIN}">HIVE</a> ולחץ "שלח לזירה".';return;}
 try{const r=await fetch("/api/arena/case/"+encodeURIComponent(id)+"?token="+encodeURIComponent(tok));const d=await r.json();
  if(!r.ok){box.textContent="הטיוטה לא נמצאה.";return;}
  box.classList.remove("muted");
  box.innerHTML=d.case.claims.map(c=>'<p><strong>'+esc(L[c.status]||c.status)+'</strong> · '+esc(c.claim_text)+' <span class="muted small">('+(c.sources||[]).length+' מקורות)</span>'+(c.gate_reason?'<br><span class="small" style="color:#a86400">הסטטוס הוגבל: '+esc(c.gate_reason)+'</span>':'')+'</p>').join("");
  if(d.case.state==="draft")f.hidden=false;else box.insertAdjacentHTML("beforeend",'<p class="msg ok">הבדיקה כבר נשלחה לעיון.</p>');
 }catch(e){box.textContent="שגיאת רשת.";}
})();
f.addEventListener("submit",async e=>{e.preventDefault();m.className="msg";m.textContent="…";
 const b=Object.fromEntries(new FormData(f).entries());b.token=tok;
 try{const r=await fetch("/api/arena/case/"+encodeURIComponent(id),{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)});
  const d=await r.json().catch(()=>({}));
  if(r.ok){m.className="msg ok";m.textContent="נשלח לעיון. הבדיקה תתפרסם אחרי אישור עורך.";f.querySelector("button").disabled=true;}
  else{m.className="msg err";m.textContent=d.error||"שגיאה";}
 }catch(err){m.className="msg err";m.textContent="שגיאת רשת";}
});`;
    return html(shell({ lang: "he", title: "שליחת בדיקה — Enhanced Truth", description: "שליחת בדיקה לזירה", noindex: true, body, script }), 200, "no-store");
}

// ── /arena/admin ─────────────────────────────────────────────────
// A static page: it holds nothing until the editor key is typed in, and every
// action goes through POST /api/arena/admin, which checks the key again.
export function arenaAdminPage() {
    const body = `
<h1>עריכה ופיילוט</h1>
<div class="card"><label>מפתח עורך<input id="k" type="password" autocomplete="off"></label>
<div class="row"><button class="btn" id="load" type="button">טען תור</button><button class="btn btn--ghost" id="stats" type="button">נתוני פיילוט</button></div>
<div class="msg" id="m" role="status"></div></div>
<div id="out"></div>`;
    const script = `
const k=document.getElementById("k"),out=document.getElementById("out"),m=document.getElementById("m");
try{k.value=sessionStorage.getItem("arena_key")||"";}catch(e){}
const L={supported:"נתמך",misleading:"מטעה",false:"שקרי",open:"פתוח"};
function esc(s){const d=document.createElement("div");d.textContent=s==null?"":s;return d.innerHTML;}
function safeUrl(u){return /^https?:\\/\\//i.test(u||"")?esc(u):"#";}
async function api(body){try{sessionStorage.setItem("arena_key",k.value);}catch(e){}
 const r=await fetch("/api/arena/admin",{method:"POST",headers:{"Content-Type":"application/json","X-Arena-Key":k.value},body:JSON.stringify(body)});
 const d=await r.json().catch(()=>({}));if(!r.ok){m.className="msg err";m.textContent=(d.error||"שגיאה")+(d.reason?" — "+d.reason:"");throw new Error("api");}
 m.className="msg ok";m.textContent="בוצע";return d;}
function srcs(list){return "<ul class='src'>"+(list||[]).map(s=>"<li><span class='tag tag--"+esc(s.stance)+"'>"+esc(s.stance)+"</span><a target='_blank' rel='noopener' href='"+safeUrl(s.url)+"'>"+esc(s.title||s.url)+"</a> <span class='small muted'>"+esc(s.independence)+" · "+esc(s.quality)+"</span></li>").join("")+"</ul>";}
async function queue(){const d=await api({action:"queue"});
 let h="<h2>בדיקות ממתינות ("+d.cases.length+")</h2>";
 for(const c of d.cases){h+="<div class='card'><strong>"+esc(c.author_name)+"</strong> · "+esc(c.author_party)+" · <a target='_blank' rel='noopener' href='"+safeUrl(c.post_url)+"'>פוסט</a><div class='small muted'>"+esc(c.selection_note||"")+(c.reach_estimate?" · חשיפה "+c.reach_estimate:"")+"</div>";
  for(const cl of c.claims){h+="<p><strong>"+esc(L[cl.status])+"</strong> (הוצע: "+esc(L[cl.proposed_status]||"")+") · "+esc(cl.claim_text)+(cl.gate_reason?"<br><span class='small' style='color:#a86400'>"+esc(cl.gate_reason)+"</span>":"")+"<br><span class='small'>"+esc(cl.summary||"")+"</span></p>"+srcs(cl.sources);}
  h+="<div class='row'><button class='btn' data-a='publish' data-id='"+esc(c.id)+"'>פרסם</button><button class='btn btn--ghost' data-a='reject' data-id='"+esc(c.id)+"'>דחה</button></div></div>";}
 h+="<h2>ערעורים ממתינים ("+d.appeals.length+")</h2>";
 for(const a of d.appeals){h+="<div class='card'><div class='small muted'>"+esc(a.author_name)+" · סטטוס נוכחי: "+esc(L[a.claim_status])+(a.proposed_status?" · מבוקש: "+esc(L[a.proposed_status]):"")+"</div><p>"+esc(a.claim_text)+"</p><p><strong>טיעון:</strong> "+esc(a.argument)+"</p>"+srcs(a.sources)+(a.panel?"<p class='small muted'>בדיקת המערער: "+esc(a.panel.status)+" · "+esc((a.panel.engines||[]).join(", "))+"</p>":"")+
  "<textarea data-note placeholder='נימוק ההכרעה (יוצג בפומבי)'></textarea><select data-st><option value='open'>פתוח</option><option value='supported'>נתמך</option><option value='misleading'>מטעה</option><option value='false'>שקרי</option></select>"+
  "<div class='row'><button class='btn' data-r='upheld' data-id='"+esc(a.id)+"'>קבל ושנה סטטוס</button><button class='btn btn--ghost' data-r='rejected' data-id='"+esc(a.id)+"'>דחה</button><button class='btn btn--ghost' data-r='hidden' data-id='"+esc(a.id)+"'>הסתר (ספאם)</button></div></div>";}
 out.innerHTML=h;}
async function stats(){const d=await api({action:"stats"});const t=d.totals;
 let h="<h2>סה\\"כ</h2><div class='card'><table><tr><th>צפיות</th><th>הגיעו משיתוף</th><th>שיתופים</th><th>שיעור שיתוף</th><th>K</th><th>ערעורים</th></tr><tr><td>"+t.views+"</td><td>"+t.arrivals+"</td><td>"+t.shares+"</td><td>"+t.share_rate+"</td><td>"+t.k_factor+"</td><td>"+t.appeals_filed+"</td></tr></table></div>";
 h+="<h2>לפי בדיקה</h2><div class='card' style='overflow:auto'><table><tr><th>מי</th><th>מפלגה</th><th>צפיות</th><th>משיתוף</th><th>שיתופים</th><th>K</th><th>פתחו ערעור</th><th>ערעורים</th><th>ערוצים</th><th></th></tr>"+d.cases.map(c=>{const x=c.metrics;return "<tr><td><a href='/arena/c/"+encodeURIComponent(c.slug)+"'>"+esc(c.author_name)+"</a></td><td>"+esc(c.author_party)+"</td><td>"+x.views+"</td><td>"+x.arrivals+"</td><td>"+x.shares+"</td><td>"+x.k_factor+"</td><td>"+x.appeal_opens+"</td><td>"+x.appeals_filed+"</td><td class='small'>"+esc(Object.entries(x.by_channel).map(([ch,v])=>ch+": "+v.shares+"→"+v.arrivals).join(" · "))+"</td><td><button class='btn btn--ghost' data-a='withdraw' data-id='"+esc(c.id)+"'>הסר</button></td></tr>";}).join("")+"</table></div>";
 h+="<h2>מאזן לפי מפלגה</h2><div class='card'><table>"+d.balance.map(b=>"<tr><td>"+esc(b.party)+"</td><td>"+b.cases+"</td></tr>").join("")+"</table></div>";
 out.innerHTML=h;}
document.getElementById("load").addEventListener("click",()=>queue().catch(()=>{}));
document.getElementById("stats").addEventListener("click",()=>stats().catch(()=>{}));
out.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;
 try{if(b.dataset.a){await api({action:b.dataset.a,case_id:b.dataset.id});if(b.dataset.a==="withdraw")await stats();else await queue();}
  else if(b.dataset.r){const card=b.closest(".card");await api({action:"resolve_appeal",appeal_id:b.dataset.id,outcome:b.dataset.r,note:card.querySelector("[data-note]").value,new_status:card.querySelector("[data-st]").value});await queue();}
 }catch(err){}});`;
    return html(shell({ lang: "he", title: "עריכה — Enhanced Truth", description: "עריכה", noindex: true, body, script }), 200, "no-store");
}
