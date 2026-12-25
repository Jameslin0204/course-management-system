import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Plus,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  Course,
  CourseType,
  DivisionType,
  FilterState,
  ProgramType,
  SpecialCourseFlag,
  StudentProfile,
} from '../types/course';
import {
  ALL_PERIODS,
  checkCourseEligibility,
  COURSE_TYPES,
  DAY_LABELS,
  DIVISIONS,
  findScheduleConflicts,
  formatConflictOverlaps,
  formatPeriodLabel,
  formatScheduleText,
  GRADES,
  PROGRAM_TYPES,
  SPECIAL_COURSE_FLAGS,
} from '../utils/sanitize';

interface CourseSearchPanelProps {
  courses: Course[];
  filteredCourses: Course[];
  filters: FilterState;
  onFilterChange: (next: Partial<FilterState>) => void;
  onResetFilters: () => void;
  scheduledCourses: Course[];
  studentProfile: StudentProfile;
  onAddCourse: (course: Course) => void;
  onRemoveCourse: (courseId: string) => void;
  onOpenSyllabus: (course: Course) => void;
}

const CATEGORY_STYLE: Record<Course['category'], string> = {
  必修: 'bg-blue-50 text-blue-800 border-blue-200',
  選修: 'bg-teal-50 text-teal-800 border-teal-200',
  通識: 'bg-indigo-50 text-indigo-800 border-indigo-200',
};

