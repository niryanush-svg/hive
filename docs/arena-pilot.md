# Enhanced Truth: pilot kit

What the pilots are for: finding out whether a checked post travels, and whether people who disagree come to argue with sources. Nothing here is a forecast. The thresholds below are starting guesses, written down before the first run so the results cannot move them.

## What is built

| Piece | Where |
|---|---|
| Public case page: post, claims, verdicts, sources, history, appeals, share bar | `/arena/c/<slug>` |
| Front page with the balance of checks by party | `/arena` |
| The rules in plain words (Hebrew default, `?lang=en`) | `/arena/method` |
| "Send to the Arena" and "File this check as my appeal" on every Fact-check result | the web app |
| Finish a draft: post link, author, party, reach | `/arena/submit` |
| Editor queue, appeal resolution, pilot numbers | `/arena/admin` (editor key) |

Not built yet, on purpose: automatic replies on social networks, a per-politician ranking, a verdict image per case (link previews use the general HIVE image), automatic re-checking of an appeal (the editor re-runs it in the app and resolves it by hand).

## Before the first case

1. Deploy (see `backend/README.md`, "Arena"): migration `0011`, `ARENA_KEY` secret, worker, web.
2. Have a lawyer read `/arena/method` and one sample case. A page that calls a named politician's statement "false" is a publication under defamation law, and an election period may add rules on campaign material. This is the one step that should not be skipped.
3. Write the selection log header (below) and decide the pilot's party list.

## The selection rule (same for every party)

A post enters the pilot when all three hold:

- it is public, by an elected official or party account;
- it is in the top posts of that account for the week by visible reach (views, shares);
- it holds at least one factual claim that a record could confirm or contradict. Opinions, forecasts and insults are skipped.

Two rules keep the sample honest:

- **Pick before checking.** Choose the week's posts first, log them, then run the checks. Every picked post is published whatever the result, including "supported" and "open". Publishing only the falsehoods would turn a check into a campaign, and the balance table on the front page would show it.
- **Equal slots.** Each pilot week takes the same number of posts from the coalition's and the opposition's largest factions (for example 2 posts from each of 6 factions). The party field on each case is mandatory, and `/arena` publishes the count per party.

Selection log, one line per post, kept before the check runs: date picked, account, party, post link, visible reach, the claim in one sentence.

## Pilot 0: dry run (2 days, 3 cases)

Goal: the mechanics work in the wild. Share each case to a handful of people you know on WhatsApp, X and Facebook.

Check by eye: the link preview shows the verdict line and the claim; the page reads well on a phone; one friendly appeal goes through from the form and one from the app with API keys; the editor page shows the views and the arrivals per channel.

## Pilot 1: does it travel? (7 days, 12 cases)

Seed every case the same way: one post from your own account per network quoting the original post with the case link (use the page's own share buttons so the link carries its channel), and one WhatsApp group. No automated replies and no posting from accounts made for the purpose: networks treat that as spam, and it would poison the numbers.

Read in `/arena/admin` → "pilot numbers":

| Number | Meaning | Starting threshold |
|---|---|---|
| K | readers brought in by shares, per reader who arrived another way | average ≥ 0.3 is worth continuing; any single case ≥ 1.0 spread by itself |
| Share rate | share presses per reader | ≥ 5% |
| Channel table | `shares → arrivals` per network | tells you where to seed in pilot 2 |
| Source clicks per reader | whether people check the evidence | ≥ 10% |

K is a floor: it counts only people who arrived through a link made by the share buttons. A link copied from the address bar is not attributed.

Also compare by verdict (do "false" cases travel more than "supported" ones?) and by side (does a check travel only among the checked politician's opponents?). The second question matters more for what the product becomes.

## Pilot 2: does the other side show up? (7 days, same cases plus 12 new)

Add one line to every seed post: "חולק? ערער עם מקורות" with the case link. If you know people on the checked side, send them the case directly.

| Number | Meaning | Starting threshold |
|---|---|---|
| Appeal rate | appeals filed per reader | ≥ 0.5% |
| Admissible share | appeals that brought a new linked source, out of appeal forms opened | ≥ 30% |
| Upheld share | appeals that changed a status | any value is fine; zero after 20 appeals suggests the arena is not persuading anyone to engage seriously, or the editor is not listening |
| Time to resolve | filing to public resolution | under 48 hours |

Resolve every appeal in public with a written reason. A rejected appeal with a good reason is content; share it.

## Pilot 3: what makes it travel? (7 days)

Alternate the wording of the seed post between cases and keep everything else equal:

- A: verdict first ("שקרי: ...").
- B: question first ("נכון או לא? בדקנו את הטענה של ...").
- C: appeal first ("חושבים שטעינו? הנה המקורות, ערערו").

Compare K and appeal rate per wording. With about 8 cases per arm this shows only large differences; treat a small gap as noise.

## Stop rules

- A "false" verdict is overturned on appeal: publish the correction the same day, pause new "false" verdicts, and read how the gate let it through before continuing.
- The balance table drifts beyond two-to-one between the sides without the selection log explaining it: stop and re-read the selection rule.
- A legal letter arrives: withdraw the case from the editor page (`withdraw`) and call the lawyer before answering.

## Editor routine (about 30 minutes a day)

1. `/arena/admin` → load the queue. Read each pending case: is every claim a fact, does each source open and say what the check says it says?
2. A status shown as capped stays capped. To raise it, add sources; the server refuses a status the sources do not carry.
3. Resolve appeals: open the appellant's sources, re-run the claim in the app's Fact-check with those sources pasted in, then accept, reject or hide, with a reason.
4. Copy the day's numbers into the pilot sheet.
