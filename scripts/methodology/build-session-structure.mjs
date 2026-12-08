#!/usr/bin/env node
/**
 * Собирает веб-артефакт структуры сессии из канонического YAML.
 *
 * Источник истины — methodology/session/session-structure.yaml. Скрипт проверяет инварианты и пишет
 * JSON для страницы. Руками JSON не правится.
 *
 *   node scripts/methodology/build-session-structure.mjs           # перезаписать артефакт
 *   node scripts/methodology/build-session-structure.mjs --check   # упасть, если артефакт устарел
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { load as loadYaml } from "js-yaml";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const sourcePath = join(root, "methodology/session/session-structure.yaml");
const outputPath = join(
  root,
  "apps/web/app/modules/SessionStructure/sessionStructure.generated.json",
);

const ELEMENT_SOURCES = new Set(["material", "paraphrase", "standard", "derived"]);

const problems = [];
const fail = (message) => problems.push(message);

const requireText = (value, path) => {
  if (typeof value !== "string" || value.trim() === "") {
    fail(`${path}: ожидается непустая строка`);
  }
};

/**
 * У каждого утверждения на странице должен быть источник. Это не формальность: без него нельзя
 * отличить, что говорит курс, что говорит стандарт, а что придумали мы.
 */
const resolveRefs = (refs, refTitles) => {
  if (!Array.isArray(refs)) return [];

  return refs.map((ref) => {
    if (/^\d+\.\d+$/.test(ref)) return `маркер ${ref}`;
    return refTitles[ref] ?? ref;
  });
};

const readElements = (elements, path, sourceFile, refTitles) => {
  if (!Array.isArray(elements)) {
    fail(`${path}: ожидается массив`);
    return [];
  }

  return elements.map((element, index) => {
    const elementPath = `${path}[${index}]`;

    requireText(element.text, `${elementPath}.text`);

    if (!ELEMENT_SOURCES.has(element.source)) {
      fail(`${elementPath}.source: неизвестный источник «${element.source}»`);
    }

    // «Из материала» значит дословно: такому утверждению нужна конкретная ссылка, иначе оно
    // становится парафразом, который читатель примет за цитату.
    if (
      element.source === "material" &&
      (!Array.isArray(element.refs) || element.refs.length === 0)
    ) {
      fail(
        `${elementPath}: источник material без refs. Поставьте ссылку на маркер или инструмент ` +
          `либо смените источник на paraphrase`,
      );
    }

    if (element.source === "paraphrase" && !sourceFile) {
      fail(`${elementPath}: пересказ материала без файла-источника этапа`);
    }

    return {
      text: element.text,
      source: element.source,
      refs: resolveRefs(element.refs, refTitles),
    };
  });
};

