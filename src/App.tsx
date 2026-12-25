import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, X } from 'lucide-react';
import {
  DEFAULT_STUDENT_PROFILE,
  DEMO_COURSE_ID_PREFIX,
  DEMO_COURSES,
  DEMO_SCHEDULED_IDS,
  INITIAL_COURSES,
} from './data/mockData';
import {
  type CachedCoursePlanSnapshot,
  isTransientNetworkError,
  readCachedCoursePlan,
  readSelectedSemester,
  writeCachedCoursePlan,
  writeSelectedSemester,
} from './lib/coursePlanCache';
import {
  type CoursePlanPayload,
  deleteCourseFromApi,
  loadCoursePlan,
  seedCoursesFromInitial,
  upsertCoursesToApi,
} from './lib/coursesApi';
import { Course, FilterState, RoleMode } from './types/course';
import {
  checkCourseEligibility,
  DAY_LABELS,
  findScheduleConflicts,
  formatConflictOverlaps,
  formatScheduleText,
  getSemesterLabel,
  matchesSearchAndFilters,
  normalizeSemesterCode,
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
  const initialSemesterRef = useRef<string | null>(null);
  if (initialSemesterRef.current === null) {
    initialSemesterRef.current = readSelectedSemester();
  }
  const initialSemester = initialSemesterRef.current;

  const initialCacheRef = useRef<CachedCoursePlanSnapshot | null | undefined>(
    undefined
  );
  if (initialCacheRef.current === undefined) {
    initialCacheRef.current = readCachedCoursePlan(initialSemester);
  }
  const cachedSnapshot = initialCacheRef.current;

  const initialFallbackCourses =
    initialSemester === 'demo' ? DEMO_COURSES : INITIAL_COURSES;
  const initialFallbackScheduledIds =
    initialSemester === 'demo' ? DEMO_SCHEDULED_IDS : [];

  const [semester, setSemester] = useState(initialSemester);
  const [roleMode, setRoleMode] = useState<RoleMode>('student');
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [courses, setCourses] = useState<Course[]>(
    cachedSnapshot?.payload.courses ??
      (initialSemester === 'demo' ? initialFallbackCourses : [])
  );
  const [scheduledIds, setScheduledIds] = useState<string[]>(
    cachedSnapshot?.payload.scheduledIds ?? initialFallbackScheduledIds
  );
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [showWeekend, setShowWeekend] = useState(
    Boolean(cachedSnapshot?.payload.showWeekend)
  );
  const [showNightPeriods, setShowNightPeriods] = useState(
    Boolean(cachedSnapshot?.payload.showNightPeriods)
  );

  // /api/courses 背景同步狀態（快取優先，依學期獨立同步）
  const [isLoadingPlan, setIsLoadingPlan] = useState(false);
  const [isSavingPlan, setIsSavingPlan] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{
    type: 'error' | 'warning';
    message: string;
    detail?: string;
    canRetryLoad?: boolean;
    canSeedInitial?: boolean;
    canRetrySave?: boolean;
  } | null>(null);
  const hasCacheRef = useRef(Boolean(cachedSnapshot));
  const loadSeqRef = useRef(0);
  const isMountedRef = useRef(true);
  const canWriteRemoteRef = useRef(false);
  const latestCoursesRef = useRef<Course[]>(
    cachedSnapshot?.payload.courses ??
      (initialSemester === 'demo' ? initialFallbackCourses : [])
  );
  const latestPlanStateRef = useRef<CoursePlanPayload>({
    semester: initialSemester,
    courses:
      cachedSnapshot?.payload.courses ??
      (initialSemester === 'demo' ? initialFallbackCourses : []),
    scheduledIds:
      cachedSnapshot?.payload.scheduledIds ?? initialFallbackScheduledIds,
    showWeekend: Boolean(cachedSnapshot?.payload.showWeekend),
    showNightPeriods: Boolean(cachedSnapshot?.payload.showNightPeriods),
  });
  const pendingAdminActionRef = useRef<
    | { kind: 'upsert'; courses: Course[]; semester: string }
    | { kind: 'delete'; courseId: string; semester: string }
    | { kind: 'seed'; semester: string }
    | null
  >(null);
  const saveSeqRef = useRef(0);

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

  const buildPlanPayload = useCallback(
    (overrides?: Partial<CoursePlanPayload>): CoursePlanPayload => ({
      semester: overrides?.semester ?? semester,
      courses: overrides?.courses ?? courses,
      scheduledIds: overrides?.scheduledIds ?? scheduledIds,
      showWeekend: overrides?.showWeekend ?? showWeekend,
      showNightPeriods: overrides?.showNightPeriods ?? showNightPeriods,
    }),
    [semester, courses, scheduledIds, showWeekend, showNightPeriods]
  );

  // 學生端個人預排設定（semester / scheduledIds / 顯示切換）同步保存在 localStorage 快取
  const persistLocalPlan = useCallback((payload: CoursePlanPayload) => {
    latestCoursesRef.current = payload.courses;
    latestPlanStateRef.current = payload;
    writeCachedCoursePlan(payload, new Date().toISOString());
    hasCacheRef.current = true;
  }, []);

  const runAdminMutation = useCallback(
    async (
      action:
        | { kind: 'upsert'; courses: Course[]; semester: string }
        | { kind: 'delete'; courseId: string; semester: string }
        | { kind: 'seed'; semester: string },
      nextLocalPayload: CoursePlanPayload
    ) => {
      pendingAdminActionRef.current = action;
      persistLocalPlan(nextLocalPayload);

      if (!canWriteRemoteRef.current && action.kind !== 'seed') {
        setSyncNotice({
          type: 'warning',
          message:
            '尚未成功連線讀取雲端課程 API（/api/courses），課程變更暫存於本機快取。請先按「重新載入」。',
          canRetryLoad: true,
        });
        return;
      }

      const seq = ++saveSeqRef.current;
      setIsSavingPlan(true);

      const result =
        action.kind === 'seed'
          ? await seedCoursesFromInitial(
              action.semester === 'demo' ? DEMO_COURSES : INITIAL_COURSES,
              action.semester
            )
          : action.kind === 'delete'
          ? await deleteCourseFromApi(action.courseId, action.semester)
          : await upsertCoursesToApi(action.courses, action.semester);

      if (!isMountedRef.current || seq !== saveSeqRef.current) return;
      setIsSavingPlan(false);

      if (!result.ok) {
        const transient =
          result.isTransient || isTransientNetworkError(result.message);
        setSyncNotice({
          type: transient ? 'warning' : 'error',
          message: transient
            ? '目前無法連線雲端同步（變更已暫存於本機快取），恢復連線後可按「重試同步」。'
            : result.message,
          detail: transient ? result.message : undefined,
          canRetrySave: true,
        });
        return;
      }

      writeCachedCoursePlan(nextLocalPayload, result.updatedAt);
      hasCacheRef.current = true;
      canWriteRemoteRef.current = true;
      pendingAdminActionRef.current = null;
      setSyncNotice(null);
    },
    [persistLocalPlan]
  );

  const hydrateFromApi = useCallback(async (targetSemester: string) => {
    const code = normalizeSemesterCode(targetSemester);
    const seq = ++loadSeqRef.current;
    setIsLoadingPlan(true);

    const result = await loadCoursePlan(code);
    if (!isMountedRef.current || seq !== loadSeqRef.current) return;

    if (result.status === 'ok') {
      const validIds = new Set(result.courses.map((c) => c.id));
      const cachedForSem = readCachedCoursePlan(code);
      const currentPlan = latestPlanStateRef.current;
      const baseScheduledIds =
        currentPlan.semester === code
          ? currentPlan.scheduledIds
          : cachedForSem?.payload.scheduledIds ?? [];
      const mergedScheduledIds = baseScheduledIds.filter(
        (id) => validIds.has(id) && (code === 'demo' || !id.startsWith(DEMO_COURSE_ID_PREFIX))
      );
      const nextPayload: CoursePlanPayload = {
        semester: code,
        courses: result.courses,
        scheduledIds: mergedScheduledIds,
        showWeekend:
          currentPlan.semester === code
            ? currentPlan.showWeekend
            : Boolean(cachedForSem?.payload.showWeekend),
        showNightPeriods:
          currentPlan.semester === code
            ? currentPlan.showNightPeriods
            : Boolean(cachedForSem?.payload.showNightPeriods),
      };

      setCourses(result.courses);
      setScheduledIds(mergedScheduledIds);
      latestCoursesRef.current = result.courses;
      latestPlanStateRef.current = nextPayload;
      writeCachedCoursePlan(nextPayload, result.updatedAt);
      hasCacheRef.current = true;
      canWriteRemoteRef.current = true;
      pendingAdminActionRef.current = null;
      setSyncNotice(
        result.semesterColumnMissing
          ? {
              type: 'warning',
              message:
                '資料庫 courses 尚未新增 semester 欄位（目前以 1151 相容模式讀取既有資料）。請執行 sql/neon_add_semester_and_demo.sql 以完整啟用多學期隔離。',
              canRetryLoad: true,
            }
          : null
      );
      setIsLoadingPlan(false);
      return;
    }

    if (result.status === 'empty') {
      if (result.semesterColumnMissing) {
        canWriteRemoteRef.current = false;
        const fallbackCourses = code === 'demo' ? DEMO_COURSES : [];
        const fallbackScheduled = code === 'demo' ? DEMO_SCHEDULED_IDS : [];
        setCourses(fallbackCourses);
        setScheduledIds(fallbackScheduled);
        latestCoursesRef.current = fallbackCourses;
        latestPlanStateRef.current = {
          ...latestPlanStateRef.current,
          semester: code,
          courses: fallbackCourses,
          scheduledIds: fallbackScheduled,
        };
        setSyncNotice({
          type: 'warning',
          message:
            code === 'demo'
              ? '資料庫 courses 尚未新增 semester 欄位，目前先以內建示範課程（demo-）預覽。請執行 sql/neon_add_semester_and_demo.sql 安全補齊欄位與匯入示範資料（不會影響既有 1151 資料）。'
              : '資料庫 courses 尚未新增 semester 欄位，為避免混入 1151 資料，此學期暫顯示空白。請先執行 sql/neon_add_semester_and_demo.sql。',
          canRetryLoad: true,
        });
        setIsLoadingPlan(false);
        return;
      }

      canWriteRemoteRef.current = true;
      const nextCourses = code === 'demo' ? DEMO_COURSES : [];
      const nextScheduled = code === 'demo' ? DEMO_SCHEDULED_IDS : [];
      setCourses(nextCourses);
      setScheduledIds(nextScheduled);
      latestCoursesRef.current = nextCourses;
      latestPlanStateRef.current = {
        ...latestPlanStateRef.current,
        semester: code,
        courses: nextCourses,
        scheduledIds: nextScheduled,
      };
      setSyncNotice({
        type: 'warning',
        message:
          code === 'demo'
            ? '資料庫中尚無「示範」（demo）學期資料，目前暫以內建示範課程預覽。可點選「寫入示範課程」以 demo- 前綴安全匯入（不會影響 1151 資料）。'
            : `雲端課程資料庫（${getSemesterLabel(code)}）目前尚無課程資料。`,
        canSeedInitial: code === 'demo',
        canRetryLoad: true,
      });
      setIsLoadingPlan(false);
      return;
    }

    // error：保留目前學期快取，絕不混入其他學期或阻斷整頁
    canWriteRemoteRef.current = false;
    const transient =
      result.isTransient || isTransientNetworkError(result.message);
    setSyncNotice({
      type: transient ? 'warning' : 'error',
      message: transient
        ? hasCacheRef.current
          ? '目前無法連線雲端同步（已顯示本機快取），可按重新載入'
          : code === 'demo'
          ? '目前無法連線雲端同步（已顯示內建示範資料），可按重新載入'
          : '目前無法連線雲端同步，可按重新載入'
        : result.message,
      detail: transient ? result.message : undefined,
      canRetryLoad: true,
    });
    setIsLoadingPlan(false);
  }, []);

  const handleManualSeedCourses = useCallback(async () => {
    const code = normalizeSemesterCode(semester);
    const seedList = code === 'demo' ? DEMO_COURSES : INITIAL_COURSES;
    const defaultIds = code === 'demo' ? DEMO_SCHEDULED_IDS : [];
    const validIds = new Set(seedList.map((c) => c.id));
    const currentPlan = latestPlanStateRef.current;
    const filteredExisting = currentPlan.scheduledIds.filter((id) =>
      validIds.has(id)
    );
    const nextScheduledIds =
      filteredExisting.length > 0 ? filteredExisting : defaultIds;
    const seedPayload: CoursePlanPayload = {
      semester: code,
      courses: seedList,
      scheduledIds: nextScheduledIds,
      showWeekend: currentPlan.showWeekend,
      showNightPeriods: currentPlan.showNightPeriods,
    };
    setCourses(seedList);
    setScheduledIds(nextScheduledIds);
    await runAdminMutation({ kind: 'seed', semester: code }, seedPayload);
  }, [runAdminMutation, semester]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    void hydrateFromApi(semester);
  }, [semester, hydrateFromApi]);

  const handleSemesterChange = (nextSemester: string) => {
    const code = normalizeSemesterCode(nextSemester);
    if (code === semester) return;

    const cachedTarget = readCachedCoursePlan(code);
    const nextCourses =
      cachedTarget?.payload.courses ?? (code === 'demo' ? DEMO_COURSES : []);
    // 切換至不同學期時，一律清掉殘留的示範預排 ID（demo-），並只保留該學期自身合法 ID
    const validTargetIds = new Set(nextCourses.map((c) => c.id));
    const rawTargetScheduled =
      cachedTarget?.payload.scheduledIds ??
      (code === 'demo' ? DEMO_SCHEDULED_IDS : []);
    const nextScheduledIds = rawTargetScheduled.filter(
      (id) =>
        validTargetIds.has(id) &&
        (code === 'demo' || !id.startsWith(DEMO_COURSE_ID_PREFIX))
    );
    const nextShowWeekend = Boolean(cachedTarget?.payload.showWeekend);
    const nextShowNightPeriods = Boolean(cachedTarget?.payload.showNightPeriods);

    hasCacheRef.current = Boolean(cachedTarget);
    canWriteRemoteRef.current = false;
    pendingAdminActionRef.current = null;
    latestCoursesRef.current = nextCourses;
    latestPlanStateRef.current = {
      semester: code,
      courses: nextCourses,
      scheduledIds: nextScheduledIds,
      showWeekend: nextShowWeekend,
      showNightPeriods: nextShowNightPeriods,
    };

    writeSelectedSemester(code);
    setSemester(code);
    setCourses(nextCourses);
    setScheduledIds(nextScheduledIds);
    setShowWeekend(nextShowWeekend);
    setShowNightPeriods(nextShowNightPeriods);
    setAlertMessage(null);
    setSyncNotice(null);
    setSyllabusCourse(null);
  };

  const handleToggleWeekend = () => {
    const next = !showWeekend;
    setShowWeekend(next);
    persistLocalPlan(buildPlanPayload({ showWeekend: next }));
  };

  const handleToggleNightPeriods = () => {
    const next = !showNightPeriods;
    setShowNightPeriods(next);
    persistLocalPlan(buildPlanPayload({ showNightPeriods: next }));
  };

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
    const nextScheduledIds = [...scheduledIds, course.id];
    const nextShowWeekend =
      showWeekend || course.schedule.some((s) => s.day === 6 || s.day === 7);
    const nextShowNightPeriods =
      showNightPeriods || course.schedule.some((s) => s.periods.some((p) => p >= 11));

    setScheduledIds(nextScheduledIds);
    if (nextShowWeekend !== showWeekend) setShowWeekend(nextShowWeekend);
    if (nextShowNightPeriods !== showNightPeriods) {
      setShowNightPeriods(nextShowNightPeriods);
    }
    persistLocalPlan(
      buildPlanPayload({
        scheduledIds: nextScheduledIds,
        showWeekend: nextShowWeekend,
        showNightPeriods: nextShowNightPeriods,
      })
    );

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
    const nextScheduledIds = scheduledIds.includes(target.id)
      ? scheduledIds
      : [...scheduledIds, target.id];
    const nextShowWeekend =
      showWeekend || target.schedule.some((s) => s.day === 6 || s.day === 7);
    const nextShowNightPeriods =
      showNightPeriods || target.schedule.some((s) => s.periods.some((p) => p >= 11));

    setScheduledIds(nextScheduledIds);
    if (nextShowWeekend !== showWeekend) setShowWeekend(nextShowWeekend);
    if (nextShowNightPeriods !== showNightPeriods) {
      setShowNightPeriods(nextShowNightPeriods);
    }
    persistLocalPlan(
      buildPlanPayload({
        scheduledIds: nextScheduledIds,
        showWeekend: nextShowWeekend,
        showNightPeriods: nextShowNightPeriods,
      })
    );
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
    const nextScheduledIds = scheduledIds.filter((id) => id !== courseId);
    setScheduledIds(nextScheduledIds);
    persistLocalPlan(buildPlanPayload({ scheduledIds: nextScheduledIds }));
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
    persistLocalPlan(buildPlanPayload({ scheduledIds: [] }));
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

  // 管理者操作處理：透過 /api/courses 依目前學期同步寫入 5 張正規化資料表
  const ensureSemesterCourse = (course: Course): Course => ({
    ...course,
    id:
      semester === 'demo' && !course.id.startsWith(DEMO_COURSE_ID_PREFIX)
        ? `${DEMO_COURSE_ID_PREFIX}${course.id}`
        : course.id,
    semester,
  });

  const handleAdminAddCourse = (newCourse: Course) => {
    const scoped = ensureSemesterCourse(newCourse);
    const nextCourses = [scoped, ...courses];
    setCourses(nextCourses);
    void runAdminMutation(
      { kind: 'upsert', courses: [scoped], semester },
      buildPlanPayload({ courses: nextCourses })
    );
  };

  const handleAdminUpdateCourse = (updated: Course) => {
    const scoped = ensureSemesterCourse(updated);
    const nextCourses = courses.map((c) => (c.id === scoped.id ? scoped : c));
    setCourses(nextCourses);
    void runAdminMutation(
      { kind: 'upsert', courses: [scoped], semester },
      buildPlanPayload({ courses: nextCourses })
    );
  };

  const handleAdminDeleteConfirmed = () => {
    if (!courseToDelete) return;
    const idToRemove = courseToDelete.id;
    const nextCourses = courses.filter((c) => c.id !== idToRemove);
    const nextScheduledIds = scheduledIds.filter((id) => id !== idToRemove);
    setCourses(nextCourses);
    setScheduledIds(nextScheduledIds);
    setCourseToDelete(null);
    void runAdminMutation(
      { kind: 'delete', courseId: idToRemove, semester },
      buildPlanPayload({ courses: nextCourses, scheduledIds: nextScheduledIds })
    );
  };

  const handleBatchImportCourses = (imported: Course[]) => {
    const scopedList = imported.map(ensureSemesterCourse);
    const nextCourses = [...scopedList, ...courses];
    setCourses(nextCourses);
    void runAdminMutation(
      { kind: 'upsert', courses: scopedList, semester },
      buildPlanPayload({ courses: nextCourses })
    );
  };

  const printDays = showWeekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5];
  const printPeriods = showNightPeriods
    ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
    : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopNav
        semester={semester}
        onSemesterChange={handleSemesterChange}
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

      <main className="no-print flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
        {syncNotice && (
          <div
            role="alert"
            className={`px-4 py-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-3 ${
              syncNotice.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  syncNotice.type === 'error' ? 'text-red-600' : 'text-amber-600'
                }`}
                aria-hidden="true"
              />
              <div className="leading-relaxed space-y-0.5 min-w-0">
                <p>{syncNotice.message}</p>
                {syncNotice.detail && (
                  <p className="text-[11px] opacity-80 font-mono break-all">
                    詳細原因：{syncNotice.detail}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {syncNotice.canSeedInitial && (
                <button
                  type="button"
                  onClick={() => void handleManualSeedCourses()}
                  disabled={isSavingPlan || isLoadingPlan}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] cursor-pointer disabled:opacity-50"
                >
                  <span>{semester === 'demo' ? '寫入示範課程' : '寫入預設課程'}</span>
                </button>
              )}
              {syncNotice.canRetryLoad && (
                <button
                  type="button"
                  onClick={() => void hydrateFromApi(semester)}
                  disabled={isLoadingPlan}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium bg-white border border-slate-300 rounded-md text-slate-800 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>重新載入</span>
                </button>
              )}
              {syncNotice.canRetrySave && pendingAdminActionRef.current && (
                <button
                  type="button"
                  onClick={() => {
                    if (pendingAdminActionRef.current) {
                      void runAdminMutation(
                        pendingAdminActionRef.current,
                        latestPlanStateRef.current
                      );
                    }
                  }}
                  disabled={isSavingPlan}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>重試同步</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSyncNotice(null)}
                aria-label="關閉同步提示"
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {(isLoadingPlan || isSavingPlan) && (
          <div
            role="status"
            aria-live="polite"
            className="px-3.5 py-2 rounded-md bg-blue-50 border border-blue-200 text-[#0F294A] text-xs inline-flex items-center gap-2"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
            <span>
              {isSavingPlan
                ? '正在透過 /api/courses 同步課程變更…'
                : '正在背景同步雲端課程與課表資料…'}
            </span>
          </div>
        )}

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
            onToggleWeekend={handleToggleWeekend}
            showNightPeriods={showNightPeriods}
            onToggleNightPeriods={handleToggleNightPeriods}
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
            透過 /api/courses 串接 5 張正規化課程資料表（搭配本機 localStorage 快取）
          </span>
        </div>
      </footer>

      {/* 專用 A4 列印視圖（僅於列印時顯示） */}
      <div className="hidden print:block p-2 text-slate-900">
        <div className="flex items-baseline justify-between border-b-2 border-slate-800 pb-2 mb-3">
          <div>
            <h2 className="text-lg font-bold">
              國立臺北護理健康大學 — {getSemesterLabel(semester)} 預選課表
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
