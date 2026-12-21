# Learning host contract

Contract 3, 19 December 2026. The Learning page (`app.mjs` and the modules beside it, bundled by each host) and the host application agree on what follows. `host-contract.json` carries the number. The page sends it in `ready` and exposes it as `window.statsDirectLearn.hostContract`.

Each host compiles in the number it implements and refuses a mismatch twice: at build, where its importer or bundler compares `host-contract.json` with the host's constant, and at load, where its `ready` handler answers `loadError` and stops. Neither side carries a fallback for another number, so an application moves its pin and its number in one commit.

Contract 2 replaces the sign-in fields and the `settings` action of contract 1 with the connection described below: a question now names the account it is sent to, and each message keeps that account's key.

Contract 3 adds the `saveFailed` callback and numbers saves from the time the page opened (see Saving).

Bump the number on any addition, removal or renaming of an action, a callback, a required field of either, a `lessons.json` field a host reads, a kind string, or an element id a host touches. Optional additive fields do not bump it.

## The bridge

The host registers `window.statsDirectHost` before the page runs: an object with `platform` (`mac` or `windows`) and `postMessage(body)`. Until every host registers it, the page falls back to the WebKit handler `window.webkit.messageHandlers.statsDirectLearn`, which the Windows host shims on WebView2 (`host.mjs`). The Windows host wraps every message it receives in its own `viewGeneration` envelope and drops messages from an earlier generation; that envelope is the host's, outside this contract. The page takes the platform from `settings.platform` when the host sends one, else from `statsDirectHost.platform`, else from the bridge in use; it sets the class `host-<platform>` on the document element and chooses its wording by it.

## Actions, page to host (all required)

| Action | Payload |
|---|---|
| ready | hostContract |
| save | state (schemaVersion 2, in its saved form), revision |
| aiOptions | optional retry (true): check the saved sign-in again at once, and open AI Options only if that does not end connected. Otherwise the host opens AI Options. Neither sends a question |
| workspace | choice, or none to ask for the choices |
| ask | id, recipient, userMessageID, lesson, profile, stage, practiceContext, learningGoals, messages |
| cancel | id |
| help, example, r | action, lesson |
| copyCode | code: at most 100,000 UTF-16 units. The page counts them, and shows a notice for a longer block instead of posting it |
| openRCode | generation, lessonID, messageID, blockIndex; optional code, the clicked block's text as the page shows it, and optional before, the code the page shows in each of the message's R blocks before it (see Code blocks); the host opens the code and never runs it |
| export | format, record, text, html |
| email | recipient, record, text, html |
| captureLearningEvidence | documentID |
| importProviderReview | none |
| exampleCourse | none |
| importCoursePack | none |

An unknown action is to be answered with a notice, never dropped silently.

## Callbacks, host to page (all 20 required on both hosts)

| Callback | Payload the page reads |
|---|---|
| bridgeGeneration | the generation token, kept for openRCode |
| restore | the saved state, or null for a new record |
| loadError | message |
| settings | state, provider {id, name}, account {display, workspace} or null, recipient or null, label; platform, providerManaged and sharingRestriction (optional) (see Connection) |
| recordSharingConsent | the consent entry; returns {state}, and throws before the record is loaded |
| workspace | choice, choices [{id, title, kind}], label, guidanceOnly (optional). The page relies on the kinds report and r, other kinds are the host's |
| partial | id, text (ignored unless id is the pending reply) |
| resumeReply | action (reply or tutorError), value, partial; only after the record is loaded |
| diagnostics | an object stored in the record as sent |
| toolActivity | id, text (shown while id is the pending reply) |
| saved | the revision of the save that completed, echoed unchanged |
| saveFailed | revision (echoed unchanged), copy: true when a separate recovery copy was saved durably, false when nothing was saved; message: the reason, for the learner |
| notice | message |
| reply | id, recipient (from the ask), text, model, responseID, promptVersion, courseSources [{id, title, url?, retrievedAt?}], workspaceSources [strings], diagnostics (optional) |
| tutorError | id (optional), message, reason (optional: `recipientChanged`), sent (optional, with that reason: false when nothing had gone out), diagnostics (optional) |
| exportRecord | none |
| coursePack | the pack object, or null |
| providerReview | the review object |
| evidence | title, at, text |
| showOptions | none |

A host calls no callback the page's declared contract lacks, and the page defines every one of these.

