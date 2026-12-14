import React, { useState } from 'react';
import { Calendar, Search } from 'lucide-react';
import { Course, FilterState, StudentProfile } from '../types/course';
import { CourseSearchPanel } from './CourseSearchPanel';
import { WeeklyTimetable } from './WeeklyTimetable';

interface StudentWorkspaceProps {
  isLoggedIn: boolean;
  onOpenLogin: () => void;
  courses: Course[];
  filteredCourses: Course[];
  filters: FilterState;
  onFilterChange: (next: Partial<FilterState>) => void;
  onResetFilters: () => void;
  scheduledCourses: Course[];
  studentProfile: StudentProfile;
  showWeekend: boolean;
  onToggleWeekend: () => void;
  showNightPeriods: boolean;
  onToggleNightPeriods: () => void;
  onAddCourse: (course: Course) => void;
  onRemoveCourse: (courseId: string) => void;
  onRequestClearAll: () => void;
  onTriggerSync: () => void;
  onOpenSyllabus: (course: Course) => void;
  alertMessage: { type: 'error' | 'warning' | 'info'; title: string; detail: string } | null;
  onDismissAlert: () => void;
}

export const StudentWorkspace: React.FC<StudentWorkspaceProps> = ({
  isLoggedIn,
  onOpenLogin,
  courses,
  filteredCourses,
  filters,
  onFilterChange,
  onResetFilters,
  scheduledCourses,
  studentProfile,
  showWeekend,
  onToggleWeekend,
  showNightPeriods,
  onToggleNightPeriods,
  onAddCourse,
  onRemoveCourse,
  onRequestClearAll,
  onTriggerSync,
  onOpenSyllabus,
  alertMessage,
  onDismissAlert,
}) => {
  const [mobileTab, setMobileTab] = useState<'search' | 'timetable'>('search');

  return (
    <div className="no-print">
      {/* 行動版快速分頁切換 */}
      <div className="lg:hidden mb-4 flex p-1 bg-white border border-slate-200 rounded-lg">
        <button
          type="button"
          onClick={() => setMobileTab('search')}
          className={`flex-1 inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            mobileTab === 'search'
              ? 'bg-[#0F294A] text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          <span>課程搜尋（{filteredCourses.length}）</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('timetable')}
          className={`flex-1 inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            mobileTab === 'timetable'
              ? 'bg-[#0F294A] text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Calendar className="w-4 h-4" aria-hidden="true" />
          <span>我的週課表（{scheduledCourses.length} 門）</span>
        </button>
      </div>

      {/* 桌面版左 5：右 7 雙欄架構 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`lg:col-span-5 ${
            mobileTab === 'search' ? 'block' : 'hidden lg:block'
          }`}
        >
          <CourseSearchPanel
            courses={courses}
            filteredCourses={filteredCourses}
            filters={filters}
            onFilterChange={onFilterChange}
            onResetFilters={onResetFilters}
            scheduledCourses={scheduledCourses}
            studentProfile={studentProfile}
            onAddCourse={onAddCourse}
            onRemoveCourse={onRemoveCourse}
            onOpenSyllabus={onOpenSyllabus}
          />
        </div>

        <div
          className={`lg:col-span-7 ${
            mobileTab === 'timetable' ? 'block' : 'hidden lg:block'
          }`}
        >
          <WeeklyTimetable
            isLoggedIn={isLoggedIn}
            onOpenLogin={onOpenLogin}
            scheduledCourses={scheduledCourses}
            studentProfile={studentProfile}
            showWeekend={showWeekend}
            onToggleWeekend={onToggleWeekend}
            showNightPeriods={showNightPeriods}
            onToggleNightPeriods={onToggleNightPeriods}
            onRemoveCourse={onRemoveCourse}
            onRequestClearAll={onRequestClearAll}
            onTriggerSync={onTriggerSync}
            onOpenSyllabus={onOpenSyllabus}
            alertMessage={alertMessage}
            onDismissAlert={onDismissAlert}
          />
        </div>
      </div>
    </div>
  );
};
