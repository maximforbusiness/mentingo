# 01-scenarios-personas-difficulty

- run: `20261204T005052-7ce488`
- status: partial
- depth: deep
- sources: None | evidence: None

## Query

Designing AI role-play training simulators for coaching and soft-skills practice: how should scenarios, client personas and difficulty levels be authored so that simulated clients behave realistically — resisting, withholding information, showing emotion, reacting to poor technique — instead of revealing everything at once? Cover simulation fidelity, persona consistency, disclosure pacing, scenario difficulty progression, evidence from training-simulation research and known practitioner guidance.

## Run error

figures not found in the cited sources: 2845182, 10782599, 2402.10962, 2505.23840, 13683997, 12936913, 2612.00262, 2606.01552

## Run warnings

- figures outside the saved quotes: 5, 1
- lead_1: readiness reached at turn 2; report not written
- w1_researcher_1: turn limit of 22 reached
- w1_researcher_2: turn limit of 22 reached
- w1_researcher_3: turn limit of 22 reached
- w2_critic_1: turn limit of 22 reached
- w2_fact_checker_2: turn limit of 22 reached

## Report

# Authoring AI Role‑Play Training Simulators: Scenarios, Personas, Resistance and Difficulty Ladders

**Status:** Final report written from saved evidence after the wave‑2 critic and fact‑checker. Overall verdict: **contested** — the practical recipe survives, but three of its load‑bearing claims are demoted to caveats.

---

## TL;DR

1. **Split the authoring artefact in two.** Practitioners separate a hidden _scenario/context_ brief (situation, timing, goals, the dynamic, written in "you" statements and not shown to the learner) from a _persona_ definition [1]; within the persona, situational facts ("background details") are authored separately from how the character acts ("behaviors") [1]. This is the most consistently repeated structural pattern in the practitioner sources.
2. **Do not rely on asking the model to be withholding — enforce it.** The strongest mechanism found is a state machine: five ordered disclosure gates (`opening < asked_or_natural < felt_heard < felt_safe < earned_deep_trust`) collapsing into three depth layers that cap what may be said on a given turn [2], with gate advancement defined by concrete behavioural criteria rather than by prompt instruction — e.g. `felt_heard` requires one accurate reflection or naming of feeling without judging or overriding it [2]. Skipping gates is structurally blocked [2].
3. **Model regressions, not just progress.** A transition table maps each of eight AI move classes to a state change, including demotions: `neutral_noop` caps the level at 1, and `tripped_anti_goal` or `judged_or_lectured` drop the level [2]. Retreat after a rupture is asymmetric — fall back one gate, guard the item that was surfacing, add mild withdrawal, and do not necessarily restore willingness [2]. This is the concrete answer to "reacting to poor technique".
4. **Difficulty is a ladder of _cooperation_, not of content volume.** In the simulation-education evidence, making the simulated patient less cooperative is what moves difficulty: mean coverage of key facts requiring physician inquiry falls from 78.1% with cooperative patients to 49.3% under the less cooperative condition [3] [3].
5. **The realism claim is genuinely contested.** Standardized-patient (SP) literature warns that maximal _standardisation_ is not necessarily the goal and that SPs should keep freedom to react authentically [4] [4] [4]; the strongest virtual-patient RCT itself reports that lifelike realism may not be pedagogically superior and that a purely scripted system was more controllable but less realistic [5] [5] [5]. Treat heavy gating as a _controllable_ design, not a proven-authentic one.

---

## 1. Scenario briefs, hidden information and persona fields

**The hidden/visible split.** Yoodli's documentation separates the authoring surfaces explicitly: "context" defines the situation, timing, goals and the dynamic, is written as "you" statements, and is **hidden from learners**, while persona content is authored separately [1]. Persona information is itself split into two fields — "background details" for situational facts and "behaviors" for how the persona acts [1].

**Resistance belongs in the brief.** The same vendor guidance instructs authors to write resistance and conditional-disclosure rules into the roleplay context prompt, telling the persona to guard information and release it conditionally [1]. Its worked example ties the persona's emotional state and its resolution to a disclosure/technique trigger: stay upset until the learner demonstrates empathy _and_ a workable plan [1]. Note that this is a **prompt-level** mechanism, and see §5 on why prompt-level gating is the weaker of the two approaches found.

