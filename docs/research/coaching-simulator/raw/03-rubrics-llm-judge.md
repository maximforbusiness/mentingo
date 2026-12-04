# 03-rubrics-llm-judge

- run: `20261204T011513-d4603f`
- status: completed
- depth: deep
- sources: None | evidence: None

## Query

Rubric-based LLM-as-judge evaluation of coaching and communication conversations in training simulators: how to design criteria, score anchors, critical/blocking errors and pass thresholds; evidence on inter-rater reliability between LLM judges and human experts, known judge biases (verbosity, position, self-preference, leniency) and mitigations; deterministic scoring vs model scoring; calibration and human-in-the-loop workflows; published coaching-competency assessment frameworks used as rubric sources.

## Run warnings

- figures outside the saved quotes: 0.5
- rubric gaps: partial: Find authoritative sources on how rubric-based evaluation of conversational/dialogue quality is designed: rubric criteria construction, score anchors / level descriptors, critical or blocking errors (must-pass criteria), and pass thresholds. Also cover determi — explicit guidance on pass-threshold setting and a direct deterministic-vs-model scoring comparison; partial: Collect empirical evidence on inter-rater reliability / agreement between LLM judges and human expert raters, and on known judge biases (verbosity, position, self-preference / self-enhancement, leniency / positivity, sycophancy) with documented effect sizes an — leniency/positivity bias evidence with effect sizes; partial: Identify published, citable coaching / communication competency frameworks that can serve as rubric sources, and document calibration and human-in-the-loop (HITL) workflows for LLM-judge evaluation programmes. — documented human-in-the-loop workflow designs for judge calibration programmes; not in the plan: Evidence specific to rubric-based judging of coaching/communication conversations inside training simulators, rather than general chatbot or clinical-interview benchmarks
- lead_1: stalled: no new claims in 7 turns
- w1_researcher_1: turn limit of 22 reached
- w1_researcher_2: turn limit of 22 reached
- w1_researcher_3: turn limit of 22 reached
- w2_critic_1: turn limit of 22 reached
- w2_fact_checker_2: turn limit of 22 reached

## Report

<｜DSML｜ calls>
<｜DSML｜ invoke name="write_report">
<｜DSML｜ parameter name="markdown" string="true"># Rubric-based LLM-as-judge evaluation of coaching and communication conversations

## TL;DR

- **Rubric design follows a stable pattern:** named criteria + explicit score-level descriptors, either as continuous dimensions (G-Eval, Prometheus) or as per-item binary pass/fail tests aggregated into a pass rate (Vertex AI adaptive rubrics, CheckList-style unit tests) [1] [1] [2] [3] [4] [4].
- **Critical/blocking errors are best modelled as negatively-weighted criteria or must-pass binary tests**, not as deductions inside a single holistic score — HealthBench assigns each rubric item a signed point value between −10 and +10, with negatives marking undesirable behaviours [5].
- **LLM judges can match human-human agreement on general chat quality (85% vs 81% on MT-bench)** [6] [6], **but collapse under position perturbation** — vanilla GPT-4 as a pairwise judge agrees with the human majority only 52.7% (κ = 0.24) on the 80-item Vicuna benchmark, versus 71.7% (κ = 0.54) between humans [7] [7].
- **Documented biases with numbers:** position bias (23.8% consistency after swapping), verbosity bias (91.3% failure under padded answers), self-preference (~10–25% in Zheng et al.; independently quantified by Wataoka et al.), sycophancy (Claude 2 preference model prefers convincingly argued sycophantic answers) [6] [6] [6] [8] [9].
- **No evidence in the assembled set tests rubric-based judging of coaching conversations inside a training simulator.** The nearest analogues are clinical-interview benchmarks (HealthBench, MITI-based LLM benchmarking) and general chatbot benchmarks. This is the report's largest gap.

---

## 1. How rubric criteria and score anchors are constructed

**Three-part judge prompt.** G-Eval structures an LLM judge prompt as (a) a task definition plus explicit evaluation criteria, (b) an auto-generated chain-of-thought list of "Evaluation Steps", and (c) a scoring function over the returned token probabilities [1]. The transferable design lesson is that criteria are stated in the prompt, not inferred by the model.

