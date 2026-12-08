# BriefReady

**Check a client's request before you give a price. No quote, no claim.**

Paste the message a client sent you. BriefReady gives you a draft brief that keeps three things apart:
what the client **confirmed**, what is **unclear**, and what is **missing**. Every line in the brief is a
quote from the client's own message. It also gives you a deliverables checklist and the questions to send
back, and you can edit everything and copy it.

Built by **TEAM ACE** for CodeAstra India 2026 (problem statement: BriefReady).

- Live site: https://brief-ready-cyan.vercel.app (no sign-in)
- Source code: https://github.com/saachibiyani111-collab/BriefReady

![The result screen: a verdict with a ten-block meter, the client's message with highlights on the left, and the brief on the right](docs/result.png)

---

## Try it in one minute

1. Open the live site. No sign-in. The start page already shows one real request marked up: the sentence
   from the problem statement, "Build a modern website quickly". The top right says whether the live AI is ready.
2. Click the sample **Bakery message**. You get a verdict at once:
   _"Not ready: 4 things to settle before you give a price"_, with a ten-block meter:
   2 confirmed, 3 unclear, 5 missing. Each block is a link to its decision.
3. Click any highlight in the original message to see why it has its label.
4. Open **Check summary**. One claim ("online payment") was pointed at but is not in the message, so it
   was **blocked** and is used nowhere.
5. Select any words in the original message and link them to a decision yourself. Or press
   **Add a detail yourself**: it is marked **You added (not confirmed)** and a question is written to
   confirm it with the client.
6. Tick the questions you want and press **WhatsApp message** in the bar. The message is on your clipboard.

Then paste any request of your own and press **Check this request** to run the live AI step. The banner
on the result says "Checked with the live AI", names the model and the time taken, and counts the phrases
it pointed at, found and blocked. If the AI cannot be reached, the banner says so and the word rules still run.

![A request we typed on the live site, answered by the live AI: the banner names the model and the time, 7 decisions confirmed, 1 unclear, 2 missing](docs/live.png)

The link **Test set and results** (top right) shows the 30 labelled requests and the three numbers.

![The start screen: a paste box on the left, and one real request marked up by the engine on the right](docs/start.png)

---

## What works today

- Paste a request and get a draft brief with every decision marked Confirmed, Unclear or Missing.
- The original request stays on screen, unchanged, with every quoted phrase highlighted.
- Clicking a highlight shows the whole sentence and the reason for the label.
- A verdict on top: Not ready, Ready to give a price, or Ready to start, with a ten-block meter that shows
  the split and links each block to its decision.
- The header says whether the live AI is ready, on, out of allowance or not answering.
- Six code checks decide every label (listed below). The AI decides none of them.
- A claim whose words are not in the message is blocked and shown in a blocked-claim log.
- A deliverables checklist where every line carries its source: Client said, To be confirmed, or You added.
- Questions for the client: blockers first, five ticked by default, each with a note on the form of answer wanted.
- Editing: link words yourself, add your own detail, remove a link, edit any question, edit the final text.
- One-tap copy of the questions (WhatsApp or email format), the draft brief and the checklist.
- Phone numbers and email addresses are hidden from the AI. You can hide any other words too.
- A ten-decision checklist for websites and a five-decision checklist for other projects.
- Rules-only mode when the AI is not available: decisions read "Not checked", never "Missing".
- An English-only guard: if a message is not mostly English, nothing is confirmed automatically. The user can
  confirm each line the AI pointed at with one tap.
- A guard for messages that try to give the AI orders.
- Four built-in samples that run without any AI call.
- A public test set of 30 labelled requests with three reported numbers (the "Test set and results" page).
- Recent checks are saved in your browser. Nothing is stored on a server.
- The browser's Back button goes from a brief to the start page, and Forward goes back to the brief with
  its edits. The start page, a brief and the test set each have their own address.
- Works on a phone, and a highlight can be opened from the keyboard (Tab to it, then Enter).

---

## How it works

```
1 Paste            2 AI points            3 Code checks          4 You review        5 Copy
the request   ->   at words          ->   every pointer     ->   and edit       ->   and send
(private parts     (three slots:          (six checks decide     (verdict, split     (brief, checklist,
 are hidden)        decision, heading,     every label)           screen, edits)      questions)
                    quote)
```

**The rule is "no quote, no claim".** The AI is never asked to write the brief. It may return only three
things for each point: which decision it is about, which heading it belongs under, and the exact words in
the message it is pointing at. Code then checks each pointer.

### The six checks

| # | Check | What it does |
|---|-------|--------------|
| 1 | The quote must exist | The quoted words must be in the message. Matching ignores quote marks, spaces, line breaks and capitals, never words. If the words are not there, the claim is blocked and shown. |
| 2 | Negation | If "no", "not", "n't", "without", "never", "except", "avoid" or "skip" stands in the same clause but outside the quoted words, the item is Unclear. A sentence that rules something out ("Do not add a blog") is filed as a limit the client set, and a feature inside it is shown as "Ruled out by the client", with no question. |
| 3 | Vague words and hedges | A vague word ("modern", "ASAP", "etc.", "a site like Amazon"), a hedge ("maybe"), a condition ("if possible"), a put-off ("we will discuss") or a question ("Can we launch by 20 December?") makes the item Unclear. |
| 4 | Relative dates | "next Friday", "in two weeks", "before Diwali" and a month with no day are Unclear. The tool never works out a date. |
| 5 | Two answers to one decision | Two different page counts, amounts, dates or numbers of revision rounds anywhere in the message make that decision Unclear, unless the nearest cue word says a date or amount is about something else ("webinar on 20 December", "an advance of Rs 5,000"). Also caught: a range ("8-10 pages"), two alternatives ("a website or an app"), more page names than the stated count, and the same content promised by both sides. Lists (pages by name, features) add up and do not conflict. |
| 6 | No quote means Missing | A decision nobody pointed at is Missing. This is decided by code against a fixed checklist. |

Rules only ever make a label **more cautious**. The word rules also run on the whole message, not only on
what the AI pointed at, so a vague word or a stated limit is found even if the AI ignores it.

### The checklist

Before giving a price: 1 what is being made, 2 pages, 3 features, 4 who provides the content, 5 deadline,
6 definition of done. Before starting work: 7 budget, 8 design references, 9 revisions, 10 hosting and domain.

A request that is not about a website gets a general checklist of five: what is being made, the deadline,
who provides the materials, the definition of done, the budget.

Three decisions need more than one clear quote. Content is settled only when both the text and the images are
covered. Hosting and domain is settled only when both are covered: "live on my domain" says nothing about
hosting. Pages is settled only by a page count or a list of pages: one named page ("a page about us") does
not say which pages the site has.

### The verdict

The verdict is a count of labels, done by code:

- **Not ready**: any of decisions 1 to 6 is Unclear or Missing. Each one is a blocker with its question.
- **Ready to give a price**: 1 to 6 are Confirmed.
- **Ready to start**: all ten are Confirmed.

Details you add yourself never count. The verdict is advice; nothing is locked.

---

## Architecture and main decisions

```
Browser (React + TypeScript)                         Vercel serverless function
┌────────────────────────────────────────────┐       ┌───────────────────────────┐
│ mask private parts (same-length)           │  ───► │ api/point.mjs             │ ───► Gemini
│ analyze(): checks 1 to 6, verdict,         │  ◄─── │ one call, pointers only   │ ◄─── (JSON)
│ questions, brief, checklist                │       │ key stays on the server   │
│ localStorage: recent checks                │       └───────────────────────────┘
└────────────────────────────────────────────┘
```

- **All checking runs in the browser.** The engine in `src/core` is plain TypeScript with no dependencies.
  It is the same code whether the pointers come from the AI, a saved sample, keyword rules or the user.
  This is why rules-only mode needs no server and why the engine is easy to test.
- **One small server function, one AI call.** `api/point.mjs` sends the masked message to the model and
  returns the pointers. It has no imports and no build step. The API key lives only in the server's
  environment. Nothing is stored.
- **The AI output is never trusted.** It is validated on the server (shape) and again in the browser
  (every quote must be found in the message).
- **A slow or busy model is not a failed check.** The function knows three models. If one does not answer
  within 8 seconds, has no allowance left or fails on its side, the next one is tried, and the one that
  failed goes to the back of the queue for three minutes so the next visitor does not wait for it.
  Everything for one request ends within 24 seconds.
- **Same-length masking.** Emails, phone numbers and words you hide are replaced with placeholders of the
  same length, so a position in the masked text is the same position in the original. The real words are
  put back only in your browser.
- **No database, no accounts.** Recent checks live in `localStorage`.
- **The site says whether the AI is there.** The same function answers a status request with yes or no
  (is a key set), and the header shows "ready". After that the header follows what real calls do: "on"
  when one is answered, "allowance used up" or "not answering" when one fails. When the AI service fails,
  the function passes on a status code only, never the service's message text.

### Files

| Path | What is in it |
|------|---------------|
| `src/core/analyze.ts` | The engine: checks 1 to 6, the roll-up to one status per decision, the verdict |
| `src/core/lexicon.ts` | Word lists and finders for negation, vague words, hedges, dates, amounts |
| `src/core/text.ts` | Position-safe text handling: quote matching, sentences, clauses |
| `src/core/guards.ts` | Masking, the English-only guard, the "orders to a tool" detector |
| `src/core/questions.ts` | Question templates filled with the client's own words |
| `src/core/output.ts` | The brief, the checklist and the client message as text |
| `src/core/localPointer.ts` | Keyword pointers for rules-only mode |
| `src/core/samples.ts` | The built-in samples and their saved pointers |
| `src/eval/` | The 30-request test set, the scoring code and the recorded live AI run |
| `src/components/` | The screen: start, original message, review, copy |
| `api/point.mjs` | The serverless function and the prompt |

---

## APIs, models, libraries and services

- **AI model:** Google Gemini through the Gemini API (`generateContent`), default model
  `gemini-3.5-flash-lite`, temperature 0, JSON output with a schema of three string fields per pointer.
  The prompt has ten worked examples and is in `api/point.mjs`.
- **Frontend:** React 18, TypeScript, Vite. Plain CSS, no UI library.
- **Fonts:** Instrument Sans (interface) and Newsreader (the client's words), both under the SIL Open Font
  License, bundled with the site through Fontsource. No request goes to a font server.
- **Tests:** Vitest, Testing Library, jsdom.
- **Hosting:** Vercel (static site plus one serverless function).
- **Datasets and templates:** none. The word lists were written by hand.
- **Other services:** none. No analytics, no database, no sign-in.

---

## Privacy and security

- Phone numbers and email addresses are masked before the message leaves the browser. "Show exactly what
  was sent to the AI" on the review screen shows the masked text.
- The pasted message is treated as data. Instructions inside it cannot change a label, because labels are
  set by code. Sentences that read like orders to an AI tool are flagged and held at Unclear.
- The API key is read from the server environment and never sent to the browser.
- The function caps the message at 6,000 characters and limits each visitor to 12 calls a minute.
- React escapes all text it shows. The app never sets HTML from the message or from the AI.

---

## Tests

```
npm test
```

147 automated tests: 101 on the engine, 8 on the test set and its scoring, 19 on the server function (with the
AI call replaced by a stand-in), 19 on the screen. They include the two worked examples from our Round 1 plan,
which must give exactly the numbers we promised ("1 of 10 confirmed · 2 unclear · 7 missing" and
"2 of 10 confirmed · 3 unclear · 5 missing").

```
npm run typecheck    # TypeScript, strict
npm run build        # type-check, then production build
```

### The 30-request test set

`src/eval/cases.ts` holds 30 client requests in five types (short and vague, long and messy, hedge-heavy,
contradicts itself, clear and complete), six of each. Every request was labelled before it was run:
which decisions the message really settles, and which phrases are vague. Three numbers come out of it:

- **Wrong Confirmed:** decisions the tool confirmed that the message does not settle. The one that matters most.
- **Clear detail held back:** decisions the message settles that the tool left Unclear or Missing.
- **Vague wording caught:** vague phrases the tool flagged as Unclear.

```
npm run eval         # prints the three numbers
```

| Run | Wrong Confirmed | Clear detail held back | Vague wording caught |
|-----|-----------------|------------------------|----------------------|
| Live AI (gemini-3.5-flash-lite, 30 of 30) | 3.7% (3 of 81) | 3.7% (3 of 81) | 96.2% (51 of 53) |
| Keyword pointers through the same six checks (no AI) | 1.4% (1 of 71) | 13.6% (11 of 81) | 73.6% (39 of 53) |

Recorded 2026-12-07. The live AI run used `gemini-3.5-flash-lite` for all 30 requests. 0 blocked
claims (phrases the AI pointed at that were not in the message). See `src/eval/live-run.json`.

What the live run got wrong, request by request:

- **Three wrong Confirmed.** D4 holds a clash that only meaning shows ("No online payment needed" next to
  "Add a Pay Now button"); we kept it in on purpose. In E4, a logo job, the AI filed "3 concepts" under
  Revisions: the words are in the message, so the check passed, but three logo options are not three rounds
  of changes. In B3 the feature list ends with "Maybe a blog later", so our label does not count Features as
  settled; the AI filed the blog under Pages, which left Features Confirmed.
- **Three clear details held back.** Caution, not error: "i was thinking" in front of a feature list (B5),
  and the two-part rules for content and for hosting applied to a logo job and to a redesign (E4, E6).
- **Two vague phrases missed.** "not sure if website or app is better" and "still deciding about showing
  fees" sit in clauses the AI did not point at.

The second row answers a narrow question: how far do the six checks get when they are fed plain keyword
pointers instead of the AI's? It is not what a user sees without the AI. In the product, rules-only mode
confirms nothing by keyword alone: every such decision reads "Not checked".

The same table, per request, is on the live site under "Test set and results". The AI's raw answers for the
recorded run are kept in `src/eval/live-run.json`, with the model that answered each request and a checksum
per request, so anyone can re-score it. The counts are frozen in that file when the run is recorded. If a
word rule is fixed after the run has been seen, the re-scored numbers appear as a second row beside the
first ones, never in place of them.

What these numbers are not:

- The requests and their labels were drafted with the AI assistant that helped build this project, not by
  the tool being tested. There is one set of labels, not two independent ones.
- The word rules were improved while the requests were being written. So this is a check on known cases,
  not a forecast for unseen messages.
- One request (D4) holds a contradiction that only meaning shows and no word rule can see. It is the one
  wrong Confirmed in the keyword row, and we kept it in on purpose.

---

## Run it yourself

```
npm install
cp .env.example .env.local     # then put your Gemini API key in .env.local
npm run dev
```

Open http://localhost:5173. Without a key the app still works: samples run, and your own text runs in
rules-only mode.

### Deploy on Vercel

1. Import this repository in Vercel. It detects Vite; keep the defaults.
2. In Project Settings, Environment Variables, add `GEMINI_API_KEY` (from https://aistudio.google.com/apikey).
3. Deploy. Optional: set `VITE_REPO_URL` if the "Source code" links should point at a different repository.

---

## What changed from the Round 1 plan, and why

- **TypeScript everywhere instead of a Python (FastAPI) backend.** The checks now run in the browser, so
  rules-only mode works even when the server or the AI is down, there is one language to test, and the
  server shrinks to one small function. The checks themselves are the ones in the plan.
- **Vitest instead of pytest**, because the engine is TypeScript. The plan promised at least 40 tests;
  there are 147.
- **A hedge now reaches as far as its comma, not the whole sentence.** "A website, maybe with a blog"
  hedges the blog, not the website. A hedge still reaches back when it stands alone ("a blog, maybe"),
  and conditions and put-offs still act on the whole clause. This removed false alarms in our tests
  without letting a hedged item through.
- **Word rules run on the whole message**, not only on what the AI points at. In the plan they ran on
  pointed items. This catches a vague word or a stated limit the AI skips.
- **A feature the client rules out in so many words is shown as "Ruled out by the client"**, not as
  Unclear. In the plan, "a blog" in "Do not add a blog" stayed Unclear with a question. Asking the
  client something they have just answered made the tool look careless. The limit itself is still
  listed, in the client's words.
- **A date or an amount that is plainly about something else does not count as a second answer.**
  "A landing page for our webinar on 20 December, live by 12 December" has one deadline.
- **Check 5 covers more than the plan said.** Besides two page counts, amounts or dates, it now catches a
  range, two alternatives ("a website or an app"), more page names than the stated count, two numbers of
  revision rounds, and the same content promised by both sides.
- **A budget ceiling is a clear budget.** "Max 15,000" is how clients state a budget, so it is not treated
  as approximate. "Around 15,000" still is.
- **Four samples instead of three.** We added the bakery message from our plan.
- **Sample runs use saved pointers that we wrote.** Three of the four include one claim that is
  deliberately not in the message, so the blocked-claim log can be seen without an AI call. They are
  labelled as saved pointers on screen.
- **The screen was tightened after the first deployment.** It has its own fonts and colours, a start page
  that shows one request marked up by the engine, and shorter rows for decisions the message says nothing
  about. Three small things were added: the live AI status in the header, a ten-block meter in the verdict,
  and the model, time and counts on a live result. The six checks and the labels they give did not change.
- **Four small changes after we checked the live site ourselves.** One of our own requests got no answer
  from the first model inside its 12-second limit, and the whole check fell back to word rules. Now the
  next model is tried after 8 seconds (see "A slow or busy model" above). A quote that only repeats part
  of another one ("5 page" inside "5 page website") is listed once in the checklist and in the message to
  the client. Trying the AI again on the same message replaces the saved check instead of adding a second
  one. And when the English-only guard holds a line back, the user can confirm it with one tap ("Yes, the
  client said this"): the AI did point at the right Hinglish words in our test, the word rules just cannot
  vouch for them, so the user does.
- **A last pass over every screen, at desktop, tablet and phone width.** Each state of the site was opened
  in an automated browser and every control was used (this pass was run with the AI assistant named
  below). Four things did not hold up and were fixed. Pressing the browser's
  Back button on a brief left the site; it now returns to the start page, and Forward returns to the brief.
  On the test page a request with two kinds of miss showed only one of them on its row (E4 has a wrong
  Confirmed and a detail held back); every kind now has its own chip. On a phone the by-type table was cut
  off at the right edge and each test request showed about ten characters; both now fit. And a highlight
  in the message could only be opened with a mouse; it can now be reached with Tab and opened with Enter.
  The six checks, the labels and the recorded numbers did not change.

---

## What does not work yet

- No tests with outside users yet.
- The word rules are English only. A Hinglish or Hindi message is detected and nothing is confirmed
  automatically; it is not actually understood. The AI still points at the words, and the user can confirm
  each line with one tap, but negation and hedges in Hinglish are not read by the rules.
- A caution word in a far-away sentence that refers back ("... By the way, forget what I said about the
  blog.") is not connected to the item it cancels. Only the same clause, a later clause that points back,
  and a short next sentence are covered.
- A contradiction that only meaning shows is not caught: "No online payment needed" next to "Add a Pay
  Now button" passes the word rules.
- The AI can file a real quote under the wrong decision. In the recorded run it put "3 concepts" (logo
  options) under Revisions, and that decision read Confirmed. The checks prove the quoted words are in the
  message; they do not prove the words sit under the right decision. The quote is always shown beside its
  label, and one tap removes the link.
- Checklists exist for websites and for a general project only. There is no checklist yet for mobile
  apps, branding or other project types.
- The tool cannot take the client's reply and update the brief. You have to paste a new message.
- Keyword pointing in rules-only mode is deliberately weak and confirms nothing by itself.
- The per-visitor rate limit is kept in the function's memory, so it resets when the function restarts.

---

## How AI was used to build this

The rules of the hackathon ask us to say which AI tools we used.

- **Claude (Anthropic)** is an AI coding assistant. Most of the code and the automated tests in this
  repository were written with it, working from our Round 1 plan. So were the 30 test requests and their
  labels, and the first drafts of this README and the project PDF. It also ran the browser checks of the
  deployed site and of each screen. The commits it wrote carry a `Co-Authored-By: Claude` line.
- **Google Gemini** is the model used inside the product, for the pointing step only. We also asked
  Gemini to review the project as a strict judge and used its comments.

---

## Team

TEAM ACE: Mansi Bhise (team leader), Joya Bagwan, Khushi Bhasme, Saachi Biyani.

## Licence

MIT. See `LICENSE`.
