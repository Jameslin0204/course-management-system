import type { Course, CourseTimeSlot } from '../types/course';
import {
  COURSE_TYPES,
  DEFAULT_SEMESTER,
  deriveCategoryFromCourseType,
  DIVISIONS,
  GRADES,
  normalizeSemesterCode,
  PROGRAM_TYPES,
  SPECIAL_COURSE_FLAGS,
} from '../utils/sanitize';

const CACHE_STORAGE_KEY_PREFIX = 'ntunhs_course_plan_cache_v2_';
const LEGACY_CACHE_STORAGE_KEY = 'ntunhs_course_plan_cache_v1';
const LAST_SEMESTER_KEY = 'ntunhs_selected_semester_v1';

function getSemesterCacheKey(semester: string): string {
  return `${CACHE_STORAGE_KEY_PREFIX}${normalizeSemesterCode(semester)}`;
}

export interface CoursePlanPayload {
  semester: string;
  courses: Course[];
  scheduledIds: string[];
  showWeekend?: boolean;
  showNightPeriods?: boolean;
}

export interface CachedCoursePlanSnapshot {
  payload: CoursePlanPayload;
  updatedAt: string | null;
  cachedAt: string;
}

const TRANSIENT_NETWORK_PATTERN =
  /failed to fetch|err_name_not_resolved|err_network|networkerror|load failed/i;

export function isTransientNetworkError(message: unknown): boolean {
  if (typeof message === 'string') {
    return TRANSIENT_NETWORK_PATTERN.test(message);
  }
  if (message instanceof Error) {
    return TRANSIENT_NETWORK_PATTERN.test(`${message.name} ${message.message}`);
  }
  if (message && typeof message === 'object') {
    const rec = message as Record<string, unknown>;
    const combined = [rec.name, rec.message, rec.details]
      .filter((v): v is string => typeof v === 'string')
      .join(' ');
    return TRANSIENT_NETWORK_PATTERN.test(combined);
  }
  return false;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidTimeSlot(value: unknown): value is CourseTimeSlot {
  if (!isRecord(value)) return false;
  const day = value.day;
  const periods = value.periods;
  if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 7) {
    return false;
  }
  if (!Array.isArray(periods)) return false;
  return periods.every(
    (p) => typeof p === 'number' && Number.isInteger(p) && p >= 1 && p <= 14
  );
}

function normalizeCourse(value: unknown): Course | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== 'string' ||
    !value.id.trim() ||
    typeof value.code !== 'string' ||
    !value.code.trim() ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    typeof value.credits !== 'number' ||
    !Number.isFinite(value.credits) ||
    !Array.isArray(value.schedule)
  ) {
    return null;
  }

  const schedule = value.schedule.filter(isValidTimeSlot);
  const courseType = COURSE_TYPES.includes(value.courseType as Course['courseType'])
    ? (value.courseType as Course['courseType'])
    : '專業選修(系所)';

  const category: Course['category'] =
    value.category === '必修' || value.category === '選修' || value.category === '通識'
      ? value.category
      : deriveCategoryFromCourseType(courseType);

  const division = DIVISIONS.includes(value.division as Course['division'])
    ? (value.division as Course['division'])
    : '日間部';

  const programType = PROGRAM_TYPES.includes(value.programType as Course['programType'])
    ? (value.programType as Course['programType'])
    : '四技';

  const grade = GRADES.includes(value.grade as Course['grade'])
    ? (value.grade as Course['grade'])
    : 3;

  const specialFlags = Array.isArray(value.specialFlags)
    ? value.specialFlags.filter((f): f is Course['specialFlags'][number] =>
        SPECIAL_COURSE_FLAGS.includes(f as Course['specialFlags'][number])
      )
    : [];

  const prerequisites = Array.isArray(value.prerequisites)
    ? value.prerequisites
        .filter(
          (p): p is { code: string; name: string } =>
            isRecord(p) &&
            typeof p.code === 'string' &&
            typeof p.name === 'string'
        )
        .map((p) => ({ code: p.code, name: p.name }))
    : [];

  const rawSyllabus = isRecord(value.syllabus) ? value.syllabus : {};
  const grading = Array.isArray(rawSyllabus.grading)
    ? rawSyllabus.grading
        .filter(
          (g): g is { label: string; weight: number } =>
            isRecord(g) &&
            typeof g.label === 'string' &&
            typeof g.weight === 'number' &&
            Number.isFinite(g.weight)
        )
        .map((g) => ({ label: g.label, weight: g.weight }))
    : [];

  const weeklyOutline = Array.isArray(rawSyllabus.weeklyOutline)
    ? rawSyllabus.weeklyOutline
        .filter(
          (w): w is { week: string; topic: string } =>
            isRecord(w) &&
            typeof w.week === 'string' &&
            typeof w.topic === 'string'
        )
        .map((w) => ({ week: w.week, topic: w.topic }))
    : [];

  return {
    id: value.id,
    semester:
      typeof value.semester === 'string' && value.semester.trim()
        ? normalizeSemesterCode(value.semester)
        : undefined,
    code: value.code,
    name: value.name,
    credits: value.credits,
    division,
    programType,
    grade,
    department: typeof value.department === 'string' ? value.department : '',
    category,
    courseType,
    instructor: typeof value.instructor === 'string' ? value.instructor : '',
    instructorCode: typeof value.instructorCode === 'string' ? value.instructorCode : '',
    className: typeof value.className === 'string' ? value.className : '',
    classCode: typeof value.classCode === 'string' ? value.classCode : '',
    schedule,
    room: typeof value.room === 'string' ? value.room : '',
    capacity:
      typeof value.capacity === 'number' && Number.isFinite(value.capacity)
        ? value.capacity
        : 0,
    enrolled:
      typeof value.enrolled === 'number' && Number.isFinite(value.enrolled)
        ? value.enrolled
        : 0,
    waitlistCount:
      typeof value.waitlistCount === 'number' && Number.isFinite(value.waitlistCount)
        ? value.waitlistCount
        : 0,
    specialFlags,
    prerequisites,
    syllabus: {
      objectives:
        typeof rawSyllabus.objectives === 'string' ? rawSyllabus.objectives : '',
      textbook: typeof rawSyllabus.textbook === 'string' ? rawSyllabus.textbook : '',
      evaluationNote:
        typeof rawSyllabus.evaluationNote === 'string'
          ? rawSyllabus.evaluationNote
          : '',
      grading,
      weeklyOutline,
    },
  };
}

