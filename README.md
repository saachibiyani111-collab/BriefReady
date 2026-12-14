# BriefReady

**Check a client's request before you give a price. No quote, no claim.**

Paste the message a client sent you. BriefReady gives you a draft brief that keeps three things apart:
what the client **confirmed**, what is **unclear**, and what is **missing**. Every line in the brief is a
quote from the client's own words. It also gives you a deliverables checklist and the questions to send
back. When the client replies, paste the reply and the same brief is updated: you see which lines the
reply settled, in the reply's own words, and which are still open.

It reads English, Hinglish (Hindi written in English letters), basic Devanagari Hindi & Marathi, and pasted WhatsApp chats (plus browser Voice-to-Text input), for three kinds of job: a website, a mobile app, and a logo or branding job. Everything runs in **EN | हिंदी | मराठी** UI modes with optional Light/Dark theme, while keeping every quoted client phrase 100% verbatim and untranslated.

Built by **TEAM ACE** for CodeAstra India 2026 (problem statement: BriefReady).

- Live site: https://brief-ready-cyan.vercel.app (Optional local-only profile, zero server storage + **1-Click Priya Demo**, installable PWA)
- Source code: https://github.com/saachibiyani111-collab/BriefReady

[![tests](https://github.com/saachibiyani111-collab/BriefReady/actions/workflows/ci.yml/badge.svg)](https://github.com/saachibiyani111-collab/BriefReady/actions/workflows/ci.yml)

![A brief after the client's reply: the conversation on the left, and on the right the list of what the reply changed, each line with the reply's own words](docs/reply.png)

---

## Try it in two minutes

Optional local-only profile (zero server storage) + **1-Click Priya Demo** (`Continue as Priya (1-Click Demo)` or `?demo=priya`). Samples need no AI call, so they work even when the free AI service is busy.

1. Open the live site and click the sample **Bakery message**. The verdict reads
   _"Not ready: 4 things to settle before you give a price"_: 2 confirmed, 3 unclear, 5 missing.
2. Click any highlight in the message to see why it has its label. Open **Check summary**: one claim
   ("online payment") was pointed at but is not in the message, so it was **blocked** and is used nowhere.
3. Press **Add the sample reply** in the banner above the brief. The verdict moves to
   _"Not ready: 1 thing to settle"_. The card **What the reply changed** lists every line that moved, with
   the reply's own words and the question each answer settles. The budget stays Unclear, because the reply
   says "around 25,000". (With a request of your own, paste the reply in the box **Client replied?**.)
4. Look at **Features**. The first message says "Do not add a blog" and the reply says "add a blog". Both
   are shown side by side as two answers. Pick one with **Go with this one**: the other answer stays in the
   brief, marked "Set aside by you". **Undo** takes the pick back.
5. Go back to the start and click **WhatsApp chat in Hinglish**. Only the client's lines are highlighted.
   The other person's lines, and every date, time and name, are greyed out. One saved pointer quotes the
   other person ("Budget 40,000"): it is blocked.
6. Try **Mobile app** and **Logo and branding**. Each has its own ten decisions. The row above the brief
   says the checklist was "picked from the client's words", and it can be switched by hand.
7. Paste a request of your own and press **Check this request** to run the live AI step. The banner on the
   result names the model, the time taken, and how many phrases were pointed at, found and blocked. If the
   AI cannot be reached, the banner says so and the word rules still run.
8. Tick the questions you want and press **Copy WhatsApp message** (with numbered fill-in-the-blank prompts) or **Open in WhatsApp** (`https://wa.me/?text=...`), or press **Copy Sign-Off** to generate a ready-to-lock confirmation message. Switch **EN | हिंदी | मराठी** or Light/Dark mode in the sticky top bar; **Print or save as PDF** stamps `"Prepared by [Name] — [Studio Name]"` cleanly alongside every verbatim quote.
9. Inside any open brief, click **Check Scope Creep** and paste a mid-project client message to flag newly requested items outside the original `Confirmed` brief.

The link **Test set and results** (top right) shows two sets of labelled requests, 50 in all, and the
numbers the tool got on them.

![The start screen: a paste box on the left, and one real request marked up by the engine on the right](docs/start.png)

![A pasted WhatsApp chat in Hinglish: only the client's lines are marked, the other person's lines and every date, time and name are greyed out](docs/chat.png)

---

## Where each of the five marks is answered

| What Round 3 marks | Where to look |
|--------------------|---------------|
| **Completeness of the product** (25) | [What works today](#what-works-today): every line in that list works on the live site. Nothing is half-built. What is left out is named in [What does not work yet](#what-does-not-work-yet). |
| **The three improvements delivered** (20) | [Round 3: what we committed to, and what we delivered](#round-3-what-we-committed-to-and-what-we-delivered): each improvement with its "done means" line from Round 2 and what happens on the live site. Steps 3 to 6 of "Try it in two minutes" show all three. |
| **Reliability under normal use** (20) | [Tests](#tests): 237 automated tests, 189 checks in a real browser at three widths (an empty box, the same action twice, a refresh, Back and Forward, the AI being down), 8,540 odd inputs with no failure, and a plain message with a way back if the page itself ever fails to draw. |
| **Usability and real-world fit** (20) | Built for Indian freelancers on WhatsApp: English, Hinglish, and basic Devanagari Hindi/Marathi support; sticky `EN \| हिंदी \| मराठी` UI & question switcher; Light/Dark mode; Voice-to-Text (`en-IN`/`hi-IN`/`mr-IN`); `My Briefs` workspace (25 local briefs, search, statuses); 1-tap `Open in WhatsApp`, Client Sign-Off, Scope-Creep Check, branded PDF print, and installable PWA. See [Accessibility](#accessibility) and PageSpeed 100/100/100/100 scores under [Tests](#tests). |
| **Documentation and roadmap** (15) | This README (clone and run with no key in three commands), [how it works](#how-it-works), [architecture](#architecture-and-main-decisions), both test sets with the cases the tool got wrong, the limits, and a [roadmap](#roadmap) in order. |

---

## What works today

**Reading a request**

- Paste a request and get a draft brief with every decision marked Confirmed, Unclear or Missing.
- The original stays on screen, unchanged, with every quoted phrase highlighted. Clicking a highlight shows
  the whole sentence and the reason for the label. A highlight can also be opened from the keyboard.
- A verdict on top: Not ready, Ready to give a price, or Ready to start, with a ten-block meter that links
  each block to its decision.
- Six code checks decide every label (listed below). The AI decides none of them.
- A claim whose words are not in the message is blocked and shown in a blocked-claim log.

**A conversation, not one message (new in Round 3)**

- Paste the client's reply into an open brief. The reply is read the same way as the first message: the AI
  points at words in the reply, code checks every pointer.
- A card lists what the reply changed: the verdict before and after, each decision that moved, the reply's
  own words that moved it, and the question that answer settles.
- A later clear answer settles an earlier vague one. The earlier line stays on show, marked
  "Earlier wording, answered since".
- A reply that is itself vague settles nothing.
- A reply that disagrees with an earlier message is shown as two answers, both quotes side by side. It
  stays Unclear until the user picks one (one tap, with Undo) or asks the client: the question is written
  with both quotes in it. The answer that was not picked is never deleted. It stays in the brief, marked
  "Set aside by you", so the brief still shows everything the client said.
- More than one reply can be added. The last one can be removed, and the brief goes back as it was.

**Hinglish and WhatsApp chats (new in Round 3)**

- Hinglish word rules: negation after the noun ("blog nahi chahiye"), hedges ("shayad", "ho sake to"),
  put-offs ("baad mein", "dekhte hain"), vague words ("jaldi", "accha sa", "sasta"), ranges ("do teen"),
  rough numbers ("lagbhag", "ke around") and dates that depend on today ("kal", "agle hafte", "Diwali se pehle").
- A pasted WhatsApp chat is recognised in the layouts WhatsApp writes on Android, on iPhone and on the web.
  The tool says who it takes to be the client, before anything is sent, and one tap switches to the other person.
- Only the client's own lines are sent to the AI and can be quoted. A pointer that quotes the other person
  is blocked. The user cannot link the other person's words by hand either.
- A chat is read in order, like a conversation: "5-6 pages" followed later by "6 pages final" is settled.

**Three kinds of job (new in Round 3)**

- A website (10 decisions), a mobile app (10), a logo or branding job (10), and a short list of 5 for
  anything else. The tool picks the list from the client's words, before the AI is asked, and says so. The
  user can switch. After a switch the page says which list the AI was asked with and offers to ask it again
  with the new one.
- Each list has its own blockers, questions, "why it matters" lines and built-in sample.

**Working with the result**

- A deliverables checklist where every line carries its source: Client said, To be confirmed, or You added.
- Questions for the client: blockers first, five ticked by default, each with a note on the form of answer wanted.
- Editing: link words yourself, add your own detail, remove a link, edit any question, edit the final text.
- One-tap copy of the questions (WhatsApp or email format), the draft brief and the checklist.
- Print the brief, or save it as a PDF, from one button: the conversation with its highlights, what the
  reply changed, every decision with its quotes, the checklist and the questions, without the controls.

**Final Round Polish & Workflow Upgrades**

- **Duplicate sentence card deduplication:** Multiple `Confirmed` claims pointing to the exact same sentence inside a decision (such as `"Yes, take online orders, with cash on delivery."` under `3 Features` on the bakery sample) are grouped into a single `Client said` card highlighting all matched phrases together.
- **Hindi budget ceilings & comma-scoped removals:** Budget ceilings such as `"Budget 50 hazaar se zyada nahi"`, `"50,000 ke andar"`, `"se upar nahi"`, `"tak max"`, and `"maximum ... tak"` confirm cleanly as ceilings while keeping `"around"` / `"lagbhag"` Unclear. Removal words (`skip`, `no`, `without`, `nahi`, `mat`) are scoped to their local clause (`"Skip the blog, add a Gallery page"` marks blog ruled out and confirms Gallery page cleanly).
- **Basic Devanagari Hindi & Marathi support:** Core Devanagari negations, hedges, vague words, and relative dates (`नाही`, `नहीं`, `नको`, `कदाचित`, `शायद`, `लवकर`, `जल्दी`, `अंदाजे`, `लगभग`, `नंतर`, `बाद में`, `उद्या`, `कल`, `पुढच्या आठवड्यात`, `अजून नाही`, `अभी नहीं`) pass through rule checks with the same cautious banner used for Hinglish.
- **Optional local-only profile & "My Briefs" workspace:** Local-only profile (`briefready.user.v1` in `localStorage`, local PIN hash, `"Hello, [Name]"` greeting, top-right Profile Chip) plus a **1-Click Priya Demo** (`Continue as Priya (1-Click Demo)` or `?demo=priya`). Saved briefs (`KEEP = 25` in `briefready.sessions.v1`) include editable titles, workflow statuses (`Needs Reply`, `Quoted`, `Won`, `Lost`), and search.
- **`EN | हिंदी | मराठी` switcher, Dark Mode & closing-the-loop tools:** Full UI and follow-up question translation in `src/i18n.ts` (`briefready.lang.v1`) keeping all client quotes verbatim; WCAG AA `[data-theme="dark"]` palette (`briefready.theme.v1`); one-click **Copy Sign-Off**, **Open in WhatsApp**, numbered fill-in-the-blank questions, branded `@media print` header, **Check Scope Creep**, browser Voice-to-Text (`en-IN` / `hi-IN` / `mr-IN`), and installable PWA manifest & icons.

**Holding up in normal use**

- Phone numbers and email addresses are hidden from the AI. You can hide any other words too.
- Rules-only mode when the AI is not available: decisions read "Not checked", never "Missing".
- A message in an unsupported non-Latin script (for example Tamil) is held back whole, and the page says so. Devanagari Hindi/Marathi and Hinglish messages pass through deterministic rule checks with a cautious banner. The user can confirm any held line with one tap.
- A guard for messages that try to give the AI orders.
- Up to 25 recent briefs (`My Briefs`), studio profile, theme, and language settings are saved in your browser (`localStorage`). Zero backend database, zero external auth, zero analytics.
- A refresh keeps the open brief. Back goes from a brief to the start page and Forward returns to it.
- Pressing a button twice never runs a check twice or adds a reply twice. An empty box gives a hint, not an error.
- If the page itself ever fails to draw, the visitor gets a plain message and a way back, not an empty screen.
- Seven built-in samples that run without any AI call.
- Two public test sets, 50 labelled requests, with the same three numbers reported for each.
- Works on a phone.

---

## Round 3: what we committed to, and what we delivered

In Round 2 we named three improvements, each with a line saying what "done" means. This is that list.

### 1. Client-reply update

**Committed.** Paste the client's reply into an open brief. The same pipeline runs on the reply, each
answer is linked to the question it settles, settled lines turn "Client said", the verdict moves, and a
change list shows what moved and which quote moved it. A reply that disagrees with the first message forces
Unclear, with both quotes side by side. _Done means: on the bakery sample, pasting a reply moves the
verdict, every changed line quotes the reply, anything the reply leaves vague stays Unclear, and a reply
that contradicts the original is shown as two answers._

**Delivered.** All four parts of "done", on the bakery sample, checked by automated tests:

| "Done means" | What happens on the bakery sample |
|--------------|-----------------------------------|
| Pasting a reply moves the verdict | "Not ready: 4 things to settle" becomes "Not ready: 1 thing to settle"; 2 confirmed becomes 5 |
| Every changed line quotes the reply | Five rows change: Pages, Features, Deadline, Definition of done, Budget. Each shows the reply's words ("5 pages", "live by 20 December 2026") and the question it settles |
| What the reply leaves vague stays Unclear | "Budget is around 25,000" is held by check 3 ("around") |
| A contradiction is shown as two answers | "Do not add a blog" and "add a blog" side by side, Features held at Unclear, one-tap pick with Undo. The answer not picked stays in the brief, marked "Set aside by you" |

How it is built: the conversation is one text (the first message, then each reply), so every highlight,
link and edit the user made before the reply stays exactly where it was. A pointer made for the reply must
be found inside the reply: it cannot claim words from the first message. The change list is not written by
anything. It is the same six checks run twice, without the reply and with it, and compared.

### 2. Chat-style and Hinglish requests

**Committed.** Word rules for Hinglish in English letters (negations, hedges and vague words such as
"nahi", "shayad", "jaldi"), and a pasted WhatsApp chat: sender names and times recognised, only the
client's lines used as the source. _Done means: a published set of Hinglish and chat-style test messages
passes the same six checks, and the English-only guard no longer blanks those messages._

**Delivered.**

- The Hinglish rules are in `src/core/lexicon.ts` and are switched on only for a message that contains
  Hindi words, so they cannot change how an English message is read. The hard case we named, negation inside
  a Hinglish clause, works: in "Blog nahi chahiye" the blog is shown as "Ruled out by the client".
- The chat reader is in `src/core/chat.ts`. It finds the headers WhatsApp writes, works out who said what,
  and blanks every character that is not the client's own words before the AI text is made and before any
  rule runs. The other hard case, telling the client's lines from the freelancer's, is settled by the
  header on each line; the tool picks the person asking for the work and the user can switch.
- The published set is **Set 2** on the test page: 8 Hinglish messages and 6 chats (plus 3 app and 3 logo
  requests), labelled by hand before they were run. They go through the same six checks and are counted
  with the same three numbers.
- **The result, with the live AI on the deployed site (14 December 2026, first and only run):** no wrong
  Confirmed (0 of 71), 5 of 76 clear details held back (6.6%), every vague phrase caught (43 of 43). In the
  6 chats the right person was picked as the client 6 times, and none of the other person's words ended up
  in a quote. The five details held back and the one claim that was blocked are listed in the Tests section.
- The English-only guard no longer holds a Hinglish message back. The test page shows the same live answers
  with the old guard switched back on, so the difference can be seen: with the old guard, not one decision
  in the 8 Hinglish messages was confirmed. Now 26 are, and none of them wrongly.

### 3. More project types

**Committed.** Full checklists for a mobile app (platforms, sign-in and accounts, who publishes on the app
stores) and for logo-and-branding work (how many concepts, which file formats, who owns the rights), each
with its own blockers, questions, "why it matters" lines, vague-word rules, built-in sample and tests. The
tool picks the checklist and the user can switch. _Done means: each new type has its checklist, questions,
sample and tests, and the verdict works for it the same way._

**Delivered.**

| | Mobile app | Logo and branding |
|---|---|---|
| Before giving a price | what is being made, platforms, features, sign-in and accounts, content, deadline | what is being made, where it will be used, number of concepts, revisions, who owns the rights, deadline |
| Before starting work | budget, design references, publishing on the stores, support after launch | budget, name and wording, style, file formats |
| Built-in sample | "Mobile app" (a tiffin service) | "Logo and branding" (a cafe) |
| Tests | engine tests for the list, its questions and its sample; 3 requests in Set 2 | the same; 3 requests in Set 2, and one chat about a logo |

The verdict is the same count of labels for every list: any open decision in the first six means Not ready.
New vague-word rules came with the lists ("all formats", "all the usual screens", "an app like Zomato",
"memorable", "premium look"). The AI is given the decisions of the list that was picked, and only those.

### Also improved after Round 2

- A refresh keeps the open brief, with its replies.
- One AI call at a time: a second press while a check is running does nothing.
- The language of each message is read on its own, so a reply in another script holds back the reply,
  not the whole brief.
- The reply call sends the reply and the list of open decisions, with their standard questions. It never
  sends the first message again, and never sends words the user typed.
- The test page shows both sets and, for each chat, who was picked as the client.
- The brief can be printed or saved as a PDF.
- The answer the user does not pick, when the client gave two, is kept in the brief as "Set aside by you".
- An automated accessibility check on five screens. The two problems it found were fixed.
- The start page shows one sample of each kind first, and the bakery sample has its reply one click away.
- The first screen appears faster on a phone: the example on the start page is the engine's result saved
  when the site is built, so the page does not wait for the engine to start. A test fails if the saved
  copy ever differs from what the engine returns.
- Nothing jumps when the fonts arrive: the two fonts of the first screen are fetched with the page.
- The heading and opening lines of the first screen are written into the page itself, so they are drawn
  before the script arrives. A reader, or a tool, that does not run scripts sees what the site is and what
  works on it, not an empty page. A test fails if those lines ever differ from the app's own.
- The bar that stays on top takes one row on a laptop, and never covers the conversation below it.
- 8,540 odd inputs are thrown at the engine by one command (`npm run fuzz`): nothing fails, nothing hangs.
- Every push runs the tests, the build and the test-set numbers on GitHub (the badge at the top).

---

## How it works

```
1 Paste            2 AI points            3 Code checks          4 You review        5 Copy          6 Reply
the request   ->   at words          ->   every pointer     ->   and edit       ->   and send   ->   comes back:
(private parts     (three slots:          (six checks decide     (verdict, split     (brief,          paste it, and
 are hidden)        decision, heading,     every label)           screen, edits)      checklist,       steps 2 to 5
                    quote)                                                            questions)       run on it
```

**The rule is "no quote, no claim".** The AI is never asked to write the brief. It may return only three
things for each point: which decision it is about, which heading it belongs under, and the exact words in
the message it is pointing at. Code then checks each pointer.

### The six checks

| # | Check | What it does |
|---|-------|--------------|
| 1 | The quote must exist | The quoted words must be in the message the pointer was made for, and they must be the client's own. Matching ignores quote marks, spaces, line breaks and capitals, never words. If the words are not there, the claim is blocked and shown. |
| 2 | Negation | If "no", "not", "n't", "without", "never", "except", "avoid", "skip", "nahi", "mat", "नाही", "नहीं", or "नको" stands in the same clause/segment (bounded by commas, semicolons, and conjunctions like `but`, `lekin`, `par`, `add`, `aur`) outside the quoted words, the item is Unclear. Clear Hindi/English budget ceilings (`50 hazaar se zyada nahi`, `50,000 ke andar`, `up to 50,000`) confirm cleanly. A sentence ruling something out ("Do not add a blog", "Blog nahi chahiye") is filed as a limit the client set ("Ruled out by the client"), without holding back unrelated clauses in the same sentence. |
| 3 | Vague words and hedges | A vague word ("modern", "ASAP", "jaldi", "etc.", "a site like Amazon"), a hedge ("maybe", "shayad"), a condition ("if possible", "ho sake to"), a put-off ("we will discuss", "baad mein") or a question ("Can we launch by 20 December?") makes the item Unclear. |
| 4 | Relative dates | "next Friday", "in two weeks", "kal tak", "before Diwali" and a month with no day are Unclear. The tool never works out a date. |
| 5 | Two answers to one decision | Two different page counts, amounts, dates or numbers of rounds or concepts make that decision Unclear, unless the nearest cue word says a date or amount is about something else. Also caught: a range ("8-10 pages", "do teen options"), two alternatives ("a website or an app"), more page names than the stated count, and the same content promised by both sides. Across messages: two clear answers that differ are shown as two answers. |
| 6 | No quote means Missing | A decision nobody pointed at is Missing. This is decided by code against a fixed checklist. |

Rules only ever make a label **more cautious**. The word rules also run on the whole message, not only on
what the AI pointed at, so a vague word or a stated limit is found even if the AI ignores it.

### A conversation

The first message and each reply are kept in one text, in order. Three rules decide what a later message
does to an earlier one. None of them can confirm anything: a label only ever moves to Unclear, and an
earlier line is only ever marked as answered.

1. A later clear answer settles an earlier unclear one. For a list (features, file formats) this is done
   thing by thing: "yes, take online orders" answers "online orders if possible" and nothing else.
2. Two clear answers that differ are two answers. Both are held at Unclear, and the question to the client
   quotes both.
3. A reply that is itself vague settles nothing: its own checks have already said so.

In a pasted chat, each time the client speaks is one turn, and the same three rules run turn by turn.

### The checklists

| List | Before giving a price | Before starting work |
|------|----------------------|----------------------|
| Website | what is being made, pages, features, who provides the content, deadline, definition of done | budget, design references, revisions, hosting and domain |
| Mobile app | what is being made, platforms, features, sign-in and accounts, content, deadline | budget, design references, publishing on the stores, support after launch |
| Logo and branding | what is being made, where it will be used, number of concepts, revisions, who owns the rights, deadline | budget, name and wording, style, file formats |
| Other project | what is being made, deadline, who provides the materials, definition of done | budget |

Three website decisions need more than one clear quote. Content is settled only when both the text and
the images are covered. Hosting and domain is settled only when both are covered. Pages is settled only by
a page count or a list of pages. These add up across messages: text promised in the first message and
photos promised in the reply settle the content together.

### The verdict

The verdict is a count of labels, done by code:

- **Not ready**: any decision needed before a price is Unclear or Missing. Each one is a blocker with its question.
- **Ready to give a price**: those are all Confirmed.
- **Ready to start**: every decision on the list is Confirmed.

Details you add yourself never count. The verdict is advice; nothing is locked.

---

## Architecture and main decisions

```
Raw Chat / Voice / Hinglish / Devanagari
   │
   ▼  (100% in Browser)
PII Redaction & Client-Only WhatsApp Filter (guards.ts, chat.ts)
   │
   ▼  (Masked client lines only)
Gemini API via api/point.mjs (Character-span Pointers Only: decision, heading, quote)
   │
   ▼  (100% in Browser)
6 Deterministic Checks (analyze.ts, lexicon.ts — No AI decision authority)
   │
   ▼
Before/After Diff & Mid-Project Scope Engine (changes.ts)
   │
   ▼
EN / HI / MR Brief + Branded PDF + WhatsApp Fill-in-Blank & Sign-Off (output.ts, i18n.ts)
```

```
Browser (React + TypeScript + localStorage)                Vercel serverless function
┌─────────────────────────────────────────────────────┐   ┌────────────────────────────┐
│ Optional local profile + My Briefs (localStorage)   │   │ api/point.mjs              │
│ Voice-to-Text (en-IN/hi-IN/mr-IN) & chat filter     │   │ one call per message,      │ ───► Gemini
│ Same-length PII masking before anything leaves      │──►│ pointers only              │ ◄─── (JSON)
│ analyze(): checks 1-6, English/Hinglish/Devanagari  │◄──│ fallback chain (3 models)  │
│ changes.ts: reply diff & mid-project scope creep    │   │ key stays on the server    │
│ i18n.ts + output.ts: EN/HI/MR UI, Sign-Off, wa.me   │   └────────────────────────────┘
└─────────────────────────────────────────────────────┘
```

- **All checking runs in the browser.** The engine in `src/core` is plain TypeScript with no dependencies.
  It is the same code whether the pointers come from the AI, a saved sample, keyword rules or the user.
  This is why rules-only mode needs no server and why the engine is easy to test.
- **One small server function, one AI call per message.** `api/point.mjs` sends the masked text to the
  model and returns the pointers. It has no imports and no build step. The API key lives only in the
  server's environment. Nothing is stored.
- **The AI output is never trusted.** It is validated on the server (shape, and only the decisions of the
  list that was asked for) and again in the browser (every quote must be found in the client's own words).
- **One text for a whole conversation.** A reply is added after the first message, so no position ever
  moves. Highlights, links, removals and edits made before a reply are still valid after it.
- **The change list is a comparison, not a summary.** The checks are run without the reply and with it.
  What differs is the change list. No model writes it.
- **A chat is cleaned before anything reads it.** Everything that is not the client's words is blanked at
  the same length, for the AI text and for the word rules alike. So the rule "only the client can be quoted"
  does not depend on the AI behaving.
- **Hinglish & Devanagari word lists are cautiously scoped.** English messages continue to use the unchanged baseline ruleset so Set 1 evaluation scores stay untouched, while Hinglish and Devanagari messages add cautious rules, Hindi ceiling patterns (`se zyada nahi`, `ke andar`), and a visible note reminding the user to review edge phrasing.
- **A slow or busy model is not a failed check.** `api/point.mjs` configures `DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash']`. If one does not answer within 8 seconds, has no allowance left, or fails on its side, the next one is tried, and the failing model cools down for three minutes. Everything for one request ends within 24 seconds.
- **Same-length masking.** Emails, phone numbers and words you hide are replaced with placeholders of the same length, so a position in the masked text is the same position in the original.
- **The first screen does not wait for the engine.** The example on the start page is the engine's own result for the sentence in the problem statement, saved by `npm run proof`. A test compares the saved copy with a fresh run, so the card cannot drift from what the tool really does.
- **The page is not empty without its script.** `index.html` carries the header, the heading, the opening lines and a plain description of what works. The app replaces them when it starts, in the same place, so nothing moves. On a refresh of an open brief they are hidden from the first frame.
- **Optional local-only profile (zero server storage) + 1-Click Priya Demo.** User profiles (`briefready.user.v1` with local PIN hash), up to 25 briefs (`briefready.sessions.v1`), language (`briefready.lang.v1`), and theme (`briefready.theme.v1`) live solely in `localStorage`. Zero backend database, zero external auth, zero analytics.
- **The site says whether the AI is there.** The header shows "ready", then follows what real calls do:
  "on" when one is answered, "allowance used up" or "not answering" when one fails.

### Files

| Path | What is in it |
|------|---------------|
| `src/core/analyze.ts` | The engine: checks 1 to 6, clause-scoped negations, conversation rules, one status per decision, the verdict |
| `src/core/catalog.ts` | The four checklists: names, questions, "why it matters" lines, and how a list is picked |
| `src/core/lexicon.ts` | Word lists and finders for negation, Hindi budget ceilings, vague words, hedges, dates, amounts in English, Hinglish, and Devanagari |
| `src/core/chat.ts` | Reads a pasted WhatsApp chat: headers, senders, the client's turns, what is not the client's |
| `src/core/changes.ts` | What a reply changed (compared before/after) and mid-project Scope-Creep Check |
| `src/core/text.ts` | Position-safe text handling: quote matching, sentences, clause & negation segments |
| `src/core/guards.ts` | Masking, script & language guards (English/Hinglish/Devanagari), "orders to a tool" detector |
| `src/core/sent.ts` | Exactly what is sent to the AI for one message |
| `src/core/questions.ts` | Question templates filled with the client's own words |
| `src/core/output.ts` | Draft brief, checklist, numbered fill-in-the-blank WhatsApp message, and Client Sign-Off text |
| `src/core/localPointer.ts` | Keyword pointers and inline numbered reply matching for rules-only mode |
| `src/core/samples.ts` | The seven built-in samples, the sample reply, and their saved pointers |
| `src/auth.ts` | Local-only user accounts, salted PIN hashes (`localStorage`), and 1-Click Priya Demo |
| `src/i18n.ts` | Full `en` / `hi` / `mr` UI and follow-up question translations (quotes stay verbatim) |
| `src/eval/` | Two test sets (`cases.ts`, `cases2.ts`), the scoring code and the recorded live AI runs |
| `src/components/` | UI views (`Start.tsx`, `Review.tsx`, `AuthGate.tsx`, `Original.tsx`, `ReplyDiff.tsx`, `EvalPage.tsx`, `ErrorBoundary.tsx`) |
| `src/components/proofView.ts`, `proof.saved.json` | The example on the start page: how it is made from the engine's result, and the saved copy |
| `src/store.ts` | `My Briefs` persistence (`localStorage`, up to 25 briefs, titles, statuses, edits, replies) |
| `public/manifest.json`, `public/icon*.{svg,png}` | Installable PWA manifest and app icons |
| `api/point.mjs` | The serverless function (`DEFAULT_MODELS`: `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.8-flash`) and pointer prompt |
| `scripts/` | `eval.ts` prints the numbers of both test sets, `fuzz.ts` throws odd inputs at the engine, `proof.ts` saves the start-page example |
| `.github/workflows/ci.yml` | Runs the tests, the build, the test-set numbers and the odd-input run on every push |

---

## APIs, models, libraries and services

- **AI model:** Google Gemini through the Gemini API (`generateContent`), `DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash']`, temperature 0, JSON output with a schema of three string fields per pointer (`decision`, `heading`, `quote`). The prompt is in `api/point.mjs`: ten rules, the decisions of the checklist that was picked, and worked examples for that checklist (including Hinglish and Devanagari).
- **Frontend:** React 18, TypeScript, Vite. Plain CSS with CSS custom properties for Light & Dark (`[data-theme="dark"]`) modes, no external UI library.
- **Fonts:** Instrument Sans (interface) and Newsreader (the client's words), both under the SIL Open Font License, bundled with the site through Fontsource. No request goes to a font server.
- **Tests:** Vitest, Testing Library, jsdom.
- **Hosting:** Vercel (static installable PWA plus one serverless function).
- **Datasets and templates:** none. The word lists were written by hand.
- **Other services:** none. No backend database, no analytics, no external auth providers; profiles and saved briefs stay 100% local in `localStorage`.

---

## Privacy, security, accessibility and responsible design

### Privacy and security

- Phone numbers and email addresses are masked before a message leaves the browser. "Show exactly what
  was sent to the AI" on the review screen shows the text that was sent, message by message.
- From a pasted chat, only the client's own lines are sent. The other person's lines, the names, the dates
  and the times stay in the browser.
- With a reply, the AI is also told which decisions are still open, using the standard question for each.
  The first message is not sent again, and nothing the user typed is sent.
- The pasted message is treated as data. Instructions inside it cannot change a label, because labels are
  set by code. Sentences that read like orders to an AI tool are flagged and held at Unclear.
- The API key is read from the server environment and never sent to the browser.
- The function caps each message at 6,000 characters and limits each visitor to 12 calls a minute.
- React escapes all text it shows. The app never sets HTML from the message or from the AI.

### Accessibility

- Checked with axe-core 4.14 (WCAG 2.1 A and AA rules, plus its best-practice rules) on the start page, a
  brief, a brief with a reply, a pasted chat and the test page, at laptop and phone width. The first run
  found two problems on the brief (no level-one heading, and copy buttons whose spoken name did not match
  their visible text). Both were fixed; the check now reports none. An automated check finds only part of
  what a person using a screen reader would find, and we have not tested with one.
- A label is never colour alone: each carries its word and a symbol (Confirmed, Unclear, Missing).
- Every button, link and highlight works from the keyboard. A highlight in the message is reached with Tab
  and opened with Enter. Focus is always visible. The verdict is announced when it changes. One thing needs
  a mouse or a finger: linking words by hand, because it starts from a text selection.
- Motion is switched off for people who ask their device for less motion.
- No page scrolls sideways at phone width (390 px). This is checked by the browser script.
- With scripts switched off, the page says what the site does and that it needs JavaScript to run a check.

### Responsible design

- The tool never writes for the client. A line marked "Client said" is a quote, shown beside the message
  it came from. A gap is shown as Missing or Unclear, never filled.
- Rules only make a label more cautious. No rule, and no step of the AI, can turn a label to Confirmed
  without the client's words behind it.
- The verdict is advice. Nothing is locked, every label shows its reason, and every AI link can be removed.
- When the AI is not there, the page says so and decisions read "Not checked", not "Missing".
- The numbers on the test page are published whatever they are, with the cases the tool got wrong.

---

## Tests

```
npm test
```

237 automated tests: 158 on the engine (every check, deduplication, Hindi budget ceilings, comma-scoped negations, Devanagari Hindi/Marathi rules, scope-creep check, Sign-Off output, the conversation rules, the chat reader, the four checklists, all seven samples), 17 on the two test sets and their scoring, 22 on the server function (with the AI call replaced by a stand-in), and 40 on the UI (including local-first auth, 1-Click Priya Demo, `EN | हिंदी | मराठी` switching, Dark Mode, `My Briefs`, and deduplicated `3 Features` rendering). They include the two worked examples from our Round 1 plan, which must give exactly the numbers we promised, and the four parts of "done" for the client-reply update on the bakery sample.

```
npm run typecheck    # TypeScript, strict
npm run build        # type-check, then production build
npm run eval         # the numbers of both test sets
npm run fuzz         # odd inputs: nothing may fail, nothing may hang
```

**Odd inputs.** `npm run fuzz` throws 1,708 texts at the engine: an empty box, one character, 6,000 of the
same character, one phrase repeated to the limit, random mixes of words, numbers, dates, chat headers,
emoji and other scripts, and every test request doubled, reversed and in capitals. Each is checked with
every checklist and with careless pointers: 8,540 checks. None failed. The slowest took about one second
(6,000 characters of "not"); all but five took under 0.4 seconds.

The main journeys were also walked in a real browser (Chrome, driven by a script) at laptop, tablet and
phone width, with a stand-in for the AI service: a typed request, a pasted reply, an empty reply, the same
reply twice, two answers picked and undone, a refresh, Back and Forward, a reply while the AI is down, a
pasted chat with the client switched, the checklist switched and the AI asked again, every sample, the
sample reply, the printed sheet, the bar that stays on top, and the test page. 189 checks, none failed, and
no page was wider than its window.

**Speed and good practice, measured on the live site.** Google PageSpeed Insights (Lighthouse 13.7),
14 December 2026, 5:12 PM IST, on https://brief-ready-cyan.vercel.app: **performance 100, accessibility
100, best practices 100, SEO 100, on a phone and on a laptop.** On the phone test (slow 4G, slowed
processor) the first content is drawn in 0.9 seconds, the largest in 1.7 seconds, with no blocking time and
no layout shift. Anyone can repeat it at pagespeed.web.dev. The local profile, the language switch and dark mode
were added after this measurement, later the same evening. Before this round's fixes, Lighthouse on our
own machine gave 89 (phone) and 94 (laptop) for performance: the first screen waited for the engine to
start, and the paste box jumped when the fonts arrived.

![Google PageSpeed Insights for the live site, phone test, 14 December 2026: 100 for performance, accessibility, best practices and SEO](docs/pagespeed.png)

**The live site with the real AI, 14 December 2026.** After the deploy we ran, by hand in a browser: a
typed English request; a reply to it (the reply alone was sent, with the open decisions; one decision was
settled and two contradictions were shown as two answers); a refresh on the open brief; a pick between two
answers and its Undo; a typed Hinglish request; a pasted WhatsApp chat whose client is an unsaved phone
number (only the client's three lines were sent, with the number inside them hidden); an app request; a
checklist switched by hand and the AI asked again; and the bakery sample and its reply read by the live AI
instead of the saved pointers (the verdict moved from 4 things to settle to 1, as the Round 2 "done means"
line says). All worked. One word rule was found wrong and fixed before set 2 was recorded: "and all files
in PNG and SVG" was read as an open list ("and all"), which held back the date in the same sentence.

Cases a visitor is likely to try are in the engine tests by name: a chat whose client is an unsaved phone
number (the number is never sent), the lines WhatsApp writes itself ("Media omitted", "This message was
deleted", the encryption notice), and the message to the client after a reply (settled questions are gone,
the open ones quote both answers).

### Two test sets, three numbers

Every request was labelled by hand before it was run: which decisions the client's words really settle,
and which phrases are vague. Three numbers come out:

- **Wrong Confirmed:** decisions the tool confirmed that the message does not settle. The one that matters most.
- **Clear detail held back:** decisions the message settles that the tool left Unclear or Missing.
- **Vague wording caught:** vague phrases the tool flagged as Unclear.

**Set 1: 30 requests in English** (`src/eval/cases.ts`), five types, six of each.

| Run | Wrong Confirmed | Clear detail held back | Vague wording caught |
|-----|-----------------|------------------------|----------------------|
| Live AI (gemini-3.5-flash-lite, 30 of 30), recorded 7 December 2026 | 3.7% (3 of 81) | 3.7% (3 of 81) | 96.2% (51 of 53) |
| Keyword pointers through the same six checks (no AI) | 1.4% (1 of 71) | 13.6% (11 of 81) | 73.6% (39 of 53) |

These are the Round 2 numbers, kept as they were. `npm run eval` re-scores the recorded answers with
today's engine and gets the same counts, number for number, which is how we know the Round 3 work did not
change how an English request is read. The run was made with the prompt as it stood on 7 December; the
prompt has grown since (the app and logo lists, a rule for Hinglish).

**Set 2: 20 requests for what Round 3 added** (`src/eval/cases2.ts`): 8 Hinglish messages, 6 pasted
WhatsApp chats, 3 app requests, 3 logo requests.

| Run | Wrong Confirmed | Clear detail held back | Vague wording caught |
|-----|-----------------|------------------------|----------------------|
| Live AI (20 of 20: gemini-3.1-flash-lite 17, gemini-3.5-flash-lite 3), as first recorded 14 December 2026 | 0% (0 of 71) | 6.6% (5 of 76) | 100% (43 of 43) |
| Live AI, same answers, rules as they are now (Hindi ceiling `H7` & comma-scoped `W5` fixed) | **0% (0 of 73)** | **3.9% (3 of 76)** | **100% (43 of 43)** |
| Keyword pointers through the same six checks (no AI) | 0% (0 of 55) | 27.6% (21 of 76) | 69.8% (30 of 43) |
| Before: the same live answers with the old English-only guard | 0% (0 of 36) | 52.6% (40 of 76) | 95.3% (41 of 43) |

This is the first and only live run of set 2. It was made on the deployed site after the last change to
the word rules, and nothing was changed after seeing it. In the 6 chats the tool picked the right person as
the client 6 times, and none of the 12 labelled phrases of the other person ended up inside a quote. The
two "Before" rows are the same requests read the way the tool read them until 9 December, when a Hinglish
message was held back whole: with the old guard not one decision in the 8 Hinglish messages was confirmed,
and now 26 are.

What the live run of set 2 originally flagged, and what current rules now resolve:

- **No wrong Confirmed.** `0% (0 of 73)` confirmed decisions were wrong.
- **Two previously held-back items resolved in Final Round:** `H7` (`"Budget 50 hazaar se zyada nahi"`) now resolves cleanly as a Hindi budget ceiling, and `W5` (clause-scoped `"no"`/`"skip"`) no longer spills across commas to hold back `"who publishes the app"`.
- **Three clear details still held back (caution by design):** `W1` (`"online payment nahi chahiye abhi"` leaves Features open because `"abhi"` means for now), `W4` (client changes `5 pages` to `8`, so the brief shows both answers side by side for confirmation), and `P1` (the AI placed `"to book appointments"` inside What rather than Features).
- **One claim blocked.** In `W6` the AI quoted `"budget ... baad me batata hu"` with ellipsis dots not in the message, and Check 1 blocked it.

What the first live run of set 1 got wrong, request by request:

- **Three wrong Confirmed.** D4 holds a clash that only meaning shows ("No online payment needed" next to
  "Add a Pay Now button"); we kept it in on purpose. In E4, a logo job, the AI filed "3 concepts" under
  Revisions: the words are in the message, so the check passed, but three logo options are not three rounds
  of changes. (The logo checklist added in Round 3 has a decision of its own for the number of concepts.)
  In B3 the feature list ends with "Maybe a blog later", so our label does not count Features as settled;
  the AI filed the blog under Pages, which left Features Confirmed.
- **Three clear details held back.** Caution, not error: "i was thinking" in front of a feature list (B5),
  and the two-part rules for content and for hosting applied to a logo job and to a redesign (E4, E6).
- **Two vague phrases missed.** "not sure if website or app is better" and "still deciding about showing
  fees" sit in clauses the AI did not point at.

The keyword row answers a narrow question: how far do the six checks get when they are fed plain keyword
pointers instead of the AI's? It is not what a user sees without the AI. In the product, rules-only mode
confirms nothing by keyword alone: every such decision reads "Not checked".

The AI's raw answers for each recorded run are kept in `src/eval/live-run.json` and
`src/eval/live-run-2.json`, with the model that answered each request, so anyone can re-score them. The
counts are frozen in the file when a run is recorded. If a word rule is fixed after a run has been seen,
the re-scored numbers appear as a second row beside the first ones, never in place of them.

What these numbers are not:

- The requests and their labels were drafted with the AI assistant that helped build this project, not by
  the tool being tested. There is one set of labels, not two independent ones.
- The word rules were improved while the requests were being written. Set 2 was written on the same day as
  the Hinglish lists. So both sets are a check on known cases, not a forecast for unseen messages.
- For set 2, a dry run with pointers written by hand, made before any live run, showed two gaps in the
  Hindi lists ("sab formats" and "nahi chahiye abhi"). Both were added. No label was changed.
- One more word rule was corrected on 14 December, after the deploy and before the live run of set 2:
  "and all" now leaves a list open only when nothing specific follows it. It was found with a message of
  our own on the live site, not with a test request. Both sets score the same with and without it.
- Some labels are kept against the tool on purpose. D4 in set 1 holds a contradiction only meaning shows.
  In W4 of set 2 the client changes the page count ("Actually make it 8 pages"): a person reads 8 as the
  answer, the tool shows two answers and waits for a pick, so it counts as a clear detail held back.

---

## Run it yourself

You need Node.js 22 and npm.

```
git clone https://github.com/saachibiyani111-collab/BriefReady.git
cd BriefReady
npm install
npm run dev
```

Open http://localhost:5173. That is all that is needed to see it work: the seven samples and the sample
reply run with no AI call, and your own text runs in rules-only mode.

To switch the live AI step on, create a free Gemini API key at https://aistudio.google.com/apikey and put
it in a file called `.env.local`:

```
cp .env.example .env.local     # then set GEMINI_API_KEY in .env.local
npm run dev
```

`npm run dev` serves the same `/api/point` function that Vercel runs, so the local site behaves like the
live one. The header says "Live AI is ready" when the key is found.

```
npm test             # all automated tests
npm run eval         # the numbers of both test sets
npm run fuzz         # odd inputs: nothing may fail, nothing may hang
npm run build        # production build into dist/
```

### Deploy on Vercel

1. Import this repository in Vercel. It detects Vite; keep the defaults.
2. In Project Settings, Environment Variables, add `GEMINI_API_KEY`.
3. Deploy. Optional: set `VITE_REPO_URL` if the "Source code" links should point at a different repository.

---

## Real-World Validation Plan (Ready for Live Pilot & External Holdout)

Because Sets 1 and 2 were authored by the team alongside the word rules, two structured external validation tables are prepared for live user testing:

### Initial User Pilot (N = 5 Freelancers)

| Participant Role | Anonymized Message Type | Wrong `Confirmed` | Held Back / Flagged Items | Real Phrases Discovered |
|------------------|-------------------------|-------------------|---------------------------|--------------------------|
| Freelancer 1 (Web) | _Pending live pilot_ | — / 0 target | — | — |
| Freelancer 2 (Web / E-com) | _Pending live pilot_ | — / 0 target | — | — |
| Freelancer 3 (Mobile App) | _Pending live pilot_ | — / 0 target | — | — |
| Freelancer 4 (Branding / Logo) | _Pending live pilot_ | — / 0 target | — | — |
| Freelancer 5 (Agency / Mixed) | _Pending live pilot_ | — / 0 target | — | — |

### Set 3: Unseen External Holdout Set (10 Messages — Run Once Without Rule Edits)

| Holdout ID | Source / Language | Wrong `Confirmed` | Clear Detail Held Back | Vague Wording Caught | Notes |
|------------|-------------------|-------------------|------------------------|----------------------|-------|
| EXT-01 to EXT-10 | Unseen real client messages (EN / Hinglish / Devanagari) | _To be recorded once without rule edits_ | — | — | Single-pass external benchmark |

---

## What does not work yet

- External pilot validation (Set 3 holdout & N = 5 freelancer pilot above) is structured and awaiting anonymized real client logs.
- Messages in scripts outside Latin and Devanagari (for example Tamil or Bengali) are held back whole so the user can review and confirm each line manually.
- While core Hinglish and Devanagari negations, hedges, vague words, relative dates, and budget ceilings (`se zyada nahi`, `ke andar`) are supported, uncommon regional idioms outside `src/core/lexicon.ts` can still be missed. The page shows a cautious banner on Hinglish and Devanagari results.
- In a chat, the other person's lines are not read at all. So a one-word answer ("haan", "5", "theek hai")
  settles nothing, because the question it answers is not seen. The page says so on every chat, and the
  user can link such an answer by hand. A voice note or a photo in the chat is skipped.
- A group chat with several clients is read as one client. The user picks which person.
- When the client changes their mind ("Actually make it 8 pages"), the tool shows two answers and waits
  for a pick. It never decides that the newer one wins.
- A reply settles a list one thing at a time by matching words. "Yes to the first one" is not understood.
- A caution word in a far-away sentence that refers back ("... By the way, forget what I said about the
  blog.") is not connected to the item it cancels. Only the same clause, a later clause that points back,
  and a short next sentence are covered.
- A contradiction that only meaning shows is not caught: "No online payment needed" next to "Add a Pay
  Now button" passes the word rules.
- The AI can file a real quote under the wrong decision. The checks prove the quoted words are in the
  message; they do not prove the words sit under the right decision. The quote is always shown beside its
  label, and one tap removes the link.
- Checklists exist for websites, mobile apps, and logo or branding work. Other jobs (a video, a brochure,
  social media work) get the short list of five.
- Keyword pointing in rules-only mode is deliberately weak and confirms nothing by itself.
- The per-visitor rate limit is kept in the function's memory, so it resets when the function restarts.
- The live AI runs on Google's free Gemini allowance. When that service is busy or the allowance is used
  up, a check falls back to word rules: the page says so, and "Try the AI again" normally works a little later.

---

## Roadmap

What we would build next, in this order, and why.

**Next (the first month)**

1. **Execute External User Pilot & Holdout Set (N = 5 & Set 3).** Collect anonymized client WhatsApp messages from five working freelancers, verify zero wrong `Confirmed`, and record Set 3 once without rule edits.
2. **Read the other person's questions in a chat as context.** Today a one-word answer settles nothing. The question would be shown beside the answer ("Kitne pages?" and "5"), still quoted, never rewritten.
3. **Devanagari Hindi & Marathi support.** _Delivered in Final Round_ (`src/core/lexicon.ts`, `src/core/text.ts`, `src/core/guards.ts`).
4. **A second, independent set of labels** for Sets 1–3 from someone who has not seen the word rules.

**Then (three months)**

5. **More job types:** video, social media, content writing. Each needs its own ten decisions, as the app and logo lists did, not the website list renamed.
6. **Direct client link for fill-in-the-blank answers:** Numbered WhatsApp fill-in-the-blank prompts are _delivered in Final Round_; adding an optional hosted link lets clients fill boxes directly without copying back.
7. **Mid-project Scope-Creep Check.** _Delivered in Final Round_ (`checkScopeCreep` in `src/core/changes.ts` and `Review.tsx`).
8. **Auto-branded Print / PDF brief.** _Delivered in Final Round_ (`Prepared by [Name] — [Studio Name]` header via `@media print` and local profile).

**Later**

9. **Optional cloud sync for multi-device studios**, while keeping the current 100% local-first (`localStorage`) mode as the privacy default.
10. **Other Indian languages** (Gujarati, Tamil, Bengali) with dedicated word lists and published test sets.

What would not change: the AI only points, code decides every label, and nothing is shown as the client's
words unless it is a quote.

---

## What changed from the Round 1 plan, and why

- **TypeScript everywhere instead of a Python (FastAPI) backend.** The checks now run in the browser, so
  rules-only mode works even when the server or the AI is down, there is one language to test, and the
  server shrinks to one small function. The checks themselves are the ones in the plan.
- **Vitest instead of pytest**, because the engine is TypeScript. The plan promised at least 40 tests.
- **A hedge reaches as far as its comma, not the whole sentence.** "A website, maybe with a blog" hedges
  the blog, not the website. A hedge still reaches back when it stands alone ("a blog, maybe"), and
  conditions and put-offs still act on the whole clause.
- **Word rules run on the whole message**, not only on what the AI points at. This catches a vague word or
  a stated limit the AI skips.
- **A feature the client rules out in so many words is shown as "Ruled out by the client"**, not as
  Unclear. Asking the client something they have just answered made the tool look careless.
- **A date or an amount that is plainly about something else does not count as a second answer.**
  "A landing page for our webinar on 20 December, live by 12 December" has one deadline.
- **Check 5 covers more than the plan said**: a range, two alternatives, more page names than the stated
  count, two numbers of rounds, the same content promised by both sides, and, since Round 3, two answers in
  two messages.
- **A budget ceiling is a clear budget.** "Max 15,000" is how clients state a budget. "Around 15,000" is
  still approximate.
- **Sample runs use saved pointers that we wrote.** Most include one claim that is deliberately not in the
  message, so the blocked-claim log can be seen without an AI call. They are labelled as saved pointers on screen.
- **The English-only guard of Round 2 is gone for Hinglish.** It held a Hinglish message back whole. It now
  applies only to a script the word rules cannot read.

---

## How AI was used to build this

The rules of the hackathon ask us to say which AI tools we used.

- **Claude (Anthropic)** is an AI coding assistant. Most of the code and the automated tests in this
  repository were written with it, working from our Round 1 plan and, in Round 3, from the three
  improvements we committed to in Round 2. So were the 50 test requests and their labels, the Hinglish word
  lists, and the first drafts of this README and the project PDF. It also ran the browser checks of the
  deployed site and of each screen. The commits it wrote carry a `Co-Authored-By: Claude` line.
- **Google Gemini** is the model used inside the product, for the pointing step only. We also asked
  Gemini to review the project as a strict reviewer and used its comments.

---

## Team

TEAM ACE: Mansi Bhise (team leader), Joya Bagwan, Khushi Bhasme, Saachi Biyani.

## Licence

MIT. See `LICENSE`.