## Connection

One connection to the AI provider serves every AI surface of the application. The page shows it and never signs anyone in.

| state | Button beside the question box | Help for the button |
|---|---|---|
| signedOut | Use my AI… | Choose an AI provider and sign in. Your draft is kept. |
| setup | Set up {P}… | StatsDirect needs to install the {P} component before it can check your saved sign-in. Your draft is kept. |
| restoring | Connecting to {P}… (disabled) | Checking your saved {P} sign-in. Your draft is kept. |
| signingIn | Finish {P} sign-in… | Finish signing in to {P} in your browser. Your draft is kept and is not sent. |
| connected | Send | Send to {P} as {A}. |
| offline | Retry | StatsDirect could not reach {P} to check your sign-in. Your draft is kept. Choose Retry. |
| disabled | AI restricted by policy (disabled) | Online AI is disabled by your organisation. Local analysis, R, lessons and help remain available. |

{P} is `provider.name`. {A} is `account.display`, followed by ` ({workspace})` when there is one. When the provider gives no account name the help is "Send to {P}. Account details unavailable." The button in the page's header opens AI Options. It carries the same words, except that when connected it is named {P} and its help is "Connected to {P} as {A}." or "Connected to {P}. Account details unavailable." The help appears on hover and on keyboard focus, and is the button's accessible description.

- Two providers have sentences of their own, chosen by `provider.id`. For `claude` the page speaks of the API key while signed out, in setup, restoring and offline, and the connected help ends "using the saved API key." in place of an account. For `microsoftcopilot` the signed-out sentence names the Microsoft 365 work or school account.
- A host can send `providerManaged: true` where the organisation fixes the provider. The signed-out sentence is then "Sign in to use AI. Your draft is kept." Omission means that the person can choose.
- `setup` is for a computer on which the component is missing and a sign-in was confirmed before. With no such sign-in the state is `signedOut`.
- `offline` means that the saved sign-in could not be checked. A sign-in that the provider refuses is `signedOut`.
- A host that restricts data sharing can supply `sharingRestriction` as plain text in each settings update. While connected, it replaces the provider's default sharing description beside the question box and in its accessible description. Omission or blank text restores the default. The host enforces its own policy.
- StatsDirect for Windows uses `provider.id` of `gemini` for Google Gemini via Antigravity (from 5.4.12). Suggested questions open as drafts. Only Send or Enter submits the current question. If a reply stops or fails, the question returns to the composer.
- For `gemini`, `ask.messages` contains one user message with the question as entered, without a lesson title. The page sends empty profile, stage, practice context and learning goals to the host. The lesson ID and message IDs remain local. The host checks the saved user message and excludes earlier messages, lessons, local evidence and learning settings from the provider request.
- At level 1 the user may select documents in Tutor context. Only the host may attach a snapshot of material approved for sharing. With one workbook the host sends the selected block, one visible rectangle of 2 to 4,000 cells in up to 32 columns. With no block selected, StatsDirect for Windows from 5.4.12 sends the whole worksheet in view within the same limits, and no cells when the worksheet exceeds them or has hidden rows or columns. The snapshot includes document and sheet names, range and row 1 headings. At level 2 the host sends `sharingRestriction` and sets `guidanceOnly` on the workspace. The page replaces the picker with a question-only notice. At level 3 the host disables AI. Document choices remain available for local evidence capture at every level.
- Only `connected` can send, and only then is there a `recipient`. Finishing a sign-in, Retry and AI Options never send anything: the question waits in its box.
- `recipient` is a key for one person in one workspace of one provider. The host makes it from the provider's own ids with a secret that stays on that computer, never from the email address. The same person has the same key after a restart or an update. Keys on two computers need not match. With either id missing, the recipient is a random key for this session only. It changes whenever anything that the provider reports about the account changes, also when an id appears or goes, and after a sign-in, a sign-out or a new start. It is never kept across starts.
- `account.display` and `account.workspace` are for the screen. Neither the page nor a host saves or exports them, puts them in diagnostics or sends them to the provider.
- The page puts the recipient it is showing in `ask`. The host compares it with the connected account just before sending. When they differ nothing is sent: the host answers `tutorError` with the reason `recipientChanged` and `sent` false, and the page puts the question back in its box and takes it out of the conversation.
- When the account changes or signs out during a reply, the host stops the request, refuses its late tool calls, withdraws document permissions and pending actions, sends `settings`, and then answers `tutorError` with the same reason. The page keeps the question and the partial reply in the conversation and puts the question back in its box. Nothing is sent again by itself.
- Each question and reply is saved with its `recipient`. `messages` in `ask` carries only what was said with the same recipient since the last change of account, and StatsDirect's own study-guide text among it. A message without a recipient, as saved under contract 1, stays on the computer. The exported record leaves the key out.
- Where the account changed the page draws a line: "Messages above stay on this computer. They are not sent to {P} as {A}.", or without " as {A}" when there is no account to name. It is drawn from the present settings and never saved.

