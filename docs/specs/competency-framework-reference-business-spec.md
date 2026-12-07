# Competency Framework Reference Business Spec

## Business Overview

An organization needs one place to see the competency model it teaches and assesses, in the exact wording that the
source material uses. Methodologists and course authors otherwise work from slide decks and spreadsheets, retype
markers into lesson settings and disagree about which wording is current.

The page shows one published version of the framework: eight competencies in four domains, their official markers,
the observable checklist wording where the material provides it, and an explicit list of what the material does not
cover. It is a read-only reference in this release; the model itself is maintained in the repository.

## Who Uses It

- A methodologist checks how a competency is worded before writing an assessment rubric, and sees which competencies
  have observable wording that a transcript can be checked against.
- A course author confirms which competencies a lesson can realistically assess and where the material gives no
  observable markers.
- An administrator sees the gaps in the source material instead of discovering them while configuring an AI lesson.

## Feature Functions

- Show every competency of the published framework grouped by its domain, with a status: observable, official only,
  or not covered by the source material.
- Show the definition of the selected competency, its official markers with their identifiers, and its observable
  markers with the official markers they map to.
- State the gaps of each competency: missing definition, only official wording, markers that cannot be judged in a
  single session.
- Search across competency titles, definitions and marker text; filter by status.
- List the instruments of the source course and the ethics code the model refers to.
- State where the model comes from and that marker wording is shown in the source language.

## End-User Value

A methodologist answers "what exactly does this marker say, and can we check it in a transcript" in one screen
instead of searching a deck. Course authors and administrators learn the limits of the material before promising an
assessment that the framework cannot support. The organization keeps one visible version instead of transcripts of
the standard spread across documents.

## How It Works

Administrators and content creators reach **Competency framework** in the **Manage** navigation group, or open
`/admin/competency-framework` directly. The page opens on the first competency of the first domain.

The header states the framework title, its variant, the number of competencies, official markers, observable
markers, competencies with observable wording, and competencies missing from the source material. A legend explains
the two layers: official markers are the language of the standard and cannot be proven or disproven by one
transcript; observable markers describe what the coach actually does in a reply and can be checked.

The list groups competencies by domain and shows each competency's identifier, title, status and marker counts in
both layers. Selecting one opens its definition, the notice that applies to it, its official markers, its observable
markers with their mapping to official ones, its gaps, its instruments and its source file. Competencies that the
source material does not unfold show the same detail with the notice that they are named but not described.

Search filters the list by any word in a competency title, definition or marker text; status filters narrow the list
to competencies with observable wording, to those with official wording only, or to those missing from the material.
The two combine. A search that matches nothing states that instead of showing an empty tree.

The page reads a generated data file built from the repository model, so it is identical for every user in every
organization and needs no request. Changing the model means changing the source and rebuilding the file; the page
does not edit the framework.

## Key Technical Context

- Route `admin/competency-framework` renders `apps/web/app/modules/CompetencyFramework/CompetencyFramework.page.tsx`.
- Access uses the existing course-edit requirement, so administrators and content creators can read it; the Manage
  navigation group shows the link to administrators.
- The data comes from `apps/web/app/modules/CompetencyFramework/framework.generated.json`, built by
  `pnpm methodology:build` from `methodology/competencies/*.yaml`. `pnpm methodology:check` fails when the artifact is
  out of date. The check runs first in the web `lint-tsc` script, which the frontend pull-request workflow already
  runs, so a model change that was not rebuilt fails lint instead of silently leaving the page stale.
- The generator validates the model before writing: unique competency and marker identifiers, known layers and
  statuses, an observable marker always mapped to an official one, no competency that claims the checklist without
  providing it, and every domain referencing a described competency.
- The framework is platform-wide, not tenant data: it is a file in the repository, not a database table, and it is
  not editable in the application.
- Marker wording stays in the language of the source material; interface chrome is translated.

## Test Evidence

Unit tests cover the rendered header and statistics, the default competency, switching the detail panel, search
matching text that appears only in a marker, the status filter, and the notice for a competency without observable
wording. Navigation configuration tests cover the new entry. There is no browser test for this page and no
accessibility sweep; the read-only surface and the generated data are the reason it was not prioritised.

## Known Gaps

- The model is not editable in the application: editing means changing YAML and rebuilding.
- Competencies 7 and 8 and the observable wording for competencies 1, 2 and 3 come from later material or from our
  own drafting, not from the current source decks.
- The framework is not yet connected to the AI evaluation rubric or to the competencies plugin catalog, so the same
  taxonomy is still described in two places.