**Anchors as named levels with prose definitions.** Each G-Eval criterion is written as a named dimension with an integer scale plus a prose definition of what the dimension means — for example "Coherence (1–5) – the collective quality of all sentences" [1]. Prometheus 2 formalises this further: the criterion is encoded as a _score rubric_ containing a description of the criterion plus a set of descriptions for each score in the scoring range [2]. For a coaching rubric this maps cleanly onto behaviourally anchored rating scales: one descriptor per level per dimension.

**Per-item binary tests instead of a scale.** Google's Vertex AI evaluation service distinguishes four methods, including _adaptive rubrics_ — per-prompt pass/fail tests, explicitly likened to unit tests — and _static rubrics_ [4]. Its adaptive-rubric pipeline is a two-stage architecture: generate per-prompt binary tests, then judge each test with a Pass/Fail verdict plus rationale, reporting an aggregated pass rate [4]. CheckList supplies the underlying testing philosophy: a "Minimum Functionality test" is a collection of simple examples and labels that checks one behaviour within a capability, modelled on unit tests [3].

**Signed criteria for blocking errors.** HealthBench gives the closest worked example of must-pass/blocking behaviour: per-example, physician-written rubric criteria, each carrying a nonzero point value between −10 and +10, where negative points mark undesirable criteria, scored by a model-based grader [5]. This is the mechanism that lets a rubric express "any use of judgemental language is a hard failure" without collapsing the whole rubric into one holistic number.

**Design pattern that follows from the evidence:** use binary or near-binary test items for safety- and ethics-critical behaviours (where a pass/fail is auditable), and continuous anchored scales for the quality dimensions where coaching skill is graded. Aggregate as a pass rate over tests plus a weighted sum over dimensions, and keep negative weights explicit [5] [4].

---

## 2. Critical/blocking errors and pass thresholds

The evidence on threshold-setting in applied professional assessment comes from clinical and educational coding systems rather than from coaching simulators.

- **MITI global scores carry named competence thresholds.** A score of 5 on the 7-point global Spirit/Empathy scale denotes "beginner" proficiency (the level used to certify therapists for clinical trials), with 6–7 marking higher proficiency [10]. Thresholds are therefore labels attached to anchor levels, not arbitrary cut points.
- **MITI 4.2 as an instrument:** a one-pass behavioural coding system for rating a 20-minute segment of a session, used both for clinician training and as a fidelity quality check [11] — i.e. a published competency instrument designed for exactly the "rate this conversation segment" problem.
- **Threshold-setting methodology:** borderline regression, which anchors criteria to observed examinee performance, is recommended _provided_ there is adequate consensus on the criteria for the borderline group [12]. This is the most concrete published guidance in the set on how to _set_ a pass mark rather than assume one.
- **Aggregated pass rate as the reported threshold metric** is what Vertex AI's adaptive-rubric pipeline reports [4].

**Gap:** the assembled evidence does not contain explicit, general guidance on pass-threshold setting for LLM-judged rubrics (the kind of guidance that would say "set the threshold at the human-expert median minus one SD"). Threshold practice must currently be borrowed from clinical/educational standard-setting [10] [12].

### Deterministic scoring vs model scoring

The set supports a **hybrid** position rather than a head-to-head comparison:

- Deterministic/test-style components: CheckList-style minimum functionality tests check one behaviour with pre-specified labels [3]; Vertex AI's per-prompt binary tests are judged Pass/Fail with rationale, then aggregated [4] [4] — the test _generation_ is model-driven but the aggregation is arithmetic.
- Model-scored components: HealthBench's signed rubric is graded by a model-based grader [5]; G-Eval scores via token probabilities over a defined scale [1].
- Where the object of judgement is behavioural coding (reflection counts, question ratios, talk-time ratios), the instrument itself is deterministic-favourable: MITI reports reflection-question ratios and complex-reflection percentages as quantities [13] [11].

**Gap:** no source in the set runs a direct empirical comparison of deterministic-script scoring versus model scoring on the same coaching conversations, so no effect size can be quoted.