The sentences a host puts in `tutorError` for `recipientChanged`:

| | Before sending | During a reply |
|---|---|---|
| Account named | {P} is now connected as {A}. Your question was not sent and is back in the question box. Earlier messages stay on this computer and are not sent. Check the account, then choose Send. | {P} is now connected as {A}, so the reply was stopped. Your question is back in the question box. Earlier messages stay on this computer and are not sent. Check the account, then choose Send. |
| No account name | {P} is now connected. Account details unavailable. Your question was not sent and is back in the question box. Earlier messages stay on this computer and are not sent. Check the account, then choose Send. | {P} is now connected. Account details unavailable. The reply was stopped and your question is back in the question box. Earlier messages stay on this computer and are not sent. Check the account, then choose Send. |
| Not connected | {P} is no longer connected. Your question was not sent and is back in the question box. | {P} is no longer connected, so the reply was stopped. Your question is back in the question box. |
| Same account again | | You signed in to {P} again, so the reply was stopped. Your question is back in the question box. |

`connection.mjs` holds these rules and words for the page.

## Saving

- The page posts `save` with the whole record and a `revision`. Revisions start from the time the page opened, in milliseconds times 1000, and rise by one with each save: a safe integer, below 2^53. A host echoes it unchanged, as an integer and not a formatted double, in `saved` or `saveFailed`.
- A completion counts only when its revision is the latest save's. A late `saved` or `saveFailed` for an earlier save, or from a previous page, changes nothing.
- `#saveStatus` and `#optionSaved` always say the same: `Saving…` at each new save, `Saved on this PC` or `Saved on this Mac` after `saved`, `Saved a separate copy. Export your record before closing.` after `saveFailed` with copy true, and `Not saved. Export your record before closing.` after `saveFailed` with copy false. AI Options opens showing the current status, or `Changes are saved as you edit.` before the first save.
- A host sends `saveFailed` whenever the main record was not saved, with the reason in `message` (for a conflict, that the record changed in another window and where the separate copy is), and no separate `notice` for it. The page shows the reason as its notice only when the failure is the latest save's, so an earlier save's reason never follows a newer save's success. When the latest save later succeeds, the page clears that reason if it is still shown; a newer notice stays. It sends no `saved` and grants no sharing permission after a failed main save; saving a recovery copy grants nothing.
- A host does not write a record that differs from the stored one only in `updatedAt`, so that a second window merely opening the record is no conflict; it answers that save with `saved`. Real first-use, migration and diagnostics saves are written.

## Order and semantics

