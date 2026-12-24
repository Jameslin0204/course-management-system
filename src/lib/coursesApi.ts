import { INITIAL_COURSES } from '../data/mockData';
import type { Course } from '../types/course';
import {
  type CoursePlanPayload,
  isTransientNetworkError,
  normalizeCoursePlanPayload,
} from './coursePlanCache';

export type { CoursePlanPayload };

export const COURSES_API_PATH = '/api/courses';

export type LoadCoursePlanResult =
  | { status: 'ok'; courses: Course[]; updatedAt: string }
  | { status: 'empty' }
  | { status: 'error'; message: string; isTransient: boolean };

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

let inflightLoadPromise: Promise<LoadCoursePlanResult> | null = null;

async function runSingleLoadAttempt(): Promise<LoadCoursePlanResult> {
  try {
    const response = await fetch(COURSES_API_PATH, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');

    if (!isJson) {
      return {
        status: 'error',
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
        message: `讀取課程 API 失敗：${serverMsg}`,
        isTransient: response.status >= 502 && response.status <= 504,
      };
    }

    if (!isRecord(body) || !Array.isArray(body.courses)) {
      return {
        status: 'error',
        message: '課程 API 回傳格式不正確，已暫時保留目前畫面資料。',
        isTransient: false,
      };
    }

    if (body.courses.length === 0) {
      return { status: 'empty' };
    }

    const normalized = normalizeCoursePlanPayload({
      semester: '115學年度 第1學期',
      courses: body.courses,
      scheduledIds: [],
    });

    if (!normalized || normalized.courses.length === 0) {
      return {
        status: 'error',
        message: '課程 API 回傳的課程欄位格式異常，已暫時保留目前畫面資料。',
        isTransient: false,
      };
    }

    return {
      status: 'ok',
      courses: normalized.courses,
      updatedAt:
        typeof body.updatedAt === 'string'
          ? body.updatedAt
          : new Date().toISOString(),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知網路錯誤';
    return {
      status: 'error',
      message: `無法連線至 /api/courses：${message}`,
      isTransient: isTransientNetworkError(err),
    };
  }
}

async function executeLoadCoursePlan(): Promise<LoadCoursePlanResult> {
  const firstAttempt = await runSingleLoadAttempt();
  if (
    firstAttempt.status === 'error' &&
    firstAttempt.isTransient &&
    !isBrowserOffline()
  ) {
    // 避開首秒連發，僅延遲重試一次
    await sleep(DELAYED_RETRY_MS);
    return runSingleLoadAttempt();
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

export async function upsertCoursesToApi(
  courses: Course[]
): Promise<SaveCoursesResult> {
  if (courses.length === 0) {
    return { ok: true, count: 0, updatedAt: new Date().toISOString() };
  }

  try {
    const response = await fetch(COURSES_API_PATH, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ courses }),
    });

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
  courseId: string
): Promise<SaveCoursesResult> {
  try {
    const response = await fetch(
      `${COURSES_API_PATH}?id=${encodeURIComponent(courseId)}`,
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
  initialCourses: Course[] = INITIAL_COURSES
): Promise<SaveCoursesResult> {
  return upsertCoursesToApi(initialCourses);
}