const build = (document) => {
  if (!document || typeof document !== "object") {
    throw new Error("Файл структуры сессии пуст");
  }

  const structure = document.structure ?? {};
  const refTitles = document.refTitles ?? {};
  const frame = document.frame ?? {};
  const stages = document.stages ?? [];

  requireText(structure.title, "structure.title");

  if (!Array.isArray(stages) || stages.length === 0) {
    throw new Error("В структуре сессии нет этапов");
  }

  const seenStageIds = new Set();
  const seenQuestions = new Set();

  const mappedStages = stages.map((stage, index) => {
    const path = `stages[${stage.id ?? index}]`;

    if (seenStageIds.has(stage.id)) {
      fail(`${path}: этап ${stage.id} встречается дважды`);
    }

    seenStageIds.add(stage.id);

    requireText(stage.title, `${path}.title`);
    requireText(stage.purpose, `${path}.purpose`);

    if (stage.order !== index + 1) {
      fail(`${path}.order: ожидается ${index + 1}, получено ${stage.order}`);
    }

    requireText(stage.source_file, `${path}.source_file`);

    const tasks = readElements(stage.tasks, `${path}.tasks`, stage.source_file, refTitles);
    const features = readElements(stage.features, `${path}.features`, stage.source_file, refTitles);
    const questions = readElements(
      stage.questions,
      `${path}.questions`,
      stage.source_file,
      refTitles,
    );
    const pitfalls = readElements(stage.pitfalls, `${path}.pitfalls`, stage.source_file, refTitles);

    for (const question of questions) {
      const normalized = question.text.toLowerCase().replace(/\s+/g, " ");
      const key = `${stage.id}:${normalized}`;

      if (seenQuestions.has(key)) {
        fail(`${path}.questions: вопрос «${question.text}» повторяется`);
      }

      seenQuestions.add(key);
    }

    return {
      id: stage.id,
      order: stage.order,
      title: stage.title,
      purpose: stage.purpose,
      tasks,
      features,
      questions,
      pitfalls,
      sourceFile: stage.source_file,
      competences: Array.isArray(stage.competences) ? stage.competences.map(String) : [],
      instruments: (Array.isArray(stage.instruments) ? stage.instruments : []).map(
        (instrument) => refTitles[instrument] ?? instrument,
      ),
      instrumentIds: Array.isArray(stage.instruments) ? stage.instruments : [],
      materialGaps: Array.isArray(stage.materialGaps) ? stage.materialGaps : [],
      counts: {
        tasks: tasks.length,
        questions: questions.length,
        pitfalls: pitfalls.length,
      },
    };
  });

  const frameOpening = frame.opening ?? {};
  const frameResult = frame.result ?? {};
  const agreement = frame.agreement ?? {};

  const allElements = [
    ...mappedStages.flatMap((stage) => [
      ...stage.tasks,
      ...stage.features,
      ...stage.questions,
      ...stage.pitfalls,
    ]),
    ...readElements(frameOpening.tasks, "frame.opening.tasks", frameOpening.source_file, refTitles),
    ...readElements(
      frameOpening.questions,
      "frame.opening.questions",
      frameOpening.source_file,
      refTitles,
    ),
    ...readElements(frameResult.tasks, "frame.result.tasks", frameResult.source_file, refTitles),
    ...readElements(agreement.parts, "frame.agreement.parts", agreement.source?.file, refTitles),
  ];

  return {
    schemaVersion: document.schema_version ?? 1,
    structure: {
      id: structure.id ?? null,
      title: structure.title,
      variant: structure.variant ?? null,
      extractedAt: structure.extracted_at ?? null,
      stageSlide: structure.stage_slide ?? null,
    },
    frame: {
      opening: {
        title: frameOpening.title ?? null,
        purpose: frameOpening.purpose ?? null,
        sourceFile: frameOpening.source_file ?? null,
        tasks: readElements(
          frameOpening.tasks,
          "frame.opening.tasks",
          frameOpening.source_file,
          refTitles,
        ),
        questions: readElements(
          frameOpening.questions,
          "frame.opening.questions",
          frameOpening.source_file,
          refTitles,
        ),
      },
      result: {
        title: frameResult.title ?? null,
        purpose: frameResult.purpose ?? null,
        sourceFile: frameResult.source_file ?? null,
        tasks: readElements(
          frameResult.tasks,
          "frame.result.tasks",
          frameResult.source_file,
          refTitles,
        ),
      },
      agreement: {
        title: agreement.title ?? null,
        source: agreement.source ?? null,
        parts: readElements(
          agreement.parts,
          "frame.agreement.parts",
          agreement.source?.file,
          refTitles,
        ),
      },
    },
    principles: (document.principles ?? []).map((principle, index) => {
      const path = `principles[${index}]`;
      requireText(principle.title, `${path}.title`);
      requireText(principle.text, `${path}.text`);

      if (!ELEMENT_SOURCES.has(principle.source)) {
        fail(`${path}.source: неизвестный источник «${principle.source}»`);
      }

      return {
        id: principle.id ?? `principle-${index}`,
        title: principle.title,
        text: principle.text,
        source: principle.source,
        refs: Array.isArray(principle.refs) ? principle.refs : [],
      };
    }),
    goalCriteria: {
      title: document.goalCriteria?.title ?? null,
      criteria: (document.goalCriteria?.criteria ?? []).map((criterion, index) => {
        const path = `goalCriteria.criteria[${index}]`;
        requireText(criterion.title, `${path}.title`);
        requireText(criterion.text, `${path}.text`);
        requireText(criterion.question, `${path}.question`);

        return {
          id: criterion.id ?? `criterion-${index}`,
          title: criterion.title,
          text: criterion.text,
          question: criterion.question,
          source: criterion.source,
        };
      }),
    },
    models: {
      title: document.models?.title ?? null,
      note: document.models?.note ?? null,
      evidenceNote: document.models?.evidenceNote ?? null,
      disagreements: document.models?.disagreements ?? [],
      items: (document.models?.items ?? []).map((model) => ({
        id: model.id,
        title: model.title,
        origin: model.origin ?? null,
        stages: model.stages ?? null,
        mapping: model.mapping ?? {},
        notes: model.notes ?? [],
        ref: model.ref ?? null,
      })),
    },
    stages: mappedStages,
    stats: {
      stages: mappedStages.length,
      tasks: mappedStages.reduce((sum, stage) => sum + stage.counts.tasks, 0),
      questions: mappedStages.reduce((sum, stage) => sum + stage.counts.questions, 0),
      pitfalls: mappedStages.reduce((sum, stage) => sum + stage.counts.pitfalls, 0),
      material: allElements.filter((element) => element.source === "material").length,
      paraphrase: allElements.filter((element) => element.source === "paraphrase").length,
      derived: allElements.filter((element) => element.source === "derived").length,
      total: allElements.length,
    },
    sources: document.sources ?? null,
  };
};

const main = () => {
  if (!existsSync(sourcePath)) {
    throw new Error(`Нет файла структуры сессии: ${sourcePath}`);
  }

  const document = loadYaml(readFileSync(sourcePath, "utf8"));
  const built = build(document);

  if (problems.length > 0) {
    console.error(
      "Структура сессии не собрана:\n" + problems.map((problem) => ` - ${problem}`).join("\n"),
    );
    process.exit(1);
  }

  const serialized = `${JSON.stringify(built, null, 2)}\n`;

  if (process.argv.includes("--check")) {
    const current = existsSync(outputPath) ? readFileSync(outputPath, "utf8") : "";

    if (current !== serialized) {
      console.error("Артефакт структуры сессии устарел. Запустите: pnpm methodology:build");
      process.exit(1);
    }

    console.log("Артефакт структуры сессии актуален");
    return;
  }

  writeFileSync(outputPath, serialized);
  console.log(
    `Записано ${outputPath}: этапов ${built.stats.stages}, задач ${built.stats.tasks}, ` +
      `вопросов ${built.stats.questions}, рисков ${built.stats.pitfalls}, наших формулировок ${built.stats.derived}`,
  );
};

main();
