import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  type CoursePlanPayload,
  isTransientNetworkError,
  normalizeCoursePlanPayload,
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

export interface CoursePlanRecord {
  id: string;
  payload: CoursePlanPayload;
  updated_at: string;
}

export type LoadCoursePlanResult =
  | { status: 'ok'; payload: CoursePlanPayload; updatedAt: string | null }
  | { status: 'empty' }
  | { status: 'unconfigured'; message: string }
  | { status: 'error'; message: string; isTransient: boolean };

export type SaveCoursePlanResult =
  | { ok: true; updatedAt: string }
  | { ok: false; unconfigured?: boolean; isTransient?: boolean; message: string };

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
    const { data, error } = await client
      .from(COURSE_PLANS_TABLE)
      .select('id, payload, updated_at')
      .eq('id', COURSE_PLAN_ROW_ID)
      .maybeSingle();

    if (error) {
      return {
        status: 'error',
        message: `讀取 Supabase 課表資料失敗：${error.message}`,
        isTransient: isTransientNetworkError(error),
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
          'Supabase 內的 course_plans.payload 資料格式不正確，已暫時保留目前資料且未覆寫遠端內容。',
        isTransient: false,
      };
    }

    return {
      status: 'ok',
      payload,
      updatedAt: typeof data.updated_at === 'string' ? data.updated_at : null,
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
      isTransient: false,
      message:
        '尚未設定 Supabase 環境變數，變更僅暫存於目前瀏覽器畫面，未寫入雲端資料庫。',
    };
  }

  try {
    const updatedAt = new Date().toISOString();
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
        isTransient: isTransientNetworkError(error),
        message: `同步至 Supabase 失敗：${error.message}`,
      };
    }

    return { ok: true, updatedAt };
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知網路錯誤';
    return {
      ok: false,
      isTransient: isTransientNetworkError(err),
      message: `同步至 Supabase 發生異常：${message}`,
    };
  }
}
