import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { INITIAL_COURSES } from '../data/mockData';
import type {
  Course,
  CourseTimeSlot,
  GradingItem,
  PrerequisiteRef,
  SyllabusWeek,
} from '../types/course';
import {
  COURSE_TYPES,
  deriveCategoryFromCourseType,
  DIVISIONS,
  GRADES,
  PROGRAM_TYPES,
  SPECIAL_COURSE_FLAGS,
} from '../utils/sanitize';
import {
  type CoursePlanPayload,
  isTransientNetworkError,
} from './coursePlanCache';

export type { CoursePlanPayload };

const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const rawSupabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

function parseSafeSupabaseUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

const supabaseUrl = parseSafeSupabaseUrl(rawSupabaseUrl);
const rawKeyTrimmed =
  typeof rawSupabaseKey === 'string' ? rawSupabaseKey.trim() : '';
const hasValidKeyChars = /^[\x21-\x7E]+$/.test(rawKeyTrimmed);
const supabasePublishableKey = hasValidKeyChars ? rawKeyTrimmed : '';

const envConfigError: string | null = (() => {
  const hasAnyRaw =
    (typeof rawSupabaseUrl === 'string' && rawSupabaseUrl.trim().length > 0) ||
    rawKeyTrimmed.length > 0;
  if (!hasAnyRaw) return null;
  if (!supabaseUrl) {
    return 'VITE_SUPABASE_URL 格式無效，請確認為完整的 https://<project-ref>.supabase.co 網址且未包含多餘引號或空白。';
  }
  if (!rawKeyTrimmed) {
    return '尚未設定 VITE_SUPABASE_PUBLISHABLE_KEY，請檢查環境變數設定。';
  }
  if (!hasValidKeyChars) {
    return 'VITE_SUPABASE_PUBLISHABLE_KEY 含有無效字元（如空白、換行或全形字元），請重新貼上金鑰。';
  }
  return null;
})();

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabasePublishableKey
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

export const COURSES_TABLE = 'courses';
export const COURSE_SCHEDULES_TABLE = 'course_schedules';
export const COURSE_PREREQUISITES_TABLE = 'course_prerequisites';
export const COURSE_GRADINGS_TABLE = 'course_gradings';
export const COURSE_WEEKLY_OUTLINES_TABLE = 'course_weekly_outlines';

const COURSES_RELATIONAL_SELECT = `
  id,
  code,
  name,
  credits,
  division,
  program_type,
  grade,
  department,
  category,
  course_type,
  instructor,
  instructor_code,
  class_name,
  class_code,
  room,
  capacity,
  enrolled,
  waitlist_count,
  special_flags,
  syllabus_objectives,
  syllabus_textbook,
  syllabus_evaluation_note,
  course_schedules ( day, periods ),
  course_prerequisites ( prereq_code, prereq_name ),
  course_gradings ( label, weight ),
  course_weekly_outlines ( week, topic )
`;

export type LoadCoursePlanResult =
  | { status: 'ok'; courses: Course[]; updatedAt: string }
  | { status: 'empty' }
  | { status: 'unconfigured'; message: string }
  | { status: 'error'; message: string; isTransient: boolean };

export type SaveCoursesResult =
  | { ok: true; count: number; updatedAt: string }
  | { ok: false; unconfigured?: boolean; isTransient?: boolean; message: string };

interface DbCourseRow {
  id: unknown;
  code: unknown;
  name: unknown;
  credits: unknown;
  division: unknown;
  program_type: unknown;
  grade: unknown;
  department: unknown;
  category: unknown;
  course_type: unknown;
  instructor: unknown;
  instructor_code: unknown;
  class_name: unknown;
  class_code: unknown;
  room: unknown;
  capacity: unknown;
  enrolled: unknown;
  waitlist_count: unknown;
  special_flags: unknown;
  syllabus_objectives: unknown;
  syllabus_textbook: unknown;
  syllabus_evaluation_note: unknown;
  course_schedules?: unknown;
  course_prerequisites?: unknown;
  course_gradings?: unknown;
  course_weekly_outlines?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toStringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function parsePeriods(raw: unknown): number[] {
  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(candidate)) return [];
  const valid = candidate
    .map((p) => toFiniteNumber(p, -1))
    .filter((p) => Number.isInteger(p) && p >= 1 && p <= 14);
  return Array.from(new Set(valid)).sort((a, b) => a - b);
}

