# Learning host contract

Contract 1, 6 November 2026. The Learning page (`app.mjs` and the modules beside it, bundled by each host) and the host application agree on what follows. `host-contract.json` carries the number. The page sends it in `ready` and exposes it as `window.statsDirectLearn.hostContract`.

Each host is to compile in the number it implements and refuse a mismatch twice: at build, where its importer or bundler compares `host-contract.json` with the host's constant, and at load, where its `ready` handler answers `loadError` and stops. On 6 November 2026 the page sends and exposes the number and neither host yet reads it; the Mac host and the Windows host add the two checks when they take the package as a submodule, and until then a mismatch is caught only by the tests and suites of each build.

Bump the number on any addition, removal or renaming of an action, a callback, a required field of either, a `lessons.json` field a host reads, a kind string, or an element id a host touches. Optional additive fields do not bump it.

## The bridge

The host registers `window.statsDirectHost` before the page runs: an object with `platform` (`mac` or `windows`) and `postMessage(body)`. Until every host registers it, the page falls back to the WebKit handler `window.webkit.messageHandlers.statsDirectLearn`, which the Windows host shims on WebView2 (`host.mjs`). The Windows host wraps every message it receives in its own `viewGeneration` envelope and drops messages from an earlier generation; that envelope is the host's, outside this contract. The page takes the platform from `settings.platform` when the host sends one, else from `statsDirectHost.platform`, else from the bridge in use; it sets the class `host-<platform>` on the document element and chooses its wording by it.

## Actions, page to host (all required)

| Action | Payload |
|---|---|
| ready | hostContract |
| save | state (schemaVersion 2, in its saved form), revision |
| settings | none; the host shows its sign-in and answers with the settings callback |
| workspace | choice, or none to ask for the choices |
| ask | id, userMessageID, lesson, profile, stage, practiceContext, learningGoals, messages |
| cancel | id |
| help, example, r | action, lesson |
| copyCode | code: at most 100,000 units; the Mac counts UTF-8 bytes and Windows UTF-16 units, and a longer block is answered with a notice (to be made one rule at the next bump) |
| openRCode | generation, lessonID, messageID, blockIndex; optional code, the clicked block's text as the page shows it, and optional before, the code the page shows in each of the message's R blocks before it (see Code blocks); the host opens the code and never runs it |
| export | format, record, text, html |
| email | recipient, record, text, html |
| captureLearningEvidence | documentID |
| importProviderReview | none |
| exampleCourse | none |
| importCoursePack | none |

An unknown action is to be answered with a notice, never dropped silently. On 6 November 2026 both hosts still drop it; the notice comes with the contract checks.

## Callbacks, host to page (all 19 required on both hosts)

| Callback | Payload the page reads |
|---|---|
| bridgeGeneration | the generation token, kept for openRCode |
| restore | the saved state, or null for a new record |
| loadError | message |
| settings | configured, disabled, service, label, signingIn; platform (optional) |
| recordSharingConsent | the consent entry; returns {state}, and throws before the record is loaded |
| workspace | choice, choices [{id, title, kind}], label; the page relies on the kinds report and r, other kinds are the host's |
| partial | id, text (ignored unless id is the pending reply) |
| resumeReply | action (reply or tutorError), value, partial; only after the record is loaded |
| diagnostics | an object stored in the record as sent |
| toolActivity | id, text (shown while id is the pending reply) |
| saved | the revision number saved |
| notice | message |
| reply | id, text, model, responseID, promptVersion, courseSources [{id, title, url?, retrievedAt?}], workspaceSources [strings], diagnostics (optional) |
| tutorError | id (optional), message, diagnostics (optional) |
| exportRecord | none |
| coursePack | the pack object, or null |
| providerReview | the review object |
| evidence | title, at, text |
| showOptions | none |

Windows implements `toolActivity` when it takes the package; the Mac calls all 19 today. A host calls no callback the page's declared contract lacks, and the page defines every one of these. `resources` is a Mac host call with no page member and is not part of the contract; it is to be removed.

## Order and semantics

- `bridgeGeneration` precedes `restore`; `resumeReply` comes only after the page has loaded; the other ready-time callbacks may come in any order (the two hosts order them differently).
- Stop: the page keeps `pending`, posts `cancel` and reports `tutorError` itself, so the learner's question and the streamed partial reply stay in the transcript with the stop notice. The host's own `tutorError` on cancellation is ignored once `pending` is clear. The Windows copy at origin/main (6 November 2026) clears `pending` first and removes the cancelled question; it adopts the page's semantics with the package.
- Ids: the assistant entry's id equals the request id; every entry carries `lessonId` except the welcome entry, which belongs to the epidemiology lesson by the page's and both hosts' fallback; `ask` carries `userMessageID`; `openRCode` carries the generation token. The host keeps R contexts by request id, rebuilds the script from the saved conversation filtered by `lessonId`, and never runs it.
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

## The bank module

`bank.mjs` is supplied by the host build, beside the shared modules or by a bundler remap. It exports `bankVersion`, `tracks` and `questions` (required) and `bankPublication`, the record of where the content came from (optional; `null` when the host keeps none).

## Tests

The shared tests take their inputs from `test-config.mjs`: `STATSDIRECT_CONTENT_ROOT` (the folder holding `Learn/lessons.json`, `Learn/provider-course-example.json`, `analysis-menu.json` and `Help/`), `STATSDIRECT_LEARN_ARCHIVE` (an archived question bank; the comparison is skipped where none exists and fails where a named one is missing) and `STATSDIRECT_RSCRIPT` (or the repository's `RSCRIPT`). R expressions are written to a temporary file and run with `Rscript --vanilla`; the C locale is set on Windows only.
