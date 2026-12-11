import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { Course, FilterState, StudentProfile } from '../types/course';
import {
  checkCourseEligibility,
  findScheduleConflicts,
  formatConflictOverlaps,
  formatScheduleText,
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
  const completedCodes = studentProfile.completedCourses.map((c) => c.code);
  const scheduledIdSet = new Set(scheduledCourses.map((c) => c.id));

  const hasActiveFilter =
    filters.keyword.trim() !== '' ||
    filters.generalOnly ||
    filters.noMorning8 ||
    filters.freeSlotsOnly ||
    filters.crossDeptOnly;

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

        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={filters.keyword}
            onChange={(e) => onFilterChange({ keyword: e.target.value })}
            placeholder="輸入課號、課名或教師（可用「、」複合搜尋，如：護理、林）"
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

        {/* 快速篩選按鈕群組 */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onFilterChange({ generalOnly: !filters.generalOnly })}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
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
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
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
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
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
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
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
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-600 underline underline-offset-4 whitespace-nowrap cursor-pointer"
            >
              清除全部
            </button>
          )}
        </div>
      </div>

      {/* 單欄課程卡片列表 */}
      <div className="p-4 sm:p-5 space-y-3 lg:max-h-[820px] lg:overflow-y-auto bg-slate-50/50">
        {filteredCourses.length === 0 ? (
          <div className="py-12 px-4 text-center bg-white border border-slate-200 rounded-lg">
            <p className="text-sm font-medium text-slate-700">找不到符合條件的課程</p>
            <p className="text-xs text-slate-500 mt-1">
              請調整搜尋關鍵字或重設篩選條件後再試。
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
                {/* 第一行：課號 + 課名 + 修課屬性標籤 */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#0F294A]">
                        {course.code}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 text-[11px] font-semibold border rounded ${CATEGORY_STYLE[course.category]}`}
                      >
                        {course.category}
                      </span>
                      {course.department !== studentProfile.department &&
                        course.category !== '通識' && (
                          <span className="text-[11px] font-medium text-slate-500">
                            跨系
                          </span>
                        )}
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

                {/* 第二行：純文字分隔 Metadata（Zero-pill 規範） */}
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  <span>{course.department}</span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span>教師：{course.instructor}</span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-medium text-slate-800">{scheduleText}</span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span>{course.room}</span>
                </div>

                {/* 第三行：資格與餘額／衝堂檢核狀態 */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-col gap-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* 先修資格 */}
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

                    {/* 剩餘名額 / 候補狀態 */}
                    {eligibility.quotaStatus === 'full' ? (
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

                  {/* 即時衝堂警示 */}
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