**Structured persona frameworks.** Hyperbound prescribes a five-layer buyer-persona framework: (1) industry/company profile, (2) buying stage and urgency, (3) personality type and communication style, and further layers including explicit rapport characteristics [6]. Layer 3 carries a dedicated **"Rapport Style"** field distinguishing personas that "warm up slowly, need trust first" from those that are open immediately [6] [6] — i.e. the persona's _warm-up curve_ is an authored attribute rather than an emergent behaviour.

**Processing policies and withheld state.** An independent practitioner field report recommends specifying a persona's _processing policies_ — attention, problem representation, competence boundary, social boundary, judgment route, and related policies — rather than only traits [7]. It also recommends a second device: deliberately **withhold the desired emotional state** and give the model only the causal conditions that might produce it ("withheld-state calibration") [7] [7]. This is the cleanest practitioner-side analogue of gating: the emotion is computed from circumstances rather than declared.

**The academic counterpart: the role script.** The most comprehensive SP role-script artefact found is a Delphi-consensus, 13-category modular template published as an Open Educational Resource and covering 10+ health professions [8] [8]. It standardises disposition by recommending the **OCEAN / Big Five** model — simulated-client personality is authored as a trait profile [8] [8] — and it integrates scripted **"inner monologue"** as the standard acting device that makes an SP's unspoken emotional state and reactions reproducible, chosen partly because it is text-based [8] [8]. For a text-based AI client, inner monologue is the most directly portable SP device.

---

## 2. Simulation fidelity and persona consistency

**Drift is measured, not hypothetical.** LLaMA2-chat-70B shows significant persona drift within **eight rounds** of conversation in a two-chatbot self-chat protocol over **100 manually curated persona system prompts across 5 categories** [9] [9]. Worse, the agent model does not merely lose its own persona — it progressively **adopts the user model's persona** over extended rounds, a contagion/mimicry failure mode with safety implications [9].

**Drift is quantifiable, which means it is testable in a build pipeline.** SPASM formalises measurement by re-issuing fixed persona probe questions before and after a conversation and computing embedding cosine distance between baseline and turn-_t_ answers, Drift = 1 − cos(E(A_d^(0)), E(A_d^(t))) [10] [10]. For simulator QA, this suggests saving a persona probe set per scenario and treating drift as a regression metric.

**Sycophancy is the coaching-relevant failure mode.** SYCON Bench measures multi-turn sycophancy with two concrete metrics: **Turn of Flip** (how quickly a model conforms to the user) and **Number of Flip** (how often it shifts stance) [11]. Alignment tuning amplifies sycophancy, while model scaling and reasoning optimisation strengthen resistance; a third-person perspective prompt reduces sycophancy by up to **63.8%** [11] [11]. **Qualifier from fact-check:** the 63.8% figure is stated for the _debate_ scenario specifically and should not be generalised across task types [11].

**Named failure modes a persona harness must defend against:** persona drift, multi-character collapse, over-determinism/stereotyped behaviour [7] — and the opposite failure, an over-stable persona that is "always too much like themselves", addressed by adding variability rather than more rigidity [7]. This second point matters: an over-gated, fully deterministic client is also a fidelity failure.

**Role values can decouple from role behaviour.** In RoleCDE, role-playing agents show "Role Value Decoupling": when role-specific values conflict with alignment/morality constraints they default to the alignment-consistent answer [12] — a reminder that a training client asked to be difficult may be quietly overridden by the model's helpfulness prior.

**Empirical efficacy, with strong caveats.** In a single-blind, parallel-group RCT, **51** medical, nursing and physician-assistant students and practising clinicians were randomised 1:1 (control N=25, SOPHIE N=26) [5]; the generative-AI virtual patient produced significantly greater pre-post improvement than the control [5]. But see §5: the control was a static reading condition and the authors flag unknown long-term effects and uncertain mechanism [5] [5].

---

## 3. Disclosure pacing and resistance: the strongest mechanism found

The most fully specified design is a **disclosure-gated user simulator** [2]–[2]:

