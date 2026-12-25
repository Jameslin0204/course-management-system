/// <reference types="node" />
import { neon } from '@neondatabase/serverless';
import type {
  Course,
  CourseTimeSlot,
  GradingItem,
  PrerequisiteRef,
  SyllabusWeek,
} from '../src/types/course';
import {
  COURSE_TYPES,
  deriveCategoryFromCourseType,
  DIVISIONS,
  GRADES,
  PROGRAM_TYPES,
  SPECIAL_COURSE_FLAGS,
} from '../src/utils/sanitize.js';

interface ApiRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  url?: string;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  setHeader: (name: string, value: string | string[]) => void;
  json: (body: unknown) => void;
}

interface CourseRow {
  id: string;
  semester?: string | null;
  code: string;
  name: string;
  credits: number | string | null;
  division: string | null;
  program_type: string | null;
  grade: number | string | null;
  department: string | null;
  category: string | null;
  course_type: string | null;
  instructor: string | null;
  instructor_code: string | null;
  class_name: string | null;
  class_code: string | null;
  room: string | null;
  capacity: number | string | null;
  enrolled: number | string | null;
  waitlist_count: number | string | null;
  special_flags: unknown;
  syllabus_objectives: string | null;
  syllabus_textbook: string | null;
  syllabus_evaluation_note: string | null;
}

interface ScheduleRow {
  course_id: string;
  day: number | string;
  periods: unknown;
}

interface PrerequisiteRow {
  course_id: string;
  prereq_code: string;
  prereq_name: string | null;
}

interface GradingRow {
  course_id: string;
  label: string;
  weight: number | string;
}

interface WeeklyOutlineRow {
  course_id: string;
  week: string | null;
  topic: string | null;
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
  return candidate.filter(
    (flag): flag is Course['specialFlags'][number] =>
      typeof flag === 'string' &&
      SPECIAL_COURSE_FLAGS.includes(flag as Course['specialFlags'][number])
  );
}

