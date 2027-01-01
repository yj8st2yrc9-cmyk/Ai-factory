import type { JournalLesson } from "./journal.js";
import type { AssessmentSpecialist } from "./assessment.js";

export const LESSON_RECURRENCE_MIN = 3;

export interface ClosedLesson {
  instrumentId: string;
  closedAtUtc: string;
  lesson: JournalLesson;
}

export interface ActiveLesson {
  key: string;
  instrumentId: string;
  domain: AssessmentSpecialist;
  text: string;
  count: number;
}

function domainOf(lesson: JournalLesson): AssessmentSpecialist {
  if (/stop|uscita|trailing/i.test(lesson.lesson + lesson.context)) return "EXIT";
  if (/slippage|fill|book/i.test(lesson.lesson + lesson.context)) return "SNIPER";
  return "SIGNAL";
}

/** Lessons become active only after recurrence, and only if the trade closed before the decision. */
export function activeLessons(
  lessons: readonly ClosedLesson[],
  instrumentId: string,
  asOfUtc: string,
  minimum = LESSON_RECURRENCE_MIN
): ActiveLesson[] {
  const counts = new Map<string, ActiveLesson>();
  for (const item of lessons) {
    if (item.instrumentId !== instrumentId) continue;
    if (!(item.closedAtUtc < asOfUtc)) continue;
    const domain = domainOf(item.lesson);
    const key = `${instrumentId}|${domain}|${item.lesson.lesson}`;
    const current = counts.get(key);
    if (current) current.count += 1;
    else counts.set(key, { key, instrumentId, domain, text: item.lesson.lesson, count: 1 });
  }
  return [...counts.values()].filter(item => item.count >= minimum);
}
