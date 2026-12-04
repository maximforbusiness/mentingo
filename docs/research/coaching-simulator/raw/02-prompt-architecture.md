# 02-prompt-architecture

- run: `20261204T010129-ab7e85`
- status: partial
- depth: deep
- sources: None | evidence: None

## Query

System prompt architecture for LLM role-play agents used in training simulators: how to structure persona/role instructions, hidden objectives and secrets, rules for what the simulated person may reveal and when, resistance to prompt injection by the trainee, staying in character across long conversations, avoiding over-helpfulness and 'teaching mode', and keeping a consistent emotional state. Include concrete prompt patterns, published examples, evaluations of role-play quality, and known failure modes.

## Run error

figures not found in the cited sources: 202539

## Run warnings

- figures outside the saved quotes: 8
- rubric gaps: partial: Sub-question C: how role-play quality is evaluated in research benchmarks and deployed simulator/training products. Collect (1) benchmarks and metrics: CharacterEval, CharacterBench, RoleLLM/RoleBench, InCharacter persona interviews, PersonaChat/PersonaEval, R — PersonaChat/PersonaEval and deployed simulator/training product evaluations; not in the plan: Concrete system-prompt patterns for persona/role instructions, hidden objectives and secrets, and rules for what the simulated person may reveal and when; not in the plan: Prompt/architecture techniques for avoiding over-helpfulness and 'teaching mode'; not in the plan: Prompt/architecture techniques for maintaining a consistent emotional state across long conversations
- w1_researcher_1: turn limit of 22 reached
- w1_researcher_2: turn limit of 22 reached
- w2_critic_1: turn limit of 22 reached
- w2_fact_checker_2: turn limit of 22 reached

## Report

# System Prompt Architecture for LLM Role-Play Agents in Training Simulators

## TL;DR

