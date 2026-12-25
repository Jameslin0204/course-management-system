import { INITIAL_COURSES } from '../data/mockData';
import type { Course } from '../types/course';
import { DEFAULT_SEMESTER, normalizeSemesterCode } from '../utils/sanitize';
import {
  type CoursePlanPayload,
  isTransientNetworkError,
  normalizeCoursePlanPayload,
} from './coursePlanCache';

export type { CoursePlanPayload };

export const COURSES_API_PATH = '/api/courses';

export type LoadCoursePlanResult =
  | {
      status: 'ok';
      semester: string;
      courses: Course[];
      updatedAt: string;
      semesterColumnMissing?: boolean;
    }
  | {
      status: 'empty';
      semester: string;
      semesterColumnMissing?: boolean;
    }
  | {
      status: 'error';
      semester: string;
      message: string;
      isTransient: boolean;
    };

export type SaveCoursesResult =
  | { ok: true; count: number; updatedAt: string }
  | { ok: false; isTransient?: boolean; message: string };

const DELAYED_RETRY_MS = 1200;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const inflightLoadPromises = new Map<string, Promise<LoadCoursePlanResult>>();

async function runSingleLoadAttempt(
  semester: string
): Promise<LoadCoursePlanResult> {
  const url = `${COURSES_API_PATH}?semester=${encodeURIComponent(semester)}`;
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');

    if (!isJson) {
      return {
        status: 'error',
        semester,
        message:
          response.status === 404
            ? '找不到 /api/courses 後端端點，暫以本機快取或預設資料顯示。'
            : '目前環境未回傳 JSON 格式的 /api/courses 資料，暫以本機快取或預設資料顯示。',
        isTransient: true,
      };
    }

    const body: unknown = await response.json();

    if (!response.ok) {
      const serverMsg =
        isRecord(body) && typeof body.error === 'string'
          ? body.error
          : `HTTP ${response.status}`;
      return {
        status: 'error',
        semester,
        message: `讀取課程 API 失敗：${serverMsg}`,
        isTransient: response.status >= 502 && response.status <= 504,
      };
    }

    if (!isRecord(body) || !Array.isArray(body.courses)) {
      return {
        status: 'error',
        semester,
        message: '課程 API 回傳格式不正確，已暫時保留目前畫面資料。',
        isTransient: false,
      };
    }

    const semesterColumnMissing = Boolean(body.semesterColumnMissing);

    if (body.courses.length === 0) {
      return {
        status: 'empty',
        semester,
        semesterColumnMissing,
      };
    }

    const normalized = normalizeCoursePlanPayload({
      semester,
      courses: body.courses,
      scheduledIds: [],
    });

    if (!normalized || normalized.courses.length === 0) {
      return {
        status: 'error',
        semester,
        message: '課程 API 回傳的課程欄位格式異常，已暫時保留目前畫面資料。',
        isTransient: false,
      };
    }

    return {
      status: 'ok',
      semester,
      courses: normalized.courses.map((c) => ({
        ...c,
        semester: c.semester ?? semester,
      })),
      updatedAt:
        typeof body.updatedAt === 'string'
          ? body.updatedAt
          : new Date().toISOString(),
      semesterColumnMissing,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知網路錯誤';
    return {
      status: 'error',
      semester,
      message: `無法連線至 /api/courses：${message}`,
      isTransient: isTransientNetworkError(err),
    };
  }
}

async function executeLoadCoursePlan(
  semester: string
): Promise<LoadCoursePlanResult> {
  const firstAttempt = await runSingleLoadAttempt(semester);
  if (
    firstAttempt.status === 'error' &&
    firstAttempt.isTransient &&
    !isBrowserOffline()
  ) {
    // 避開首秒連發，僅延遲重試一次
    await sleep(DELAYED_RETRY_MS);
    return runSingleLoadAttempt(semester);
  }
  return firstAttempt;
}

export async function loadCoursePlan(
  semester: string = DEFAULT_SEMESTER
): Promise<LoadCoursePlanResult> {
  const code = normalizeSemesterCode(semester);
  const existing = inflightLoadPromises.get(code);
  if (existing) {
    return existing;
  }

  const promise = executeLoadCoursePlan(code).finally(() => {
    inflightLoadPromises.delete(code);
  });
  inflightLoadPromises.set(code, promise);

  return promise;
}

export async function upsertCoursesToApi(
  courses: Course[],
  semester: string = DEFAULT_SEMESTER
): Promise<SaveCoursesResult> {
  const code = normalizeSemesterCode(semester);
  if (courses.length === 0) {
    return { ok: true, count: 0, updatedAt: new Date().toISOString() };
  }

  try {
    const response = await fetch(
      `${COURSES_API_PATH}?semester=${encodeURIComponent(code)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          semester: code,
          courses: courses.map((c) => ({ ...c, semester: code })),
        }),
      }
    );

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');
    const body: unknown = isJson ? await response.json() : null;

    if (!response.ok) {
      const serverMsg =
        isRecord(body) && typeof body.error === 'string'
          ? body.error
          : `HTTP ${response.status}`;
      return {
        ok: false,
        isTransient: response.status >= 502 && response.status <= 504,
        message: `同步寫入 /api/courses 失敗：${serverMsg}`,
      };
    }

    return {
      ok: true,
      count:
        isRecord(body) && typeof body.count === 'number'
          ? body.count
          : courses.length,
      updatedAt:
        isRecord(body) && typeof body.updatedAt === 'string'
          ? body.updatedAt
          : new Date().toISOString(),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知網路錯誤';
    return {
      ok: false,
      isTransient: isTransientNetworkError(err),
      message: `無法連線至 /api/courses：${message}`,
    };
  }
}

export async function deleteCourseFromApi(
  courseId: string,
  semester: string = DEFAULT_SEMESTER
): Promise<SaveCoursesResult> {
  const code = normalizeSemesterCode(semester);
  try {
    const response = await fetch(
      `${COURSES_API_PATH}?id=${encodeURIComponent(courseId)}&semester=${encodeURIComponent(code)}`,
      {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
      }
    );

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');
    const body: unknown = isJson ? await response.json() : null;

    if (!response.ok) {
      const serverMsg =
        isRecord(body) && typeof body.error === 'string'
          ? body.error
          : `HTTP ${response.status}`;
      return {
        ok: false,
        isTransient: response.status >= 502 && response.status <= 504,
        message: `刪除課程失敗：${serverMsg}`,
      };
    }

    return {
      ok: true,
      count: 1,
      updatedAt:
        isRecord(body) && typeof body.updatedAt === 'string'
          ? body.updatedAt
          : new Date().toISOString(),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知網路錯誤';
    return {
      ok: false,
      isTransient: isTransientNetworkError(err),
      message: `無法連線至 /api/courses：${message}`,
    };
  }
}

export async function seedCoursesFromInitial(
  initialCourses: Course[] = INITIAL_COURSES,
  semester: string = DEFAULT_SEMESTER
): Promise<SaveCoursesResult> {
  return upsertCoursesToApi(initialCourses, semester);
}