---

## 3. Agreement between LLM judges and human experts

**The headline positive result.** On MT-bench, GPT-4 as a pairwise judge agrees with human experts 85%, higher than human-human agreement of 81%; the "over 80%" claim holds specifically for MT-bench and Chatbot Arena, with 3K expert votes and 3K crowdsourced votes [6] [6].

**The headline negative result on a different benchmark.** On the 80-item Vicuna benchmark with three annotators, human-human agreement averaged 71.7% accuracy with Cohen's κ = 0.54 (individual annotators 68.8%/κ 0.50, 76.3%/κ 0.62, 70.0%/κ 0.50) [7] [7]. Vanilla GPT-4 as a pairwise judge on the same 80 items agrees with the human majority only 52.7% with κ = 0.24 — near chance [7].

**Interpretation:** LLM-judge agreement with humans is not a stable property of the judge; it varies by benchmark construction, prompt and aggregation method. Any coaching-simulator rubric needs its own agreement study. Human-human agreement on subjective conversation quality is itself only moderate (κ ≈ 0.5), which caps how strong a claim of "the judge matches humans" can be [7] [10].

**Human agreement on clinical conversation coding is modest to poor.** In a MITI training study, exact agreement between two blinded coders was 37% for Spirit and 34% for Empathy; within-one-point agreement was 76% for Spirit [10] [10]. This is a crucial calibration datum: on genuinely subjective dimensions (empathy, warmth), even trained humans disagree substantially at the exact-score level, so an LLM judge cannot reasonably be required to exceed that ceiling.

**LLMs scoring an established clinical framework.** A MITI-based benchmark of 10 LLMs (3 proprietary, 7 open-source) on 96 handcrafted and 34 real-world clinical transcripts found all had fair (global > 3.5) to good (> 4) MITI competence [13].

---

## 4. Known judge biases and mitigations

| Bias                                                          | Documented evidence                                                                                                                                                        | Magnitude             |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| **Position**                                                  | On 80 MT-bench pairs with answers swapped, Claude-v1's default prompt is consistent in only 23.8% of cases while favouring one position                                    | 23.8% consistency [6] |
| **Position (ranking reversal)**                               | With ChatGPT as evaluator, Vicuna-13B beat ChatGPT on 66 of 80 tested queries — rankings reverse purely with answer order                                                  | 66/80 [14]            |
| **Verbosity**                                                 | Under a "repetitive list" attack (23 MT-bench answers padded with a reworded duplicate list), Claude-v1 and GPT-3.5 fail 91.3% of the time by preferring the padded answer | 91.3% failure [6]     |
| **Self-enhancement**                                          | Zheng et al.: GPT-4 gives itself a 10% higher win rate and Claude-v1 25% higher than humans do; the authors judge this suggestive but not conclusive                       | 10% / 25% [6]         |
| **Self-preference**                                           | Wataoka et al. introduce a quantitative self-preference metric and find GPT-4 exhibits significant self-preference                                                         | quantified metric [8] |
| **Sycophancy (positivity toward confident/pleasing content)** | On a 266-misconception dataset across 8 difficulty levels, Claude 2's preference model prefers a convincingly written sycophantic response                                 | 266 items [9]         |

**Mitigations that have documented support:**

- Wang et al.'s three-part mitigation: Multiple Evidence Calibration (judge generates evaluation evidence _before_ rating), Balanced Position Calibration (aggregate scores across swapped positions), and chain-of-thought style reasoning [7].
- Balanced position calibration directly targets the [6] 23.8% consistency failure; running every pairwise comparison in both orders and aggregating is the minimum defensible protocol.
- Generating evidence/rationale before the verdict is also how Vertex AI's rubric judging is structured (Pass/Fail _plus rationale_) [4], giving a second, independent design precedent.

**Leniency/positivity bias caveat:** sycophancy is documented with a dataset size and a qualitative direction [9] [9], but the assembled evidence does **not** contain a clean leniency effect size (e.g. "judges score 0.4 points higher than humans on a 1–5 scale"). Treat leniency as expected-but-unquantified here.

---

## 5. Published coaching / communication competency frameworks usable as rubric sources

