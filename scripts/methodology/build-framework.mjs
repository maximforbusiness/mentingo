#!/usr/bin/env node
/**
 * Собирает веб-артефакт модели компетенций из канонического YAML.
 *
 * Источник истины — methodology/competencies/*.yaml. Этот скрипт только читает его, проверяет
 * инварианты и пишет JSON, который импортирует страница компетенций. Руками JSON не правится.
 *
 *   node scripts/methodology/build-framework.mjs           # перезаписать артефакт
 *   node scripts/methodology/build-framework.mjs --check   # упасть, если артефакт устарел
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { load as loadYaml } from "js-yaml";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const sourceDir = join(root, "methodology/competencies");
const outputPath = join(root, "apps/web/app/modules/CompetencyFramework/framework.generated.json");

const LAYERS = new Set(["official", "checklist"]);
const OBSERVABLE_STATUSES = new Set(["checklist_in_material", "only_official", "missing"]);

const problems = [];

const fail = (message) => problems.push(message);

const readSourceFiles = () => {
  if (!existsSync(sourceDir)) {
    throw new Error(`Нет каталога с моделью компетенций: ${sourceDir}`);
  }

  const files = readdirSync(sourceDir).filter((name) => name.endsWith(".yaml"));

  if (files.length === 0) {
    throw new Error(`В ${sourceDir} нет ни одного .yaml`);
  }

  return files.map((name) => ({
    name,
    document: loadYaml(readFileSync(join(sourceDir, name), "utf8")),
  }));
};

const requireString = (value, path) => {
  if (typeof value !== "string" || value.trim() === "") {
    fail(`${path}: ожидается непустая строка`);
  }
};

const checkMarkers = (competence, seenMarkerIds, path) => {
  if (!Array.isArray(competence.markers)) {
    fail(`${path}.markers: ожидается массив`);
    return [];
  }

  return competence.markers.map((marker, index) => {
    const markerPath = `${path}.markers[${index}]`;

    requireString(marker.id, `${markerPath}.id`);
    requireString(marker.text, `${markerPath}.text`);

    if (!LAYERS.has(marker.layer)) {
      fail(`${markerPath}.layer: неизвестный слой «${marker.layer}»`);
    }

    if (seenMarkerIds.has(marker.id)) {
      fail(`${markerPath}.id: маркер ${marker.id} встречается дважды`);
    }

    seenMarkerIds.add(marker.id);

    if (marker.maps_to !== undefined && !Array.isArray(marker.maps_to)) {
      fail(`${markerPath}.maps_to: ожидается массив`);
    }

    // Наблюдаемый маркер без связи с официальным бесполезен: его не с чем сопоставить.
    if (marker.layer === "checklist" && !Array.isArray(marker.maps_to)) {
      fail(`${markerPath}: у наблюдаемого маркера нет maps_to`);
    }

    return {
      id: marker.id,
      layer: marker.layer,
      text: marker.text,
      mapsTo: Array.isArray(marker.maps_to) ? marker.maps_to : [],
    };
  });
};

const buildFramework = (documents) => {
  const competences = [];
  const seenCompetenceIds = new Set();
  const seenMarkerIds = new Set();

  for (const { name, document } of documents) {
    if (!document || typeof document !== "object") {
      fail(`${name}: файл не содержит объект`);
      continue;
    }

    if (!Array.isArray(document.competences)) {
      fail(`${name}.competences: ожидается массив`);
      continue;
    }

    for (const competence of document.competences) {
      const path = `${name}.competences[${competence.id}]`;

      if (seenCompetenceIds.has(competence.id)) {
        fail(`${path}: компетенция ${competence.id} встречается дважды`);
      }

      seenCompetenceIds.add(competence.id);

      requireString(competence.title, `${path}.title`);

      if (!OBSERVABLE_STATUSES.has(competence.observable_status)) {
        fail(`${path}.observable_status: неизвестное значение «${competence.observable_status}»`);
      }

      const markers = checkMarkers(competence, seenMarkerIds, path);

      const officialCount = markers.filter((marker) => marker.layer === "official").length;
      const checklistCount = markers.filter((marker) => marker.layer === "checklist").length;

      if (competence.present_in_material !== false && officialCount === 0) {
        fail(`${path}: компетенция присутствует в материалах, но официальных маркеров нет`);
      }

      if (competence.observable_status === "checklist_in_material" && checklistCount === 0) {
        fail(`${path}: статус обещает чек-лист, а наблюдаемых маркеров нет`);
      }

      competences.push({
        id: String(competence.id),
        domain: competence.domain,
        title: competence.title,
        definition: competence.definition ?? null,
        definitionNote: competence.definition_note ?? null,
        scopeNote: competence.scope_note ?? null,
        observableStatus: competence.observable_status,
        presentInMaterial: competence.present_in_material !== false,
        markers,
        officialCount,
        checklistCount,
        instruments: Array.isArray(competence.instruments) ? competence.instruments : [],
        gaps: Array.isArray(competence.gaps) ? competence.gaps : [],
        source: name,
      });
    }
  }

  const firstDocument = documents[0]?.document ?? {};
  const domains = Array.isArray(firstDocument.domains) ? firstDocument.domains : [];

  for (const domain of domains) {
    for (const competenceId of domain.competences ?? []) {
      if (!seenCompetenceIds.has(competenceId)) {
        fail(`domain ${domain.id}: компетенция ${competenceId} не описана`);
      }
    }
  }

  const stats = {
    competences: competences.length,
    officialMarkers: competences.reduce((sum, item) => sum + item.officialCount, 0),
    checklistMarkers: competences.reduce((sum, item) => sum + item.checklistCount, 0),
    withChecklist: competences.filter((item) => item.checklistCount > 0).length,
    missing: competences.filter((item) => !item.presentInMaterial).length,
  };

  return {
    schemaVersion: firstDocument.schema_version ?? 1,
    framework: {
      id: firstDocument.framework?.id ?? null,
      title: firstDocument.framework?.title ?? null,
      variant: firstDocument.framework?.variant ?? null,
      extractedAt: firstDocument.framework?.extracted_at ?? null,
      transcriptionNote: firstDocument.framework?.transcription_note ?? null,
      sources: (firstDocument.framework?.sources ?? []).map((source) => ({
        file: source.file,
        webinar: source.webinar ?? null,
        covers: source.covers ?? null,
      })),
    },
    stats,
    domains: domains.map((domain) => ({
      id: domain.id,
      title: domain.title,
      role: domain.role ?? null,
      competences: (domain.competences ?? []).map(String),
    })),
    competences,
    instruments: Array.isArray(firstDocument.instruments) ? firstDocument.instruments : [],
    concepts: Array.isArray(firstDocument.concepts) ? firstDocument.concepts : [],
    ethics: firstDocument.ethics ?? null,
  };
};

const main = () => {
  const documents = readSourceFiles();
  const framework = buildFramework(documents);

  if (problems.length > 0) {
    console.error("Модель компетенций не собрана:\n" + problems.map((p) => ` - ${p}`).join("\n"));
    process.exit(1);
  }

  const serialized = `${JSON.stringify(framework, null, 2)}\n`;
  const isCheck = process.argv.includes("--check");

  if (isCheck) {
    const current = existsSync(outputPath) ? readFileSync(outputPath, "utf8") : "";
    if (current !== serialized) {
      console.error("Артефакт компетенций устарел. Запустите: pnpm methodology:build");
      process.exit(1);
    }
    console.log("Артефакт компетенций актуален");
    return;
  }

  writeFileSync(outputPath, serialized);
  console.log(
    `Записано ${outputPath}: компетенций ${framework.stats.competences}, ` +
      `официальных маркеров ${framework.stats.officialMarkers}, ` +
      `наблюдаемых ${framework.stats.checklistMarkers}`,
  );
};

main();
