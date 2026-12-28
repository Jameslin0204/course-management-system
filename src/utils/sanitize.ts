import {
  Course,
  CourseCategory,
  CourseEligibility,
  CourseTimeSlot,
  CourseType,
  CsvImportReport,
  CsvRowError,
  DivisionType,
  FilterState,
  ProgramType,
  ScheduleConflict,
  SpecialCourseFlag,
} from '../types/course';

export const DEFAULT_SEMESTER = '1151';

export const SEMESTER_OPTIONS = [
  { value: '1151', label: '115學年度 第1學期' },
  { value: '1142', label: '114學年度 第2學期（歷史參考）' },
  { value: 'demo', label: '示範' },
] as const;

const LEGACY_SEMESTER_MAP: Record<string, string> = {
  '115學年度 第1學期': '1151',
  '114學年度 第2學期（歷史參考）': '1142',
  示範: 'demo',
};

export function normalizeSemesterCode(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_SEMESTER;
  const trimmed = raw.trim();
  if (!trimmed) return DEFAULT_SEMESTER;
  const mapped = LEGACY_SEMESTER_MAP[trimmed] ?? trimmed;
  return /^[a-zA-Z0-9_-]{1,20}$/.test(mapped) ? mapped : DEFAULT_SEMESTER;
}

export function getSemesterLabel(semester: string): string {
  const code = normalizeSemesterCode(semester);
  const found = SEMESTER_OPTIONS.find((opt) => opt.value === code);
  return found ? found.label : code;
}

export const DIVISIONS: DivisionType[] = [
  '日間部',
  '進修部日間班',
  '進修部夜間班',
  '專班',
  '國際生',
];

export const PROGRAM_TYPES: ProgramType[] = [
  '二專',
  '二技',
  '二技(三年)',
  '四技',
  '學士後多元專長',
  '碩士班',
  '博士班',
  '學士後學位學程',
  '學士後系',
];

export const GRADES: (1 | 2 | 3 | 4 | 5 | 6 | 7)[] = [1, 2, 3, 4, 5, 6, 7];

export const COURSE_TYPES: CourseType[] = [
  '通識必修(通識)',
  '專業必修(系所)',
  '通識選修(通識)',
  '專業選修(系所)',
];

export const SPECIAL_COURSE_FLAGS: SpecialCourseFlag[] = [
  '跨校',
  '跨域課程',
  '全英語授課',
  'EMI全英語授課',
  '同步遠距教學',
  '非同步遠距教學',
  '混合式遠距教學',
  '遠距教學課程',
  '遠距輔助課程',
];

export const DAY_LABELS: Record<number, string> = {
  1: '週一',
  2: '週二',
  3: '週三',
  4: '週四',
  5: '週五',
  6: '週六',
  7: '週日',
};

export const PERIOD_TIMES: Record<number, string> = {
  1: '08:10~09:00',
  2: '09:10~10:00',
  3: '10:10~11:00',
  4: '11:10~12:00',
  5: '12:40~13:30',
  6: '13:40~14:30',
  7: '14:40~15:30',
  8: '15:40~16:30',
  9: '16:40~17:30',
  10: '17:40~18:30',
  11: '18:35~19:25',
  12: '19:30~20:20',
  13: '20:25~21:15',
  14: '21:20~22:10',
};

export const ALL_PERIODS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export function formatPeriodLabel(period: number): string {
  const padded = String(period).padStart(2, '0');
  const time = PERIOD_TIMES[period];
  return time ? `節${padded}(${time})` : `節${padded}`;
}

export function deriveCategoryFromCourseType(courseType: CourseType): CourseCategory {
  if (courseType.startsWith('通識')) return '通識';
  if (courseType === '專業必修(系所)') return '必修';
  return '選修';
}

export function deriveCourseTypeFromCategory(category: CourseCategory): CourseType {
  if (category === '通識') return '通識選修(通識)';
  if (category === '必修') return '專業必修(系所)';
  return '專業選修(系所)';
}