export function normalizeCoursePlanPayload(raw: unknown): CoursePlanPayload | null {
  if (!isRecord(raw)) return null;
  if (!Array.isArray(raw.courses) || !Array.isArray(raw.scheduledIds)) {
    return null;
  }

  const courses = raw.courses
    .map(normalizeCourse)
    .filter((c): c is Course => c !== null);

  if (raw.courses.length > 0 && courses.length === 0) {
    return null;
  }

  const semester = normalizeSemesterCode(raw.semester);
  const validCourseIdSet = new Set(courses.map((c) => c.id));
  const scheduledIds = raw.scheduledIds.filter(
    (id): id is string =>
      typeof id === 'string' &&
      validCourseIdSet.has(id) &&
      (semester === 'demo' || !id.startsWith('demo-'))
  );

  return {
    semester,
    courses,
    scheduledIds,
    showWeekend: typeof raw.showWeekend === 'boolean' ? raw.showWeekend : false,
    showNightPeriods:
      typeof raw.showNightPeriods === 'boolean' ? raw.showNightPeriods : false,
  };
}

export function readSelectedSemester(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_SEMESTER;
    }
    const stored = window.localStorage.getItem(LAST_SEMESTER_KEY);
    if (stored) {
      return normalizeSemesterCode(stored);
    }
    const legacyRaw = window.localStorage.getItem(LEGACY_CACHE_STORAGE_KEY);
    if (legacyRaw) {
      const parsed: unknown = JSON.parse(legacyRaw);
      if (isRecord(parsed) && isRecord(parsed.payload)) {
        return normalizeSemesterCode(parsed.payload.semester);
      }
    }
    return DEFAULT_SEMESTER;
  } catch {
    return DEFAULT_SEMESTER;
  }
}

export function writeSelectedSemester(semester: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(LAST_SEMESTER_KEY, normalizeSemesterCode(semester));
  } catch {
    // 忽略無痕模式或容量例外
  }
}

export function readCachedCoursePlan(
  semester: string = DEFAULT_SEMESTER
): CachedCoursePlanSnapshot | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const code = normalizeSemesterCode(semester);
    const key = getSemesterCacheKey(code);
    let raw = window.localStorage.getItem(key);

    // 若尚未寫入 v2 快取，僅在 1151 學期相容讀取舊版單一快取（並排除 demo- 課程）
    if (!raw && code === DEFAULT_SEMESTER) {
      const legacyRaw = window.localStorage.getItem(LEGACY_CACHE_STORAGE_KEY);
      if (legacyRaw) {
        const legacyParsed: unknown = JSON.parse(legacyRaw);
        if (isRecord(legacyParsed) && isRecord(legacyParsed.payload)) {
          const legacySem = normalizeSemesterCode(legacyParsed.payload.semester);
          if (legacySem === code) {
            raw = legacyRaw;
          }
        }
      }
    }

    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;

    const payload = normalizeCoursePlanPayload({
      ...(isRecord(parsed.payload) ? parsed.payload : {}),
      semester: code,
    });
    if (!payload) return null;

    return {
      payload,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
      cachedAt:
        typeof parsed.cachedAt === 'string'
          ? parsed.cachedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function writeCachedCoursePlan(
  payload: CoursePlanPayload,
  updatedAt: string | null = null
): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    const semester = normalizeSemesterCode(payload.semester);
    const snapshot: CachedCoursePlanSnapshot = {
      payload: {
        ...payload,
        semester,
        scheduledIds:
          semester === 'demo'
            ? payload.scheduledIds
            : payload.scheduledIds.filter((id) => !id.startsWith('demo-')),
      },
      updatedAt,
      cachedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      getSemesterCacheKey(semester),
      JSON.stringify(snapshot)
    );
    window.localStorage.setItem(LAST_SEMESTER_KEY, semester);
    return true;
  } catch {
    return false;
  }
}
