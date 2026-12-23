# Independent coaching practice simulator

## Overview

**Decision:** Build a standalone web product for people learning or practising coaching. The main reason to return is to rehearse a conversation with a realistic simulated client, see what happened, and try a different approach. The knowledge base supports that work. Neither a course nor a school account is a prerequisite.

**Personalisation starts on request.** The coach decides what to practise and when to look back. Keeping a history for the coach does not give the AI a standing invitation to analyse it.

This brief records the agreed product direction and feature set, not a claim that these features already work or must all ship at once. The product is independent of any school, programme or brand. Mentingo is a working prototype, not the model for the new interface.

## Analysis

Finding an explanation of a coaching technique is rarely the hardest part. The hard part is recognising a moment in a conversation, choosing a response, seeing its effect and trying again. A collection of articles or a chat window alone leaves the coach to organise that practice.

For example, in the [Marina pilot, turn 5](../../research/coaching-simulator/sessions/2026-12-05/marina.md), the coach suggested speaking to a manager. Marina replied that she did not want to speak to anyone about it yet. A useful review shows both lines, distinguishes what happened from a possible interpretation, and offers a chance to return to the moment before the advice. One exchange is not evidence that the coach habitually gives advice.

There are two ways to lose the value of this product. A library with too many screens recreates the problem of searching through slide decks. A system that constantly points out weaknesses turns voluntary practice into supervision. Make material easy to find, and make help easy to request without making it compulsory.

## Goals vs. Non-Goals

### What the coach can do

- **Run a full session.** Choose a simulated client with a distinct situation, motives and willingness to engage. The client reacts to the conversation and does not reveal everything at the start.
- **Practise one skill.** Work on a specific task such as agreeing on the purpose of a session. Review only what the exercise gave the coach a chance to demonstrate.
- **Try a short situation.** Respond to a difficult moment in a few turns, see the reaction and try another response.
- **Ask for help on pause.** Stop a simulation, discuss the visible exchange privately with the AI assistant acting as a teaching adviser, then resume at the same point. The aim is to help the coach notice something and choose their own response. See the [Marina walkthrough](practice-walkthrough.md).
- **Revisit a moment.** Return to an earlier client state without losing the original attempt. Compare the two exchanges or practise the same skill with another client.
- **Request a review.** See effective moves as well as missed opportunities, with quotations, the client's response, possible alternatives and a relevant exercise or reference. Distinguish a contrary action from insufficient evidence. The default is constructive feedback, not points or a pass/fail verdict.
- **Explore change over time.** Ask about selected attempts, look for recurring patterns and request a suggested next exercise or practice plan. The coach can ignore or change the suggestion.

### Three places, one search

| Area         | Purpose                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------ |
| Тренажёр     | Start with a client, a skill, a short situation or a description in the coach's own words. |
| Моя практика | Reopen attempts and saved reviews. Choose what to compare or practise again.               |
| База знаний  | Find a concept, question, technique or tool and move directly to related practice.         |

Each screen has one main task. Keep secondary details out of the way. No separate assistant section, compulsory chat, dashboard of scores or copy buttons without a clear use. The simulator plays the client, the observer reviews the exchange, and the assistant helps the coach find and use material. The client does not turn into a tutor mid-conversation.

The reference library is useful from the start, without a school uploading anything. Include ICF competencies and their definitions, relevant markers, ethics, example questions, common methods and tools, and a practical session outline with questions by stage. Link each item from relevant contexts instead of duplicating it. Distinguish official sources from illustrative questions and teaching aids. Do not present a particular school’s approach or a fixed session sequence as an ICF requirement. Check sources and reuse rights before publication.

Ordinary search covers the whole library and works without a model. «Карпман» should lead straight to the relevant page. «Объясни на примере» asks for an explanation with a link to the source. «Хочу это отработать» asks for a relevant exercise. None of these requests requires reading the coach's history.

### Outside the initial scope

- Observing, recording or assisting real client meetings, including live notes and prompts.
- School workspaces, course administration, cohorts, white labelling and certification.
- Continuous profiling, unsolicited coaching, automatic assignments or a mandatory personal track.
- A general platform for every profession. Other disciplines and an optional self-check mode can be considered later. A simulation is not professional accreditation.

## Key Decisions & Staging for Next Steps

### What “on request” means

| Coach's action                       | System response                                                                                                                                                         |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opens the trainer or history         | Show practice choices or saved attempts. Do not run a new analysis or display inferred weaknesses.                                                                      |
| Pauses a simulation                  | Keep the client's state and the coach's draft intact. Pausing alone does not call the assistant.                                                                        |
| Asks the adviser a question          | Use the visible dialogue up to this point, not the hidden scenario or other attempts. Keep the consultation out of the client conversation and its review.              |
| Selects «Разобрать сессию»           | Review this attempt only. A suggestion based on this conversation belongs in its review.                                                                                |
| Selects «Сравнить тренировки»        | Make the selected attempts visible before analysis. Cite the exchanges behind each finding. Say when the evidence is too sparse or the tasks are not comparable.        |
| Asks «Что мне потренировать дальше?» | Suggest an exercise based on the stated goal or current review. If looking back would help, let the coach choose which attempts to use. Offer a plan only if requested. |

A request applies to that task, not to future sessions. Do not quietly build a profile in the background and merely hide it until asked. A neutral action such as «Подобрать упражнение» makes the feature discoverable without suggesting the system has been watching. A coach can complete the entire practice cycle without requesting a comparison.

### Text first

Use text for both sides of the simulation, the optional consultation and the review. Test whether the coach can make a choice, see the client's reaction, understand the feedback and try another approach. Voice input and spoken replies are a later step, not a prerequisite for this test.

Only sent messages count as dialogue. Neither the simulator nor the observer treats typing time, edits to a draft or time away as evidence about the coach. A text review can cite wording and sequence, but cannot assess vocal tone, interruptions or the use of silence.

### First end-to-end check

Start with one skill and a realistic client. Let the coach practise, request a review, inspect the cited moment, open a relevant reference and try again. Then offer comparison as an explicit action. Check whether the coach can explain what they would change and demonstrate it in a different situation. Do not treat a completed exercise or the model agreeing with itself as proof of learning.

The [simulator prototype](../../specs/ai-coaching-simulator-design.md) and [experiments with observation-based feedback](../../research/coaching-simulator/judge-models/2026-12-07-observable-rubric.md) inform this work. They do not settle the new product's architecture, expert calibration, data retention, commercial terms or release plan.
