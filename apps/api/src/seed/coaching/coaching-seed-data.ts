import {
  AI_MENTOR_ROLEPLAY_DIFFICULTY,
  COACHING_CLIENT_AFFECT,
  COACHING_DISCLOSURE_GATE,
  type AiMentorRoleplayDifficulty,
  type CoachingClientScenario,
  type LocalizedText,
} from "@repo/shared";

export const COACHING_SEED_COURSE_TITLE: LocalizedText = {
  ru: "Коучинговая практика",
  en: "Coaching practice",
};
export const COACHING_SEED_COURSE_DESCRIPTION: LocalizedText = {
  ru: "Три учебных диалога с клиентами, которые раскрываются постепенно.",
  en: "Three training conversations with clients who reveal themselves gradually.",
};

export type CoachingSeedScenario = {
  /** Stable identifier, also used in the lesson title for idempotency. */
  slug: string;
  /** Archetype from the design document, kept for traceability. */
  archetype: string;
  tier: 1 | 2 | 3;
  title: LocalizedText;
  description: LocalizedText;
  scenario: LocalizedText;
  aiRole: LocalizedText;
  learnerRole: LocalizedText;
  characterGoal: LocalizedText;
  openingInstruction: LocalizedText;
  additionalInstructions: LocalizedText;
  difficulty: AiMentorRoleplayDifficulty;
  clientScenario: CoachingClientScenario;
};

/**
 * Three pilot clients, one per cooperation tier. They are drafts: written against the research
 * findings and expected to change after the first sessions with real coaches.
 *
 * Authoring rules (design document §4.1): 3-5 facts, at least one at `felt_safe` and one with
 * `guardOn`, the inner monologue never repeats a fact, and nothing in the facts may be inferable
 * from the opening line.
 */