**ICF Core Competencies (2019/2021).** Eight competencies in four domains, each with a one-sentence definition plus a numbered list of observable sub-behaviours [15]. Crucially for rubric design, the competencies are written as observable, near-binary behavioural indicators — e.g. "Abides by the ICF Code of Ethics and upholds the…" — which convert directly into CheckList-style pass/fail tests [15] [3].

**ICF refuses weighting.** The framework explicitly declines hierarchy or weighting and declares every competency core and critical for any competent coach — a _conjunctive_ structure [15]. Rubric consequence: the aggregate must not be a weighted average that lets strength in one competency compensate for failure in another; blocking-error logic is the natural fit.

**Version control is mandatory.** The competencies were rewritten in November 2019 from the original 1998 set of eleven, entered accredited curricula in January 2021 [15]. Any rubric derived from ICF must record which version it encodes.

**MITI 4.2** — a behavioural coding system for a 20-minute session segment, used for training and fidelity checking, with named global-score thresholds [11] [10]. It is the strongest published precedent for grading a _conversation_ rather than a text.

**MAAS (Maastricht) and MAAS 2.0** — a communication-skills instrument that deliberately abandoned numerical scoring. MAAS Global used a summative 0–6 scale; MAAS 2.0 (2021) replaced it with a 4-point formative scale (good/satisfactory/adequate/poor) requiring both presence and quality of the behaviour, and the authors state the instrument is "not a fixed" checklist [16] [16]. This is the key counter-argument to fine-grained numeric anchors for communication: experienced instrument designers moved deliberately toward coarse, formative, presence-plus-quality judgements.

**Tension to resolve in design:** ICF pushes toward many binary observable indicators with no compensation [15] [15]; MAAS pushes toward few, coarse, holistic formative levels [16] [16]. Binary items are far easier to make an LLM judge agree with humans on, which argues for the ICF/CheckList direction for judgeability even where MAAS's pedagogical reasoning favours coarseness.

---

## 6. Calibration and human-in-the-loop workflows

What the evidence actually supports:

1. **Write the anthropic/human rubric first, machine second.** G-Eval's and Prometheus 2's value comes from criteria and per-level descriptors authored explicitly in the prompt [1] [1] [2]; HealthBench's criteria are physician-written per example [5].
2. **Run agreement studies per rubric, per use case.** Reported GPT-4-vs-human agreement ranges from 52.7%/κ 0.24 to 85% depending on benchmark and protocol [7] [6], so each rubric needs its own human-labelled calibration set with κ, not raw percent agreement [7].
3. **Use human ceiling as the target.** On subjective clinical dimensions, trained blind coders agree exactly only 37%/34% of the time (within one point 76% for Spirit) [10] [10]; on Vicuna items humans reach κ ≈ 0.54 [7]. Setting a judge target above the human-human ceiling is not meaningful.
4. **Anchor thresholds to expert practice, not to the mean of scores produced by the model.** MITI's named levels (5 = beginner, 6–7 = higher) and borderline regression are the two published standard-setting routes in the set [10] [12].
5. **Force rationale before verdict and audit it.** Pass/Fail + rationale judging [4] and evidence-before-rating calibration [7] both produce an auditable trace a human reviewer can adjudicate.
6. **Handle position and order deterministically.** Swapped-order aggregation is a required control given the 23.8% and 66/80 reversal results [6] [14] [7].

**Gap:** the set contains no documented end-to-end HITL workflow for a judge calibration programme (no published protocol with adjudication rounds, drift monitoring cadence, or reviewer-queue design). The points above are assembled design principles from separate sources, not a single published workflow.

---

## Disagreements in the evidence

- **Is the LLM judge as good as humans?** Yes on MT-bench/Chatbot Arena (85% vs 81%) [6] [6]; near chance on Vicuna pairwise (52.7%, κ 0.24 vs 71.7%, κ 0.54) [7] [7]. The disagreement is real and is driven by benchmark and protocol, not by measurement noise.
- **Fine or coarse score anchors?** Prometheus/G-Eval assume multi-level anchored scales [2] [1]; MAAS 2.0 explicitly abandoned numerical scoring for a 4-point formative scale [16] [16]; ICF/CheckList/Vertex favour binary observable tests [15] [3] [4].
- **Are self-preference effects solid?** Zheng et al. call their 10%/25% results suggestive but not conclusive [6]; Wataoka et al. later quantify self-preference with a dedicated metric [8]. The newer work strengthens but does not directly refute the earlier caution.