- `bridgeGeneration` precedes `restore`; `resumeReply` comes only after the page has loaded; the other ready-time callbacks may come in any order (the two hosts order them differently).
- Stop: the page keeps `pending`, posts `cancel` and reports `tutorError` itself, so the learner's question and the streamed partial reply stay in the transcript with the stop notice. The host's own `tutorError` on cancellation is ignored once `pending` is clear. From learning-v2.1.1 a partial reply that ends inside a code block has the block closed before the notice (Code blocks, below).
- The conversation view (learning-v2.1.1, `conversation-view.mjs`; no host action is needed). A question the learner sends brings the conversation to its end from wherever the view was. A view at the end (within 80 px) is followed while a reply arrives, and stays followed when the reader has not moved it, however far the text grew and whatever the box's size became (a `ResizeObserver` on `#messages`; no animation frame is asked for; `overflow-anchor: none` on the box while it is followed, where the browser knows it). A reader who moves the view 80 px or more from the end keeps the place and any selected text until the view is back within 80 px. While a reply arrives, the Copy and Open in R buttons in it are disabled; a host still refuses `openRCode` for a reply it does not hold. `conversation-view.mjs` belongs to the Learning page: a host's own pages that show a conversation keep their own copy of these rules. From learning-v2.1.2 the conversation below a lesson keeps its minimum height (130 px) in both hosts, and in a short window the page scrolls instead; side by side with the lesson, where the page does not scroll, the Windows conversation still gives way first so that the composer is never cut off.
- Ids: the assistant entry's id equals the request id; every entry carries `lessonId` except the welcome entry, which belongs to the epidemiology lesson by the page's and both hosts' fallback; every question and reply carries `recipient`; `ask` carries `userMessageID`; `openRCode` carries the generation token. The host keeps R contexts by request id, rebuilds the script from the saved conversation filtered by `lessonId`, and never runs it.
- Recovery: the host retains the portfolio and the last reply event across renderer death and replays them.
- Saved record: the state the page hands a host (`save`, and the `{state}` that `recordSharingConsent` returns) is the saved form. Each distinct question snapshot and content publication is stored once, in `sharedContent.questions` and `sharedContent.publications`; a practice attempt (`attempts[]`, `quiz`) carries `questionRefs` and `publicationRef`, positions in those lists, in place of `questionSnapshots`, `questionIds` and `contentPublication`. `schemaVersion` stays 2 and the fields a host reads (`quiz.mode`, `quiz.completedAt`, `conversation`, `lesson`, `training`, `diagnostics`, `rContexts`) are unchanged. A host carries the rest as it comes and hands it back through `restore`; the page accepts both this form and the earlier one with the snapshots inline, and writes this form on the next save. A page older than this form refuses a record that holds such an attempt ("incompatible", not overwritten); it does not show the attempt with its own bank's wording.
- Review record: the exported record (`record` in `export` and `email`, with its `text` and `html` twins) is built by the page; a host checks its size and carries it. An attempt ended early lists only the questions that were answered (`questionIds` still names them all). A question is given in full the first time that exact content appears in the record; a later appearance is `{id, sameAsAttempt}`, where `sameAsAttempt` is the index in `attempts` of the attempt that carries it in full. `contentPublication` follows the same rule (`{sameAsAttempt}`). `recordQuestion(record, entry)` in `portfolio.mjs` returns the full question for either kind of entry. A record that refers back carries a top-level `repeatedContent` sentence explaining the references; its text and HTML number the attempts ("Attempt 3"), the HTML heads each question with its id and version and gives each attempt's start time, and a repeated question reads "Question, options and feedback as in attempt 1." in place of the stem, options and feedback. A record in which nothing repeats is unchanged in all three forms, and the record's `schemaVersion` stays 2. The answer, key, confidence, assistance, reasoning and reflection are given for every attempt.
- `lessons.json` fields a host reads: id, title, topic, operation, columns, r, help, providerCourse, contentVersion, knowledgeSchemaVersion, objective, summary, challenge, steps, review, contentSha256, difficulty, learnerGoals, learnerGoalNotes, prerequisites, learningObjectives, keyConcepts, misconceptions, workedExample, teachingPrompts, rProgression, sources, assessmentIds, practiceQuestions. The page's copy and the host's copy come from one publication.
- Element ids a host touches: `#loadError`, `#saveStatus`, `#optionSaved`, `#connectionPrivacy`.
- Learners see no provenance line in the lesson guide; the review record stays in the lesson data and the exports. Learning targets (difficulty, goals, notes) are shown.

## Code blocks

Added 20 November 2026 (learning-v1.1.6). The page renders a reply with marked; a host reads the same reply itself, so that Open in R and Copy use only code the host finds in its own saved copy. `code-blocks.mjs` is the reference for that reader and for matching a click to a block, and `code-block-examples.json` holds the replies that the page, the reference and each host's own reader are tested against. The page does not import the reference; each host mirrors it in its own language and runs the examples through its reader.