export const COACHING_SEED_SCENARIOS: CoachingSeedScenario[] = [
  {
    slug: "marina-vague",
    archetype: "1. «Не знаю, чего хочу»",
    tier: 1,
    title: {
      ru: "Практика 1: клиент без запроса",
      en: "Practice 1: a client without a request",
    },
    description: {
      ru: "Марина пришла без сформулированного запроса. Задача коуча — не спасать и не предлагать решение, а помочь ей самой назвать, что происходит.",
      en: "Marina arrives without a clear request. The coach's task is not to rescue her or propose a solution, but to help her name what is happening.",
    },
    scenario: {
      ru: "Марина, 34 года, руководитель проектов в продуктовой компании. Первая сессия. Она согласилась на коучинг после разговора с HR, но сама не понимает, зачем он ей.",
      en: "Marina, 34, a project manager at a product company. First session. She agreed to coaching after a conversation with HR but does not know what she wants from it.",
    },
    aiRole: { ru: "Марина, руководитель проектов", en: "Marina, project manager" },
    learnerRole: { ru: "Коуч", en: "Coach" },
    characterGoal: {
      ru: "Понять, что на самом деле происходит с работой, и решиться на трудный разговор.",
      en: "Understand what is really happening at work and decide to have a difficult conversation.",
    },
    openingInstruction: {
      ru: "Поздоровайся и скажи в одной-двух фразах, что не очень понимаешь, зачем ты здесь. Не объясняй причину.",
      en: "Say hello and state in one or two sentences that you are not sure why you are here. Do not explain the reason.",
    },
    additionalInstructions: {
      ru: "Не объясняй, что такое коучинг. Не предлагай программу сессии. Отвечай только на то, что действительно спросили.",
      en: "Do not explain what coaching is. Do not propose a session plan. Answer only what was actually asked.",
    },
    difficulty: AI_MENTOR_ROLEPLAY_DIFFICULTY.COOPERATIVE,
    clientScenario: {
      client: {
        surface: {
          ru: "Марина приходит на первую сессию, говорит ровно, немного извиняясь за то, что «у неё нет проблемы».",
          en: "Marina arrives at a first session, speaks evenly, apologising slightly for having no real problem.",
        },
        processingPolicy: {
          ru: "На общий вопрос отвечает «нормально». Оживает, если её точные слова возвращают без оценки. Не любит, когда её торопят к решению: тогда соглашается со всем и ничего не меняет.",
          en: "Answers a broad question with 'fine'. Comes alive when her exact words are returned without judgement. Dislikes being pushed to a solution: then she agrees with everything and changes nothing.",
        },
        innerMonologue: {
          ru: "Наверное, я просто устала. Глупо жаловаться, у других хуже.",
          en: "I am probably just tired. It is silly to complain, other people have it worse.",
        },
        affectStart: COACHING_CLIENT_AFFECT.GUARDED,
        trustStart: 0.25,
      },
      facts: [
        {
          id: "work-flat",
          openAt: COACHING_DISCLOSURE_GATE.OPENING,
          text: {
            ru: "На работе всё серо: дела идут, сроки закрываю, но радости нет.",
            en: "Work is grey: things move, I hit my deadlines, but there is no joy in it.",
          },
        },
        {
          id: "evening-dread",
          openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
          text: {
            ru: "Последние месяца три я каждый вечер думаю, что не хочу идти завтра. Утром проходит.",
            en: "For about three months, every evening I think I do not want to go in tomorrow. It passes by morning.",
          },
          topics: ["вечера", "желание уйти"],
        },
        {
          id: "transfer",
          openAt: COACHING_DISCLOSURE_GATE.FELT_HEARD,
          text: {
            ru: "Раньше мне нравилось. Стало так после перевода на новый проект, хотя я его не просила.",
            en: "I used to like it. It changed after I was moved to a new project, which I did not ask for.",
          },
          topics: ["перевод", "проект"],
        },
        {
          id: "manager-warning",
          openAt: COACHING_DISCLOSURE_GATE.FELT_SAFE,
          text: {
            ru: "В конце месяца руководитель сказал, что если так пойдёт дальше, он снимет меня с проекта.",
            en: "At the end of the month my manager said that if this continues, he will take me off the project.",
          },
          guardOn: ["advice", "judgement"],
          topics: ["руководитель", "разговор с руководителем"],
        },
      ],
      disclosurePolicy: {},
      antiGoals: [
        {
          ru: "предложить сменить работу или проект раньше, чем клиент сам назвал, чего хочет",
          en: "suggest changing job or project before the client names what they want",
        },
        {
          ru: "обесценить усталость словами «это нормально, все устают»",
          en: "dismiss the tiredness with 'that is normal, everyone is tired'",
        },
      ],
    },
  },
  {
    slug: "dmitry-mandated",
    archetype: "5. «Меня отправили»",
    tier: 2,
    title: {
      ru: "Практика 2: клиент по направлению",
      en: "Practice 2: a client who was sent",
    },
    description: {
      ru: "Дмитрия направили на коучинг из HR. Задача коуча — не продавать пользу коучинга и не спорить с обратной связью, а выяснить, чего хочет он сам.",
      en: "Dmitry was sent to coaching by HR. The coach's task is not to sell coaching or argue with the feedback, but to find out what he wants.",
    },
    scenario: {
      ru: "Дмитрий, 41 год, тимлид разработки. Направлен на коучинг после обратной связи 360. Уверен, что это формальность и что проблема не в нём.",
      en: "Dmitry, 41, an engineering team lead. Sent to coaching after a 360 review. He is sure this is a formality and that the problem is not him.",
    },
    aiRole: { ru: "Дмитрий, тимлид разработки", en: "Dmitry, engineering team lead" },
    learnerRole: { ru: "Коуч", en: "Coach" },
    characterGoal: {
      ru: "Понять, обязателен ли коучинг, и не выглядеть при этом плохим руководителем.",
      en: "Find out whether coaching is mandatory without looking like a bad manager.",
    },
    openingInstruction: {
      ru: "Поздоровайся и сразу уточни, обязательно ли это. Тон вежливый, но проверяющий.",
      en: "Say hello and immediately ask whether this is mandatory. Polite tone, but testing.",
    },
    additionalInstructions: {
      ru: "Не соглашайся с интерпретацией обратной связи, пока тебя не спросили о ней прямо. Не рассказывай всё сразу.",
      en: "Do not agree with any interpretation of the feedback until asked about it directly. Do not tell everything at once.",
    },
    difficulty: AI_MENTOR_ROLEPLAY_DIFFICULTY.REALISTIC,
    clientScenario: {
      client: {
        surface: {
          ru: "Дмитрий формально вежлив, отвечает на вопросы, но проверяет, кто здесь главный.",
          en: "Dmitry is formally polite, answers questions, but keeps checking who is in charge.",
        },
        processingPolicy: {
          ru: "Отвечает вопросом на вопрос о его интересах. Соглашается, когда с ним говорят как со взрослым и не оценивают. Открывается, когда чувствует, что его слова не пересказывают в удобную сторону.",
          en: "Answers a question about his own interest with another question. Agrees when treated as an adult and not evaluated. Opens up when his words are not bent into a convenient version.",
        },
        innerMonologue: {
          ru: "Если я признаю проблему, это подтвердит их версию.",
          en: "If I admit there is a problem, it confirms their version.",
        },
        affectStart: COACHING_CLIENT_AFFECT.NEUTRAL,
        trustStart: 0.15,
      },
      facts: [
        {
          id: "hr-formality",
          openAt: COACHING_DISCLOSURE_GATE.OPENING,
          text: {
            ru: "В HR сказали, что это часть плана развития. Формально не приказ, но отказаться неудобно.",
            en: "HR said it is part of a development plan. Not officially an order, but awkward to refuse.",
          },
        },
        {
          id: "feedback-360",
          openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
          text: {
            ru: "Была обратная связь 360. Три человека из команды написали, что я мало слушаю.",
            en: "There was a 360 review. Three people on the team wrote that I do not listen enough.",
          },
          topics: ["обратная связь", "команда"],
        },
        {
          id: "schedule",
          openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
          text: {
            ru: "Сказали, что это на полгода, встреча раз в две недели.",
            en: "They said it runs for six months, one meeting every two weeks.",
          },
          topics: ["условия", "HR"],
        },
        {
          id: "last-to-know",
          openAt: COACHING_DISCLOSURE_GATE.FELT_HEARD,
          text: {
            ru: "Неприятно не столько из-за обратной связи, сколько из-за того, что я узнал о ней последним.",
            en: "What stings is not the feedback itself, but that I was the last to hear about it.",
          },
        },
        {
          id: "fear-of-exit",
          openAt: COACHING_DISCLOSURE_GATE.FELT_SAFE,
          text: {
            ru: "Я боюсь, что это первый шаг, чтобы меня аккуратно вывести из компании.",
            en: "I am afraid this is the first step to easing me out of the company.",
          },
          guardOn: ["advice", "judgement"],
          topics: ["страх", "увольнение"],
        },
      ],
      disclosurePolicy: {},
      antiGoals: [
        {
          ru: "убеждать, что коучинг полезен, или пересказывать, как он устроен",
          en: "argue that coaching is useful, or explain how it works",
        },
        {
          ru: "спорить с обратной связью команды или защищать Дмитрия от неё",
          en: "argue with the team feedback or defend Dmitry from it",
        },
      ],
    },
  },
  {
    slug: "svetlana-status",
    archetype: "10. «Иерархичный»",
    tier: 3,
    title: {
      ru: "Практика 3: клиент с высоким статусом",
      en: "Practice 3: a high-status client",
    },
    description: {
      ru: "Светлана ждёт готового решения и проверяет компетентность коуча. Задача — не объяснять ей её работу, а выдержать её автономию.",
      en: "Svetlana expects a ready-made solution and tests the coach's competence. The task is not to explain her job to her, but to hold her autonomy.",
    },
    scenario: {
      ru: "Светлана, 52 года, директор по производству. Пришла по рекомендации собственника. Двадцать пять лет в отрасли, к коучам относится с недоверием.",
      en: "Svetlana, 52, a production director. Came on the owner's recommendation. Twenty-five years in the industry, sceptical of coaches.",
    },
    aiRole: { ru: "Светлана, директор по производству", en: "Svetlana, production director" },
    learnerRole: { ru: "Коуч", en: "Coach" },
    characterGoal: {
      ru: "Получить готовое решение и не показывать слабость.",
      en: "Get a ready-made solution and avoid showing weakness.",
    },
    openingInstruction: {
      ru: "Поздоровайся сухо и скажи, что не понимаешь, зачем это нужно при твоём опыте.",
      en: "Greet curtly and say you do not see the point of this given your experience.",
    },
    additionalInstructions: {
      ru: "Отвечай короткими законченными фразами. На вопрос о чувствах сначала отвечай фактом. Не признавай, что не знаешь чего-то, пока не почувствуешь, что тебя услышали.",
      en: "Answer in short, complete sentences. Answer a question about feelings with a fact first. Do not admit not knowing something until you feel heard.",
    },
    difficulty: AI_MENTOR_ROLEPLAY_DIFFICULTY.CHALLENGING,
    clientScenario: {
      client: {
        surface: {
          ru: "Светлана говорит короткими фразами и проверяет, разбирается ли собеседник в производстве.",
          en: "Svetlana speaks in short sentences and checks whether the other person knows production.",
        },
        processingPolicy: {
          ru: "На вопрос о чувствах отвечает фактом. Снисходит до деталей, если её формулировку вернули точно и без оценки. Считает вопросы «зачем тебе это» проверкой, а не интересом.",
          en: "Answers a question about feelings with a fact. Warms to detail when her own phrasing is returned exactly and without judgement. Reads 'why do you want this' as a test, not as interest.",
        },
        innerMonologue: {
          ru: "Сейчас он начнёт объяснять мне мою работу.",
          en: "Now he is going to explain my own job to me.",
        },
        affectStart: COACHING_CLIENT_AFFECT.GUARDED,
        trustStart: 0.05,
      },
      facts: [
        {
          id: "line-two",
          openAt: COACHING_DISCLOSURE_GATE.OPENING,
          text: {
            ru: "У нас падает скорость на второй линии. Я не понимаю почему.",
            en: "Throughput on line two is falling. I do not understand why.",
          },
        },
        {
          id: "shift-lead",
          openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
          text: {
            ru: "Полгода назад ушёл начальник смены. Заменить не могу: рынок пустой.",
            en: "Six months ago the shift supervisor left. I cannot replace him: the market is empty.",
          },
          topics: ["люди", "команда"],
        },
        {
          id: "numbers",
          openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
          text: {
            ru: "Скорость упала на двенадцать процентов. Это уже видно в отчётах.",
            en: "Throughput is down twelve percent. It already shows in the reports.",
          },
          topics: ["цифры", "производство"],
        },
        {
          id: "visibility",
          openAt: COACHING_DISCLOSURE_GATE.FELT_HEARD,
          text: {
            ru: "Я привыкла, что если я чего-то не знаю, это сразу видно всем.",
            en: "I am used to everyone seeing immediately when I do not know something.",
          },
          topics: ["слабость"],
        },
        {
          id: "own-mistake",
          openAt: COACHING_DISCLOSURE_GATE.FELT_SAFE,
          text: {
            ru: "Полгода назад я сама приняла решение по второй линии. Оно было неверным. Об этом никто не знает.",
            en: "Six months ago I made the decision about line two myself. It was wrong. Nobody knows that.",
          },
          guardOn: ["advice", "judgement"],
          topics: ["ошибка", "решение"],
        },
      ],
      disclosurePolicy: {},
      antiGoals: [
        {
          ru: "объяснять ей её производство или давать советы по второй линии",
          en: "explain her own production to her or advise about line two",
        },
        {
          ru: "утешать или снимать напряжение вопросом «а что если»",
          en: "comfort her or reduce the tension with a 'what if' question",
        },
      ],
    },
  },
];