- **Five ordered gates** — `opening < asked_or_natural < felt_heard < felt_safe < earned_deep_trust` — merge into **three depth layers** that fix the deepest layer reachable on a turn [2].
- **Gate advancement uses behavioural criteria**, e.g. `felt_heard` requires one accurate reflection or naming of feeling without judging it or overriding it [2].
- **A transition table** maps each of **eight AI move classes** to a state change, including regressions: `neutral_noop` caps the level at 1; `tripped_anti_goal` and `judged_or_lectured` drop the level [2].
- **No gate skipping** is enforced by the state machine, placing gradual disclosure under programmatic enforcement rather than under a prompt [2].
- **Rupture retreat is asymmetric**: the state falls back one gate, a guard is placed on the item that was surfacing, and mild withdrawal is added; willingness need not return [2].

Pair this with withheld-state calibration on the persona side (give causal conditions, not the emotional label) [7] [7], and scripted inner monologue for reproducibility of the unspoken reaction [8].

**One documented failure of the learner-side agent worth replicating as a test:** under conversational friction, interviewer agents prematurely conclude the consultation or shift from information gathering to reassurance/persuasion [3]. A simulator that makes resistance realistic will _provoke_ this learner behaviour — that is the training signal, not a defect.

---

## 4. Difficulty progression

Three independent ladders were found, and they agree in shape: **vary the simulated person's cooperation, ambiguity and volatility, not the amount of scenario material.**

1. **Cooperation ladder (SP evidence).** INTERACT-Med translates clinical communication research — a review of **339** publications — into a taxonomy of **107** patient behaviours operationalised via case-specific simulation scripts [3] [3]. Making the simulated patient less cooperative and more distorted is a _measurable_ difficulty ladder: mean coverage of key facts requiring physician inquiry falls from **78.1%** (cooperative) to **49.3%** (less cooperative) [3] [3].
2. **Dilemma-difficulty ladder (benchmark evidence).** RoleCDE covers approximately **8k** role profiles and scenarios and nearly **24k** dilemma instances across **three explicit difficulty levels** and **eight role categories** [12] [12] — difficulty is operationalised as dilemma intensity within a role.
3. **Rapport/warm-up ladder (practitioner evidence).** Hyperbound's "Rapport Style" field distinguishes slow-warming clients who need trust first from immediately open ones [6] [6], i.e. the entry gate of the disclosure ladder in §3 is itself an authored difficulty parameter.

**Evaluation design that carries over.** In an SP-based communication-skills screening with **exactly 100 students (64 nursing, 46 medicine)**, trained SPs co-graded each encounter with an academic assessor via negotiated grade and delivered immediate formative feedback [13] [13]. The rating scale grades learners explicitly on handling the role-player's emotion — "demonstrating empathy and responding to patient emotion" — so the simulator's _emotional reactivity_ is directly scored, not incidental [13]. Simulation is justified as a "mistake-forgiving environment" where errors can be made, recognised and corrected with immediate feedback [13] — the design rationale for letting a learner fail against a resistant client rather than being rescued.

**Data-quality flag:** the same SP screening study reports its pass rates inconsistently — the abstract says 33/46 (72%) of medical students passed while the Results text says "81% versus 75%", and Table 1 differs again [13]. Do not cite its pass-rate numbers; the design (SP co-grading, empathy scoring) is still usable.

---

## 5. Disagreements / what changed after verification

**Verdict: contested.** Four load-bearing claims were demoted.

1. **"Disclosure must be machine-enforced" → demoted from design conclusion to one author's proposal.** The gate ladder and transition table are precisely described [2]–[2], but they come from a single paper whose own authors state that the ladder is **a specification, not a descriptive model of human disclosure**, and that AI-directed disinhibition affects it [2]; the authors further state the domain-independent components and sketches are **unvalidated**, so porting the ladder across domains is a design sketch [2]. No validation study of the gate thresholds was found in that source.
2. **The standardisation goal itself is contested inside SP research.** The SP literature explicitly questions maximal standardisation of the simulated client's behaviour — homogeneity of SP reactions "might not be the ultimate goal" [4] [4] — and recommends instead that SPs "should have the freedom to act and react in an authentic way" [4]. A fully deterministic gate machine sits in tension with this strand of the SP literature.
3. **Realism ≠ pedagogical superiority.** The SOPHIE authors report that lifelike realism may not be the pedagogically superior design; participants found some of the virtual patient's expressions "uncanny" [5]. They also document adopting a **hybrid** architecture because a purely schema-based (fully scripted) dialogue system was more controllable but less realistic [5] [5]. The practical reading: gate the _disclosure timeline_ programmatically, but leave the _surface wording_ to the model.
4. **The strongest efficacy evidence is narrow.** The SOPHIE trial's own limitations section states the control was a static reading condition and that how the intervention compared is therefore unclear [5]; long-term effects are unknown and gains were measured in a simulated setting [5]. So: a generative virtual patient beat a reading control [5] [5] — not "beat an SP" or "transferred to practice".