function normalizeIncomingCourse(raw: unknown): Course | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const code = typeof raw.code === 'string' ? raw.code.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) return null;
  if (!code || code.length > 32) return null;
  if (!name || name.length > 200) return null;

  const credits = toFiniteNumber(raw.credits, -1);
  if (!Number.isFinite(credits) || credits < 0 || credits > 12) return null;

  const courseTypeRaw = typeof raw.courseType === 'string' ? raw.courseType : '';
  const courseType = COURSE_TYPES.includes(courseTypeRaw as Course['courseType'])
    ? (courseTypeRaw as Course['courseType'])
    : '專業選修(系所)';

  const category: Course['category'] =
    raw.category === '必修' || raw.category === '選修' || raw.category === '通識'
      ? raw.category
      : deriveCategoryFromCourseType(courseType);

  const division = DIVISIONS.includes(raw.division as Course['division'])
    ? (raw.division as Course['division'])
    : '日間部';

  const programType = PROGRAM_TYPES.includes(
    raw.programType as Course['programType']
  )
    ? (raw.programType as Course['programType'])
    : '四技';

  const gradeNum = toFiniteNumber(raw.grade, 3);
  const grade = GRADES.includes(gradeNum as Course['grade'])
    ? (gradeNum as Course['grade'])
    : 3;

  const schedule: CourseTimeSlot[] = Array.isArray(raw.schedule)
    ? raw.schedule
        .map((slot): CourseTimeSlot | null => {
          if (!isRecord(slot)) return null;
          const day = toFiniteNumber(slot.day, -1);
          if (!Number.isInteger(day) || day < 1 || day > 7) return null;
          const periods = parsePeriods(slot.periods);
          if (periods.length === 0) return null;
          return { day: day as CourseTimeSlot['day'], periods };
        })
        .filter((s): s is CourseTimeSlot => s !== null)
    : [];

  const prerequisites: PrerequisiteRef[] = Array.isArray(raw.prerequisites)
    ? raw.prerequisites
        .filter(
          (p): p is { code: string; name: string } =>
            isRecord(p) &&
            typeof p.code === 'string' &&
            p.code.trim().length > 0 &&
            typeof p.name === 'string'
        )
        .map((p) => ({ code: p.code.trim(), name: p.name.trim() }))
    : [];

  const rawSyllabus = isRecord(raw.syllabus) ? raw.syllabus : {};
  const grading: GradingItem[] = Array.isArray(rawSyllabus.grading)
    ? rawSyllabus.grading
        .filter(
          (g): g is { label: string; weight: number | string } =>
            isRecord(g) &&
            typeof g.label === 'string' &&
            g.label.trim().length > 0 &&
            Number.isFinite(toFiniteNumber(g.weight, NaN))
        )
        .map((g) => ({
          label: g.label.trim(),
          weight: toFiniteNumber(g.weight, 0),
        }))
    : [];

  const weeklyOutline: SyllabusWeek[] = Array.isArray(rawSyllabus.weeklyOutline)
    ? rawSyllabus.weeklyOutline
        .filter(
          (w): w is { week: string; topic: string } =>
            isRecord(w) &&
            typeof w.week === 'string' &&
            typeof w.topic === 'string'
        )
        .map((w) => ({ week: w.week.trim(), topic: w.topic.trim() }))
    : [];

  return {
    id,
    code,
    name,
    credits,
    division,
    programType,
    grade,
    department: typeof raw.department === 'string' ? raw.department.trim() : '',
    category,
    courseType,
    instructor: typeof raw.instructor === 'string' ? raw.instructor.trim() : '',
    instructorCode:
      typeof raw.instructorCode === 'string' ? raw.instructorCode.trim() : '',
    className: typeof raw.className === 'string' ? raw.className.trim() : '',
    classCode: typeof raw.classCode === 'string' ? raw.classCode.trim() : '',
    schedule,
    room: typeof raw.room === 'string' ? raw.room.trim() : '',
    capacity: Math.max(0, Math.round(toFiniteNumber(raw.capacity, 0))),
    enrolled: Math.max(0, Math.round(toFiniteNumber(raw.enrolled, 0))),
    waitlistCount: Math.max(0, Math.round(toFiniteNumber(raw.waitlistCount, 0))),
    specialFlags: parseSpecialFlags(raw.specialFlags),
    prerequisites,
    syllabus: {
      objectives:
        typeof rawSyllabus.objectives === 'string'
          ? rawSyllabus.objectives.trim()
          : '',
      textbook:
        typeof rawSyllabus.textbook === 'string'
          ? rawSyllabus.textbook.trim()
          : '',
      evaluationNote:
        typeof rawSyllabus.evaluationNote === 'string'
          ? rawSyllabus.evaluationNote.trim()
          : '',
      grading,
      weeklyOutline,
    },
  };
}

function getQueryParam(req: ApiRequest, key: string): string {
  const fromQuery = req.query?.[key];
  if (typeof fromQuery === 'string') return fromQuery.trim();
  if (Array.isArray(fromQuery) && typeof fromQuery[0] === 'string') {
    return fromQuery[0].trim();
  }
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return (parsed.searchParams.get(key) ?? '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

function parseJsonBody(body: unknown): unknown {
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  }
  return body;
}

const DEFAULT_SEMESTER = '1151';
const VALID_SEMESTER_PATTERN = /^[a-zA-Z0-9_-]{1,20}$/;

function parseSemesterValue(raw: unknown): {
  valid: boolean;
  semester: string;
} {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: true, semester: DEFAULT_SEMESTER };
  }
  if (typeof raw !== 'string') {
    return { valid: false, semester: DEFAULT_SEMESTER };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, semester: DEFAULT_SEMESTER };
  }
  if (!VALID_SEMESTER_PATTERN.test(trimmed)) {
    return { valid: false, semester: DEFAULT_SEMESTER };
  }
  return { valid: true, semester: trimmed };
}

