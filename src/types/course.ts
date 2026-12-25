export type CourseCategory = '必修' | '選修' | '通識';

export type DivisionType =
  | '日間部'
  | '進修部日間班'
  | '進修部夜間班'
  | '專班'
  | '國際生';

export type ProgramType =
  | '二專'
  | '二技'
  | '二技(三年)'
  | '四技'
  | '學士後多元專長'
  | '碩士班'
  | '博士班'
  | '學士後學位學程'
  | '學士後系';

export type CourseType =
  | '通識必修(通識)'
  | '專業必修(系所)'
  | '通識選修(通識)'
  | '專業選修(系所)';

export type SpecialCourseFlag =
  | '跨校'
  | '跨域課程'
  | '全英語授課'
  | 'EMI全英語授課'
  | '同步遠距教學'
  | '非同步遠距教學'
  | '混合式遠距教學'
  | '遠距教學課程'
  | '遠距輔助課程';

export type RoleMode = 'student' | 'admin';

export interface CourseTimeSlot {
  /** 1 = 週一, 2 = 週二, 3 = 週三, 4 = 週四, 5 = 週五, 6 = 週六, 7 = 週日 */
  day: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  /** 節次 1 ~ 14 */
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
  semester?: string;
  code: string;
  name: string;
  credits: number;
  division: DivisionType;
  programType: ProgramType;
  grade: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  department: string;
  category: CourseCategory;
  courseType: CourseType;
  instructor: string;
  instructorCode: string;
  className: string;
  classCode: string;
  schedule: CourseTimeSlot[];
  room: string;
  capacity: number;
  enrolled: number;
  waitlistCount: number;
  specialFlags: SpecialCourseFlag[];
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
  division: DivisionType | '';
  programType: ProgramType | '';
  grade: number | '';
  department: string;
  courseType: CourseType | '';
  day: number | '';
  period: number | '';
  specialFlags: SpecialCourseFlag[];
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
  remainingSeats: number | null;
  quotaStatus: 'available' | 'low' | 'full' | 'unknown';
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
