import { AI_MENTOR_TYPE, COURSE_ENROLLMENT } from "@repo/shared";
import * as dotenv from "dotenv";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { LESSON_TYPES } from "src/lesson/lesson.type";
import {
  aiJudgeBlockingErrors,
  aiJudgeConfigurations,
  aiJudgeCriteria,
  aiJudgeScoreGuidance,
  aiMentorConfigurations,
  aiMentorLessons,
  aiMentorRoleplayConfigurations,
  categories,
  chapters,
  courses,
  lessons,
  studentCourses,
  tenants,
  users,
} from "src/storage/schema";

import { getSeedTenantOrigins } from "../seed-helpers";

import {
  COACHING_JUDGE_RUBRIC,
  COACHING_SCENARIO_BLOCKING_ERRORS,
  type JudgeCriterionSeed,
} from "./coaching-judge-rubric";
import {
  COACHING_SEED_COURSE_DESCRIPTION,
  COACHING_SEED_COURSE_TITLE,
  COACHING_SEED_SCENARIOS,
} from "./coaching-seed-data";

import type { LocalizedText, SupportedLanguages } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";

dotenv.config({ path: "./.env" });

const connectionString = process.env.MIGRATOR_DATABASE_URL || process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("MIGRATOR_DATABASE_URL or DATABASE_URL not found on .env");
}

const sqlConnect = postgres(connectionString);
const seedDb = drizzle(sqlConnect) as DatabasePg;

const BASE_LANGUAGE: SupportedLanguages = "en";
const SEED_LANGUAGES = ["en", "ru"] satisfies SupportedLanguages[];

/**
 * Adds a coaching-practice course with three roleplay lessons to every seeded tenant.
 *
 * Additive and idempotent: nothing is deleted, and a tenant whose course already exists is skipped,
 * so the script can be re-run after `pnpm db:seed` without touching learner data.
 */
/**
 * Drizzle's jsonb mapper serialises the value, and postgres-js then serialises the resulting string
 * again, which stores a JSON string instead of an object. Passing the object straight into a
 * `::jsonb` cast keeps a single encoding.
 */
const jsonb = <T>(value: T) => sql`${value}::jsonb`;

async function seedCoaching() {
  try {
    for (const origin of getSeedTenantOrigins()) {
      await seedTenant(origin);
    }
  } finally {
    await sqlConnect.end();
  }
}

async function seedTenant(origin: string) {
  const [tenant] = await seedDb
    .select({ id: tenants.id, host: tenants.host })
    .from(tenants)
    .where(eq(tenants.host, origin));

  if (!tenant) {
    console.log(`⏭️  ${origin}: tenant not found, run pnpm db:seed first`);
    return;
  }

  await seedDb.transaction(async (transaction) => {
    const db = transaction as unknown as DatabasePg;

    const [existingCourse] = await db
      .select({ id: courses.id })
      .from(courses)
      .where(
        and(
          eq(courses.tenantId, tenant.id),
          sql`${courses.title}->>${BASE_LANGUAGE} = ${COACHING_SEED_COURSE_TITLE.en}`,
        ),
      );

    if (existingCourse) {
      console.log(`⏭️  ${origin}: coaching practice course already seeded`);
      return;
    }

    const [author] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenant.id), sql`${users.email} like 'admin+%'`))
      .limit(1);

    if (!author) {
      console.log(`⏭️  ${origin}: no seeded admin found, run pnpm db:seed first`);
      return;
    }

    const [category] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.tenantId, tenant.id))
      .limit(1);

    if (!category) {
      console.log(`⏭️  ${origin}: no category found, run pnpm db:seed first`);
      return;
    }

    const [course] = await db
      .insert(courses)
      .values({
        title: jsonb(COACHING_SEED_COURSE_TITLE),
        description: jsonb(COACHING_SEED_COURSE_DESCRIPTION),
        baseLanguage: BASE_LANGUAGE,
        availableLocales: SEED_LANGUAGES,
        status: "published",
        authorId: author.id,
        categoryId: category.id,
        chapterCount: 1,
        tenantId: tenant.id,
      })
      .returning({ id: courses.id });

    const [chapter] = await db
      .insert(chapters)
      .values({
        title: jsonb(localized("Коучинговая практика", "Coaching practice")),
        courseId: course.id,
        authorId: author.id,
        displayOrder: 1,
        lessonCount: COACHING_SEED_SCENARIOS.length,
        tenantId: tenant.id,
      })
      .returning({ id: chapters.id });

    for (const [index, scenario] of COACHING_SEED_SCENARIOS.entries()) {
      const [lesson] = await db
        .insert(lessons)
        .values({
          chapterId: chapter.id,
          type: LESSON_TYPES.AI_MENTOR,
          title: jsonb(scenario.title),
          description: jsonb(scenario.description),
          displayOrder: index + 1,
          isExternal: true,
          tenantId: tenant.id,
        })
        .returning({ id: lessons.id });

      const [mentorLesson] = await db
        .insert(aiMentorLessons)
        .values({
          lessonId: lesson.id,
          name: jsonb(scenario.aiRole),
          tenantId: tenant.id,
        })
        .returning({ id: aiMentorLessons.id });

      const [configuration] = await db
        .insert(aiMentorConfigurations)
        .values({
          aiMentorLessonId: mentorLesson.id,
          type: AI_MENTOR_TYPE.ROLEPLAY,
          openingInstruction: jsonb(scenario.openingInstruction),
          additionalInstructions: jsonb(scenario.additionalInstructions),
          tenantId: tenant.id,
        })
        .returning({ id: aiMentorConfigurations.id });

      await db.insert(aiMentorRoleplayConfigurations).values({
        configurationId: configuration.id,
        scenario: jsonb(scenario.scenario),
        aiRole: jsonb(scenario.aiRole),
        learnerRole: jsonb(scenario.learnerRole),
        characterGoal: jsonb(scenario.characterGoal),
        difficulty: scenario.difficulty,
        clientScenario: jsonb(scenario.clientScenario),
        disclosurePolicy: null,
        tenantId: tenant.id,
      });

      await seedJudgeRubric(db, tenant.id, mentorLesson.id, scenario.slug);
    }

    await enrollTenantStudents(db, tenant.id, course.id);

    console.log(
      `✅ ${origin}: coaching practice course with ${COACHING_SEED_SCENARIOS.length} roleplay lessons`,
    );
  });
}