export const CourseSearchPanel: React.FC<CourseSearchPanelProps> = ({
  courses,
  filteredCourses,
  filters,
  onFilterChange,
  onResetFilters,
  scheduledCourses,
  studentProfile,
  onAddCourse,
  onRemoveCourse,
  onOpenSyllabus,
}) => {
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(true);
  const completedCodes = studentProfile.completedCourses.map((c) => c.code);
  const scheduledIdSet = new Set(scheduledCourses.map((c) => c.id));

  const departments = useMemo(() => {
    const set = new Set(courses.map((c) => c.department));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  }, [courses]);

  const activeAdvancedCount =
    (filters.division ? 1 : 0) +
    (filters.programType ? 1 : 0) +
    (filters.grade !== '' ? 1 : 0) +
    (filters.department ? 1 : 0) +
    (filters.courseType ? 1 : 0) +
    (filters.day !== '' ? 1 : 0) +
    (filters.period !== '' ? 1 : 0) +
    filters.specialFlags.length;

  const hasActiveFilter =
    filters.keyword.trim() !== '' ||
    filters.generalOnly ||
    filters.noMorning8 ||
    filters.freeSlotsOnly ||
    filters.crossDeptOnly ||
    activeAdvancedCount > 0;

  const toggleSpecialFlag = (flag: SpecialCourseFlag) => {
    const exists = filters.specialFlags.includes(flag);
    const next = exists
      ? filters.specialFlags.filter((f) => f !== flag)
      : [...filters.specialFlags, flag];
    onFilterChange({ specialFlags: next });
  };

  return (
    <section
      aria-label="智慧搜尋與課程篩選"
      className="bg-white border border-slate-200 rounded-lg flex flex-col"
    >
      {/* 搜尋標題與輸入框 */}
      <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">課程搜尋與篩選</h2>
          <span className="text-xs text-slate-500 tabular-nums">
            顯示 {filteredCourses.length} / {courses.length} 門課程
          </span>
        </div>

        {/* 9. 直接搜尋：教師姓名/代碼、課程名稱/代碼、班級名稱/代碼、教室 */}
        <div className="space-y-1">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={filters.keyword}
              onChange={(e) => onFilterChange({ keyword: e.target.value })}
              placeholder="搜尋教師姓名/代碼、課名/課號、班級名稱/代碼或教室（支援「、」複合查詢）"
              aria-label="搜尋課程關鍵字"
              className="w-full pl-10 pr-9 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#0F294A] focus:ring-1 focus:ring-[#0F294A]"
            />
            {filters.keyword && (
              <button
                type="button"
                onClick={() => onFilterChange({ keyword: '' })}
                aria-label="清除搜尋關鍵字"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            支援：教師姓名/代碼（如 T1012）、課程名稱/代碼（如 NUR301）、班級名稱/代碼（如 四護三A、NUR3A）、教室（如 B301），可用「、」複合比對
          </p>
        </div>

        {/* 快速篩選與進階條件展開切換 */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onFilterChange({ generalOnly: !filters.generalOnly })}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                filters.generalOnly
                  ? 'bg-[#0F294A] text-white border-[#0F294A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              只看通識
            </button>

            <button
              type="button"
              onClick={() => onFilterChange({ noMorning8: !filters.noMorning8 })}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                filters.noMorning8
                  ? 'bg-[#0F294A] text-white border-[#0F294A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              不排早八
            </button>

            <button
              type="button"
              onClick={() => onFilterChange({ freeSlotsOnly: !filters.freeSlotsOnly })}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                filters.freeSlotsOnly
                  ? 'bg-[#0F294A] text-white border-[#0F294A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              空堂時段
            </button>

            <button
              type="button"
              onClick={() => onFilterChange({ crossDeptOnly: !filters.crossDeptOnly })}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                filters.crossDeptOnly
                  ? 'bg-[#0F294A] text-white border-[#0F294A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              跨系選修
            </button>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={onResetFilters}
                className="px-2 py-1.5 text-xs font-medium text-red-600 hover:text-red-700 underline underline-offset-4 whitespace-nowrap cursor-pointer"
              >
                清除全部
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsAdvancedOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#0F294A] bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 whitespace-nowrap cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              詳細篩選{activeAdvancedCount > 0 ? `（${activeAdvancedCount}）` : ''}
            </span>
            {isAdvancedOpen ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* 1~8 完整進階條件篩選面板 */}
        {isAdvancedOpen && (
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 text-xs">
              {/* 1. 部別 */}
              <div>
                <label
                  htmlFor="filter-division"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  部別
                </label>
                <select
                  id="filter-division"
                  value={filters.division}
                  onChange={(e) =>
                    onFilterChange({ division: e.target.value as DivisionType | '' })
                  }
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#0F294A]"
                >
                  <option value="">全部部別</option>
                  {DIVISIONS.map((div) => (
                    <option key={div} value={div}>
                      {div}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. 學制 */}
              <div>
                <label
                  htmlFor="filter-program"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  學制
                </label>
                <select
                  id="filter-program"
                  value={filters.programType}
                  onChange={(e) =>
                    onFilterChange({ programType: e.target.value as ProgramType | '' })
                  }
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#0F294A]"
                >
                  <option value="">全部學制</option>
                  {PROGRAM_TYPES.map((prog) => (
                    <option key={prog} value={prog}>
                      {prog}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. 年級 */}
              <div>
                <label
                  htmlFor="filter-grade"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  年級
                </label>
                <select
                  id="filter-grade"
                  value={filters.grade}
                  onChange={(e) =>
                    onFilterChange({
                      grade: e.target.value === '' ? '' : Number(e.target.value),
                    })
                  }
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#0F294A]"
                >
                  <option value="">全部年級</option>
                  {GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}年級
                    </option>
                  ))}
                </select>
              </div>

              {/* 4. 系所 */}
              <div>
                <label
                  htmlFor="filter-department"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  系所
                </label>
                <select
                  id="filter-department"
                  value={filters.department}
                  onChange={(e) => onFilterChange({ department: e.target.value })}
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#0F294A]"
                >
                  <option value="">全部系所</option>
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              {/* 5. 課別 */}
              <div>
                <label
                  htmlFor="filter-course-type"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  課別
                </label>
                <select
                  id="filter-course-type"
                  value={filters.courseType}
                  onChange={(e) =>
                    onFilterChange({ courseType: e.target.value as CourseType | '' })
                  }
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#0F294A]"
                >
                  <option value="">全部課別</option>
                  {COURSE_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </div>

              {/* 6. 星期 */}
              <div>
                <label
                  htmlFor="filter-day"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  星期
                </label>
                <select
                  id="filter-day"
                  value={filters.day}
                  onChange={(e) =>
                    onFilterChange({
                      day: e.target.value === '' ? '' : Number(e.target.value),
                    })
                  }
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#0F294A]"
                >
                  <option value="">全部星期</option>
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>
                      {DAY_LABELS[d]}
                    </option>
                  ))}
                </select>
              </div>

              {/* 7. 節次（佔滿跨欄讓完整時間清楚顯示） */}
              <div className="sm:col-span-2 xl:col-span-3">
                <label
                  htmlFor="filter-period"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  節次
                </label>
                <select
                  id="filter-period"
                  value={filters.period}
                  onChange={(e) =>
                    onFilterChange({
                      period: e.target.value === '' ? '' : Number(e.target.value),
                    })
                  }
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-md font-mono text-xs text-slate-800 focus:outline-none focus:border-[#0F294A]"
                >
                  <option value="">全部節次（節01 ~ 節14）</option>
                  {ALL_PERIODS.map((p) => (
                    <option key={p} value={p}>
                      {formatPeriodLabel(p)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 8. 授課型態與特殊課程屬性（可複選） */}
            <div>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                特殊課程與遠距 / 全英語屬性（可複選）
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SPECIAL_COURSE_FLAGS.map((flag) => {
                  const selected = filters.specialFlags.includes(flag);
                  return (
                    <button
                      key={flag}
                      type="button"
                      onClick={() => toggleSpecialFlag(flag)}
                      aria-pressed={selected}
                      className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                        selected
                          ? 'bg-[#0F294A] text-white border-[#0F294A]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {flag}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 單欄課程卡片列表 */}
      <div className="p-4 sm:p-5 space-y-3 lg:max-h-[820px] lg:overflow-y-auto bg-slate-50/50">
        {filteredCourses.length === 0 ? (
          <div className="py-12 px-4 text-center bg-white border border-slate-200 rounded-lg">
            <p className="text-sm font-medium text-slate-700">找不到符合條件的課程</p>
            <p className="text-xs text-slate-500 mt-1">
              請調整搜尋關鍵字或篩選條件後再試。
            </p>
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-4 px-4 py-2 text-xs font-medium bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] transition-colors cursor-pointer"
            >
              清除全部篩選
            </button>
          </div>
        ) : (
          filteredCourses.map((course) => {
            const isScheduled = scheduledIdSet.has(course.id);
            const eligibility = checkCourseEligibility(course, completedCodes);
            const conflicts = isScheduled
              ? []
              : findScheduleConflicts(course, scheduledCourses);
            const hasConflict = conflicts.length > 0;
            const scheduleText = formatScheduleText(course.schedule);

            return (
              <article
                key={course.id}
                className={`bg-white border rounded-lg p-4 transition-colors ${
                  isScheduled
                    ? 'border-[#0F294A]/40 bg-slate-50/40'
                    : hasConflict
                    ? 'border-red-200'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                {/* 第一行：課號 + 課別標籤 + 部別/學制/年級 */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#0F294A]">
                        {course.code}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 text-[11px] font-semibold border rounded ${CATEGORY_STYLE[course.category]}`}
                      >
                        {course.courseType}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {course.division} · {course.programType} · {course.grade}年級
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1 leading-snug">
                      {course.name}
                    </h3>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                      {course.credits}
                    </span>
                    <span className="text-xs text-slate-500 ml-0.5">學分</span>
                  </div>
                </div>

                {/* 第二行：純文字分隔 Metadata（系所、班級/代碼、教師/代碼、時間、教室） */}
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  <span>{course.department}</span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    班級：{course.className}（
                    <span className="font-mono">{course.classCode}</span>）
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    教師：{course.instructor}（
                    <span className="font-mono">{course.instructorCode}</span>）
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-medium text-slate-800">{scheduleText}</span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span>{course.room.trim() || '教室未定'}</span>
                </div>

                {/* 特殊屬性純文字標示（若有） */}
                {course.specialFlags.length > 0 && (
                  <div className="mt-1.5 text-[11px] font-medium text-[#0F294A]/90">
                    課程屬性：{course.specialFlags.join(' · ')}
                  </div>
                )}

                {/* 第三行：資格與餘額／衝堂檢核狀態 */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-col gap-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {eligibility.isEligible ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>符合資格</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          先修未達（擋修警示：需先修{' '}
                          {eligibility.missingPrereqs
                            .map((p) => `${p.code} ${p.name}`)
                            .join('、')}
                          ）
                        </span>
                      </span>
                    )}

                    {eligibility.quotaStatus === 'unknown' ? (
                      <span className="tabular-nums font-medium text-slate-500">
                        {course.enrolled > 0
                          ? `已選 ${course.enrolled} 名（名額未設定）`
                          : '名額未設定'}
                      </span>
                    ) : eligibility.quotaStatus === 'full' ? (
                      <span className="inline-flex items-center gap-1 font-medium text-amber-700 tabular-nums">
                        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          名額已滿（可登記候補 · 目前候補 {course.waitlistCount} 人）
                        </span>
                      </span>
                    ) : (
                      <span
                        className={`tabular-nums font-medium ${
                          eligibility.quotaStatus === 'low'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        剩餘 {eligibility.remainingSeats} 名（共 {course.capacity} 名）
                      </span>
                    )}
                  </div>

                  {hasConflict && (
                    <div className="flex items-start gap-1.5 text-red-700 font-semibold bg-red-50 border border-red-200 rounded px-2.5 py-1.5 mt-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        時段衝堂：與已排「
                        {conflicts.map((c) => c.existingCourse.name).join('、')}」於{' '}
                        {conflicts
                          .map((c) => formatConflictOverlaps(c.overlaps))
                          .join('；')}{' '}
                        重疊
                      </span>
                    </div>
                  )}
                </div>

                {/* 第四行：操作按鈕 */}
                <div className="mt-3 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenSyllabus(course)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                    <span>詳細大綱</span>
                  </button>

                  {isScheduled ? (
                    <button
                      type="button"
                      onClick={() => onRemoveCourse(course.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-300 rounded-md hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>已加入（移除）</span>
                    </button>
                  ) : hasConflict ? (
                    <button
                      type="button"
                      onClick={() => onAddCourse(course)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-300 rounded-md hover:bg-red-100 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>時段衝堂</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAddCourse(course)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        eligibility.quotaStatus === 'full'
                          ? 'bg-amber-600 text-white hover:bg-amber-700'
                          : 'bg-[#0F294A] text-white hover:bg-[#1E3A5F]'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {eligibility.quotaStatus === 'full' ? '加入預排（候補）' : '加入預排'}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
};
