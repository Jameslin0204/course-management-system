import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Course,
  CourseType,
  CsvImportReport,
  DivisionType,
  ProgramType,
  SpecialCourseFlag,
} from '../types/course';
import {
  ALL_PERIODS,
  COURSE_TYPES,
  DAY_LABELS,
  deriveCategoryFromCourseType,
  DIVISIONS,
  formatPeriodLabel,
  formatScheduleText,
  GRADES,
  parseAndValidateCsv,
  PROGRAM_TYPES,
  SAMPLE_CSV_WITH_ERRORS,
  sanitizeText,
  SPECIAL_COURSE_FLAGS,
} from '../utils/sanitize';

interface AdminWorkspaceProps {
  courses: Course[];
  isLoggedIn: boolean;
  onOpenLogin: () => void;
  onAddCourse: (course: Course) => void;
  onUpdateCourse: (course: Course) => void;
  onRequestDeleteCourse: (course: Course) => void;
  onBatchImportCourses: (newCourses: Course[]) => void;
}

interface CourseFormState {
  code: string;
  name: string;
  credits: string;
  division: DivisionType;
  programType: ProgramType;
  grade: number;
  department: string;
  courseType: CourseType;
  instructor: string;
  instructorCode: string;
  className: string;
  classCode: string;
  day: number;
  startPeriod: number;
  endPeriod: number;
  room: string;
  capacity: string;
  enrolled: string;
  specialFlags: SpecialCourseFlag[];
  prereqCodes: string;
  objectives: string;
}

const EMPTY_FORM: CourseFormState = {
  code: '',
  name: '',
  credits: '2',
  division: '日間部',
  programType: '四技',
  grade: 3,
  department: '護理系',
  courseType: '專業選修(系所)',
  instructor: '',
  instructorCode: '',
  className: '',
  classCode: '',
  day: 3,
  startPeriod: 5,
  endPeriod: 6,
  room: '',
  capacity: '50',
  enrolled: '0',
  specialFlags: [],
  prereqCodes: '',
  objectives: '',
};