/**
 * 淨化使用者輸入或匯入文字，移除潛在 HTML 標籤與危險字元，防範 XSS
 */
export function sanitizeText(input: string): string {
  if (!input) return '';

  let sanitized = input
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '');

  let previous: string;
  do {
    previous = sanitized;
    sanitized = sanitized
      .replace(/(?:javascript|data|vbscript):/gi, '')
      .replace(/on\w+\s*=/gi, '');
  } while (sanitized !== previous);

  return sanitized.trim();
}

export function formatPeriodRange(periods: number[]): string {
  if (periods.length === 0) return '';
  const sorted = [...new Set(periods)].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
  return `第${ranges.join(',')}節`;
}

export function formatScheduleText(schedule: CourseTimeSlot[]): string {
  if (!schedule || schedule.length === 0) return '未排定時間';
  return schedule
    .map((slot) => `${DAY_LABELS[slot.day] ?? `週${slot.day}`} ${formatPeriodRange(slot.periods)}`)
    .join('、');
}

export function formatConflictOverlaps(overlaps: { day: number; period: number }[]): string {
  const byDay = new Map<number, number[]>();
  overlaps.forEach(({ day, period }) => {
    const arr = byDay.get(day) ?? [];
    arr.push(period);
    byDay.set(day, arr);
  });
  return Array.from(byDay.entries())
    .map(([day, periods]) => `${DAY_LABELS[day]} ${formatPeriodRange(periods)}`)
    .join('、');
}

export function findScheduleConflicts(
  candidate: Course,
  scheduledCourses: Course[]
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];

  for (const existing of scheduledCourses) {
    if (existing.id === candidate.id) continue;
    const overlaps: { day: number; period: number }[] = [];

    for (const candSlot of candidate.schedule) {
      for (const existSlot of existing.schedule) {
        if (candSlot.day === existSlot.day) {
          for (const p of candSlot.periods) {
            if (existSlot.periods.includes(p)) {
              overlaps.push({ day: candSlot.day, period: p });
            }
          }
        }
      }
    }

    if (overlaps.length > 0) {
      conflicts.push({ existingCourse: existing, overlaps });
    }
  }

  return conflicts;
}

export function checkCourseEligibility(
  course: Course,
  completedCodes: string[]
): CourseEligibility {
  const completedSet = new Set(completedCodes.map((c) => c.toUpperCase()));
  const missingPrereqs = course.prerequisites.filter(
    (req) => !completedSet.has(req.code.toUpperCase())
  );

  const hasCapacity =
    typeof course.capacity === 'number' &&
    Number.isFinite(course.capacity) &&
    course.capacity > 0;

  let remainingSeats: number | null = null;
  let quotaStatus: CourseEligibility['quotaStatus'] = 'unknown';

  if (hasCapacity) {
    const enrolled =
      typeof course.enrolled === 'number' && Number.isFinite(course.enrolled)
        ? Math.max(0, course.enrolled)
        : 0;
    remainingSeats = Math.max(0, course.capacity - enrolled);
    if (remainingSeats === 0) {
      quotaStatus = 'full';
    } else if (remainingSeats <= 5) {
      quotaStatus = 'low';
    } else {
      quotaStatus = 'available';
    }
  }

  return {
    isEligible: missingPrereqs.length === 0,
    missingPrereqs,
    remainingSeats,
    quotaStatus,
  };
}