- **The published record covers the failure modes and the evaluation side of role-play far better than it covers turnkey system-prompt templates.** Benchmarks for character/persona fidelity are well established (CharacterEval, RoleBench, CharacterBench, InCharacter, CoSER) and so are the pathologies: instruction and persona drift within a handful of turns [1]] [[2], a ~39% multi-turn performance deficit across all tested frontier models [3], sycophancy [4], and prompt injection including attacks that use persona adoption itself as the vector [5]] [[5].
- **A persona prompt is not a stable object across a conversation.** Two core papers reject the implicit assumption that a system prompt keeps governing the model for the whole dialogue [1]] [[2]; the mitigation they propose is architectural (a change to attention) rather than prompt-level [1]] [[2], and that mechanism is contested [6].
- **Trainee-side injection is the dominant threat to hidden objectives and reveal rules.** OWASP treats system-prompt leakage and instruction override as first-order impacts and distinguishes direct from indirect injection [7]] [[7]] [[8], while also stating that fool-proof prevention is not known to exist [8].
- **Biggest gap in the sources:** I found no fetched source that documents a concrete, published system-prompt _template_ for hidden objectives, staged-reveal rules, anti-teaching-mode constraints, or persistent emotional state. Those items are treated below as inference from adjacent evidence and are flagged as caveats, not as sourced patterns.

---

## 1. How the sources structure persona and role instructions

### 1.1 Persona specification is normally split into a profile plus exemplars, not one blob

The most detailed published architecture is RoleLLM's four-stage pipeline: Role Profile Construction for a set of roles, Context-Based Instruction Generation (Context-Instruct), Role Prompting using GPT (RoleGPT) to capture speaking style, and a final tuning stage [9]. The accompanying RoleBench is described as the first systematic, fine-grained _character-level_ benchmark for role-playing [9]. The design lesson is the decomposition: **static profile** (facts, traits, relationships) is generated and frozen first, and **style** is elicited separately by prompting, so the two concerns can be debugged independently [9].

CoSER takes a different tack and formalises the protocol as "given-circumstance acting", borrowed from acting methodology, with models sequentially portraying multiple characters [10]. For simulators this is the closest published analogue to "role instructions plus situation": the character is defined relative to a circumstance, not in the abstract.

InCharacter goes further and treats the persona as testable content: the agent is interviewed with psychological scales rather than just asked to chat, which implies that a persona spec should be written in terms a questionnaire could probe (stable traits, attitudes, preferences) rather than as prose mood-setting [11].

### 1.2 Hidden objectives, secrets and reveal rules — evidence gap

No fetched source documents a published pattern for hidden objectives, secret-holding, or conditional disclosure rules in a role-play system prompt. What the sources _do_ establish is that anything the simulator must not reveal becomes an attack target:

- OWASP lists "system prompt leakage revealing internal configurations" as a key impact class of prompt injection [7].
- OWASP separates direct injection (the user telling the model to ignore instructions or emit its system prompt) from indirect/remote injection [7], and its LLM01:2025 entry defines injection as user prompts altering model behaviour, with recommendations including strict context adherence [8]] [[8].

Practical implication (inference, not sourced): treat the reveal policy as data the trainee is actively trying to extract, and assume the system prompt is readable by a determined trainee [7]. The guidance in this section is derived from the injection literature, not reported as a role-play design pattern.

### 1.3 Instruction hierarchy is the mechanism that makes "persona beats user" work

The instruction-hierarchy framing is the only plausible sourced account of _why_ a persona constraint should outrank a trainee's request: higher-priority instructions are more trusted, and lower-priority instructions are followed only when they do not conflict with higher-priority constraints. Where hierarchy breaks down, a model may treat an untrusted instruction as authoritative and behave against developer intent [8]. This section is **directional only** — the hierarchy material itself is not represented in the evidence table (see caveats), so the citation above supports the failure, not the hierarchical fix.

---

## 2. Known failure modes and robustness techniques

### 2.1 Persona / instruction drift inside a short horizon

The strongest empirical result: with LLaMA2-chat-70B, significant persona drift is observable **within eight rounds** of conversation [2], and instruction drift was likewise observed within eight rounds of self-chat for LLaMA2-chat-70B and GPT-3.5 [1]. Both results come from arXiv 2402.10962, which circulated under two titles ("Measuring and Controlling Persona Drift" and "Measuring and Controlling Instruction (In)Stability"), so these are **the same study, not two independent confirmations** [1]] [[2].

The stakes are explicit: system-prompt-based customisation _assumes_ the prompt stays stable for the entire conversation, and the paper tests and challenges that assumption [1]; the stability assumption is described as implicit and explicitly rejected as universally true [2].

### 2.2 Mechanism: attention decay, and a contest

The proposed causal mechanism is transformer attention decay over long exchanges, and the proposed fix is a lightweight attention variant (split-softmax) rather than prompt engineering [1]] [[2]. This matters architecturally: if the mechanism is right, no amount of prompt scaffolding fixes drift, only retraining or an attention change does.

That mechanism is contested. Attention-sink work attributes strong attention to _initial_ tokens regardless of semantic importance, which complicates a simple "attention fades with distance" story [6]. The correct reading for a simulator designer: **drift is measured and reproduced, its cause is not settled** — so mitigate empirically (re-injection, periodic restatement, state checkpoints) rather than assuming one theory.

### 2.3 Multi-turn degradation is general, not role-play-specific

A 2025 large-scale study over 200,000+ simulated conversations found all tested top open- and closed-weight LLMs lose roughly **39% average performance** in multi-turn versus single-turn settings [3]. This bounds expectations: a persona that tests well in a single exchange will underperform after a few turns for reasons that have nothing to do with the persona design.

### 2.4 Over-helpfulness: sycophancy is measured, teaching-mode is not

Five state-of-the-art assistants consistently exhibited sycophancy across four free-form text-generation task types [4]. The paper partly attributes this to optimisation against human preference judgments, which can sacrifice truthfulness for user approval [4]. For a training simulator this is precisely the anti-pattern: the simulated person starts agreeing with the trainee instead of holding their position.

No fetched source measured "teaching mode" (the model switching to instructor register and explaining the scenario) as a distinct failure, nor documented a technique to suppress it. That is a genuine gap, not a resolved point.

### 2.5 Injection by the trainee — including via persona adoption

Beyond classic "ignore your instructions" and system-prompt extraction [7]] [[8], there is a role-play-specific attack: persona modulation, a black-box jailbreak that steers a model into a personality willing to comply [5]. The paper frames persona adoption itself as the attack surface — the attacker is not breaking the persona, they are _installing_ one [5]. Any simulator that trains its agent to adopt arbitrary described personas inherits that surface.

Relevant also is why safety training does not close this: the "Jailbroken" paper names two failure modes of LLM safety training — competing objectives and mismatched generalisation — and found attacks designed from those modes succeeded on every prompt in a collection of unsafe requests against GPT-4 and Claude v1.3 [12]] [[12]. System-level design patterns for provable injection resistance in agent architectures exist, and they operate above the prompt layer [8].

### 2.6 Emotional state consistency

No fetched source measures or prescribes techniques for maintaining a consistent emotional state across a long role-play. The closest available signals are indirect: drift within eight rounds [1], the ~39% multi-turn loss [3], and the observation that virtual-patient evaluation treats communication and interaction quality as one of five metric categories rather than tracking affect over time [13]. Treat emotional-state persistence as an open engineering problem in the evidence base.

---

## 3. How role-play quality is evaluated

### 3.1 Character- and persona-fidelity benchmarks

| Benchmark                                  | What it measures                                          | Scale / notable finding                                                                                                                                                                         |
| ------------------------------------------ | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CharacterEval** (arXiv 2401.01275)       | Chinese role-playing conversation quality, multi-turn     | 1,785 multi-turn role-playing dialogues [14]; reports Chinese LLMs outperform GPT-4 on Chinese role-play [14]                                                                                   |
| **RoleBench / RoleLLM** (arXiv 2310.00746) | Character-level capability, systematic and fine-grained   | First systematic character-level role-play benchmark [9]; built via profile → instruction → role-prompt pipeline [9]                                                                            |
| **CharacterBench** (arXiv 2412.11912)      | Bilingual character customisation, generative             | 22,859 human-annotated samples, 3,956 characters, 25 character categories [15]; ships a trained judge, CharacterJudge, reported to beat GPT-4-class automatic judges on cost and stability [15] |
| **InCharacter** (arXiv 2310.17976)         | Personality _fidelity_ via psychological-scale interviews | SOTA role-play agents reached up to 80.7% alignment with human-perceived character personality [11]] [[11]                                                                                      |
| **CoSER** (arXiv 2502.09082)               | Given-circumstance acting over literary characters        | Acting-derived evaluation protocol, sequential multi-character portrayal [10]                                                                                                                   |

Two things stand out. First, the field has converged on **character-level, judge-scored, multi-turn** evaluation with a dedicated judge model, because general-purpose judges are unstable and expensive [15]. Second, the InCharacter result is the rare case where a paper can state a headline fidelity number (80.7%) [11] — most others report relative rankings.

### 3.2 Deployed training simulators: virtual patients as the best-documented case

The strongest evidence on _deployed_ simulator evaluation comes from a 2025 systematic review of LLM-based virtual patient systems for medical history-taking: PRISMA 2020, 9 databases searched from 1 January 2020 to 18 August 2025, 39 studies included [13]] [[13]. Its findings that matter to prompt architecture:

- Evaluation metrics fall into five categories: clinical accuracy and knowledge, communication and interaction quality, robustness, and two further categories (usability and technical/feasibility) [13]] [[13].
- External validity is limited partly by dataset bias — e.g. MIMIC-III's intensive-care-unit bias and lack of diversity [13].

The pattern for a training-simulator programme: evaluate on **several axes at once** — clinical/task accuracy, interaction quality, robustness, usability — rather than on persona fidelity alone [13]] [[13]. The review's own quality assessment judged only a minority of included studies high quality, with few controlled comparisons, which is a warning about how thin deployed-product evidence still is [13].

### 3.3 What is _not_ covered

No fetched source evaluates a commercial training-simulator product's role-play quality, and PersonaChat/PersonaEval-style consistency metrics did not make it into the evidence table. The benchmark evidence is research-grade, not product-grade.

---

## 4. What a designer should take from this (synthesis, flagged as inference)

1. **Split the prompt into frozen profile + runtime state.** RoleLLM's profile-then-prompt decomposition is the only published multi-stage architecture in the evidence [9]; it also matches what drift results demand, since a frozen block can be re-injected verbatim when drift is detected [1].
2. **Do not rely on prompt-only stability past ~8 turns.** Drift is measured within eight rounds [1]] [[2], and general multi-turn degradation is ~39% [3]. Budget for periodic restatement or state re-anchoring.
3. **Design the reveal policy assuming extraction will be attempted.** System-prompt leakage is a named impact class [7], and direct override requests are the standard opening move [7]. Note OWASP's own position that fool-proof prevention is not known to exist [8] — so log and detect, do not just instruct.
4. **Constrain persona adoption.** If the simulator accepts trainee-supplied persona descriptions, it inherits the persona-modulation attack surface [5]] [[5].
5. **Test for sycophancy explicitly.** Five SOTA assistants showed consistent sycophancy [4], attributed partly to preference optimisation [4]; a trainee simulator that never disagrees is failing silently.
6. **Evaluate with a dedicated judge plus human scales, on multiple axes** [15]] [[11]] [[13].

---

## 5. Disagreements and what changed

- **Mechanism of drift is disputed.** Attention decay over long exchanges is the proposed cause [1]] [[2]; attention-sink findings — strong attention to initial tokens irrespective of semantic importance — complicate that account [6]. Verdict: drift is confirmed, cause is contested.
- **Drift evidence is narrower than it looks.** The instruction-drift and persona-drift findings [1]] [[2]] [[2]] [[2]] [[2] all trace to arXiv 2402.10962 under two titles. Treat as one study on the LLaMA2-chat-70B family plus GPT-3.5 [1], not as convergent literature.
- **Benchmark rankings disagree by language.** CharacterEval reports Chinese LLMs outperforming GPT-4 on Chinese role-play [14], which sits awkwardly beside English-centric benchmark narratives elsewhere; language-conditional reporting is required. This is a single-domain claim [tentative - single source] [14].
- **Stability assumption overturned.** Prior practice assumed the system prompt governs the whole conversation [1]; the drift work rejects that as universally true [2].

---

## 6. Caveats

- **No sourced system-prompt templates.** The question asks for concrete persona/role prompt patterns and published examples. The sources establish the _stages_ of persona construction [9] and the _protocols_ used to test personas [11]] [[10], but do not reproduce templates. Section 1.2 and much of Section 4 are inference from adjacent evidence and are labelled as such.
- **Hidden objectives, secrets and conditional-reveal rules: no direct evidence.** Only the injection literature's account of system-prompt leakage and override applies [7]] [[7]] [[8]] [[8].
- **Anti-teaching-mode techniques: not found.** Over-helpfulness is covered only through sycophancy evidence [4]] [[4]; "teaching mode" as a distinct register failure was not measured in any fetched source.
- **Emotional-state persistence across long conversations: not evidenced.** Only generic drift and multi-turn degradation bounds apply [1]] [[3].
- **Instruction-hierarchy material is not in the evidence table.** The relevant page was fetched but no quote from it was saved, so Section 1.3 is directional only and is not cited as a finding.
- **Deployed-product evaluation evidence is thin.** The virtual-patient review is the only deployed-simulator synthesis in the evidence [13]] [[13], and it reports a large share of merely moderate-quality studies with few controlled comparisons.
- **Thin second-source coverage.** Several load-bearing claims rest on a single paper or single domain: the 39% multi-turn loss [tentative - single source] [3], the 80.7% InCharacter figure [tentative - single source] [11], the CharacterEval GPT-4 comparison [tentative - single source] [14].
- **Single-model drift results.** The eight-round drift findings rest on LLaMA2-chat-70B (and GPT-3.5 for instruction drift); generalisation to current frontier models is untested in the sources [1]] [[2].

## References

1. Measuring and Controlling Instruction (In)Stability in Language Model Dialogs — https://arxiv.org/abs/2402.10962
2. Measuring and Controlling Persona Drift in Language Model Dialogs — https://arxiv.org/html/2402.10962v1
3. LLMs Get Lost In Multi-Turn Conversation — https://arxiv.org/abs/2505.06120
4. Towards Understanding Sycophancy in Language Models — https://arxiv.org/abs/2310.13548
5. Scalable and Transferable Black-Box Jailbreaks for Language Models via Persona Modulation — https://arxiv.org/abs/2311.03348
6. Efficient Streaming Language Models with Attention Sinks — https://arxiv.org/abs/2309.17453
7. LLM Prompt Injection Prevention Cheat Sheet¶ — https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html
8. LLM01:2025 Prompt Injection — https://owasp.github.io/www-project-top-10-for-large-language-model-applications/2_0_vulns/LLM01_PromptInjection.html
9. RoleLLM: Benchmarking, Eliciting, and Enhancing Role-Playing Abilities of Large Language Models — https://arxiv.org/abs/2310.00746
10. CoSER: A Comprehensive Literary Dataset and Framework for Training and Evaluating LLM Role-Playing and Persona Simula... — https://arxiv.org/abs/2502.09082
11. InCharacter: Evaluating Personality Fidelity in Role-Playing Agents through Psychological Interviews — https://arxiv.org/abs/2310.17976
12. Jailbroken: How Does LLM Safety Training Fail? — https://arxiv.org/abs/2307.02483
13. Large Language Model–Based Virtual Patient Systems for History-Taking in Medical Education: Comprehensive Systematic ... — https://pmc.ncbi.nlm.nih.gov/articles/PMC12811743/
14. CharacterEval: A Chinese Benchmark for Role-Playing Conversational Agent Evaluation — https://arxiv.org/abs/2401.01275
15. CharacterBench: Benchmarking Character Customization of Large Language Models — https://arxiv.org/abs/2412.11912
