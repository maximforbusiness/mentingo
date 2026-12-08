# Session Structure Reference Business Spec

## Business Overview

An organization needs one place that answers "what does a coaching session look like, and what does the coach
actually do at each stage". Today that knowledge sits in webinar slides, spread over seven decks, and a methodologist
writing a lesson or an assessment rubric has to reconstruct it from memory.

The page shows the five stages of the course session with the tasks, the behaviours that matter, the questions, the
places where it goes wrong and the competencies each stage exercises. It also shows the frame around the stages — the
three-part coaching agreement, the seven goal criteria, the principles that hold across the whole session — and how
the course structure compares with the published models.

## Who Uses It

- A methodologist writes a lesson or an assessment rubric and needs the questions and the pitfalls of a specific
  stage, in the wording the course uses.
- A course author checks whether a lesson covers all five stages or only the first two.
- An administrator or trainer explains to a client-facing team what "coaching position" means at each stage.

## Feature Functions

- Show the five stages on one timeline, with the opening goal and the session result as the frame around them, and the
  coaching position as the base the whole session stands on.
- For the selected stage: its purpose, its tasks, what matters there, its questions, the risks, the competencies it
  exercises, the instruments it uses and the gaps still left in the wording.
- Mark every statement with where it comes from: quoted from the course, restated in our words, from a published
  model, or our own writing.
- Show the coaching agreement in three parts, the seven goal criteria with their questions, and the principles that
  apply across all stages.
- Compare the course structure with GROW, CLEAR and OSKAR, state where those models disagree, and state that no
  research shows one of these structures producing better results.

## End-User Value

A methodologist finds the questions and the risks of a stage in one place instead of searching slides, and can see
which statements are the course's and which are ours. Authors can see where a lesson's structure is thin. The
organization keeps one visible version of its session model instead of a slide screenshot that nobody can search.

## How It Works

Administrators and content creators reach **Session structure** in the **Manage** navigation group, or open
`/admin/session-structure` directly. The page opens on the first stage.

The header states the number of stages, questions and tasks, then how many statements are quoted from the course, how
many are restated in our words and how many we wrote ourselves. A legend explains the three levels: a quoted line
carries no badge but a reference chip to the marker or instrument it implements; a restatement and our own wording are
badged, so a paraphrase can never be read as a quotation. The timeline shows the goal for the session, stages one to five, and the result of the session; selecting
a stage opens its detail. Under the timeline the page states that the whole session runs on the coaching position.

The stage detail opens with the stage's purpose, then a card for the tasks, one for what matters at that stage, one for
the questions with their count, and one for where it goes wrong. Statements that are not from the course carry a
badge. References to an instrument or a marker appear as a chip next to the statement. A stage whose competency is
missing from the source material says so, and the stage card keeps the competencies and instruments as identifiers.

Below the stages the page shows the frame: the coaching agreement in three parts, the opening goal with its tasks and
questions, the seven goal criteria with the question that tests each, and the principles that hold across all stages.
Then it compares the course structure with GROW, CLEAR and OSKAR, lists the three points where those models contradict
each other, and states the evidence position in a highlighted note.

The page reads a generated data file built from the repository model, so it is identical for every organization and
needs no request. It does not edit anything.

## Key Technical Context

- Route `admin/session-structure` renders `apps/web/app/modules/SessionStructure/SessionStructure.page.tsx`.
- Access reuses the course-edit requirement; the Manage navigation group shows the link to administrators.
- Data comes from `apps/web/app/modules/SessionStructure/sessionStructure.generated.json`, built by
  `pnpm methodology:build` from `methodology/session/session-structure.yaml`. `pnpm methodology:check` fails when the
  artifact is stale and runs first in the web `lint-tsc` script, which the frontend pull-request workflow executes.
- The generator enforces provenance: a statement marked as quoted from the course must carry references, every
  element must declare one of four known sources, stage order must be sequential, stage identifiers and questions must
  be unique, and instrument references are resolved to readable titles.
- The classification was verified once against the extracted slide text: of 100 statements, 20 are found verbatim in
  the decks, 66 are restatements, 13 are ours and one comes from a published model. That check is how the numbers on
  the page were produced, and it is why most of the page is honestly labelled as a restatement rather than a quote.
- The stage names come from one slide (deck 6, page 24); tasks, questions and behaviours are gathered from other
  slides and each stage names the file it came from.
- The framework is platform-wide: it is a file in the repository, not tenant data.

## Test Evidence

Unit tests cover the five stages on the timeline, the default stage and its tasks and questions, switching stages and
seeing that stage's own questions, the badge that separates our wording from the course, the frame with the agreement
and the goal criteria, and the models comparison including the evidence note. Navigation configuration tests cover the
new entry. There is no browser test and no accessibility sweep for this page.

## Known Gaps

- Thirteen statements are our own writing, mostly per-stage risks: the source material has no pitfall catalogue.
  Sixty-six more are restatements, so the page communicates the course position rather than quoting it.
- The stage model comparison is built for the page; the decks do not compare their structure with GROW, CLEAR or OSKAR.
- Stage 3 and the competencies behind the last two stages lean on competency 7 and 8, which the Level 1 material never
  unfolds.
- The page is not connected to the AI evaluation rubric: a lesson's rubric still has to be assembled by hand from this
  model.