export function matchesSearchAndFilters(
  course: Course,
  filters: FilterState,
  scheduledCourses: Course[],
  studentDepartment: string
): boolean {
  // 1. 部別
  if (filters.division && course.division !== filters.division) {
    return false;
  }

  // 2. 學制
  if (filters.programType && course.programType !== filters.programType) {
    return false;
  }

  // 3. 年級
  if (filters.grade !== '' && course.grade !== filters.grade) {
    return false;
  }

  // 4. 系所
  if (filters.department && course.department !== filters.department) {
    return false;
  }

  // 5. 課別
  if (filters.courseType && course.courseType !== filters.courseType) {
    return false;
  }

  // 6 & 7. 星期與節次
  if (filters.day !== '' && filters.period !== '') {
    const matchedSlot = course.schedule.some(
      (slot) => slot.day === filters.day && slot.periods.includes(filters.period as number)
    );
    if (!matchedSlot) return false;
  } else if (filters.day !== '') {
    const matchedDay = course.schedule.some((slot) => slot.day === filters.day);
    if (!matchedDay) return false;
  } else if (filters.period !== '') {
    const matchedPeriod = course.schedule.some((slot) =>
      slot.periods.includes(filters.period as number)
    );
    if (!matchedPeriod) return false;
  }

  // 8. 特殊屬性（多選 AND）
  if (filters.specialFlags.length > 0) {
    const hasAllFlags = filters.specialFlags.every((flag) =>
      course.specialFlags.includes(flag)
    );
    if (!hasAllFlags) return false;
  }

  // 快速篩選按鈕
  if (filters.generalOnly && course.category !== '通識') {
    return false;
  }

  if (filters.noMorning8) {
    const hasPeriod1 = course.schedule.some((slot) => slot.periods.includes(1));
    if (hasPeriod1) return false;
  }

  if (filters.crossDeptOnly) {
    const isCrossDept =
      course.department !== studentDepartment && course.category !== '通識';
    if (!isCrossDept) return false;
  }

  if (filters.freeSlotsOnly) {
    const isAlreadyScheduled = scheduledCourses.some((s) => s.id === course.id);
    if (!isAlreadyScheduled) {
      const conflicts = findScheduleConflicts(course, scheduledCourses);
      if (conflicts.length > 0) return false;
    }
  }

  // 9. 直接關鍵字搜尋：教師姓名、教師代碼、課程名稱、課程代碼、班級名稱、班級代碼、教室（支援「、」複合比對）
  const sanitizedKeyword = sanitizeText(filters.keyword);
  if (!sanitizedKeyword) return true;

  const tokens = sanitizedKeyword
    .split(/[、]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  if (tokens.length === 0) return true;

  const searchableCorpus = [
    course.code,
    course.name,
    course.instructor,
    course.instructorCode,
    course.className,
    course.classCode,
    course.room,
    course.department,
    course.division,
    course.programType,
    course.courseType,
    course.specialFlags.join(' '),
    formatScheduleText(course.schedule),
  ]
    .join(' ')
    .toLowerCase();

  return tokens.every((token) => searchableCorpus.includes(token));
}

const DAY_CHAR_TO_NUM: Record<string, 1 | 2 | 3 | 4 | 5 | 6 | 7> = {
  '一': 1,
  '1': 1,
  '二': 2,
  '2': 2,
  '三': 3,
  '3': 3,
  '四': 4,
  '4': 4,
  '五': 5,
  '5': 5,
  '六': 6,
  '6': 6,
  '日': 7,
  '7': 7,
};

/**
 * 解析如「週三 第3-4節」或「3:3-4;5:11-12」的時間字串（支援週一~週日與第1~14節）
 */
export function parseScheduleString(raw: string): CourseTimeSlot[] | null {
  const cleaned = sanitizeText(raw);
  if (!cleaned) return null;

  const segments = cleaned.split(/[;；/]+/).map((s) => s.trim()).filter(Boolean);
  if (segments.length === 0) return null;

  const slots: CourseTimeSlot[] = [];

  for (const seg of segments) {
    const match = seg.match(/^(?:週|星期)?([一二三四五六日1-7])\s*[:：]?\s*第?([\d,\-]+)節?$/);
    if (!match) return null;

    const dayNum = DAY_CHAR_TO_NUM[match[1]];
    if (!dayNum) return null;

    const periodTokens = match[2].split(',');
    const periods: number[] = [];

    for (const pt of periodTokens) {
      if (pt.includes('-')) {
        const [startStr, endStr] = pt.split('-');
        const start = Number(startStr);
        const end = Number(endStr);
        if (
          !Number.isInteger(start) ||
          !Number.isInteger(end) ||
          start < 1 ||
          end > 14 ||
          start > end
        ) {
          return null;
        }
        for (let p = start; p <= end; p++) {
          periods.push(p);
        }
      } else {
        const p = Number(pt);
        if (!Number.isInteger(p) || p < 1 || p > 14) return null;
        periods.push(p);
      }
    }

    if (periods.length === 0) return null;
    slots.push({ day: dayNum, periods: [...new Set(periods)].sort((a, b) => a - b) });
  }

  return slots;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(sanitizeText(current));
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(sanitizeText(current));
  return result;
}

export function parseAndValidateCsv(
  rawText: string,
  fileName: string,
  existingCourses: Course[]
): CsvImportReport {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      fileName: sanitizeText(fileName) || '未命名檔案',
      totalRows: 0,
      successCount: 0,
      errorCount: 1,
      importedCourses: [],
      errors: [{ row: 1, message: '檔案內容為空，請確認包含表頭與至少一筆課程資料。' }],
    };
  }

  const headerCols = splitCsvLine(lines[0]);
  const expectedMinCols = 8;
  if (headerCols.length < expectedMinCols) {
    return {
      fileName: sanitizeText(fileName) || '未命名檔案',
      totalRows: Math.max(0, lines.length - 1),
      successCount: 0,
      errorCount: 1,
      importedCourses: [],
      errors: [
        {
          row: 1,
          message:
            'CSV 欄位數不足，標準格式須包含：課號,課程名稱,學分,開課系所,修課屬性,授課教師,上課時間,教室,名額上限',
        },
      ],
    };
  }

  const existingCodeSet = new Set(existingCourses.map((c) => c.code.toUpperCase()));
  const batchCodeSet = new Set<string>();
  const importedCourses: Course[] = [];
  const errors: CsvRowError[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rowNumber = i + 1;
    const cols = splitCsvLine(lines[i]);
    const code = (cols[0] ?? '').toUpperCase();
    const name = cols[1] ?? '';
    const creditsRaw = cols[2] ?? '';
    const department = cols[3] ?? '';
    const categoryRaw = cols[4] ?? '';
    const instructor = cols[5] ?? '';
    const scheduleRaw = cols[6] ?? '';
    const room = cols[7] ?? '';
    const capacityRaw = cols[8] ?? '50';

    if (!code || !/^[A-Z0-9\-]{3,12}$/.test(code)) {
      errors.push({
        row: rowNumber,
        rawCode: code || '(空白)',
        message: '課號格式錯誤（須為 3–12 碼英數字，例如 NUR305）。',
      });
      continue;
    }

    if (existingCodeSet.has(code) || batchCodeSet.has(code)) {
      errors.push({
        row: rowNumber,
        rawCode: code,
        message: `課號「${code}」與現有課程庫或同批次資料重複。`,
      });
      continue;
    }

    if (!name || name.length < 2) {
      errors.push({
        row: rowNumber,
        rawCode: code,
        message: '課程名稱不可空白且至少須 2 個字元。',
      });
      continue;
    }

    const credits = Number(creditsRaw);
    if (!Number.isInteger(credits) || credits < 1 || credits > 6) {
      errors.push({
        row: rowNumber,
        rawCode: code,
        message: `學分數「${creditsRaw}」無效，須為 1–6 之整數。`,
      });
      continue;
    }

    if (!department) {
      errors.push({ row: rowNumber, rawCode: code, message: '開課系所不可空白。' });
      continue;
    }

    const validCategories: CourseCategory[] = ['必修', '選修', '通識'];
    if (!validCategories.includes(categoryRaw as CourseCategory)) {
      errors.push({
        row: rowNumber,
        rawCode: code,
        message: `修課屬性「${categoryRaw}」無效，僅允許：必修、選修、通識。`,
      });
      continue;
    }

    if (!instructor) {
      errors.push({ row: rowNumber, rawCode: code, message: '授課教師不可空白。' });
      continue;
    }

    const parsedSchedule = parseScheduleString(scheduleRaw);
    if (!parsedSchedule) {
      errors.push({
        row: rowNumber,
        rawCode: code,
        message: `上課時間「${scheduleRaw}」格式錯誤（範例：週三 第3-4節 或 週一 第1-2節;週四 第11-12節）。`,
      });
      continue;
    }

    if (!room) {
      errors.push({ row: rowNumber, rawCode: code, message: '上課教室不可空白。' });
      continue;
    }

    const capacity = Number(capacityRaw);
    if (!Number.isInteger(capacity) || capacity < 5 || capacity > 300) {
      errors.push({
        row: rowNumber,
        rawCode: code,
        message: `名額上限「${capacityRaw}」無效，須為 5–300 之整數。`,
      });
      continue;
    }

    const category = categoryRaw as CourseCategory;
    const hasNightSlot = parsedSchedule.some((s) => s.periods.some((p) => p >= 11));

    batchCodeSet.add(code);
    importedCourses.push({
      id: `imp-${Date.now()}-${i}`,
      code,
      name,
      credits,
      division: hasNightSlot ? '進修部夜間班' : '日間部',
      programType: '四技',
      grade: 3,
      department,
      category,
      courseType: deriveCourseTypeFromCategory(category),
      instructor,
      instructorCode: `T${2000 + i}`,
      className: `${department.slice(0, 2)}三甲`,
      classCode: `${code.slice(0, 3)}3A`,
      schedule: parsedSchedule,
      room,
      capacity,
      enrolled: 0,
      waitlistCount: 0,
      specialFlags: [],
      prerequisites: [],
      syllabus: {
        objectives: `透過批次匯入建立之「${name}」課程大綱，結合理論講授與實務操作，培養跨領域健康照護核心能力。`,
        textbook: '依開課教師於 iClass 數位學習平台公告之講義與指定教材為主。',
        evaluationNote: '出席與課堂參與、期中測驗及期末報告綜合評量。',
        grading: [
          { label: '課堂出席與平時作業', weight: 30 },
          { label: '期中評量', weight: 30 },
          { label: '期末報告／實作', weight: 40 },
        ],
        weeklyOutline: [
          { week: '第 1–4 週', topic: '課程導論、基礎概念與文獻架構建立' },
          { week: '第 5–9 週', topic: '核心議題探討與小組實務演練（含期中評量）' },
          { week: '第 10–14 週', topic: '臨床／產業案例整合與跨專業應用' },
          { week: '第 15–18 週', topic: '專題成果發表與總結回饋' },
        ],
      },
    });
  }

  return {
    fileName: sanitizeText(fileName) || '匯入資料',
    totalRows: Math.max(0, lines.length - 1),
    successCount: importedCourses.length,
    errorCount: errors.length,
    importedCourses,
    errors,
  };
}

export const SAMPLE_CSV_WITH_ERRORS = `課號,課程名稱,學分,開課系所,修課屬性,授課教師,上課時間,教室,名額上限
NUR322,安寧緩和護理專論,2,護理系,選修,陳思穎,週四 第7-8節,親仁樓 B312,45
GEN218,智慧醫療與倫理思辨,2,通識教育中心,通識,張文豪,週二 第5-6節,教學大樓 G204,60
NUR323,學分錯誤測試課程,9,護理系,選修,林佳蓉,週五 第3-4節,親仁樓 B205,40
BAD,名稱過短,2,護理系,選修,王大明,週九 第1-2節,親仁樓 B101,40
GEN219,健康政策與高齡福祉,2,通識教育中心,通識,黃怡君,週五 第11-12節,學思樓 F302,55`;