function parseSpecialFlags(raw: unknown): Course['specialFlags'] {
  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(candidate)) return [];
  return candidate.filter((f): f is Course['specialFlags'][number] =>
    typeof f === 'string' &&
    SPECIAL_COURSE_FLAGS.includes(f as Course['specialFlags'][number])
  );
}

function mapDbRowToCourse(raw: unknown): Course | null {
  if (!isRecord(raw)) return null;
  const row = raw as unknown as DbCourseRow;

  const id = toStringValue(row.id).trim();
  const code = toStringValue(row.code).trim();
  const name = toStringValue(row.name).trim();
  if (!id || !code || !name) return null;

  const courseTypeRaw = toStringValue(row.course_type);
  const courseType = COURSE_TYPES.includes(courseTypeRaw as Course['courseType'])
    ? (courseTypeRaw as Course['courseType'])
    : '專業選修(系所)';

  const categoryRaw = toStringValue(row.category);
  const category: Course['category'] =
    categoryRaw === '必修' || categoryRaw === '選修' || categoryRaw === '通識'
      ? categoryRaw
      : deriveCategoryFromCourseType(courseType);

  const divisionRaw = toStringValue(row.division);
  const division = DIVISIONS.includes(divisionRaw as Course['division'])
    ? (divisionRaw as Course['division'])
    : '日間部';

  const programTypeRaw = toStringValue(row.program_type);
  const programType = PROGRAM_TYPES.includes(programTypeRaw as Course['programType'])
    ? (programTypeRaw as Course['programType'])
    : '四技';

  const gradeNum = toFiniteNumber(row.grade, 3);
  const grade = GRADES.includes(gradeNum as Course['grade'])
    ? (gradeNum as Course['grade'])
    : 3;

  const scheduleRows = Array.isArray(row.course_schedules)
    ? row.course_schedules
    : [];
  const schedule: CourseTimeSlot[] = scheduleRows
    .map((item): CourseTimeSlot | null => {
      if (!isRecord(item)) return null;
      const day = toFiniteNumber(item.day, -1);
      if (!Number.isInteger(day) || day < 1 || day > 7) return null;
      const periods = parsePeriods(item.periods);
      if (periods.length === 0) return null;
      return { day: day as CourseTimeSlot['day'], periods };
    })
    .filter((s): s is CourseTimeSlot => s !== null)
    .sort((a, b) => a.day - b.day || (a.periods[0] ?? 0) - (b.periods[0] ?? 0));

  const prereqRows = Array.isArray(row.course_prerequisites)
    ? row.course_prerequisites
    : [];
  const prerequisites: PrerequisiteRef[] = prereqRows
    .map((item): PrerequisiteRef | null => {
      if (!isRecord(item)) return null;
      const prereqCode = toStringValue(item.prereq_code).trim();
      const prereqName = toStringValue(item.prereq_name).trim();
      if (!prereqCode) return null;
      return { code: prereqCode, name: prereqName };
    })
    .filter((p): p is PrerequisiteRef => p !== null);

  const gradingRows = Array.isArray(row.course_gradings)
    ? row.course_gradings
    : [];
  const grading: GradingItem[] = gradingRows
    .map((item): GradingItem | null => {
      if (!isRecord(item)) return null;
      const label = toStringValue(item.label).trim();
      const weight = toFiniteNumber(item.weight, NaN);
      if (!label || !Number.isFinite(weight)) return null;
      return { label, weight };
    })
    .filter((g): g is GradingItem => g !== null);

  const outlineRows = Array.isArray(row.course_weekly_outlines)
    ? row.course_weekly_outlines
    : [];
  const weeklyOutline: SyllabusWeek[] = outlineRows
    .map((item): SyllabusWeek | null => {
      if (!isRecord(item)) return null;
      const week = toStringValue(item.week).trim();
      const topic = toStringValue(item.topic).trim();
      if (!week && !topic) return null;
      return { week, topic };
    })
    .filter((w): w is SyllabusWeek => w !== null);

  return {
    id,
    code,
    name,
    credits: toFiniteNumber(row.credits, 0),
    division,
    programType,
    grade,
    department: toStringValue(row.department),
    category,
    courseType,
    instructor: toStringValue(row.instructor),
    instructorCode: toStringValue(row.instructor_code),
    className: toStringValue(row.class_name),
    classCode: toStringValue(row.class_code),
    schedule,
    room: toStringValue(row.room),
    capacity: toFiniteNumber(row.capacity, 0),
    enrolled: toFiniteNumber(row.enrolled, 0),
    waitlistCount: toFiniteNumber(row.waitlist_count, 0),
    specialFlags: parseSpecialFlags(row.special_flags),
    prerequisites,
    syllabus: {
      objectives: toStringValue(row.syllabus_objectives),
      textbook: toStringValue(row.syllabus_textbook),
      evaluationNote: toStringValue(row.syllabus_evaluation_note),
      grading,
      weeklyOutline,
    },
  };
}