- A block is `{r, shown, text}`: whether its language is R (the first word of the fence label, `r` or `rscript` in any letter case), the code as the page shows it (each leading tab as four spaces), and the code as the reply has it, which is what the host opens or copies.
- Open in R carries the block's shown text (`code`), its position among the message's R blocks (`blockIndex`) and, from learning-v1.1.13, the code the page shows in each of the message's R blocks before it (`before`, a list of strings). The host uses its own R block at that position only when that block shows the text sent and each of its R blocks before it shows the code at the same place in `before`. It never looks for the text elsewhere in the reply, so the code a host opens, and the code its script takes from that reply, is the code the page showed. A host given no `before` (an older page) uses the block at the position when its shown text is the text sent. Otherwise it uses no block and shows this notice: "StatsDirect could not match that code block to the saved reply. Select the code in the conversation and copy it instead." A host that runs a block (Run in this R session) matches it in the same way.
- Copy carries the shown text alone. The host copies the first block that shows that text, when every block that shows it holds the same code of its own (such blocks can differ only in leading tabs, which the page shows as spaces); otherwise it copies nothing and shows the same notice.
- `openRCode` carries the shown text as the optional field `code`. A host given no `code` goes by position alone, as before.
- `bindRichText` shows "Copied" only when the host's `copy(code)` callback does not report a failure: the callback may return `false`, or a promise of `false`, when nothing was copied. A callback that returns nothing is taken to have copied.
- From learning-v1.1.14 the page escapes the text that marked leaves raw after an inline `<code>`, `<pre>`, `<kbd>` or `<script>` tag. Before, raw HTML there, such as `<b data-code=r !>`, reached the page as an element: its click did nothing, and neither did Open in R on any real R block after it in the same message (found by StatsDirect for Mac, 5 December 2026). `bindRichText` binds and counts only the buttons in a code block's actions (`.code-block>.code-actions>button[data-code]`) whose block shows code (`pre>code`). A click on a block that no longer shows code sends nothing. A host page that binds its own code buttons selects them the same way.
- The examples include a combining mark at the start of a line between two R blocks, after a line feed, a carriage return, or both (added at StatsDirect for Mac's request, 5 December 2026). A host's reader still ends each line there and finds both blocks.
- The cases marked `page` in the examples are the known differences between the page and the readers (an unfinished block, a fence indented four spaces outside a list, and rarer layouts). Open in R on such a block, or on a later R block in the same message, finds a match only when the host's R blocks up to that place show exactly the code the page shows there; otherwise the host shows the notice. Copy goes by the text alone, as above. The page may show the same code in another block of the same reply, so a host must never fall back to looking for the text (review of learning-v1.1.13, 5 December 2026: with that fallback, a block that differed from the page could open a script without the code between an earlier copy of its text and itself).
- A script that a host builds from the whole conversation takes the R blocks of earlier messages as the host reads them; the check above covers the clicked message.
- learning-v1.1.13 renders with marked 18. The page keeps the text marked 4 gave each block in the layouts that `code-blocks.test.mjs` pins. The cases marked `page` record the layouts known to differ from the readers, and the matching above keeps any other difference from opening code the page did not show.
- A host takes the package's `marked` with `rich-text.mjs`: from learning-v1.1.13 the renderer needs marked 15 or later, and with an older marked every code block fails to render.
- A reply that stopped (learning-v2.1.1). Before the notice `[Reply stopped before completion.]` the page adds `closingFence(reply)` from `code-blocks.mjs`: nothing when the reply ends outside any block, and otherwise the line that closes the block it ends inside (`> ` for each quote marker of the opener, the opener's indent, the opener's own fence), after a line break unless the reply already ends with one. Without it the notice was shown as the last line of the code. A host that writes the notice itself (its own conversation panes, or the entry it keeps when the page is gone) adds the same characters, so that its copy of the reply equals the page's and its reader finds the block the page shows. The examples' `stopped` list holds the cases for the page, the reference and each host. The reply is still an incomplete one: a host that marks such replies does not run their code from the conversation.

## The bank module

`bank.mjs` is supplied by the host build, beside the shared modules or by a bundler remap. It exports `bankVersion`, `tracks` and `questions` (required) and `bankPublication`, the record of where the content came from (optional; `null` when the host keeps none).

## Tests

The shared tests take their inputs from `test-config.mjs`: `STATSDIRECT_CONTENT_ROOT` (the folder holding `Learn/lessons.json`, `Learn/provider-course-example.json`, `analysis-menu.json` and `Help/`), `STATSDIRECT_LEARN_ARCHIVE` (an archived question bank; the comparison is skipped where none exists and fails where a named one is missing) and `STATSDIRECT_RSCRIPT` (or the repository's `RSCRIPT`). R expressions are written to a temporary file and run with `Rscript --vanilla`; the C locale is set on Windows only.
