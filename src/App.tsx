import { useMemo, useState } from 'react';
import {
  DEFAULT_STUDENT_PROFILE,
  INITIAL_COURSES,
  INITIAL_SCHEDULED_IDS,
} from './data/mockData';
import { Course, FilterState, RoleMode } from './types/course';
import {
  checkCourseEligibility,
  DAY_LABELS,
  findScheduleConflicts,
  formatConflictOverlaps,
  formatScheduleText,
  matchesSearchAndFilters,
  PERIOD_TIMES,
} from './utils/sanitize';
import { TopNav } from './components/TopNav';
import { StudentWorkspace } from './components/StudentWorkspace';
import { AdminWorkspace } from './components/AdminWorkspace';
import {
  ConfirmModal,
  LoginModal,
  PortfolioModal,
  PrintExportModal,
  SyllabusModal,
  SyncResultModal,
} from './components/Modals';

const DEFAULT_FILTERS: FilterState = {
  keyword: '',
  division: '',
  programType: '',
  grade: '',
  department: '',
  courseType: '',
  day: '',
  period: '',
  specialFlags: [],
  generalOnly: false,
  noMorning8: false,
  freeSlotsOnly: false,
  crossDeptOnly: false,
};

export default function App() {
  const [semester, setSemester] = useState('115學年度 第1學期');
  const [roleMode, setRoleMode] = useState<RoleMode>('student');
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [courses, setCourses] = useState<Course[]>(INITIAL_COURSES);
  const [scheduledIds, setScheduledIds] = useState<string[]>(INITIAL_SCHEDULED_IDS);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [showWeekend, setShowWeekend] = useState(false);
  const [showNightPeriods, setShowNightPeriods] = useState(false);

  const [alertMessage, setAlertMessage] = useState<{
    type: 'error' | 'warning' | 'info';
    title: string;
    detail: string;
  } | null>(null);

  // 彈窗狀態
  const [syllabusCourse, setSyllabusCourse] = useState<Course | null>(null);
  const [isPortfolioOpen, setIsPortfolioOpen] = useState(false);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [loginTargetRole, setLoginTargetRole] = useState<RoleMode>('student');
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [courseToDelete, setCourseToDelete] = useState<Course | null>(null);
  const [prereqDraftConfirmCourse, setPrereqDraftConfirmCourse] =
    useState<Course | null>(null);

  const studentProfile = DEFAULT_STUDENT_PROFILE;

  const scheduledCourses = useMemo(
    () =>
      isLoggedIn
        ? scheduledIds
            .map((id) => courses.find((c) => c.id === id))
            .filter((c): c is Course => Boolean(c))
        : [],
    [isLoggedIn, scheduledIds, courses]
  );

  const totalCredits = useMemo(
    () => scheduledCourses.reduce((sum, c) => sum + c.credits, 0),
    [scheduledCourses]
  );

  const filteredCourses = useMemo(
    () =>
      courses.filter((course) =>
        matchesSearchAndFilters(
          course,
          filters,
          scheduledCourses,
          studentProfile.department
        )
      ),
    [courses, filters, scheduledCourses, studentProfile.department]
  );

  const handleFilterChange = (next: Partial<FilterState>) => {
    setFilters((prev) => ({ ...prev, ...next }));
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  const handleAddCourse = (course: Course) => {
    if (!isLoggedIn) {
      setLoginTargetRole('student');
      setIsLoginOpen(true);
      setAlertMessage({
        type: 'warning',
        title: '請先登入後再進行預排選課',
        detail: '目前為未登入訪客狀態，系統已為您開啟模擬登入驗證視窗。',
      });
      return;
    }

    if (scheduledIds.includes(course.id)) return;

    // 1. 即時衝堂檢查：若有衝堂，攔截加入並保留原課表與原學分不變
    const conflicts = findScheduleConflicts(course, scheduledCourses);
    if (conflicts.length > 0) {
      const detailText = conflicts
        .map(
          (c) =>
            `與已排課程「${c.existingCourse.code} ${c.existingCourse.name}」於 ${formatConflictOverlaps(
              c.overlaps
            )} 重疊`
        )
        .join('；');

      setAlertMessage({
        type: 'error',
        title: `時段衝堂，已攔截加入「${course.code} ${course.name}」`,
        detail: `${detailText}。原有週課表與已排學分（${totalCredits} 學分）維持不變。`,
      });
      return;
    }

    // 2. 檢查先修擋修狀態：若先修未達，提醒確認後才允許列入待確認草稿
    const elig = checkCourseEligibility(
      course,
      studentProfile.completedCourses.map((c) => c.code)
    );
    if (!elig.isEligible) {
      setPrereqDraftConfirmCourse(course);
      return;
    }

    // 3. 正常加入或候補加入
    const nextCredits = totalCredits + course.credits;
    setScheduledIds((prev) => [...prev, course.id]);
    if (course.schedule.some((s) => s.day === 6 || s.day === 7)) {
      setShowWeekend(true);
    }
    if (course.schedule.some((s) => s.periods.some((p) => p >= 11))) {
      setShowNightPeriods(true);
    }

    if (nextCredits > studentProfile.maxCredits) {
      setAlertMessage({
        type: 'error',
        title: `學分上限警示：已達 ${nextCredits} 學分（超過上限 ${studentProfile.maxCredits} 學分）`,
        detail: `加入「${course.code} ${course.name}」後，已超出每學期最高 ${studentProfile.maxCredits} 學分限制 ${
          nextCredits - studentProfile.maxCredits
        } 學分，請移除部分課程或依教務規定申請超修。`,
      });
    } else if (elig.quotaStatus === 'full') {
      setAlertMessage({
        type: 'warning',
        title: `已加入候補預排：「${course.code} ${course.name}」`,
        detail: `該課程目前名額已滿，已列為模擬候補順位第 ${
          course.waitlistCount + 1
        } 位，可於「一鍵同步選課」時一併登記。`,
      });
    } else if (nextCredits === studentProfile.maxCredits) {
      setAlertMessage({
        type: 'info',
        title: `已達修課學分上限（${studentProfile.maxCredits} 學分）`,
        detail: `加入「${course.code} ${course.name}」後，本學期預排總學分已達 ${studentProfile.maxCredits} 學分上限。`,
      });
    } else if (nextCredits < studentProfile.minCredits) {
      setAlertMessage({
        type: 'warning',
        title: `學分下限提醒：目前 ${nextCredits} 學分（低於下限 ${studentProfile.minCredits} 學分）`,
        detail: `尚須至少再排 ${
          studentProfile.minCredits - nextCredits
        } 學分，始符合每學期最低應修 ${studentProfile.minCredits} 學分規定。`,
      });
    } else {
      setAlertMessage(null);
    }
  };

  const handleConfirmPrereqDraft = () => {
    if (!prereqDraftConfirmCourse) return;
    const target = prereqDraftConfirmCourse;
    const nextCredits = totalCredits + target.credits;
    setScheduledIds((prev) => [...prev, target.id]);
    if (target.schedule.some((s) => s.day === 6 || s.day === 7)) {
      setShowWeekend(true);
    }
    if (target.schedule.some((s) => s.periods.some((p) => p >= 11))) {
      setShowNightPeriods(true);
    }
    setAlertMessage({
      type: nextCredits > studentProfile.maxCredits ? 'error' : 'warning',
      title: `已暫存至待確認草稿：「${target.code} ${target.name}」`,
      detail:
        nextCredits > studentProfile.maxCredits
          ? `此課程因先修未達（擋修警示）將於同步時被攔截，且加入後總學分達 ${nextCredits} 學分（超過上限 ${studentProfile.maxCredits} 學分）。`
          : '此課程因先修條件未達（擋修警示），執行「一鍵同步選課」時將會被攔截並歸類於待確認清單。',
    });
    setPrereqDraftConfirmCourse(null);
  };

  const handleRemoveCourse = (courseId: string) => {
    if (!isLoggedIn) {
      setLoginTargetRole('student');
      setIsLoginOpen(true);
      return;
    }
    const removed = courses.find((c) => c.id === courseId);
    const nextCredits = Math.max(0, totalCredits - (removed?.credits ?? 0));
    setScheduledIds((prev) => prev.filter((id) => id !== courseId));
    if (nextCredits > studentProfile.maxCredits) {
      setAlertMessage({
        type: 'error',
        title: `學分上限警示：目前仍為 ${nextCredits} 學分（超過上限 ${studentProfile.maxCredits} 學分）`,
        detail: `仍超出每學期 ${studentProfile.maxCredits} 學分上限 ${
          nextCredits - studentProfile.maxCredits
        } 學分，建議再行調整。`,
      });
    } else if (nextCredits < studentProfile.minCredits) {
      setAlertMessage({
        type: 'warning',
        title: `學分下限提醒：目前 ${nextCredits} 學分（低於下限 ${studentProfile.minCredits} 學分）`,
        detail: `低於每學期最低應修 ${studentProfile.minCredits} 學分規定，請再加選至少 ${
          studentProfile.minCredits - nextCredits
        } 學分。`,
      });
    } else {
      setAlertMessage(null);
    }
  };

  const handleClearAllConfirmed = () => {
    setScheduledIds([]);
    setIsClearConfirmOpen(false);
    setAlertMessage({
      type: 'info',
      title: '已清空週課表',
      detail: '所有預排課程已移除，您可重新從左側搜尋課程加入規劃。',
    });
  };

  const handleTriggerSync = () => {
    if (!isLoggedIn) {
      setLoginTargetRole('student');
      setIsLoginOpen(true);
      return;
    }
    setIsSyncOpen(true);
  };

  // 管理者操作處理
  const handleAdminAddCourse = (newCourse: Course) => {
    setCourses((prev) => [newCourse, ...prev]);
  };

  const handleAdminUpdateCourse = (updated: Course) => {
    setCourses((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleAdminDeleteConfirmed = () => {
    if (!courseToDelete) return;
    const idToRemove = courseToDelete.id;
    setCourses((prev) => prev.filter((c) => c.id !== idToRemove));
    setScheduledIds((prev) => prev.filter((id) => id !== idToRemove));
    setCourseToDelete(null);
  };

  const handleBatchImportCourses = (imported: Course[]) => {
    setCourses((prev) => [...imported, ...prev]);
  };

  const printDays = showWeekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5];
  const printPeriods = showNightPeriods
    ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
    : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopNav
        semester={semester}
        onSemesterChange={setSemester}
        totalCredits={totalCredits}
        scheduledCount={scheduledCourses.length}
        roleMode={roleMode}
        isLoggedIn={isLoggedIn}
        studentProfile={studentProfile}
        onOpenLogin={() => {
          setLoginTargetRole(roleMode);
          setIsLoginOpen(true);
        }}
        onLogout={() => {
          setIsLoggedIn(false);
          setRoleMode('student');
          setAlertMessage(null);
        }}
        onOpenPortfolio={() => setIsPortfolioOpen(true)}
        onOpenExport={() => {
          if (!isLoggedIn) {
            setLoginTargetRole('student');
            setIsLoginOpen(true);
            setAlertMessage({
              type: 'warning',
              title: '請先登入系統後再匯出課表',
              detail: '目前為未登入訪客狀態，請點擊「立即登入系統」驗證身分後使用匯出功能。',
            });
            return;
          }
          setIsPrintOpen(true);
        }}
      />

      <main className="no-print flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {isLoggedIn && roleMode === 'admin' ? (
          <AdminWorkspace
            courses={courses}
            isLoggedIn={isLoggedIn}
            onOpenLogin={() => {
              setLoginTargetRole('admin');
              setIsLoginOpen(true);
            }}
            onAddCourse={handleAdminAddCourse}
            onUpdateCourse={handleAdminUpdateCourse}
            onRequestDeleteCourse={(c) => setCourseToDelete(c)}
            onBatchImportCourses={handleBatchImportCourses}
          />
        ) : (
          <StudentWorkspace
            isLoggedIn={isLoggedIn}
            onOpenLogin={() => {
              setLoginTargetRole('student');
              setIsLoginOpen(true);
            }}
            courses={courses}
            filteredCourses={filteredCourses}
            filters={filters}
            onFilterChange={handleFilterChange}
            onResetFilters={handleResetFilters}
            scheduledCourses={scheduledCourses}
            studentProfile={studentProfile}
            showWeekend={showWeekend}
            onToggleWeekend={() => setShowWeekend((v) => !v)}
            showNightPeriods={showNightPeriods}
            onToggleNightPeriods={() => setShowNightPeriods((v) => !v)}
            onAddCourse={handleAddCourse}
            onRemoveCourse={handleRemoveCourse}
            onRequestClearAll={() => setIsClearConfirmOpen(true)}
            onTriggerSync={handleTriggerSync}
            onOpenSyllabus={(c) => setSyllabusCourse(c)}
            alertMessage={alertMessage}
            onDismissAlert={() => setAlertMessage(null)}
          />
        )}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white py-4 px-4 sm:px-6 lg:px-8 text-xs text-slate-500">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            國立臺北護理健康大學 · 北護智慧課程預選與規劃系統（前端功能原型）
          </span>
          <span>
            系統使用模擬課程與 e-Portfolio 資料運作，未連線真實校務資料庫
          </span>
        </div>
      </footer>

      {/* 專用 A4 列印視圖（僅於列印時顯示） */}
      <div className="hidden print:block p-2 text-slate-900">
        <div className="flex items-baseline justify-between border-b-2 border-slate-800 pb-2 mb-3">
          <div>
            <h2 className="text-lg font-bold">
              國立臺北護理健康大學 — {semester} 預選課表
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              學生：{studentProfile.name}（{studentProfile.studentId}） ·{' '}
              {studentProfile.department} {studentProfile.gradeLevel}
            </p>
          </div>
          <div className="text-xs font-mono">
            共 {scheduledCourses.length} 門 · 合計 {totalCredits} 學分
          </div>
        </div>

        <table className="w-full border-collapse border border-slate-400 text-[11px] mb-4">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-400 py-1.5 px-2 text-left w-24">節次</th>
              {printDays.map((d) => (
                <th key={d} className="border border-slate-400 py-1.5 px-2 text-center">
                  {DAY_LABELS[d]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {printPeriods.map((p) => (
              <tr key={p}>
                <td className="border border-slate-400 py-1 px-2 font-mono">
                  第 {p} 節 ({PERIOD_TIMES[p]})
                </td>
                {printDays.map((d) => {
                  const matched = scheduledCourses.filter((c) =>
                    c.schedule.some((s) => s.day === d && s.periods.includes(p))
                  );
                  return (
                    <td key={d} className="border border-slate-400 p-1 align-top">
                      {matched.map((c) => (
                        <div key={c.id}>
                          <div className="font-semibold">{c.name}</div>
                          <div className="text-[10px] text-slate-600">
                            {c.code} · {c.room}
                          </div>
                        </div>
                      ))}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="text-[11px]">
          <strong>課程明細：</strong>
          {scheduledCourses
            .map(
              (c) =>
                `${c.code} ${c.name}（${c.credits}學分，${formatScheduleText(
                  c.schedule
                )}，${c.room}）`
            )
            .join('；')}
        </div>
      </div>

      {/* 各項功能彈窗 */}
      <SyllabusModal
        course={syllabusCourse}
        studentProfile={studentProfile}
        isScheduled={
          syllabusCourse ? scheduledIds.includes(syllabusCourse.id) : false
        }
        onRemoveFromSchedule={(courseId) => {
          handleRemoveCourse(courseId);
          setSyllabusCourse(null);
        }}
        onClose={() => setSyllabusCourse(null)}
      />

      <PortfolioModal
        isOpen={isPortfolioOpen}
        studentProfile={studentProfile}
        onClose={() => setIsPortfolioOpen(false)}
      />

      {isLoginOpen && (
        <LoginModal
          isOpen={isLoginOpen}
          targetRole={loginTargetRole}
          onClose={() => setIsLoginOpen(false)}
          onLoginSuccess={(loggedRole) => {
            setIsLoggedIn(true);
            setRoleMode(loggedRole);
            setIsLoginOpen(false);
            setAlertMessage(null);
          }}
        />
      )}

      {isSyncOpen && (
        <SyncResultModal
          isOpen={isSyncOpen}
          scheduledCourses={scheduledCourses}
          studentProfile={studentProfile}
          onClose={() => setIsSyncOpen(false)}
          onOpenPrint={() => setIsPrintOpen(true)}
        />
      )}

      <PrintExportModal
        isOpen={isPrintOpen}
        semester={semester}
        studentProfile={studentProfile}
        scheduledCourses={scheduledCourses}
        showWeekend={showWeekend}
        showNightPeriods={showNightPeriods}
        onClose={() => setIsPrintOpen(false)}
      />

      <ConfirmModal
        isOpen={isClearConfirmOpen}
        title="確認清空所有預排課程？"
        message="此操作將移除目前週課表內全部已排課程，並將學分歸零。確定要繼續嗎？"
        confirmLabel="確認清空課表"
        danger
        onConfirm={handleClearAllConfirmed}
        onCancel={() => setIsClearConfirmOpen(false)}
      />

      <ConfirmModal
        isOpen={Boolean(courseToDelete)}
        title={`確認刪除課程「${courseToDelete?.code ?? ''} ${
          courseToDelete?.name ?? ''
        }」？`}
        message="刪除後將自開課目錄與學生預排課表中移除，此動作於目前原型工作階段無法復原。"
        confirmLabel="確認刪除課程"
        danger
        onConfirm={handleAdminDeleteConfirmed}
        onCancel={() => setCourseToDelete(null)}
      />

      <ConfirmModal
        isOpen={Boolean(prereqDraftConfirmCourse)}
        title="先修條件未達（擋修警示）"
        message={
          prereqDraftConfirmCourse
            ? `課程「${prereqDraftConfirmCourse.code} ${
                prereqDraftConfirmCourse.name
              }」需先修：${checkCourseEligibility(
                prereqDraftConfirmCourse,
                studentProfile.completedCourses.map((c) => c.code)
              )
                .missingPrereqs.map((p) => `${p.code} ${p.name}`)
                .join('、')}。是否仍先加入週課表作為「待確認草稿」（同步送出時將被系統攔截）？`
            : ''
        }
        confirmLabel="加入待確認草稿"
        danger={false}
        onConfirm={handleConfirmPrereqDraft}
        onCancel={() => setPrereqDraftConfirmCourse(null)}
      />
    </div>
  );
}
