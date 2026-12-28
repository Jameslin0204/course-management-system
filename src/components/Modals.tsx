import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Printer,
  RefreshCw,
  Send,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import {
  Course,
  RoleMode,
  StudentProfile,
  SyncOutcomeItem,
} from '../types/course';
import { DEMO_ACCOUNTS } from '../data/mockData';
import {
  checkCourseEligibility,
  DAY_LABELS,
  formatScheduleText,
  getSemesterLabel,
  PERIOD_TIMES,
  sanitizeText,
} from '../utils/sanitize';

/* 1. iClass 詳細課程大綱彈窗 */
interface SyllabusModalProps {
  course: Course | null;
  studentProfile: StudentProfile;
  isScheduled?: boolean;
  onRemoveFromSchedule?: (courseId: string) => void;
  onClose: () => void;
}

export const SyllabusModal: React.FC<SyllabusModalProps> = ({
  course,
  studentProfile,
  isScheduled = false,
  onRemoveFromSchedule,
  onClose,
}) => {
  if (!course) return null;
  const elig = checkCourseEligibility(
    course,
    studentProfile.completedCourses.map((c) => c.code)
  );

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="syllabus-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-lg">
        <div className="bg-[#0F294A] text-white px-5 py-4 flex items-start justify-between gap-4 rounded-t-lg">
          <div>
            <div className="text-xs font-mono text-slate-300">
              iClass 課程大綱模擬 · {course.code} · {course.category}
            </div>
            <h3 id="syllabus-title" className="text-lg font-bold mt-0.5">
              {course.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉課程大綱"
            className="p-1 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-sm">
          {/* 基本開課資訊 */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs">
            <div>
              <span className="text-slate-500 block">部別 / 學制 / 年級</span>
              <span className="font-semibold text-slate-900">
                {course.division} · {course.programType} · {course.grade}年級
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">系所 / 課別</span>
              <span className="font-semibold text-slate-900">
                {course.department} · {course.courseType}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">開課班級</span>
              <span className="font-semibold text-slate-900">
                {course.className}（<span className="font-mono">{course.classCode}</span>）
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">授課教師</span>
              <span className="font-semibold text-slate-900">
                {course.instructor}（<span className="font-mono">{course.instructorCode}</span>）
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">上課時間</span>
              <span className="font-semibold text-slate-900">
                {formatScheduleText(course.schedule)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">教室 / 學分</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {course.room.trim() || '教室未定'} · {course.credits} 學分
              </span>
            </div>
            <div className="col-span-2 sm:col-span-3 pt-1 border-t border-slate-200 flex flex-wrap gap-x-6 gap-y-1">
              <span>
                <span className="text-slate-500">修課人數：</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {elig.quotaStatus === 'unknown'
                    ? course.enrolled > 0
                      ? `已選 ${course.enrolled} 名（名額未設定）`
                      : '名額未設定'
                    : elig.quotaStatus === 'full'
                    ? `已選 ${course.enrolled} / ${course.capacity} 名（名額已滿 · 候補 ${course.waitlistCount} 人）`
                    : `已選 ${course.enrolled} / ${course.capacity} 名（剩餘 ${elig.remainingSeats} 名）`}
                </span>
              </span>
              {course.specialFlags.length > 0 && (
                <span>
                  <span className="text-slate-500">課程屬性：</span>
                  <span className="font-semibold text-[#0F294A]">
                    {course.specialFlags.join(' · ')}
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* 先修檢核狀態 */}
          <div
            className={`p-3 rounded-md border text-xs flex items-start gap-2 ${
              elig.isEligible
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {elig.isEligible ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-bold">
                {elig.isEligible
                  ? '符合先修資格'
                  : '先修未達（擋修警示）'}
              </p>
              <p className="mt-0.5">
                {course.prerequisites.length === 0
                  ? '本課程無先修科目限制。'
                  : `先修科目要求：${course.prerequisites
                      .map((p) => `${p.code} ${p.name}`)
                      .join('、')}${
                      elig.missingPrereqs.length > 0
                        ? `（目前尚缺：${elig.missingPrereqs
                            .map((m) => `${m.code} ${m.name}`)
                            .join('、')}）`
                        : '（您皆已修畢）'
                    }`}
              </p>
            </div>
          </div>

          {/* 教學目標與教材 */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-[#0F294A] uppercase tracking-wide">
              教學目標
            </h4>
            <p className="text-xs text-slate-700 leading-relaxed">
              {course.syllabus.objectives}
            </p>
            <p className="text-xs text-slate-600">
              <strong className="text-slate-800">指定教材：</strong>
              {course.syllabus.textbook}
            </p>
          </div>

          {/* 評分重點 */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-[#0F294A]">評分比重與重點</h4>
              <span className="text-[11px] text-slate-500">
                {course.syllabus.evaluationNote}
              </span>
            </div>
            <div className="space-y-2">
              {course.syllabus.grading.map((item, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-700">{item.label}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {item.weight}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0F294A]"
                      style={{ width: `${item.weight}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 每週進度概要 */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-[#0F294A]">每週教學進度概要</h4>
            <div className="border border-slate-200 rounded-md divide-y divide-slate-200 text-xs">
              {course.syllabus.weeklyOutline.map((wk, idx) => (
                <div key={idx} className="p-2.5 flex flex-col sm:flex-row sm:gap-4">
                  <span className="font-mono font-semibold text-slate-600 shrink-0 w-24">
                    {wk.week}
                  </span>
                  <span className="text-slate-800">{wk.topic}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2">
          {isScheduled && onRemoveFromSchedule && (
            <button
              type="button"
              onClick={() => onRemoveFromSchedule(course.id)}
              className="px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 cursor-pointer"
            >
              移出週課表
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] cursor-pointer"
          >
            關閉視窗
          </button>
        </div>
      </div>
    </div>
  );
};

/* 2. 學生 e-Portfolio 先修紀錄彈窗 */
interface PortfolioModalProps {
  isOpen: boolean;
  studentProfile: StudentProfile;
  onClose: () => void;
}

export const PortfolioModal: React.FC<PortfolioModalProps> = ({
  isOpen,
  studentProfile,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="portfolio-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-lg">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 id="portfolio-title" className="text-base font-bold text-slate-900">
              學生 e-Portfolio 先修課程紀錄（模擬資料）
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {studentProfile.name}（{studentProfile.studentId}）·{' '}
              {studentProfile.department} {studentProfile.gradeLevel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed">
            系統於預排選課時會自動比對下列已修畢基礎科目，作為判斷課程「符合資格」或「先修未達（擋修警示）」之依據。
          </p>

          <div className="border border-slate-200 rounded-md overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">課號</th>
                  <th className="py-2 px-3 font-semibold">課程名稱</th>
                  <th className="py-2 px-3 font-semibold">修課學期</th>
                  <th className="py-2 px-3 font-semibold text-right">學分</th>
                  <th className="py-2 px-3 font-semibold text-right">成績</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {studentProfile.completedCourses.map((rec) => (
                  <tr key={rec.code}>
                    <td className="py-2 px-3 font-mono font-semibold text-[#0F294A]">
                      {rec.code}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900">{rec.name}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-600">
                      {rec.semester}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {rec.credits}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700">
                      {rec.grade}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-amber-900">
            <strong>尚未修畢之常見先修課程：</strong>
            <span className="ml-1">
              NUR204 藥理學、NUR208 病理學（若預選進階課程如 NUR312、NUR315 將顯示擋修警示）。
            </span>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] cursor-pointer"
          >
            關閉
          </button>
        </div>
      </div>
    </div>
  );
};

/* 3. 模擬登入對話框（含表單輸入防呆驗證） */
interface LoginModalProps {
  isOpen: boolean;
  targetRole: RoleMode;
  onClose: () => void;
  onLoginSuccess: (role: RoleMode) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  targetRole,
  onClose,
  onLoginSuccess,
}) => {
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<RoleMode>(targetRole);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanAcc = sanitizeText(account);
    const cleanPwd = sanitizeText(password);

    if (!cleanAcc) {
      setErrorMsg('請輸入學號或管理者帳號，不可空白。');
      return;
    }
    if (!/^[a-zA-Z0-9_\-]{4,20}$/.test(cleanAcc)) {
      setErrorMsg('帳號格式無效：僅允許 4–20 碼英數字或底線。');
      return;
    }
    if (cleanPwd.length < 4) {
      setErrorMsg('密碼長度不可少於 4 個字元。');
      return;
    }

    const expected = DEMO_ACCOUNTS[selectedRole];
    if (cleanAcc !== expected.account || cleanPwd !== expected.password) {
      setErrorMsg('帳號或密碼錯誤，請確認所選身分的帳號與密碼是否正確。');
      return;
    }

    setErrorMsg(null);
    onLoginSuccess(selectedRole);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-lg">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 id="login-modal-title" className="text-base font-bold text-slate-900">
            校務系統模擬登入驗證
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉登入視窗"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed">
            此登入表單為前端原型防呆驗證示範，未連線至真實校務系統或儲存任何真實密碼。
          </p>

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded font-medium">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">
              登入身分選擇
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedRole('student');
                  setErrorMsg(null);
                }}
                className={`py-2 px-3 border rounded-md font-medium cursor-pointer ${
                  selectedRole === 'student'
                    ? 'bg-[#0F294A] text-white border-[#0F294A]'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                一般學生（護理系大三）
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedRole('admin');
                  setErrorMsg(null);
                }}
                className={`py-2 px-3 border rounded-md font-medium cursor-pointer ${
                  selectedRole === 'admin'
                    ? 'bg-[#0F294A] text-white border-[#0F294A]'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                課程管理者
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="login-account" className="block font-semibold text-slate-700 mb-1">
              學號 / 管理者帳號 *
            </label>
            <input
              id="login-account"
              type="text"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              placeholder="請輸入學號或管理者帳號"
              autoComplete="username"
              className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono focus:outline-none focus:border-[#0F294A]"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block font-semibold text-slate-700 mb-1">
              密碼 *
            </label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="請輸入密碼"
              autoComplete="current-password"
              className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0F294A]"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-2 font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] cursor-pointer"
            >
              驗證並登入
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* 4. 一鍵同步選課模擬結果彈窗 (FR-05) */
interface SyncResultModalProps {
  isOpen: boolean;
  scheduledCourses: Course[];
  studentProfile: StudentProfile;
  onClose: () => void;
  onOpenPrint: () => void;
}

export const SyncResultModal: React.FC<SyncResultModalProps> = ({
  isOpen,
  scheduledCourses,
  studentProfile,
  onClose,
  onOpenPrint,
}) => {
  const [phase, setPhase] = useState<'precheck' | 'success' | 'network_error'>('precheck');
  const [outcomes, setOutcomes] = useState<SyncOutcomeItem[]>([]);

  if (!isOpen) return null;

  const completedCodes = studentProfile.completedCourses.map((c) => c.code);
  const totalCredits = scheduledCourses.reduce((sum, c) => sum + c.credits, 0);

  const buildOutcomes = (): SyncOutcomeItem[] => {
    return scheduledCourses.map((course) => {
      const elig = checkCourseEligibility(course, completedCodes);
      if (!elig.isEligible) {
        return {
          course,
          status: 'blocked',
          reason: `先修未達（尚缺：${elig.missingPrereqs
            .map((p) => `${p.code} ${p.name}`)
            .join('、')}），系統已攔截並保留於待確認清單`,
        };
      }
      if (elig.quotaStatus === 'full') {
        return {
          course,
          status: 'waitlisted',
          reason: `課程名額已滿，已為您模擬登記候補`,
          waitlistOrder: course.waitlistCount + 1,
        };
      }
      return {
        course,
        status: 'enrolled',
        reason: '已成功同步至模擬選課清單（可修讀）',
      };
    });
  };

  const handleConfirmSync = () => {
    setOutcomes(buildOutcomes());
    setPhase('success');
  };

  const handleSimulateError = () => {
    setPhase('network_error');
  };

  const enrolledList = outcomes.filter((o) => o.status === 'enrolled');
  const waitlistedList = outcomes.filter((o) => o.status === 'waitlisted');
  const blockedList = outcomes.filter((o) => o.status === 'blocked');

  const blockedPrecheckCount = scheduledCourses.filter(
    (c) => !checkCourseEligibility(c, completedCodes).isEligible
  ).length;

  const handleCloseAndReset = () => {
    setPhase('precheck');
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-lg">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-[#0F294A]" aria-hidden="true" />
            <h3 id="sync-modal-title" className="text-base font-bold text-slate-900">
              一鍵同步選課模擬（FR-05）
            </h3>
          </div>
          <button
            type="button"
            onClick={handleCloseAndReset}
            aria-label="關閉同步視窗"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {phase === 'precheck' && (
            <>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
                <p className="font-bold text-slate-900">送出前即時檢核摘要</p>
                <p className="text-slate-600 tabular-nums">
                  本次預計同步 <strong>{scheduledCourses.length}</strong> 門課程，合計{' '}
                  <strong>{totalCredits}</strong> 學分（時段衝堂數：0 門）。
                </p>
                {totalCredits < studentProfile.minCredits && (
                  <p className="text-amber-700 font-semibold">
                    學分下限提醒：目前總學分（{totalCredits} 學分）低於每學期最低應修下限（{studentProfile.minCredits} 學分）。
                  </p>
                )}
                {totalCredits > studentProfile.maxCredits && (
                  <p className="text-red-700 font-semibold">
                    學分上限警示：目前總學分（{totalCredits} 學分）已超過每學期修課上限（{studentProfile.maxCredits} 學分），請調整課表或依規定申請超修。
                  </p>
                )}
                {blockedPrecheckCount > 0 && (
                  <p className="text-red-700 font-semibold">
                    注意：清單內含 {blockedPrecheckCount} 門「先修未達（擋修警示）」課程，同步後將自動歸類至「待確認／無法加選清單」。
                  </p>
                )}
              </div>

              <div className="border border-slate-200 rounded-md divide-y divide-slate-200 max-h-60 overflow-y-auto">
                {scheduledCourses.map((c) => {
                  const elig = checkCourseEligibility(c, completedCodes);
                  return (
                    <div
                      key={c.id}
                      className="p-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <span className="font-mono font-semibold text-[#0F294A]">
                          {c.code}
                        </span>{' '}
                        <span className="font-semibold text-slate-900">{c.name}</span>
                        <div className="text-slate-500 mt-0.5">
                          {formatScheduleText(c.schedule)} · {c.credits} 學分
                        </div>
                      </div>
                      {!elig.isEligible ? (
                        <span className="text-red-700 font-semibold shrink-0">
                          擋修警示
                        </span>
                      ) : elig.quotaStatus === 'full' ? (
                        <span className="text-amber-700 font-medium shrink-0">
                          將登記候補
                        </span>
                      ) : (
                        <span className="text-emerald-700 font-medium shrink-0">
                          可正常加選
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleSimulateError}
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 cursor-pointer"
                >
                  <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>測試連線異常暫存保護</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCloseAndReset}
                    className="px-4 py-2 font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    取消返回
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmSync}
                    className="px-4 py-2 font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] cursor-pointer"
                  >
                    確認執行模擬同步
                  </button>
                </div>
              </div>
            </>
          )}

          {phase === 'success' && (
            <>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-slate-900 text-sm">
                    模擬選課同步完成
                  </p>
                  <p className="text-slate-600 mt-0.5 tabular-nums">
                    成功加選 {enrolledList.length} 門 · 候補登記 {waitlistedList.length} 門 · 待確認／擋修 {blockedList.length} 門
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleCloseAndReset();
                    onOpenPrint();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-[#0F294A] bg-white border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>前往列印課表</span>
                </button>
              </div>

              {enrolledList.length > 0 && (
                <div className="border border-emerald-200 bg-emerald-50/70 rounded-md p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>成功加選清單（{enrolledList.length} 門）</span>
                  </div>
                  <ul className="space-y-1.5 text-emerald-950">
                    {enrolledList.map(({ course }) => (
                      <li key={course.id} className="flex justify-between gap-2">
                        <span>
                          <span className="font-mono font-semibold">{course.code}</span>{' '}
                          {course.name}（{formatScheduleText(course.schedule)}）
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {course.credits} 學分
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {waitlistedList.length > 0 && (
                <div className="border border-amber-200 bg-amber-50/70 rounded-md p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-amber-800">
                    <Clock className="w-4 h-4" />
                    <span>候補登記清單（{waitlistedList.length} 門）</span>
                  </div>
                  <ul className="space-y-1.5 text-amber-950">
                    {waitlistedList.map(({ course, waitlistOrder }) => (
                      <li key={course.id} className="flex justify-between gap-2">
                        <span>
                          <span className="font-mono font-semibold">{course.code}</span>{' '}
                          {course.name}
                        </span>
                        <span className="font-semibold tabular-nums shrink-0">
                          模擬候補順位第 {waitlistOrder} 位
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {blockedList.length > 0 && (
                <div className="border border-red-200 bg-red-50/70 rounded-md p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-red-800">
                    <ShieldAlert className="w-4 h-4" />
                    <span>待確認／擋修未送出清單（{blockedList.length} 門）</span>
                  </div>
                  <ul className="space-y-1.5 text-red-950">
                    {blockedList.map(({ course, reason }) => (
                      <li key={course.id}>
                        <span className="font-mono font-semibold">{course.code}</span>{' '}
                        {course.name} — {reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={handleCloseAndReset}
                  className="px-4 py-2 font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] cursor-pointer"
                >
                  完成並關閉
                </button>
              </div>
            </>
          )}

          {phase === 'network_error' && (
            <div className="space-y-4">
              <div className="p-4 bg-red-50 border border-red-200 rounded-md flex items-start gap-3">
                <WifiOff className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-1.5 text-red-950">
                  <p className="font-bold text-sm">
                    模擬系統連線異常：校務選課主機回應逾時
                  </p>
                  <p className="leading-relaxed">
                    <strong>已啟動前端暫存保護提示：</strong>
                    您目前預排之 {scheduledCourses.length} 門課程（合計 {totalCredits} 學分）與選課清單已完整保留於目前工作區狀態中，不會因同步中斷而遺失。
                  </p>
                  <p className="text-red-800">
                    建議您稍後重新點擊「重試同步」，或先使用「簡易列印」保存課表備份。
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleCloseAndReset();
                    onOpenPrint();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>先列印課表備份</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSync}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>重新嘗試同步</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* 5. 匯出課表／簡易列印預覽彈窗 */
interface PrintExportModalProps {
  isOpen: boolean;
  semester: string;
  studentProfile: StudentProfile;
  scheduledCourses: Course[];
  showWeekend: boolean;
  showNightPeriods: boolean;
  onClose: () => void;
}

export const PrintExportModal: React.FC<PrintExportModalProps> = ({
  isOpen,
  semester,
  studentProfile,
  scheduledCourses,
  showWeekend,
  showNightPeriods,
  onClose,
}) => {
  if (!isOpen) return null;

  const days = showWeekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5];
  const periods = showNightPeriods
    ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
    : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const totalCredits = scheduledCourses.reduce((sum, c) => sum + c.credits, 0);

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-lg">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 id="print-modal-title" className="text-base font-bold text-slate-900">
              匯出課表與簡易列印預覽
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {getSemesterLabel(semester)} · {studentProfile.name}（{studentProfile.studentId}）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉列印預覽"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-md p-3 text-xs">
            <span className="text-slate-700">
              共計 <strong>{scheduledCourses.length}</strong> 門課程，總學分{' '}
              <strong className="font-mono">{totalCredits}</strong> 學分（列印時將自動套用乾淨 A4 橫式排版）
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={scheduledCourses.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] disabled:opacity-40 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>立即列印 / 另存 PDF</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-300 rounded">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 py-2 px-2 text-left w-24">
                    節次
                  </th>
                  {days.map((d) => (
                    <th key={d} className="border border-slate-300 py-2 px-2 text-center">
                      {DAY_LABELS[d]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {periods.map((p) => (
                  <tr key={p}>
                    <td className="border border-slate-300 py-1.5 px-2 bg-slate-50 font-mono">
                      第 {p} 節
                      <div className="text-[10px] text-slate-500">{PERIOD_TIMES[p]}</div>
                    </td>
                    {days.map((d) => {
                      const matched = scheduledCourses.filter((c) =>
                        c.schedule.some((s) => s.day === d && s.periods.includes(p))
                      );
                      return (
                        <td key={d} className="border border-slate-300 p-1.5 align-top">
                          {matched.map((c) => (
                            <div key={c.id} className="leading-tight">
                              <div className="font-semibold text-slate-900">{c.name}</div>
                              <div className="text-[10px] text-slate-500">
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
          </div>
        </div>
      </div>
    </div>
  );
};

/* 6. 通用二次確認對話框 */
interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel,
  danger = true,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-lg p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${
              danger ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 id="confirm-modal-title" className="text-sm font-bold text-slate-900">
              {title}
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{message}</p>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-xs font-semibold text-white rounded-md cursor-pointer ${
              danger
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[#0F294A] hover:bg-[#1E3A5F]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