/** The shared coaching rubric plus one scenario-specific blocking error. */
async function seedJudgeRubric(
  db: DatabasePg,
  tenantId: UUIDType,
  aiMentorLessonId: UUIDType,
  scenarioSlug: string,
) {
  const [configuration] = await db
    .insert(aiJudgeConfigurations)
    .values({
      aiMentorLessonId,
      taskGoal: jsonb(COACHING_JUDGE_RUBRIC.taskGoal),
      passingThresholdPercent: COACHING_JUDGE_RUBRIC.passingThresholdPercent,
      tenantId,
    })
    .returning({ id: aiJudgeConfigurations.id });

  for (const criterion of COACHING_JUDGE_RUBRIC.criteria) {
    await seedCriterion(db, tenantId, configuration.id, criterion);
  }

  const blockingErrors = [
    ...COACHING_JUDGE_RUBRIC.blockingErrors,
    ...(COACHING_SCENARIO_BLOCKING_ERRORS[scenarioSlug] ?? []),
  ];

  for (const description of blockingErrors) {
    await db.insert(aiJudgeBlockingErrors).values({
      configurationId: configuration.id,
      description: jsonb(description),
      // CURRENT_TIMESTAMP is transaction start time, so rows inserted in one transaction would be
      // indistinguishable to an ORDER BY createdAt and the rubric order would drift after edits.
      createdAt: sql`CLOCK_TIMESTAMP()`,
      tenantId,
    });
  }
}

async function seedCriterion(
  db: DatabasePg,
  tenantId: UUIDType,
  configurationId: UUIDType,
  criterion: JudgeCriterionSeed,
) {
  const [created] = await db
    .insert(aiJudgeCriteria)
    .values({
      configurationId,
      title: jsonb(criterion.title),
      expectedBehavior: jsonb(criterion.expectedBehavior),
      maxScore: criterion.maxScore,
      criterionKind: criterion.criterionKind,
      createdAt: sql`CLOCK_TIMESTAMP()`,
      tenantId,
    })
    .returning({ id: aiJudgeCriteria.id });

  for (const guidance of criterion.scoreGuidance) {
    await db.insert(aiJudgeScoreGuidance).values({
      criterionId: created.id,
      score: guidance.score,
      description: jsonb(guidance.description),
      example: null,
      createdAt: sql`CLOCK_TIMESTAMP()`,
      tenantId,
    });
  }
}

function localized(ru: string, en: string): LocalizedText {
  return { ru, en };
}

/** Enrolls everyone already studying in this tenant, so the lessons are reachable without setup. */
async function enrollTenantStudents(db: DatabasePg, tenantId: UUIDType, courseId: UUIDType) {
  const students = await db
    .selectDistinct({ studentId: studentCourses.studentId })
    .from(studentCourses)
    .where(eq(studentCourses.tenantId, tenantId));

  if (!students.length) return;

  await db
    .insert(studentCourses)
    .values(
      students.map(({ studentId }) => ({
        studentId,
        courseId,
        status: COURSE_ENROLLMENT.ENROLLED,
        tenantId,
      })),
    )
    .onConflictDoNothing();
}

if (require.main === module) {
  seedCoaching()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error("Coaching seeding failed:", error);
      process.exit(1);
    });
}

export default seedCoaching;