export const AdminWorkspace: React.FC<AdminWorkspaceProps> = ({
  courses,
  isLoggedIn,
  onOpenLogin,
  onAddCourse,
  onUpdateCourse,
  onRequestDeleteCourse,
  onBatchImportCourses,
}) => {
  const [adminSearch, setAdminSearch] = useState('');
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<CourseFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const [csvText, setCsvText] = useState('');
  const [csvFileName, setCsvFileName] = useState('課程批次匯入.csv');
  const [importReport, setImportReport] = useState<CsvImportReport | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredCourses = useMemo(() => {
    const q = sanitizeText(adminSearch).toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.instructor.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q)
    );
  }, [courses, adminSearch]);

  const openCreateForm = () => {
    if (!isLoggedIn) {
      onOpenLogin();
      return;
    }
    setEditingCourse(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (course: Course) => {
    if (!isLoggedIn) {
      onOpenLogin();
      return;
    }
    const firstSlot = course.schedule[0] ?? { day: 1, periods: [1, 2] };
    const sortedPeriods = [...firstSlot.periods].sort((a, b) => a - b);
    setEditingCourse(course);
    setForm({
      code: course.code,
      name: course.name,
      credits: String(course.credits),
      division: course.division,
      programType: course.programType,
      grade: course.grade,
      department: course.department,
      courseType: course.courseType,
      instructor: course.instructor,
      instructorCode: course.instructorCode,
      className: course.className,
      classCode: course.classCode,
      day: firstSlot.day,
      startPeriod: sortedPeriods[0] ?? 1,
      endPeriod: sortedPeriods[sortedPeriods.length - 1] ?? 2,
      room: course.room,
      capacity: String(course.capacity),
      enrolled: String(course.enrolled),
      specialFlags: [...course.specialFlags],
      prereqCodes: course.prerequisites.map((p) => p.code).join(','),
      objectives: course.syllabus.objectives,
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoggedIn) {
      onOpenLogin();
      return;
    }

    const code = sanitizeText(form.code).toUpperCase();
    const name = sanitizeText(form.name);
    const department = sanitizeText(form.department);
    const instructor = sanitizeText(form.instructor);
    const instructorCode = sanitizeText(form.instructorCode).toUpperCase() || 'T9001';
    const className = sanitizeText(form.className) || `${department.slice(0, 2)}${form.grade}A`;
    const classCode = sanitizeText(form.classCode).toUpperCase() || `${code.slice(0, 3)}${form.grade}A`;
    const room = sanitizeText(form.room);
    const objectives = sanitizeText(form.objectives);
    const credits = Number(form.credits);
    const capacity = Number(form.capacity);
    const enrolled = Number(form.enrolled);

    if (!/^[A-Z0-9\-]{3,12}$/.test(code)) {
      setFormError('課號格式錯誤：請輸入 3–12 碼英數字（例如 NUR330）。');
      return;
    }
    const duplicate = courses.find(
      (c) => c.code.toUpperCase() === code && c.id !== editingCourse?.id
    );
    if (duplicate) {
      setFormError(`課號「${code}」已存在，請使用不重複之課號。`);
      return;
    }
    if (name.length < 2) {
      setFormError('課程名稱至少須輸入 2 個字元。');
      return;
    }
    if (!Number.isInteger(credits) || credits < 1 || credits > 6) {
      setFormError('學分數必須為 1 至 6 之整數。');
      return;
    }
    if (!department || !instructor || !room) {
      setFormError('開課系所、授課教師與上課教室皆不可空白。');
      return;
    }
    if (form.startPeriod > form.endPeriod) {
      setFormError('結束節次不可小於開始節次。');
      return;
    }
    if (!Number.isInteger(capacity) || capacity < 5 || capacity > 300) {
      setFormError('名額上限必須為 5 至 300 之整數。');
      return;
    }
    if (!Number.isInteger(enrolled) || enrolled < 0 || enrolled > capacity) {
      setFormError('已選人數不可為負數或超過名額上限。');
      return;
    }

    const periods: number[] = [];
    for (let p = form.startPeriod; p <= form.endPeriod; p++) {
      periods.push(p);
    }

    const parsedPrereqs = sanitizeText(form.prereqCodes)
      .split(/[,、\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .map((pCode) => {
        const matched = courses.find((c) => c.code.toUpperCase() === pCode);
        return {
          code: pCode,
          name: matched ? matched.name : pCode,
        };
      });

    const coursePayload: Course = {
      id: editingCourse ? editingCourse.id : `c-${Date.now()}`,
      code,
      name,
      credits,
      division: form.division,
      programType: form.programType,
      grade: form.grade as 1 | 2 | 3 | 4 | 5 | 6 | 7,
      department,
      category: deriveCategoryFromCourseType(form.courseType),
      courseType: form.courseType,
      instructor,
      instructorCode,
      className,
      classCode,
      schedule: [{ day: form.day as 1 | 2 | 3 | 4 | 5 | 6 | 7, periods }],
      room,
      capacity,
      enrolled,
      waitlistCount: editingCourse ? editingCourse.waitlistCount : 0,
      specialFlags: form.specialFlags,
      prerequisites: parsedPrereqs,
      syllabus: editingCourse
        ? {
            ...editingCourse.syllabus,
            objectives: objectives || editingCourse.syllabus.objectives,
          }
        : {
            objectives:
              objectives ||
              `培養學生具備「${name}」核心專業知能，結合理論講授與實務個案研討。`,
            textbook: '教師指定教科書與 iClass 數位教材',
            evaluationNote: '依平時作業、期中評量與期末報告綜合評定。',
            grading: [
              { label: '課堂參與及作業', weight: 30 },
              { label: '期中評量', weight: 30 },
              { label: '期末評量', weight: 40 },
            ],
            weeklyOutline: [
              { week: '第 1–5 週', topic: '基礎理論建立與專業核心導論' },
              { week: '第 6–10 週', topic: '實務情境應用與期中評量' },
              { week: '第 11–15 週', topic: '進階專題探討與跨專業案例整合' },
              { week: '第 16–18 週', topic: '綜合成果發表與期末總結' },
            ],
          },
    };

    if (editingCourse) {
      onUpdateCourse(coursePayload);
    } else {
      onAddCourse(coursePayload);
    }
    setIsFormOpen(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    setCsvFileName(sanitizeText(file.name));

    if (ext === 'xlsx' || ext === 'xls') {
      // 原型示範提示：Excel 二進位格式於後端解析，前端以 CSV UTF-8 示範驗證
      setImportReport({
        fileName: sanitizeText(file.name),
        totalRows: 0,
        successCount: 0,
        errorCount: 1,
        importedCourses: [],
        errors: [
          {
            row: 1,
            message:
              '原型系統於瀏覽器端僅直接解析純文字 CSV（UTF-8）格式；正式環境可於後端支援 .xlsx 二進位解析。您可點擊「載入含錯誤測試範例」或上傳 .csv 檔測試檢核流程。',
          },
        ],
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setCsvText(content);
      const report = parseAndValidateCsv(content, file.name, courses);
      setImportReport(report);
      if (report.importedCourses.length > 0) {
        onBatchImportCourses(report.importedCourses);
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleRunCsvValidation = () => {
    if (!isLoggedIn) {
      onOpenLogin();
      return;
    }
    const report = parseAndValidateCsv(csvText, csvFileName, courses);
    setImportReport(report);
    if (report.importedCourses.length > 0) {
      onBatchImportCourses(report.importedCourses);
    }
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob(['\uFEFF' + SAMPLE_CSV_WITH_ERRORS], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'NTUNHS_115_1_課程匯入範例.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!isLoggedIn) {
    return (
      <div className="no-print bg-white border border-slate-200 rounded-lg p-8 sm:p-12 text-center max-w-2xl mx-auto">
        <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6 text-[#0F294A]" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 mt-4">
          請先登入後再使用課程管理者介面
        </h2>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          目前為未登入訪客狀態。為確保課務資料異動安全，新增、編輯、刪除課程及批次匯入功能須完成模擬登入驗證後始可操作。
        </p>
        <button
          type="button"
          onClick={onOpenLogin}
          className="mt-5 px-5 py-2.5 text-sm font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] transition-colors cursor-pointer"
        >
          立即模擬登入
        </button>
      </div>
    );
  }

  return (
    <div className="no-print space-y-6">
      {/* 上半部：開課資料單筆維護 (CRUD) */}
      <section className="bg-white border border-slate-200 rounded-lg">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              開課資料維護（課程管理者示範視角）
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              可進行單筆課程新增、編輯或刪除（變更將即時同步至學生端課程搜尋庫）
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                placeholder="篩選課號、課名或教師"
                aria-label="管理者搜尋課程"
                className="pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:outline-none focus:border-[#0F294A]"
              />
            </div>

            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>新增課程</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">課號</th>
                <th className="py-3 px-4 font-semibold">課程名稱</th>
                <th className="py-3 px-4 font-semibold">開課系所 / 屬性</th>
                <th className="py-3 px-4 font-semibold">授課教師</th>
                <th className="py-3 px-4 font-semibold">上課時間與教室</th>
                <th className="py-3 px-4 font-semibold text-right">學分</th>
                <th className="py-3 px-4 font-semibold text-right">已選 / 名額</th>
                <th className="py-3 px-4 font-semibold text-right">管理操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {filteredCourses.map((course) => (
                <tr key={course.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#0F294A]">
                    {course.code}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-900">
                    {course.name}
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {course.department} · {course.category}
                  </td>
                  <td className="py-3 px-4 text-slate-700">{course.instructor}</td>
                  <td className="py-3 px-4 text-slate-700">
                    <div>{formatScheduleText(course.schedule)}</div>
                    <div className="text-[11px] text-slate-500">{course.room.trim() || '教室未定'}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                    {course.credits}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {course.capacity > 0
                      ? `${course.enrolled} / ${course.capacity}`
                      : `${course.enrolled} / 未設定`}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditForm(course)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>編輯</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteCourse(course)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>刪除</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 下半部：模擬 CSV / Excel 批次匯入與格式檢核 */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#0F294A] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                CSV / Excel 課程檔模擬批次匯入與格式檢查
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                標準欄位順序：課號,課程名稱,學分,開課系所,修課屬性,授課教師,上課時間,教室,名額上限
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>下載範例 CSV</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCsvText(SAMPLE_CSV_WITH_ERRORS);
                setCsvFileName('測試範例（含 3 筆有效、2 筆格式錯誤）.csv');
                setImportReport(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F294A] bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200/70 cursor-pointer whitespace-nowrap"
            >
              <span>載入含錯誤測試範例</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>選擇 CSV / Excel 檔</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,.xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 左側：CSV 內容編輯 / 貼上 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="csv-editor" className="text-xs font-semibold text-slate-700">
                匯入內容預覽與編輯（所有文字將自動淨化過濾以防範 XSS）
              </label>
              {csvText && (
                <button
                  type="button"
                  onClick={() => {
                    setCsvText('');
                    setImportReport(null);
                  }}
                  className="text-xs text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  清空內容
                </button>
              )}
            </div>
            <textarea
              id="csv-editor"
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="請選擇本地 .csv 檔案，或點擊右上角「載入含錯誤測試範例」直接體驗欄位檢核與匯入報告..."
              className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:bg-white focus:outline-none focus:border-[#0F294A]"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleRunCsvValidation}
                disabled={!csvText.trim()}
                className="px-4 py-2 text-xs font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                執行格式檢查並匯入課程
              </button>
            </div>
          </div>

          {/* 右側：匯入結果報告 */}
          <div className="bg-slate-50 border border-slate-200 rounded-md p-4">
            <h3 className="text-xs font-bold text-slate-900 mb-3">匯入結果報告</h3>
            {!importReport ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                尚未執行匯入。載入範例或上傳檔案後，此處將顯示成功筆數與逐列錯誤檢查明細。
              </p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-4 text-xs bg-white border border-slate-200 rounded p-3 tabular-nums">
                  <span>
                    來源：<strong className="text-slate-900">{importReport.fileName}</strong>
                  </span>
                  <span>
                    總筆數：<strong>{importReport.totalRows}</strong>
                  </span>
                  <span className="text-emerald-700 font-semibold">
                    成功匯入：{importReport.successCount} 筆
                  </span>
                  <span className="text-red-700 font-semibold">
                    錯誤列數：{importReport.errorCount} 筆
                  </span>
                </div>

                {importReport.importedCourses.length > 0 && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded p-3 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>已成功加入課程庫：</span>
                    </div>
                    <ul className="text-xs text-emerald-900 space-y-0.5 pl-5 list-disc">
                      {importReport.importedCourses.map((c) => (
                        <li key={c.id}>
                          <span className="font-mono">{c.code}</span> {c.name}（
                          {formatScheduleText(c.schedule)}）
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {importReport.errors.length > 0 && (
                  <div className="bg-red-50 border border-red-200 rounded p-3 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-red-800">
                      <AlertCircle className="w-4 h-4" aria-hidden="true" />
                      <span>格式錯誤明細（已略過以下列）：</span>
                    </div>
                    <ul className="text-xs text-red-900 space-y-1 pl-5 list-disc">
                      {importReport.errors.map((err, idx) => (
                        <li key={idx}>
                          <strong className="tabular-nums">第 {err.row} 列</strong>
                          {err.rawCode ? `（${err.rawCode}）` : ''}：{err.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 新增 / 編輯課程彈窗 */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="course-form-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-lg">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 id="course-form-title" className="text-base font-bold text-slate-900">
                {editingCourse ? `編輯課程：${editingCourse.code}` : '新增課程資料'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                aria-label="關閉表單"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    課程代碼 *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="例：NUR330"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono uppercase focus:outline-none focus:border-[#0F294A]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    課程名稱 *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="例：高齡臨床照護實務"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0F294A]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    部別 *
                  </label>
                  <select
                    value={form.division}
                    onChange={(e) =>
                      setForm({ ...form, division: e.target.value as DivisionType })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F294A]"
                  >
                    {DIVISIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    學制 *
                  </label>
                  <select
                    value={form.programType}
                    onChange={(e) =>
                      setForm({ ...form, programType: e.target.value as ProgramType })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F294A]"
                  >
                    {PROGRAM_TYPES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    年級 *
                  </label>
                  <select
                    value={form.grade}
                    onChange={(e) => setForm({ ...form, grade: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F294A]"
                  >
                    {GRADES.map((g) => (
                      <option key={g} value={g}>
                        {g}年級
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    開課系所 *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0F294A]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    課別 *
                  </label>
                  <select
                    value={form.courseType}
                    onChange={(e) =>
                      setForm({ ...form, courseType: e.target.value as CourseType })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F294A]"
                  >
                    {COURSE_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    上課教室 *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.room}
                    onChange={(e) => setForm({ ...form, room: e.target.value })}
                    placeholder="例：親仁樓 B302"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0F294A]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    授課教師姓名 *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.instructor}
                    onChange={(e) => setForm({ ...form, instructor: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0F294A]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    教師代碼
                  </label>
                  <input
                    type="text"
                    value={form.instructorCode}
                    onChange={(e) => setForm({ ...form, instructorCode: e.target.value })}
                    placeholder="例：T1099"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono uppercase focus:outline-none focus:border-[#0F294A]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    班級名稱
                  </label>
                  <input
                    type="text"
                    value={form.className}
                    onChange={(e) => setForm({ ...form, className: e.target.value })}
                    placeholder="例：四護三A"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0F294A]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    班級代碼
                  </label>
                  <input
                    type="text"
                    value={form.classCode}
                    onChange={(e) => setForm({ ...form, classCode: e.target.value })}
                    placeholder="例：NUR3A"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono uppercase focus:outline-none focus:border-[#0F294A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    上課星期 *
                  </label>
                  <select
                    value={form.day}
                    onChange={(e) => setForm({ ...form, day: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#0F294A]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                      <option key={d} value={d}>
                        {DAY_LABELS[d]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    開始節次 *
                  </label>
                  <select
                    value={form.startPeriod}
                    onChange={(e) =>
                      setForm({ ...form, startPeriod: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white font-mono focus:outline-none focus:border-[#0F294A]"
                  >
                    {ALL_PERIODS.map((p) => (
                      <option key={p} value={p}>
                        {formatPeriodLabel(p)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    結束節次 *
                  </label>
                  <select
                    value={form.endPeriod}
                    onChange={(e) =>
                      setForm({ ...form, endPeriod: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white font-mono focus:outline-none focus:border-[#0F294A]"
                  >
                    {ALL_PERIODS.map((p) => (
                      <option key={p} value={p}>
                        {formatPeriodLabel(p)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <span className="block font-semibold text-slate-700 mb-1.5">
                  課程屬性（可複選）
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SPECIAL_COURSE_FLAGS.map((flag) => {
                    const checked = form.specialFlags.includes(flag);
                    return (
                      <button
                        key={flag}
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            specialFlags: checked
                              ? form.specialFlags.filter((f) => f !== flag)
                              : [...form.specialFlags, flag],
                          })
                        }
                        className={`px-2.5 py-1 text-[11px] font-medium rounded border cursor-pointer ${
                          checked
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    學分數 (1–6) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    required
                    value={form.credits}
                    onChange={(e) => setForm({ ...form, credits: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md tabular-nums focus:outline-none focus:border-[#0F294A]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    名額上限 *
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    required
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md tabular-nums focus:outline-none focus:border-[#0F294A]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    已選人數 *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    required
                    value={form.enrolled}
                    onChange={(e) => setForm({ ...form, enrolled: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md tabular-nums focus:outline-none focus:border-[#0F294A]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  先修課程代碼（選填，多門請以逗號分隔，例：NUR204,MED102）
                </label>
                <input
                  type="text"
                  value={form.prereqCodes}
                  onChange={(e) => setForm({ ...form, prereqCodes: e.target.value })}
                  placeholder="例：NUR204"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono uppercase focus:outline-none focus:border-[#0F294A]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  課程大綱簡介（選填）
                </label>
                <textarea
                  rows={2}
                  value={form.objectives}
                  onChange={(e) => setForm({ ...form, objectives: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0F294A]"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-[#0F294A] text-white rounded-md hover:bg-[#1E3A5F] cursor-pointer"
                >
                  {editingCourse ? '儲存變更' : '建立課程'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
