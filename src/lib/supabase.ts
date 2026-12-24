import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Course, CourseTimeSlot } from '../types/course';
import {
  COURSE_TYPES,
  deriveCategoryFromCourseType,
  DIVISIONS,
  GRADES,
  PROGRAM_TYPES,
  SPECIAL_COURSE_FLAGS,
} from '../utils/sanitize';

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
const supabasePublishableKey =
  typeof rawSupabaseKey === 'string' ? rawSupabaseKey.trim() : '';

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

export const COURSE_PLANS_TABLE = 'course_plans';
export const COURSE_PLAN_ROW_ID = 'default';

export interface CoursePlanPayload {
  semester: string;
  courses: Course[];
  scheduledIds: string[];
  showWeekend?: boolean;
  showNightPeriods?: boolean;
}

export type LoadCoursePlanResult =
  | { status: 'ok'; payload: CoursePlanPayload; updatedAt: string | null }
  | { status: 'empty' }
  | { status: 'unconfigured'; message: string }
  | { status: 'error'; message: string };

export type SaveCoursePlanResult =
  | { ok: true; updatedAt: string }
  | { ok: false; unconfigured?: boolean; message: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function isTransientNetworkError(err: unknown): boolean {
  const parts: string[] = [];
  if (err instanceof Error) {
    parts.push(err.name, err.message);
  } else if (typeof err === 'string') {
    parts.push(err);
  } else if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.name === 'string') parts.push(rec.name);
    if (typeof rec.message === 'string') parts.push(rec.message);
    if (typeof rec.details === 'string') parts.push(rec.details);
  }
  const combined = parts.join(' ');
  return (
    err instanceof TypeError ||
    /failed to fetch|load failed|err_name_not_resolved|networkerror|fetch failed|timed out|abort/i.test(
      combined
    )
  );
}

async function runWithRetry<T>(
  operation: () => Promise<T>,
  shouldRetry: (value: T) => boolean,
  maxRetries = 2,
  baseDelayMs = 450
): Promise<T> {
  let lastResult!: T;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await operation();
      lastResult = result;
      if (!shouldRetry(result) || attempt === maxRetries) {
        return result;
      }
    } catch (err) {
      if (!isTransientNetworkError(err) || attempt === maxRetries) {
        throw err;
      }
    }
    await sleep(baseDelayMs * Math.pow(2, attempt));
  }

  return lastResult;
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

function normalizeCoursePlanPayload(raw: unknown): CoursePlanPayload | null {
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

  const validCourseIdSet = new Set(courses.map((c) => c.id));
  const scheduledIds = raw.scheduledIds.filter(
    (id): id is string => typeof id === 'string' && validCourseIdSet.has(id)
  );

  return {
    semester:
      typeof raw.semester === 'string' && raw.semester.trim()
        ? raw.semester
        : '115學年度 第1學期',
    courses,
    scheduledIds,
    showWeekend: typeof raw.showWeekend === 'boolean' ? raw.showWeekend : false,
    showNightPeriods:
      typeof raw.showNightPeriods === 'boolean' ? raw.showNightPeriods : false,
  };
}

let inflightLoadPromise: Promise<LoadCoursePlanResult> | null = null;

async function executeLoadCoursePlan(): Promise<LoadCoursePlanResult> {
  const client = supabase;
  if (!client) {
    return {
      status: 'unconfigured',
      message:
        '尚未設定 Supabase 環境變數（VITE_SUPABASE_URL 與 VITE_SUPABASE_PUBLISHABLE_KEY），目前以預設模擬資料離線運作。',
    };
  }

  try {
    const result = await runWithRetry<LoadCoursePlanResult>(
      async () => {
        const { data, error } = await client
          .from(COURSE_PLANS_TABLE)
          .select('id, payload, updated_at')
          .eq('id', COURSE_PLAN_ROW_ID)
          .maybeSingle();

        if (error) {
          return {
            status: 'error',
            message: `讀取 Supabase 課表資料失敗：${error.message}`,
          };
        }

        if (!data || data.payload === null || data.payload === undefined) {
          return { status: 'empty' };
        }

        const payload = normalizeCoursePlanPayload(data.payload);
        if (!payload) {
          return {
            status: 'error',
            message:
              'Supabase 內的 course_plans.payload 資料格式不正確，已暫時使用預設資料且未覆寫遠端內容。',
          };
        }

        return {
          status: 'ok',
          payload,
          updatedAt: typeof data.updated_at === 'string' ? data.updated_at : null,
        };
      },
      (res) =>
        res.status === 'error' && isTransientNetworkError(res.message)
    );

    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知網路錯誤';
    return {
      status: 'error',
      message: `連線 Supabase 發生異常：${message}`,
    };
  }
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

export async function saveCoursePlan(
  payload: CoursePlanPayload
): Promise<SaveCoursePlanResult> {
  const client = supabase;
  if (!client) {
    return {
      ok: false,
      unconfigured: true,
      message:
        '尚未設定 Supabase 環境變數，變更僅暫存於目前瀏覽器畫面，未寫入雲端資料庫。',
    };
  }

  try {
    const updatedAt = new Date().toISOString();
    const result = await runWithRetry<SaveCoursePlanResult>(
      async () => {
        const { error } = await client.from(COURSE_PLANS_TABLE).upsert(
          {
            id: COURSE_PLAN_ROW_ID,
            payload,
            updated_at: updatedAt,
          },
          { onConflict: 'id' }
        );

        if (error) {
          return {
            ok: false,
            message: `同步至 Supabase 失敗：${error.message}`,
          };
        }

        return { ok: true, updatedAt };
      },
      (res) => !res.ok && isTransientNetworkError(res.message)
    );

    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知網路錯誤';
    return {
      ok: false,
      message: `同步至 Supabase 發生異常：${message}`,
    };
  }
}
