# Learning Engine: CEFR and Five Activities

## 1. Level selection

The UI exposes seven product choices:

`PRE_A1 → A1 → A2 → B1 → B2 → C1 → C2`

CEFR formally has six principal reference levels from A1 to C2; Pre-A1 is also described in Council of Europe materials. In product UI, `PRE_A1` is supported as an additional starting band.

Keep three concepts separate:

- **Selected/target level:** what the learner chooses to study.
- **Estimated level:** optional output from a placement check.
- **Mastery:** the learner's demonstrated performance on particular vocabulary senses and activities.

Changing the selected level must not delete results from another level. Allow the learner to switch levels without losing history.

## 2. Content recommendation rules

The Prompt 06 public catalogue implements rule 1: a supplied selected level is filtered in the database, and an empty level returns an empty page rather than content from another level. Topic previews point to exact `VocabularySense` records; a shared headword may therefore appear with distinct meanings at different levels. Preview data is intentionally richer than future activity-question payloads and must not be reused to reveal correct answers.

Prompt 07 makes the media/content gate explicit before publication: at least five distinct same-level senses, approved image for every sense, approved pronunciation audio for every headword, meaningful image alt text, source/attribution/license metadata and audio locale/accent. Approval records editorial review only; it does not claim external assets were independently licensed. If a published topic uses an entry, sense or media asset, the dependency is protected until the topic is unpublished. This keeps all five future activities supplied with reviewed media without exposing review internals in learner APIs.

Use deterministic rules for the MVP:

1. Filter published topics by the selected target level.
2. Show assigned topics prominently when the learner has a current teacher assignment.
3. Within the level, prioritize topics that are not completed and fit the learner's recent interests.
4. After initial learning, recommend senses marked as weak or due for review.
5. If no content exists for the chosen level, show a clear empty state and let an authorized content editor add/publish material; do not silently show a different level as if it matched.

Topic-level rules can be expanded later, but the content editor must be able to override suggested ordering.

## 3. Five required activity types

Every topic has the same default order. Store activity type with an enum or validated constant, not arbitrary client text.

### 1. `AUDIO_TO_WORD` — Match up 1

- Show audio controls and written-word targets.
- Learner matches each audio item to the corresponding written word.
- Goal: initial association between sound and written form.

### 2. `WORD_TO_IMAGE` — Match up 2

- Show written words and images.
- Learner matches a word to its image.
- Goal: connect the word form to meaning.

### 3. `AUDIO_TO_IMAGE` — Match up 3

- Show audio items and image targets, without revealing the target written word before submission.
- Goal: recognize meaning directly from sound.

### 4. `FILL_IN` — Fill in

- Show an image/context and a word with missing letters or a defined blank.
- Learner enters the missing letters or the required answer, based on the configured mode.
- Persist the answer and correctness per question.

### 5. `DICTATION` — Listen & Type

- Play an audio recording and ask the learner to type the complete word/phrase.
- Do not send the correct answer in the pre-submission question payload.
- Save the submitted answer, replay count if enabled, attempt count, latency and correctness.
- This activity is the main spelling/listening checkpoint, but its score alone should not be described as proof of full language proficiency.

## 4. Activity sequence and retry policy

- Default sequence: 1 → 2 → 3 → 4 → 5.
- A topic can be marked complete when the required activities meet the configured completion rule.
- Allow retries. Keep each attempt as history; a new attempt must not overwrite the previous attempt.
- Teacher assignments may optionally set which activities are required, but default self-study uses all five in sequence.
- If the learner exits mid-activity, save a resumable state only if the session can be restored consistently. Otherwise mark it `ABANDONED` and allow a clean retry.

## 5. Scoring and answer normalization

- The backend generates/records correct answers and evaluates submitted answers.
- For basic single-word dictation, normalize leading/trailing whitespace and compare case-insensitively by default.
- Do not silently remove internal spaces, letters or meaningful punctuation from multiword answers.
- Support explicit accepted alternatives on a vocabulary sense or question when legitimate spelling variants exist.
- Store both the raw submitted response and the normalized comparison result, while applying data-retention rules.
- Define the scoring rule for partial Fill-in answers explicitly; do not mix partial-letter and whole-word modes unintentionally.
- Never trust a `score` or `isCorrect` value submitted by the frontend.

## 6. Mastery and review

A basic MVP mastery rule may classify a sense as:

- `NEW`: not attempted yet.
- `LEARNING`: attempted, inconsistent or recently incorrect.
- `PRACTISING`: repeated correct answers but not yet stable.
- `MASTERED`: meets a defined threshold across more than one attempt/activity.
- `REVIEW_DUE`: previously learned but due for another check.

Store raw history and derive aggregate mastery. Avoid permanently marking a word as mastered after one lucky answer. Start with transparent rules; introduce spaced repetition tuning later.

## 7. Content quality and licensing

- Store image alt text and audio locale/accent metadata where available.
- Prefer assets owned by the project or licensed for the intended use; record source/attribution and license.
- Do not scrape and republish arbitrary images/audio from search results.
- Have a content editor review the word, meaning, level, pronunciation and image/audio pairing before publication.

## Reference links

- [Council of Europe — CEFR](https://www.coe.int/en/web/common-european-framework-reference-languages)
- [English Vocabulary Profile](https://englishprofile.org/)


## Prompt 09 implemented API policy

See [LEARNING_API.md](./LEARNING_API.md) for exact routes, persistence, ownership, secrecy and recovery. Session = topic run; each activity retry is a separate attempt under ADR0001. All five must have a completed attempt, in order. A completion requires a saved response for every question; no pass threshold/mastery claim is invented.

The MVP Fill-in mode is `WHOLE_WORD`, using a fully masked letter/digit pattern with spaces/punctuation retained. Text normalization only trims outer whitespace and lowercases; current content has no accepted-alternative editor field. Each question allows up to five append-only `responseNumber` values. Score counts first responses; review also shows final correctness. Session total sums the first completed attempt per type and freezes at completion, so retries retain history without inflating that total.

Exact shuffled prompts and hidden keys persist before delivery. Game media must meet stricter URL/uniqueness/opaque-filename rules than catalogue publication; neutral game alt labels do not overwrite approved metadata. An unfinished session whose relevant publication/content changes fails safely and can be explicitly abandoned. Completed own history remains readable. No progress/mastery scheduler or frontend activity screen is added.

Migration/schema checks and offline tests do not establish live DB execution: the guarded existing MariaDB target contains two users and deploy/tests were refused. Preserve them and resolve the safe target before applying the learning migration.