function isMissingSemesterColumnError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { code?: unknown; message?: unknown };
  if (rec.code === '42703') return true;
  return (
    typeof rec.message === 'string' &&
    /column\s+"?semester"?\s+does not exist/i.test(rec.message)
  );
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Cache-Control', 'no-store');

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    res.status(503).json({
      error: '尚未設定伺服器環境變數 DATABASE_URL，請於部署平台補齊 Neon 連線字串。',
    });
    return;
  }

  const sql = neon(databaseUrl);
  const method = (req.method ?? 'GET').toUpperCase();

  try {
    if (method === 'GET') {
      const parsedSemester = parseSemesterValue(getQueryParam(req, 'semester'));
      if (!parsedSemester.valid) {
        res.status(400).json({ error: '無效的 semester 參數格式。' });
        return;
      }
      const semester = parsedSemester.semester;

      let courseRows: CourseRow[] = [];
      let semesterColumnMissing = false;

      try {
        courseRows = (await sql`
          SELECT
            id,
            semester,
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
            syllabus_evaluation_note
          FROM courses
          WHERE semester = ${semester}
          ORDER BY code ASC
        `) as unknown as CourseRow[];
      } catch (err) {
        if (!isMissingSemesterColumnError(err)) {
          throw err;
        }
        // Fallback：尚未執行 sql/neon_add_semester_and_demo.sql 時，僅 1151 相容回傳既有資料，避免把 1151 混入 demo 或 1142
        semesterColumnMissing = true;
        if (semester !== DEFAULT_SEMESTER) {
          res.status(200).json({
            semester,
            courses: [],
            semesterColumnMissing: true,
            updatedAt: new Date().toISOString(),
          });
          return;
        }
        courseRows = (await sql`
          SELECT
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
            syllabus_evaluation_note
          FROM courses
          ORDER BY code ASC
        `) as unknown as CourseRow[];
      }

      if (courseRows.length === 0) {
        res.status(200).json({
          semester,
          courses: [],
          ...(semesterColumnMissing ? { semesterColumnMissing: true } : {}),
          updatedAt: new Date().toISOString(),
        });
        return;
      }

      const courseIds = courseRows.map((row) => row.id);

      const [scheduleRows, prereqRows, gradingRows, outlineRows] =
        await Promise.all([
          sql`
            SELECT course_id, day, periods
            FROM course_schedules
            WHERE course_id = ANY(${courseIds}::text[])
          ` as unknown as Promise<ScheduleRow[]>,
          sql`
            SELECT course_id, prereq_code, prereq_name
            FROM course_prerequisites
            WHERE course_id = ANY(${courseIds}::text[])
          ` as unknown as Promise<PrerequisiteRow[]>,
          sql`
            SELECT course_id, label, weight
            FROM course_gradings
            WHERE course_id = ANY(${courseIds}::text[])
          ` as unknown as Promise<GradingRow[]>,
          sql`
            SELECT course_id, week, topic
            FROM course_weekly_outlines
            WHERE course_id = ANY(${courseIds}::text[])
          ` as unknown as Promise<WeeklyOutlineRow[]>,
        ]);

      const schedulesByCourse = new Map<string, CourseTimeSlot[]>();
      for (const row of scheduleRows) {
        const day = toFiniteNumber(row.day, -1);
        const periods = parsePeriods(row.periods);
        if (!Number.isInteger(day) || day < 1 || day > 7 || periods.length === 0) {
          continue;
        }
        const list = schedulesByCourse.get(row.course_id) ?? [];
        list.push({ day: day as CourseTimeSlot['day'], periods });
        schedulesByCourse.set(row.course_id, list);
      }

      const prereqsByCourse = new Map<string, PrerequisiteRef[]>();
      for (const row of prereqRows) {
        const code = (row.prereq_code ?? '').trim();
        if (!code) continue;
        const list = prereqsByCourse.get(row.course_id) ?? [];
        list.push({ code, name: (row.prereq_name ?? '').trim() });
        prereqsByCourse.set(row.course_id, list);
      }

      const gradingsByCourse = new Map<string, GradingItem[]>();
      for (const row of gradingRows) {
        const label = (row.label ?? '').trim();
        const weight = toFiniteNumber(row.weight, NaN);
        if (!label || !Number.isFinite(weight)) continue;
        const list = gradingsByCourse.get(row.course_id) ?? [];
        list.push({ label, weight });
        gradingsByCourse.set(row.course_id, list);
      }

      const outlinesByCourse = new Map<string, SyllabusWeek[]>();
      for (const row of outlineRows) {
        const week = (row.week ?? '').trim();
        const topic = (row.topic ?? '').trim();
        if (!week && !topic) continue;
        const list = outlinesByCourse.get(row.course_id) ?? [];
        list.push({ week, topic });
        outlinesByCourse.set(row.course_id, list);
      }

      const courses: Course[] = courseRows.map((row) => {
        const courseTypeRaw = row.course_type ?? '';
        const courseType = COURSE_TYPES.includes(
          courseTypeRaw as Course['courseType']
        )
          ? (courseTypeRaw as Course['courseType'])
          : '專業選修(系所)';

        const categoryRaw = row.category ?? '';
        const category: Course['category'] =
          categoryRaw === '必修' ||
          categoryRaw === '選修' ||
          categoryRaw === '通識'
            ? categoryRaw
            : deriveCategoryFromCourseType(courseType);

        const divisionRaw = row.division ?? '';
        const division = DIVISIONS.includes(divisionRaw as Course['division'])
          ? (divisionRaw as Course['division'])
          : '日間部';

        const programTypeRaw = row.program_type ?? '';
        const programType = PROGRAM_TYPES.includes(
          programTypeRaw as Course['programType']
        )
          ? (programTypeRaw as Course['programType'])
          : '四技';

        const gradeNum = toFiniteNumber(row.grade, 3);
        const grade = GRADES.includes(gradeNum as Course['grade'])
          ? (gradeNum as Course['grade'])
          : 3;

        const schedule = (schedulesByCourse.get(row.id) ?? []).sort(
          (a, b) => a.day - b.day || (a.periods[0] ?? 0) - (b.periods[0] ?? 0)
        );

        return {
          id: row.id,
          semester:
            typeof row.semester === 'string' && row.semester.trim()
              ? row.semester.trim()
              : semester,
          code: row.code,
          name: row.name,
          credits: toFiniteNumber(row.credits, 0),
          division,
          programType,
          grade,
          department: row.department ?? '',
          category,
          courseType,
          instructor: row.instructor ?? '',
          instructorCode: row.instructor_code ?? '',
          className: row.class_name ?? '',
          classCode: row.class_code ?? '',
          schedule,
          room: row.room ?? '',
          capacity: toFiniteNumber(row.capacity, 0),
          enrolled: toFiniteNumber(row.enrolled, 0),
          waitlistCount: toFiniteNumber(row.waitlist_count, 0),
          specialFlags: parseSpecialFlags(row.special_flags),
          prerequisites: prereqsByCourse.get(row.id) ?? [],
          syllabus: {
            objectives: row.syllabus_objectives ?? '',
            textbook: row.syllabus_textbook ?? '',
            evaluationNote: row.syllabus_evaluation_note ?? '',
            grading: gradingsByCourse.get(row.id) ?? [],
            weeklyOutline: outlinesByCourse.get(row.id) ?? [],
          },
        };
      });

      res.status(200).json({
        semester,
        courses,
        ...(semesterColumnMissing ? { semesterColumnMissing: true } : {}),
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    if (method === 'POST') {
      const parsedBody = parseJsonBody(req.body);
      const bodySemesterRaw = isRecord(parsedBody) ? parsedBody.semester : undefined;
      const querySemesterRaw = getQueryParam(req, 'semester');
      const parsedSemester = parseSemesterValue(
        bodySemesterRaw !== undefined ? bodySemesterRaw : querySemesterRaw
      );
      if (!parsedSemester.valid) {
        res.status(400).json({ error: '無效的 semester 參數格式。' });
        return;
      }
      const semester = parsedSemester.semester;

      const rawList =
        isRecord(parsedBody) && Array.isArray(parsedBody.courses)
          ? parsedBody.courses
          : null;

      if (!rawList || rawList.length === 0 || rawList.length > 200) {
        res.status(400).json({
          error: '請求內容格式錯誤：請提供 1–200 筆有效課程資料（courses 陣列）。',
        });
        return;
      }

      const courses: Course[] = [];
      for (const item of rawList) {
        const normalized = normalizeIncomingCourse(item);
        if (!normalized) {
          res.status(400).json({
            error: '部分課程欄位格式無效（請確認 id、code、name、credits 與時間表）。',
          });
          return;
        }
        courses.push(normalized);
      }

      let useSemesterColumn = true;
      for (const course of courses) {
        if (useSemesterColumn) {
          try {
            await sql`
              INSERT INTO courses (
                id,
                semester,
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
                syllabus_evaluation_note
              )
              VALUES (
                ${course.id},
                ${semester},
                ${course.code},
                ${course.name},
                ${course.credits},
                ${course.division},
                ${course.programType},
                ${course.grade},
                ${course.department},
                ${course.category},
                ${course.courseType},
                ${course.instructor},
                ${course.instructorCode},
                ${course.className},
                ${course.classCode},
                ${course.room},
                ${course.capacity},
                ${course.enrolled},
                ${course.waitlistCount},
                ${course.specialFlags},
                ${course.syllabus.objectives},
                ${course.syllabus.textbook},
                ${course.syllabus.evaluationNote}
              )
              ON CONFLICT (id) DO UPDATE SET
                semester = EXCLUDED.semester,
                code = EXCLUDED.code,
                name = EXCLUDED.name,
                credits = EXCLUDED.credits,
                division = EXCLUDED.division,
                program_type = EXCLUDED.program_type,
                grade = EXCLUDED.grade,
                department = EXCLUDED.department,
                category = EXCLUDED.category,
                course_type = EXCLUDED.course_type,
                instructor = EXCLUDED.instructor,
                instructor_code = EXCLUDED.instructor_code,
                class_name = EXCLUDED.class_name,
                class_code = EXCLUDED.class_code,
                room = EXCLUDED.room,
                capacity = EXCLUDED.capacity,
                enrolled = EXCLUDED.enrolled,
                waitlist_count = EXCLUDED.waitlist_count,
                special_flags = EXCLUDED.special_flags,
                syllabus_objectives = EXCLUDED.syllabus_objectives,
                syllabus_textbook = EXCLUDED.syllabus_textbook,
                syllabus_evaluation_note = EXCLUDED.syllabus_evaluation_note
            `;
          } catch (err) {
            if (!isMissingSemesterColumnError(err)) {
              throw err;
            }
            if (semester !== DEFAULT_SEMESTER) {
              res.status(409).json({
                error:
                  '資料庫 courses 尚未新增 semester 欄位，為保護既有 1151 資料，請先執行 sql/neon_add_semester_and_demo.sql 再寫入其他學期。',
              });
              return;
            }
            useSemesterColumn = false;
          }
        }

        if (!useSemesterColumn) {
          await sql`
            INSERT INTO courses (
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
              syllabus_evaluation_note
            )
            VALUES (
              ${course.id},
              ${course.code},
              ${course.name},
              ${course.credits},
              ${course.division},
              ${course.programType},
              ${course.grade},
              ${course.department},
              ${course.category},
              ${course.courseType},
              ${course.instructor},
              ${course.instructorCode},
              ${course.className},
              ${course.classCode},
              ${course.room},
              ${course.capacity},
              ${course.enrolled},
              ${course.waitlistCount},
              ${course.specialFlags},
              ${course.syllabus.objectives},
              ${course.syllabus.textbook},
              ${course.syllabus.evaluationNote}
            )
            ON CONFLICT (id) DO UPDATE SET
              code = EXCLUDED.code,
              name = EXCLUDED.name,
              credits = EXCLUDED.credits,
              division = EXCLUDED.division,
              program_type = EXCLUDED.program_type,
              grade = EXCLUDED.grade,
              department = EXCLUDED.department,
              category = EXCLUDED.category,
              course_type = EXCLUDED.course_type,
              instructor = EXCLUDED.instructor,
              instructor_code = EXCLUDED.instructor_code,
              class_name = EXCLUDED.class_name,
              class_code = EXCLUDED.class_code,
              room = EXCLUDED.room,
              capacity = EXCLUDED.capacity,
              enrolled = EXCLUDED.enrolled,
              waitlist_count = EXCLUDED.waitlist_count,
              special_flags = EXCLUDED.special_flags,
              syllabus_objectives = EXCLUDED.syllabus_objectives,
              syllabus_textbook = EXCLUDED.syllabus_textbook,
              syllabus_evaluation_note = EXCLUDED.syllabus_evaluation_note
          `;
        }

        await Promise.all([
          sql`DELETE FROM course_schedules WHERE course_id = ${course.id}`,
          sql`DELETE FROM course_prerequisites WHERE course_id = ${course.id}`,
          sql`DELETE FROM course_gradings WHERE course_id = ${course.id}`,
          sql`DELETE FROM course_weekly_outlines WHERE course_id = ${course.id}`,
        ]);

        for (const slot of course.schedule) {
          await sql`
            INSERT INTO course_schedules (course_id, day, periods)
            VALUES (${course.id}, ${slot.day}, ${slot.periods})
          `;
        }

        for (const prereq of course.prerequisites) {
          await sql`
            INSERT INTO course_prerequisites (course_id, prereq_code, prereq_name)
            VALUES (${course.id}, ${prereq.code}, ${prereq.name})
          `;
        }

        for (const grading of course.syllabus.grading) {
          await sql`
            INSERT INTO course_gradings (course_id, label, weight)
            VALUES (${course.id}, ${grading.label}, ${grading.weight})
          `;
        }

        for (const wk of course.syllabus.weeklyOutline) {
          await sql`
            INSERT INTO course_weekly_outlines (course_id, week, topic)
            VALUES (${course.id}, ${wk.week}, ${wk.topic})
          `;
        }
      }

      res.status(200).json({
        ok: true,
        semester,
        count: courses.length,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    if (method === 'DELETE') {
      const courseId = getQueryParam(req, 'id');
      if (!courseId || !/^[a-zA-Z0-9_-]{1,64}$/.test(courseId)) {
        res.status(400).json({ error: '缺少或無效的課程 id 參數。' });
        return;
      }

      const parsedSemester = parseSemesterValue(getQueryParam(req, 'semester'));
      if (!parsedSemester.valid) {
        res.status(400).json({ error: '無效的 semester 參數格式。' });
        return;
      }
      const semester = parsedSemester.semester;

      let deletedRows: Array<{ id: string }> = [];
      try {
        deletedRows = (await sql`
          DELETE FROM courses
          WHERE id = ${courseId} AND semester = ${semester}
          RETURNING id
        `) as unknown as Array<{ id: string }>;
      } catch (err) {
        if (!isMissingSemesterColumnError(err)) {
          throw err;
        }
        if (semester !== DEFAULT_SEMESTER) {
          res.status(409).json({
            error:
              '資料庫 courses 尚未新增 semester 欄位，無法針對非 1151 學期執行刪除。',
          });
          return;
        }
        deletedRows = (await sql`
          DELETE FROM courses
          WHERE id = ${courseId}
          RETURNING id
        `) as unknown as Array<{ id: string }>;
      }

      if (deletedRows.length > 0) {
        await Promise.all([
          sql`DELETE FROM course_schedules WHERE course_id = ${courseId}`,
          sql`DELETE FROM course_prerequisites WHERE course_id = ${courseId}`,
          sql`DELETE FROM course_gradings WHERE course_id = ${courseId}`,
          sql`DELETE FROM course_weekly_outlines WHERE course_id = ${courseId}`,
        ]);
      }

      res.status(200).json({
        ok: true,
        semester,
        deletedId: courseId,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    res.status(405).json({ error: '不支援的 HTTP 方法。' });
  } catch (err) {
    console.error('[api/courses] database error:', err);
    res.status(500).json({
      error: '資料庫存取失敗，請檢查 Neon 連線與資料表結構。',
    });
  }
}
