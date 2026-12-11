export type CourseCategory = '必修' | '選修' | '通識';

export type RoleMode = 'student' | 'admin';

export interface CourseTimeSlot {
  /** 1 = 週一, 2 = 週二, 3 = 週三, 4 = 週四, 5 = 週五, 6 = 週六 */
  day: 1 | 2 | 3 | 4 | 5 | 6;
  /** 節次 1 ~ 10 */
  periods: number[];
}

export interface PrerequisiteRef {
  code: string;
  name: string;
}

export interface SyllabusWeek {
  week: string;
  topic: string;
}

export interface GradingItem {
  label: string;
  weight: number;
}

export interface CourseSyllabus {
  objectives: string;
  textbook: string;
  evaluationNote: string;
  grading: GradingItem[];
  weeklyOutline: SyllabusWeek[];
}

export interface Course {
  id: string;
  code: string;
  name: string;
  credits: number;
  department: string;
  category: CourseCategory;
  instructor: string;
  schedule: CourseTimeSlot[];
  room: string;
  capacity: number;
  enrolled: number;
  waitlistCount: number;
  prerequisites: PrerequisiteRef[];
  syllabus: CourseSyllabus;
}

export interface CompletedCourseRecord {
  code: string;
  name: string;
  credits: number;
  semester: string;
  grade: string;
}

export interface StudentProfile {
  studentId: string;
  name: string;
  department: string;
  gradeLevel: string;
  minCredits: number;
  maxCredits: number;
  completedCourses: CompletedCourseRecord[];
}

export interface FilterState {
  keyword: string;
  generalOnly: boolean;
  noMorning8: boolean;
  freeSlotsOnly: boolean;
  crossDeptOnly: boolean;
}

export interface ScheduleConflict {
  existingCourse: Course;
  overlaps: { day: number; period: number }[];
}

export interface CourseEligibility {
  isEligible: boolean;
  missingPrereqs: PrerequisiteRef[];
  remainingSeats: number;
  quotaStatus: 'available' | 'low' | 'full';
}

export interface CsvRowError {
  row: number;
  rawCode?: string;
  message: string;
}

export interface CsvImportReport {
  fileName: string;
  totalRows: number;
  successCount: number;
  errorCount: number;
  importedCourses: Course[];
  errors: CsvRowError[];
}

export interface SyncOutcomeItem {
  course: Course;
  status: 'enrolled' | 'waitlisted' | 'blocked';
  reason: string;
  waitlistOrder?: number;
}
