import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  LogIn,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { Course, StudentProfile } from '../types/course';
import {
  checkCourseEligibility,
  DAY_LABELS,
  formatScheduleText,
  PERIOD_TIMES,
} from '../utils/sanitize';

interface WeeklyTimetableProps {
  isLoggedIn: boolean;
  onOpenLogin: () => void;
  scheduledCourses: Course[];
  studentProfile: StudentProfile;
  showWeekend: boolean;
  onToggleWeekend: () => void;
  showNightPeriods: boolean;
  onToggleNightPeriods: () => void;
  onRemoveCourse: (courseId: string) => void;
  onRequestClearAll: () => void;
  onTriggerSync: () => void;
  onOpenSyllabus: (course: Course) => void;
  alertMessage: { type: 'error' | 'warning' | 'info'; title: string; detail: string } | null;
  onDismissAlert: () => void;
}

const CELL_COLORS: Record<Course['category'], string> = {
  必修: 'bg-blue-50/95 border-blue-200 text-[#0F294A]',
  選修: 'bg-teal-50/95 border-teal-200 text-teal-950',
  通識: 'bg-indigo-50/95 border-indigo-200 text-indigo-950',
};

const MOBILE_DAY_LABELS: Record<number, string> = {
  1: '星期一',
  2: '星期二',
  3: '星期三',
  4: '星期四',
  5: '星期五',
  6: '星期六',
  7: '星期日',
};

interface CourseSpanBlock {
  course: Course;
  day: number;
  startPeriod: number;
  endPeriod: number;
}

function getConsecutiveSpans(
  courses: Course[],
  visibleDays: number[],
  maxPeriod: number
): CourseSpanBlock[] {
  const blocks: CourseSpanBlock[] = [];

  for (const course of courses) {
    for (const slot of course.schedule) {
      if (!visibleDays.includes(slot.day) || slot.periods.length === 0) continue;
      const sorted = [...new Set(slot.periods)]
        .filter((p) => p >= 1 && p <= maxPeriod)
        .sort((a, b) => a - b);
      if (sorted.length === 0) continue;

      let start = sorted[0];
      let prev = sorted[0];

      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i] === prev + 1) {
          prev = sorted[i];
        } else {
          blocks.push({ course, day: slot.day, startPeriod: start, endPeriod: prev });
          start = sorted[i];
          prev = sorted[i];
        }
      }
      blocks.push({ course, day: slot.day, startPeriod: start, endPeriod: prev });
    }
  }

  return blocks;
}

