import React from 'react';
import {
  BookOpenCheck,
  FileText,
  GraduationCap,
  LogIn,
  LogOut,
  Printer,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { RoleMode, StudentProfile } from '../types/course';
import { SEMESTER_OPTIONS } from '../utils/sanitize';

interface TopNavProps {
  semester: string;
  onSemesterChange: (semester: string) => void;
  totalCredits: number;
  scheduledCount: number;
  roleMode: RoleMode;
  isLoggedIn: boolean;
  studentProfile: StudentProfile;
  onOpenLogin: () => void;
  onLogout: () => void;
  onOpenPortfolio: () => void;
  onOpenExport: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  semester,
  onSemesterChange,
  totalCredits,
  scheduledCount,
  roleMode,
  isLoggedIn,
  studentProfile,
  onOpenLogin,
  onLogout,
  onOpenPortfolio,
  onOpenExport,
}) => {
  return (
    <div className="no-print">
      {/* 頂部校務深藍導覽列 */}
      <header className="bg-[#0F294A] text-white border-b border-[#1E3A5F]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* 區段 1：系統名稱 */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-white truncate">
              北護智慧課程預選與規劃系統
            </h1>
          </div>

          {/* 區段 2：學期選擇與即時學分 */}
          <div className="hidden md:flex items-center gap-6 shrink-0">
            <label className="flex items-center gap-2 text-sm text-slate-200 whitespace-nowrap">
              <span className="text-slate-300">學期</span>
              <select
                value={semester}
                onChange={(e) => onSemesterChange(e.target.value)}
                aria-label="選擇學期"
                className="bg-[#183861] text-white text-sm font-medium border border-white/20 rounded-md px-3 py-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                {SEMESTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="h-5 w-px bg-white/20" aria-hidden="true" />

            <div className="flex items-center gap-2 text-sm whitespace-nowrap">
              {!isLoggedIn ? (
                <span className="text-slate-300 text-xs">尚未登入系統</span>
              ) : roleMode === 'admin' ? (
                <span className="text-slate-200 text-xs font-medium">課務管理者模式</span>
              ) : (
                <>
                  <span className="text-slate-300">已排學分</span>
                  <span
                    className={`font-mono tabular-nums text-base font-semibold ${
                      totalCredits > studentProfile.maxCredits
                        ? 'text-red-300'
                        : totalCredits < studentProfile.minCredits
                        ? 'text-amber-300'
                        : 'text-white'
                    }`}
                  >
                    {totalCredits}
                  </span>
                  <span className="text-slate-300 text-xs tabular-nums">
                    學分（{scheduledCount} 門 · 限制 {studentProfile.minCredits}–{studentProfile.maxCredits}）
                  </span>
                </>
              )}
            </div>
          </div>

          {/* 區段 3：匯出課表主要操作 */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenExport}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white text-[#0F294A] rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>匯出課表</span>
            </button>
          </div>
        </div>

        {/* 行動版學期與學分列 */}
        <div className="md:hidden px-4 py-2.5 bg-[#0B203B] border-t border-white/10 flex items-center justify-between gap-3 text-xs">
          <select
            value={semester}
            onChange={(e) => onSemesterChange(e.target.value)}
            aria-label="選擇學期"
            className="bg-[#183861] text-white text-xs font-medium border border-white/20 rounded px-2.5 py-1.5 focus:outline-none"
          >
            {SEMESTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <div className="text-slate-200 whitespace-nowrap tabular-nums">
            {!isLoggedIn ? (
              <span className="text-slate-300">尚未登入系統</span>
            ) : roleMode === 'admin' ? (
              <span className="text-slate-200 font-medium">課務管理者模式</span>
            ) : (
              <>
                已排{' '}
                <strong
                  className={`font-mono text-sm ${
                    totalCredits > studentProfile.maxCredits
                      ? 'text-red-300'
                      : totalCredits < studentProfile.minCredits
                      ? 'text-amber-300'
                      : 'text-white'
                  }`}
                >
                  {totalCredits}
                </strong>{' '}
                / {studentProfile.minCredits}–{studentProfile.maxCredits} 學分 · {scheduledCount} 門
              </>
            )}
          </div>
        </div>
      </header>

      {/* 工作列：登入狀態提示與模擬角色切換（明確標示前端原型展示用途） */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* 登入身分與 e-Portfolio 狀態 */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {isLoggedIn ? (
              <>
                <div className="flex items-center gap-2 text-slate-800">
                  {roleMode === 'student' ? (
                    <UserCheck className="w-4 h-4 text-[#0F294A] shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-[#0F294A] shrink-0" aria-hidden="true" />
                  )}
                  <span className="font-semibold">
                    {roleMode === 'student'
                      ? `${studentProfile.name}（${studentProfile.studentId}）`
                      : '教務處課務組管理者（示範帳號）'}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-600">
                    {roleMode === 'student'
                      ? `${studentProfile.department} ${studentProfile.gradeLevel}`
                      : '全校課程資料維護權限（前端模擬）'}
                  </span>
                </div>

                {roleMode === 'student' && (
                  <button
                    type="button"
                    onClick={onOpenPortfolio}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F294A] hover:text-[#1E3A5F] underline underline-offset-4 cursor-pointer whitespace-nowrap"
                  >
                    <BookOpenCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>檢視 e-Portfolio 先修紀錄（{studentProfile.completedCourses.length} 門）</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>登出帳號</span>
                </button>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                  <UserX className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>目前為未登入訪客狀態（僅可瀏覽課程，預排選課與課程管理須先登入對應帳號）</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>立即登入系統</span>
                </button>
              </div>
            )}
          </div>

          {/* 權限狀態與原型安全性說明（一般學生登入後不顯示課程管理者切換介面） */}
          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>
                {isLoggedIn && roleMode === 'admin'
                  ? '目前為課程管理者視角（原型示範，實際權限控管將於後端實作）'
                  : '前端原型示範 · 實際權限控管將於後端實作'}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