function mapCourseToDbRow(course: Course) {
  return {
    id: course.id,
    code: course.code,
    name: course.name,
    credits: course.credits,
    division: course.division,
    program_type: course.programType,
    grade: course.grade,
    department: course.department,
    category: course.category,
    course_type: course.courseType,
    instructor: course.instructor,
    instructor_code: course.instructorCode,
    class_name: course.className,
    class_code: course.classCode,
    room: course.room,
    capacity: course.capacity,
    enrolled: course.enrolled,
    waitlist_count: course.waitlistCount,
    special_flags: course.specialFlags,
    syllabus_objectives: course.syllabus.objectives,
    syllabus_textbook: course.syllabus.textbook,
    syllabus_evaluation_note: course.syllabus.evaluationNote,
  };
}

let inflightLoadPromise: Promise<LoadCoursePlanResult> | null = null;

const DELAYED_RETRY_MS = 1200;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

async function runSingleLoadAttempt(
  client: SupabaseClient
): Promise<LoadCoursePlanResult> {
  try {
    const { data, error } = await client
      .from(COURSES_TABLE)
      .select(COURSES_RELATIONAL_SELECT)
      .order('code', { ascending: true });

    if (error) {
      return {
        status: 'error',
        message: `讀取 Supabase 課程資料失敗：${error.message}`,
        isTransient: isTransientNetworkError(error),
      };
    }

    if (!Array.isArray(data) || data.length === 0) {
      return { status: 'empty' };
    }

    const courses = data
      .map(mapDbRowToCourse)
      .filter((c): c is Course => c !== null);

    if (courses.length === 0) {
      return {
        status: 'error',
        message:
          'Supabase courses 資料表回傳資料，但欄位格式無法轉回前端課程結構，已暫時保留目前畫面資料。',
        isTransient: false,
      };
    }

    return {
      status: 'ok',
      courses,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知網路錯誤';
    return {
      status: 'error',
      message: `連線 Supabase 發生異常：${message}`,
      isTransient: isTransientNetworkError(err),
    };
  }
}

async function executeLoadCoursePlan(): Promise<LoadCoursePlanResult> {
  if (envConfigError) {
    return {
      status: 'error',
      message: envConfigError,
      isTransient: false,
    };
  }

  const client = supabase;
  if (!client) {
    return {
      status: 'unconfigured',
      message:
        '尚未設定 Supabase 環境變數（VITE_SUPABASE_URL 與 VITE_SUPABASE_PUBLISHABLE_KEY），目前以預設模擬資料離線運作。',
    };
  }

  const firstAttempt = await runSingleLoadAttempt(client);
  if (
    firstAttempt.status === 'error' &&
    firstAttempt.isTransient &&
    !isBrowserOffline()
  ) {
    // 避開首秒（0–1000ms）連發，僅延遲重試一次以吸收冷啟動 DNS 抖動
    await sleep(DELAYED_RETRY_MS);
    return runSingleLoadAttempt(client);
  }

  return firstAttempt;
}

export async function loadCoursePlan(): Promise<LoadCoursePlanResult> {
  if (inflightLoadPromise) {
    return inflightLoadPromise;
  }

  inflightLoadPromise = executeLoadCoursePlan().finally(() => {
    inflightLoadPromise = null;
  });

  return inflightLoadPromise;
}

export async function upsertCoursesToSupabase(
  courses: Course[]
): Promise<SaveCoursesResult> {
  if (envConfigError) {
    return {
      ok: false,
      isTransient: false,
      message: envConfigError,
    };
  }

  const client = supabase;
  if (!client) {
    return {
      ok: false,
      unconfigured: true,
      isTransient: false,
      message:
        '尚未設定 Supabase 環境變數，變更僅暫存於目前瀏覽器快取，未寫入雲端資料庫。',
    };
  }

  if (courses.length === 0) {
    return { ok: true, count: 0, updatedAt: new Date().toISOString() };
  }

  try {
    const courseIds = courses.map((c) => c.id);

    const { error: coursesError } = await client
      .from(COURSES_TABLE)
      .upsert(courses.map(mapCourseToDbRow), { onConflict: 'id' });

    if (coursesError) {
      return {
        ok: false,
        isTransient: isTransientNetworkError(coursesError),
        message: `寫入 courses 主表失敗：${coursesError.message}`,
      };
    }

    // 先清除這批課程舊的子表列，避免編輯或重新寫入時產生重複資料
    const childTables = [
      COURSE_SCHEDULES_TABLE,
      COURSE_PREREQUISITES_TABLE,
      COURSE_GRADINGS_TABLE,
      COURSE_WEEKLY_OUTLINES_TABLE,
    ] as const;

    for (const table of childTables) {
      const { error: delError } = await client
        .from(table)
        .delete()
        .in('course_id', courseIds);
      if (delError) {
        return {
          ok: false,
          isTransient: isTransientNetworkError(delError),
          message: `更新子表 ${table}（清除舊列）失敗：${delError.message}`,
        };
      }
    }

    const scheduleRows = courses.flatMap((course) =>
      course.schedule.map((slot) => ({
        course_id: course.id,
        day: slot.day,
        periods: slot.periods,
      }))
    );

    const prerequisiteRows = courses.flatMap((course) =>
      course.prerequisites.map((prereq) => ({
        course_id: course.id,
        prereq_code: prereq.code,
        prereq_name: prereq.name,
      }))
    );

    const gradingRows = courses.flatMap((course) =>
      course.syllabus.grading.map((item) => ({
        course_id: course.id,
        label: item.label,
        weight: item.weight,
      }))
    );

    const outlineRows = courses.flatMap((course) =>
      course.syllabus.weeklyOutline.map((wk) => ({
        course_id: course.id,
        week: wk.week,
        topic: wk.topic,
      }))
    );

    const inserts: { table: string; rows: Record<string, unknown>[] }[] = [
      { table: COURSE_SCHEDULES_TABLE, rows: scheduleRows },
      { table: COURSE_PREREQUISITES_TABLE, rows: prerequisiteRows },
      { table: COURSE_GRADINGS_TABLE, rows: gradingRows },
      { table: COURSE_WEEKLY_OUTLINES_TABLE, rows: outlineRows },
    ];

    for (const entry of inserts) {
      if (entry.rows.length === 0) continue;
      const { error: insError } = await client
        .from(entry.table)
        .insert(entry.rows);
      if (insError) {
        return {
          ok: false,
          isTransient: isTransientNetworkError(insError),
          message: `寫入子表 ${entry.table} 失敗：${insError.message}`,
        };
      }
    }

    return {
      ok: true,
      count: courses.length,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知網路錯誤';
    return {
      ok: false,
      isTransient: isTransientNetworkError(err),
      message: `寫入 Supabase 發生異常：${message}`,
    };
  }
}

export async function deleteCourseFromSupabase(
  courseId: string
): Promise<SaveCoursesResult> {
  if (envConfigError) {
    return {
      ok: false,
      isTransient: false,
      message: envConfigError,
    };
  }

  const client = supabase;
  if (!client) {
    return {
      ok: false,
      unconfigured: true,
      isTransient: false,
      message:
        '尚未設定 Supabase 環境變數，刪除僅暫存於目前瀏覽器快取，未同步雲端資料庫。',
    };
  }

  try {
    const childTables = [
      COURSE_SCHEDULES_TABLE,
      COURSE_PREREQUISITES_TABLE,
      COURSE_GRADINGS_TABLE,
      COURSE_WEEKLY_OUTLINES_TABLE,
    ] as const;

    for (const table of childTables) {
      const { error: delChildError } = await client
        .from(table)
        .delete()
        .eq('course_id', courseId);
      if (delChildError) {
        return {
          ok: false,
          isTransient: isTransientNetworkError(delChildError),
          message: `刪除子表 ${table} 資料失敗：${delChildError.message}`,
        };
      }
    }

    const { error } = await client
      .from(COURSES_TABLE)
      .delete()
      .eq('id', courseId);

    if (error) {
      return {
        ok: false,
        isTransient: isTransientNetworkError(error),
        message: `刪除 courses 資料失敗：${error.message}`,
      };
    }

    return { ok: true, count: 1, updatedAt: new Date().toISOString() };
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知網路錯誤';
    return {
      ok: false,
      isTransient: isTransientNetworkError(err),
      message: `刪除 Supabase 課程資料發生異常：${message}`,
    };
  }
}

/**
 * 手動呼叫：將預設 mockData（INITIAL_COURSES）寫入 5 張正規化資料表
 */
export async function seedCoursesFromInitial(
  initialCourses: Course[] = INITIAL_COURSES
): Promise<SaveCoursesResult> {
  return upsertCoursesToSupabase(initialCourses);
}