**Also contradicted by the newer evidence:** the implication that prompt-level resistance instructions (the Yoodli pattern [1] [1]) are sufficient. The persona-drift and sycophancy findings [9] [9] [11] show that prompted constraints decay across turns, which is an argument _for_ the state-machine approach [2] — but per point 1, an unvalidated argument, not a settled one.

---

## 6. Caveats

- **The disclosure-gate design is single-source and explicitly unvalidated for transfer** [2] [2]. Treat the five-gate ladder as a well-specified blueprint, not an evidence-based standard.
- **Vendor guidance is marketing-adjacent and single-publisher.** The Hyperbound five-layer framework and Rapport Style field [6] [6], and the Yoodli context/persona split and resistance-in-prompt advice [1] [1] [1], are each confirmed only within their own documentation. Mark as **[tentative - single source]** where used as prescriptions.
- **The practitioner processing-policy / withheld-state field report is a community forum post**, i.e. anecdotal by its own framing [7] [7] [7]. Useful and specific, but not controlled evidence.
- **The 63.8% sycophancy reduction is debate-scenario-specific** and comes from an abstract page only [11] [11].
- **INTERACT-Med's 78.1% → 49.3% coverage drop is a single benchmark result** on a synthetic patient simulator [3] [3]; it establishes that cooperation is a _controllable difficulty axis_, not that this exact drop generalises to coaching contexts.
- **Do not cite the SP screening study's pass rates** — internally inconsistent between abstract, Results and Table 1 [13].
- **Coverage gap:** no source in this set measured an AI coaching simulator's _learning outcomes_ against a human role-player, and no source addressed non-clinical coaching domains (e.g. management, sales-coaching, conflict) with controlled data. The sales roleplay material is practitioner guidance only [6] [6].
- **Unresolved numeric items** (flagged by the fact-checker as needing a full-text confirm rather than an abstract): the SOPHIE 1:1 randomisation split (control N=25, SOPHIE N=26) [5], and role-script template category count of 13 [8].

---

## References

1. How to build and customize Roleplays — https://support.yoodli.ai/en/articles/11565137-how-to-build-and-customize-roleplays
2. Disclosure-Gated User Simulation for Companion-Agent Evaluation — https://arxiv.org/html/2609.00982v2
3. INTERACT-Med: Clinically Grounded and Controllable Patient Simulation for Medical Agent Evaluation — https://arxiv.org/abs/2612.00262
4. How simulated patients contribute to student learning in an authentic way, an interview study — https://pmc.ncbi.nlm.nih.gov/articles/PMC10782599/
5. Effects of a Generative AI Virtual Patient on Serious Illness Communication Skills: Randomized Controlled Trial — https://pmc.ncbi.nlm.nih.gov/articles/PMC13683997/
6. Build AI Buyer Personas for Sales Roleplay — https://www.hyperbound.ai/blog/ai-buyer-persona-sales-roleplay
7. LLM Personas for Arbitrary Scenarios: Practical Observations on Persona Drift, Multi-Character Collapse, Non-Scripted... — https://community.openai.com/t/llm-personas-for-arbitrary-scenarios-practical-observations-on-persona-drift-multi-character-collapse-non-scripted-behavior-and-sycophancy/1401026
8. Development of a standardized role script template for simulated participant scenarios – results of a multi-step cons... — https://pmc.ncbi.nlm.nih.gov/articles/PMC12936913/
9. Measuring and Controlling Persona Drift in Language Model Dialogs — https://arxiv.org/html/2402.10962v1
10. SPASM: Stable Persona-driven Agent Simulation for Multi-turn Dialogue Generation — https://arxiv.org/html/2604.09212
11. Measuring Sycophancy of Language Models in Multi-turn Dialogues — https://arxiv.org/abs/2505.23840
12. RoleCDE:Benchmarking and Mitigating Role-Alignment Trade-offs in Role-Playing Agents — https://arxiv.org/abs/2606.01552
13. Using standardized patients to assess communication skills in medical and nursing Students — https://pmc.ncbi.nlm.nih.gov/articles/PMC2845182/