---

## Caveats

1. **No source in the evidence set evaluates rubric-based LLM judging of coaching or communication conversations inside a training simulator.** Every empirical calibration result quoted is from general chatbot benchmarks (MT-bench, Chatbot Arena, Vicuna) or clinical-interview instruments (MITI, HealthBench). The mapping to coaching simulators is an inference, flagged as such.
2. **No leniency/positivity effect size was captured.** Sycophancy is documented qualitatively with dataset size (266 items, 1330 preference comparisons) but not as a measurable scoring bias [9] [9].
3. **No explicit general guidance on pass-threshold setting for LLM-judged rubrics.** The available standard-setting precedents are MITI's named levels and borderline regression [10] [12].
4. **No direct deterministic-vs-model scoring comparison** exists in the set; the hybrid recommendation is assembled from instrument design features [3] [4] [5].
5. **No published end-to-end HITL calibration workflow** (adjudication protocol, drift monitoring, reviewer queues) was found; §6 is a synthesis of principles.
6. **MITI inter-rater figures are from a training study with two blinded coders**, not a population estimate; the Empathy within-one-point figure was not captured in full [10] [10].
7. **Some figures rest on single sources** and should be treated as tentative until replicated: the 85%/81% MT-bench comparison [6], the 10%/25% self-enhancement figures [6], and the 37%/34% MITI exact-agreement figures [10] [tentative - single source].

---

_References are generated from the evidence identifiers cited above._</｜DSML｜ parameter>
</｜DSML｜ invoke>
</｜DSML｜ calls>

## References

1. G-Eval: NLG Evaluation using Gpt-4 with Better Human Alignment — https://ar5iv.labs.arxiv.org/html/2303.16634
2. Prometheus 2: An Open Source Language Model Specialized in Evaluating Other Language Models — https://ar5iv.labs.arxiv.org/html/2405.01535
3. Beyond Accuracy: Behavioral Testing of NLP Models with CheckList — https://ar5iv.labs.arxiv.org/html/2005.04118
4. Gen AI evaluation service overview | Gemini Enterprise Agent Platform — https://cloud.google.com/vertex-ai/generative-ai/docs/models/evaluation-overview
5. HealthBench: Evaluating Large Language Models Towards Improved Human Health — https://ar5iv.labs.arxiv.org/html/2505.08775
6. Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena — https://ar5iv.labs.arxiv.org/html/2306.05685
7. Large Language Models are not Fair Evaluators — https://ar5iv.labs.arxiv.org/html/2305.17926
8. Self-Preference Bias in LLM-as-a-Judge — https://arxiv.org/abs/2410.21819
9. Towards Understanding Sycophancy in Language Models — https://ar5iv.labs.arxiv.org/html/2310.13548
10. Training Substance Abuse Clinicians in Motivational Interviewing Using Live Supervision via Tele-conferencing — https://pmc.ncbi.nlm.nih.gov/articles/PMC3365649/
11. Center on Alcohol, Substance use, And Addictions (CASAA) — https://casaa.unm.edu/tools/miti.html
12. Journal of Educational Evaluation for Health Professions — https://www.jeehp.org/journal/view.php?number=417
13. Benchmarking Motivational Interviewing Competence of Large Language Models — https://arxiv.org/abs/2603.03846
14. Large Language Models are not Fair Evaluators — https://arxiv.org/abs/2305.17926
15. The Gold Standard in Coaching | ICF - Core Competencies — https://web.archive.org/web/20230601000000id_/https://coachingfederation.org/core-competencies
16. GMS | GMS Journal for Medical Education | From summative MAAS Global to formative MAAS 2.0 – a workshop report — https://www.egms.de/static/en/journals/zma/2023-40/zma001591.shtml