export const WeeklyTimetable: React.FC<WeeklyTimetableProps> = ({
  isLoggedIn,
  onOpenLogin,
  scheduledCourses,
  studentProfile,
  showWeekend,
  onToggleWeekend,
  showNightPeriods,
  onToggleNightPeriods,
  onRemoveCourse,
  onRequestClearAll,
  onTriggerSync,
  onOpenSyllabus,
  alertMessage,
  onDismissAlert,
}) => {
  const days = showWeekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5];
  const periods = showNightPeriods
    ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
    : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const maxPeriod = showNightPeriods ? 14 : 10;

  const completedCodes = studentProfile.completedCourses.map((c) => c.code);
  const totalCredits = scheduledCourses.reduce((sum, c) => sum + c.credits, 0);
  const spanBlocks = getConsecutiveSpans(scheduledCourses, days, maxPeriod);

  return (
    <section
      aria-label="我的週課表與自動渲染模組"
      className="bg-white border border-slate-200 rounded-lg flex flex-col"
    >
      {/* 標題與統計操作列 */}
      <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center justify-between sm:block">
          <div>
            <div className="flex items-center gap-2">
              <CalendarCheck2 className="w-5 h-5 text-[#0F294A]" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900">我的週課表</h2>
            </div>
            <p className="text-xs text-slate-600 mt-1 tabular-nums">
              已選 <strong className="font-semibold text-slate-900">{scheduledCourses.length}</strong> 門課程
              <span className="mx-1.5 text-slate-300" aria-hidden="true">
                ·
              </span>
              下限 {studentProfile.minCredits} / 上限 {studentProfile.maxCredits} 學分
            </p>
          </div>

          <span
            className={`sm:hidden px-2.5 py-1 border rounded text-xs font-bold tabular-nums ${
              !isLoggedIn
                ? 'bg-slate-50 text-slate-500 border-slate-200'
                : totalCredits > studentProfile.maxCredits
                ? 'bg-red-50 text-red-700 border-red-200'
                : totalCredits < studentProfile.minCredits
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-blue-50 text-[#0F294A] border-blue-200'
            }`}
          >
            {isLoggedIn ? `共 ${totalCredits} 學分` : '未登入'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`hidden sm:inline-flex px-2.5 py-1.5 border rounded-md text-xs font-bold tabular-nums ${
              !isLoggedIn
                ? 'bg-slate-50 text-slate-500 border-slate-200'
                : totalCredits > studentProfile.maxCredits
                ? 'bg-red-50 text-red-700 border-red-200'
                : totalCredits < studentProfile.minCredits
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-blue-50 text-[#0F294A] border-blue-200'
            }`}
          >
            {isLoggedIn ? `共 ${totalCredits} 學分` : '未登入'}
          </span>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md cursor-pointer hover:bg-slate-100 whitespace-nowrap">
            <input
              type="checkbox"
              checked={showWeekend}
              onChange={onToggleWeekend}
              className="rounded border-slate-300 text-[#0F294A] focus:ring-[#0F294A]"
            />
            <span>週末(六日)</span>
          </label>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md cursor-pointer hover:bg-slate-100 whitespace-nowrap">
            <input
              type="checkbox"
              checked={showNightPeriods}
              onChange={onToggleNightPeriods}
              className="rounded border-slate-300 text-[#0F294A] focus:ring-[#0F294A]"
            />
            <span>夜間(11-14節)</span>
          </label>

          <button
            type="button"
            onClick={onRequestClearAll}
            disabled={scheduledCourses.length === 0}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-red-50 hover:text-red-700 hover:border-red-200 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>清空課表</span>
          </button>

          <button
            type="button"
            onClick={onTriggerSync}
            disabled={scheduledCourses.length === 0}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>一鍵同步選課</span>
          </button>
        </div>
      </div>

      {/* 一覽式週課表矩陣：手機版與桌面版皆可於單頁直接顯示週一至週五／週末 */}
      <div className="p-3 sm:p-5">
        <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
          <div
            className={`grid ${
              showWeekend
                ? 'grid-cols-[28px_repeat(7,minmax(0,1fr))] sm:grid-cols-[76px_repeat(7,minmax(0,1fr))]'
                : 'grid-cols-[32px_repeat(5,minmax(0,1fr))] sm:grid-cols-[76px_repeat(5,minmax(0,1fr))]'
            }`}
            style={{
              gridTemplateRows: `36px repeat(${periods.length}, minmax(44px, auto))`,
            }}
          >
            {/* 左上角表頭 */}
            <div
              className="bg-slate-100/80 border-b border-r border-slate-200 flex items-center justify-center text-[11px] sm:text-xs font-semibold text-slate-600"
              style={{ gridColumn: 1, gridRow: 1 }}
            >
              節次
            </div>

            {/* 星期表頭 */}
            {days.map((day, idx) => (
              <div
                key={`hdr-${day}`}
                className={`bg-slate-100/80 border-b border-slate-200 flex items-center justify-center text-[11px] sm:text-xs font-bold text-[#0F294A] ${
                  idx < days.length - 1 ? 'border-r' : ''
                }`}
                style={{ gridColumn: idx + 2, gridRow: 1 }}
              >
                <span className="sm:hidden">
                  {showWeekend ? DAY_LABELS[day] : MOBILE_DAY_LABELS[day]}
                </span>
                <span className="hidden sm:inline">{DAY_LABELS[day]}</span>
              </div>
            ))}

            {/* 左側節次欄 + 空白網格線 */}
            {periods.map((period) => {
              const gridRow = period + 1;
              return (
                <React.Fragment key={`row-${period}`}>
                  <div
                    className={`bg-slate-50/70 border-r border-slate-200 flex flex-col items-center justify-center px-0.5 py-1 ${
                      period < periods.length ? 'border-b' : ''
                    }`}
                    style={{ gridColumn: 1, gridRow }}
                  >
                    <span className="text-[11px] sm:text-xs font-mono font-semibold text-slate-600 tabular-nums">
                      <span className="sm:hidden">{String(period).padStart(2, '0')}</span>
                      <span className="hidden sm:inline">節{String(period).padStart(2, '0')}</span>
                    </span>
                    <span className="hidden sm:block text-[10px] font-mono tabular-nums text-slate-400 mt-0.5">
                      {PERIOD_TIMES[period]}
                    </span>
                  </div>

                  {days.map((day, dayIdx) => (
                    <div
                      key={`bg-${day}-${period}`}
                      className={`${
                        dayIdx < days.length - 1 ? 'border-r' : ''
                      } ${period < periods.length ? 'border-b' : ''} border-slate-200/80 min-h-[44px] sm:min-h-[52px]`}
                      style={{ gridColumn: dayIdx + 2, gridRow }}
                    />
                  ))}
                </React.Fragment>
              );
            })}

            {/* 跨節次合併課程方塊 */}
            {spanBlocks.map((block) => {
              const dayIdx = days.indexOf(block.day);
              if (dayIdx === -1) return null;

              const elig = checkCourseEligibility(block.course, completedCodes);
              const periodLabel =
                block.startPeriod === block.endPeriod
                  ? `${block.startPeriod} 節`
                  : `${block.startPeriod}-${block.endPeriod} 節`;

              const blockToneClass = !elig.isEligible
                ? 'bg-red-50 border-red-400 text-red-900'
                : elig.quotaStatus === 'full'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : CELL_COLORS[block.course.category];

              return (
                <div
                  key={`${block.course.id}-${block.day}-${block.startPeriod}`}
                  className="p-0.5 sm:p-1 z-10 min-w-0"
                  style={{
                    gridColumn: dayIdx + 2,
                    gridRow: `${block.startPeriod + 1} / ${block.endPeriod + 2}`,
                  }}
                >
                  <div
                    className={`h-full w-full rounded-md border p-1 sm:p-1.5 flex flex-col justify-between transition-colors ${blockToneClass}`}
                  >
                    <div className="flex items-start justify-between gap-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenSyllabus(block.course)}
                        className="text-left font-bold text-[10px] sm:text-xs leading-tight hover:underline break-words line-clamp-3 cursor-pointer w-full"
                        title={`${block.course.code} ${block.course.name}（點擊檢視大綱）`}
                      >
                        {block.course.name}
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveCourse(block.course.id)}
                        aria-label={`移除 ${block.course.name}`}
                        className="hidden sm:inline-flex p-0.5 rounded hover:bg-black/10 shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="mt-1 space-y-0.5">
                      <div className="text-[9px] sm:text-[10px] font-mono tabular-nums opacity-80 leading-none">
                        {periodLabel}
                      </div>
                      <div className="hidden sm:block text-[10px] opacity-75 truncate">
                        {block.course.room.trim() || '教室未定'}
                      </div>
                      {!elig.isEligible ? (
                        <div className="text-[9px] sm:text-[10px] font-bold text-red-600 leading-tight">
                          擋修
                        </div>
                      ) : elig.quotaStatus === 'full' ? (
                        <div className="text-[9px] sm:text-[10px] font-bold text-amber-700 leading-tight">
                          候補
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 衝堂／檢核警示橫幅 */}
        {alertMessage && (
          <div
            role="alert"
            className={`mt-4 p-3.5 rounded-lg border flex items-start justify-between gap-3 ${
              alertMessage.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : alertMessage.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  alertMessage.type === 'error'
                    ? 'text-red-600'
                    : alertMessage.type === 'warning'
                    ? 'text-amber-600'
                    : 'text-[#0F294A]'
                }`}
                aria-hidden="true"
              />
              <div className="text-xs leading-relaxed">
                <p className="font-bold">{alertMessage.title}</p>
                <p className="mt-0.5">{alertMessage.detail}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissAlert}
              aria-label="關閉提示訊息"
              className="p-1 rounded hover:bg-black/5 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 圖例與操作提示 */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-blue-100 border border-blue-300" />
              <span>必修</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-teal-100 border border-teal-300" />
              <span>選修</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-indigo-100 border border-indigo-300" />
              <span>通識</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-red-50 border border-red-400" />
              <span>擋修／警示</span>
            </span>
          </div>
          <span className="text-[11px] text-slate-400">
            點擊課表課程可檢視大綱或移除
          </span>
        </div>
      </div>

      {/* 預排購物車／已排課程明細清單 */}
      <div className="px-3 sm:px-5 pb-5 space-y-3">
        {isLoggedIn && totalCredits < studentProfile.minCredits && (
          <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-bold">學分下限提醒（{studentProfile.minCredits} 學分）：</span>
              <span>
                目前預排 {totalCredits} 學分，低於每學期最低應修下限 {studentProfile.minCredits} 學分，尚須至少再排{' '}
                <strong className="font-mono tabular-nums">
                  {studentProfile.minCredits - totalCredits}
                </strong>{' '}
                學分。
              </span>
            </div>
          </div>
        )}

        {isLoggedIn && totalCredits > studentProfile.maxCredits && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-900 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-bold">學分上限警示（{studentProfile.maxCredits} 學分）：</span>
              <span>
                目前預排 {totalCredits} 學分，已超出每學期最高修課上限 {studentProfile.maxCredits} 學分（超出{' '}
                <strong className="font-mono tabular-nums">
                  {totalCredits - studentProfile.maxCredits}
                </strong>{' '}
                學分），請調整課程或依規定辦理超修。
              </span>
            </div>
          </div>
        )}

        {isLoggedIn && totalCredits === studentProfile.maxCredits && (
          <div className="p-3 rounded-lg border border-blue-200 bg-blue-50 text-[#0F294A] text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0F294A] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-bold">已達學分上限（{studentProfile.maxCredits} 學分）：</span>
              <span>目前預排總學分剛好達本學期修課上限 {studentProfile.maxCredits} 學分。</span>
            </div>
          </div>
        )}

        <div className="border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-slate-900">
              預排課程明細清單（{scheduledCourses.length} 門）
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">
              已排 {totalCredits} / {studentProfile.minCredits}–{studentProfile.maxCredits} 學分
            </span>
          </div>

          {!isLoggedIn ? (
            <div className="py-8 px-4 text-center bg-slate-50 border border-slate-200 rounded-md space-y-3">
              <div>
                <p className="text-sm font-semibold text-slate-800">目前為登出訪客狀態</p>
                <p className="text-xs text-slate-500 mt-1">
                  您可先行瀏覽與搜尋課程；欲預排週課表或同步選課，請先點擊「立即登入系統」。
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>立即登入系統</span>
              </button>
            </div>
          ) : scheduledCourses.length === 0 ? (
            <div className="py-8 px-4 text-center bg-slate-50 border border-slate-200 rounded-md">
              <p className="text-sm font-medium text-slate-700">尚未加入任何預排課程</p>
              <p className="text-xs text-slate-500 mt-1">
                請切換至「課程搜尋」點選「加入預排」，系統將自動偵測衝堂與先修資格。
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">課號 / 課名</th>
                    <th className="py-2.5 px-3 font-semibold">上課時間</th>
                    <th className="py-2.5 px-3 font-semibold text-right">學分</th>
                    <th className="py-2.5 px-3 font-semibold">選課檢核狀態</th>
                    <th className="py-2.5 px-3 font-semibold text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {scheduledCourses.map((course) => {
                    const elig = checkCourseEligibility(course, completedCodes);
                    return (
                      <tr key={course.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3">
                          <div className="font-mono text-[11px] text-slate-500">
                            {course.code} · {course.courseType}
                          </div>
                          <div className="font-semibold text-slate-900">{course.name}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {formatScheduleText(course.schedule)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {course.credits}
                        </td>
                        <td className="py-2.5 px-3">
                          {!elig.isEligible ? (
                            <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>先修未達（擋修警示）</span>
                            </span>
                          ) : elig.quotaStatus === 'full' ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>候補登記（順位 {course.waitlistCount + 1}）</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>符合資格</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenSyllabus(course)}
                              title="檢視大綱"
                              className="p-1.5 text-slate-500 hover:text-[#0F294A] rounded hover:bg-slate-100 cursor-pointer"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveCourse(course.id)}
                              className="px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            >
                              移除
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
