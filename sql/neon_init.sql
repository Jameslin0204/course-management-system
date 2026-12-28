-- ============================================================================
-- 北護智慧課程預選與規劃系統 — Neon PostgreSQL (public schema) 建表與初始資料
-- 對齊檔案：api/courses.ts、src/lib/coursesApi.ts、src/types/course.ts
-- 特性：全腳本冪等，可重複於 Neon SQL Editor 執行
-- 初始資料筆數：
--   courses                = 26
--   course_schedules       = 26
--   course_prerequisites   = 11
--   course_gradings        = 79
--   course_weekly_outlines = 104
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. 建表（CREATE TABLE IF NOT EXISTS）
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.courses (
  id TEXT PRIMARY KEY CHECK (id ~ '^[a-zA-Z0-9_-]{1,64}$'),
  code TEXT NOT NULL CHECK (char_length(code) BETWEEN 1 AND 32),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  credits NUMERIC(4, 1) NOT NULL CHECK (credits >= 0 AND credits <= 12),
  division TEXT NOT NULL DEFAULT '日間部'
    CHECK (division IN ('日間部', '進修部日間班', '進修部夜間班', '專班', '國際生')),
  program_type TEXT NOT NULL DEFAULT '四技'
    CHECK (program_type IN ('二專', '二技', '二技(三年)', '四技', '學士後多元專長', '碩士班', '博士班', '學士後學位學程', '學士後系')),
  grade SMALLINT NOT NULL DEFAULT 3 CHECK (grade BETWEEN 1 AND 7),
  department TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '選修'
    CHECK (category IN ('必修', '選修', '通識')),
  course_type TEXT NOT NULL DEFAULT '專業選修(系所)'
    CHECK (course_type IN ('通識必修(通識)', '專業必修(系所)', '通識選修(通識)', '專業選修(系所)')),
  instructor TEXT NOT NULL DEFAULT '',
  instructor_code TEXT NOT NULL DEFAULT '',
  class_name TEXT NOT NULL DEFAULT '',
  class_code TEXT NOT NULL DEFAULT '',
  room TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL DEFAULT 0 CHECK (capacity >= 0),
  enrolled INTEGER NOT NULL DEFAULT 0 CHECK (enrolled >= 0),
  waitlist_count INTEGER NOT NULL DEFAULT 0 CHECK (waitlist_count >= 0),
  -- 與 api/courses.ts POST（@neondatabase/serverless 陣列綁定）對齊使用 TEXT[]
  special_flags TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  syllabus_objectives TEXT NOT NULL DEFAULT '',
  syllabus_textbook TEXT NOT NULL DEFAULT '',
  syllabus_evaluation_note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.course_schedules (
  id BIGSERIAL PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  day SMALLINT NOT NULL CHECK (day BETWEEN 1 AND 7),
  -- 與 api/courses.ts POST（@neondatabase/serverless 陣列綁定）對齊使用 INTEGER[]
  periods INTEGER[] NOT NULL DEFAULT ARRAY[]::integer[],
  CONSTRAINT uq_course_schedules_slot UNIQUE (course_id, day, periods)
);

CREATE TABLE IF NOT EXISTS public.course_prerequisites (
  id BIGSERIAL PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  prereq_code TEXT NOT NULL CHECK (char_length(prereq_code) > 0),
  prereq_name TEXT NOT NULL DEFAULT '',
  CONSTRAINT uq_course_prerequisites_pair UNIQUE (course_id, prereq_code)
);

CREATE TABLE IF NOT EXISTS public.course_gradings (
  id BIGSERIAL PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  label TEXT NOT NULL CHECK (char_length(label) > 0),
  weight NUMERIC(5, 2) NOT NULL CHECK (weight >= 0 AND weight <= 100),
  CONSTRAINT uq_course_gradings_pair UNIQUE (course_id, label)
);

CREATE TABLE IF NOT EXISTS public.course_weekly_outlines (
  id BIGSERIAL PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  week TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  CONSTRAINT uq_course_weekly_outlines_item UNIQUE (course_id, week, topic)
);

-- ----------------------------------------------------------------------------
-- 2. 索引（加速外鍵查詢、排序與條件篩選）
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_courses_code
  ON public.courses (code);
CREATE INDEX IF NOT EXISTS idx_courses_department
  ON public.courses (department);
CREATE INDEX IF NOT EXISTS idx_courses_division_program_grade
  ON public.courses (division, program_type, grade);
CREATE INDEX IF NOT EXISTS idx_courses_special_flags
  ON public.courses USING GIN (special_flags);

CREATE INDEX IF NOT EXISTS idx_course_schedules_course_id
  ON public.course_schedules (course_id);
CREATE INDEX IF NOT EXISTS idx_course_schedules_day
  ON public.course_schedules (day);
CREATE INDEX IF NOT EXISTS idx_course_schedules_periods
  ON public.course_schedules USING GIN (periods);

CREATE INDEX IF NOT EXISTS idx_course_prerequisites_course_id
  ON public.course_prerequisites (course_id);
CREATE INDEX IF NOT EXISTS idx_course_gradings_course_id
  ON public.course_gradings (course_id);
CREATE INDEX IF NOT EXISTS idx_course_weekly_outlines_course_id
  ON public.course_weekly_outlines (course_id);

-- ----------------------------------------------------------------------------
-- 3. 初始資料（由 src/data/mockData.ts INITIAL_COURSES 完整轉換，冪等寫入）
-- ----------------------------------------------------------------------------

INSERT INTO public.courses (
  id, code, name, credits, division, program_type, grade, department, category, course_type,
  instructor, instructor_code, class_name, class_code, room, capacity, enrolled, waitlist_count,
  special_flags, syllabus_objectives, syllabus_textbook, syllabus_evaluation_note
) VALUES
  ('c-nur301', 'NUR301', '內外科護理學（一）', 3, '日間部', '四技', 3, '護理系', '必修', '專業必修(系所)', '林秀琴', 'T1012', '四護三A', 'NUR3A', '親仁樓 B301', 60, 55, 0, ARRAY['遠距輔助課程']::text[], '培養護理學生評估成人急慢性健康問題之能力，整合解剖生理機轉與實證護理介入措施，建立臨床照護判斷與跨團隊溝通素養。', '《最新實用內外科護理學》第6版（永大書局）', '重視臨床情境案例分析與 OSCE 情境模擬操作表現。'),
  ('c-nur302', 'NUR302', '護理研究導論', 2, '日間部', '四技', 3, '護理系', '必修', '專業必修(系所)', '陳佩君', 'T1025', '四護三A', 'NUR3A', '親仁樓 B210', 55, 48, 0, ARRAY['遠距輔助課程']::text[], '引導學生認識量性與質性護理研究方法，學會文獻評讀（Critical Appraisal）與研究倫理規範，並完成實證照護研究計畫初稿。', '《護理研究導論與實證應用》（華杏出版）', '須完成台灣學術倫理教育資源中心指定單元認證。'),
  ('c-nur305', 'NUR305', '產科護理學', 3, '日間部', '四技', 3, '護理系', '必修', '專業必修(系所)', '黃美玲', 'T1038', '四護三B', 'NUR3B', '親仁樓 B305', 60, 52, 0, ARRAY[]::text[], '深入探討孕產期婦女生理心理變化、高危險妊娠處置與母乳哺育支持策略，強化以家庭為中心的溫柔生產照護知能。', '《實用產科護理》（華杏出版）', '包含產前衛教教具製作與高擬真分娩照護情境演練。'),
  ('c-nur308', 'NUR308', '兒科護理學', 3, '日間部', '四技', 3, '護理系', '必修', '專業必修(系所)', '周雅婷', 'T1044', '四護三B', 'NUR3B', '親仁樓 B305', 60, 57, 0, ARRAY[]::text[], '掌握嬰幼兒至青少年各發展階段之生長評估、住院兒童非創傷性照護原則及常見兒科急性與慢性疾病護理。', '《實用兒科護理》（新文京開發）', '期末須完成兒童發展評估與遊戲治療方案設計。'),
  ('c-nur312', 'NUR312', '臨床藥理應用與給藥安全', 2, '日間部', '四技', 3, '護理系', '選修', '專業選修(系所)', '張志遠', 'T1059', '四護三A', 'NUR3A', '親仁樓 B204', 45, 34, 0, ARRAY['遠距輔助課程']::text[], '結合臨床實務探討高警訊藥物管理、交互作用辨識與給藥異常事件根本原因分析（RCA），降低臨床用藥風險。', '《臨床藥物治療與護理安全指引》（自編講義）', '此課程需具備藥理學先修基礎，以利進階處方判讀。'),
  ('c-nur315', 'NUR315', '重症照護病理機轉與實務', 2, '日間部', '四技', 4, '護理系', '選修', '專業選修(系所)', '劉明哲', 'T1071', '四護四A', 'NUR4A', '學思樓 F402', 40, 30, 0, ARRAY[]::text[], '解析敗血症、休克與急性呼吸窘迫症候群之病理機轉，培養學生使用呼吸器參數判讀與血液動力學監測之整合能力。', '《重症護理學精要》（合記圖書）', '建議完成藥理學與病理學後修讀，包含高階生理監視器實作。'),
  ('c-nur318', 'NUR318', '社區健康營造與居家護理', 2, '日間部', '四技', 3, '護理系', '選修', '專業選修(系所)', '林秀琴', 'T1012', '四護三A', 'NUR3A', '親仁樓 B112', 40, 40, 3, ARRAY['跨域課程']::text[], '學習運用社區健康評估工具發掘在地健康需求，結合長照 2.0 資源與居家護理實務，規劃可持續之健康促進方案。', '《社區衛生護理學》（華杏出版）', '含北投區鄰里社區實地踏查與衛生所專家講座。'),
  ('c-nur320', 'NUR320', '實證護理臨床判讀', 2, '日間部', '四技', 3, '護理系', '選修', '專業選修(系所)', '吳佳穎', 'T1083', '四護三B', 'NUR3B', '親仁樓 B208', 45, 35, 0, ARRAY['全英語授課', 'EMI全英語授課']::text[], '強化系統性文獻回顧與統合分析（Meta-analysis）森林圖解讀能力，並運用臨床實證指引轉譯至床邊照護品質改善。', '《實證健康照護實務手冊》（台灣實證護理學會）', '採全英語 EMI 授課與資料庫檢索實作。'),
  ('c-nur204', 'NUR204', '藥理學', 3, '日間部', '四技', 2, '護理系', '必修', '專業必修(系所)', '張志遠', 'T1059', '四護二A', 'NUR2A', '親仁樓 B105', 65, 51, 0, ARRAY[]::text[], '系統性介紹藥物動力學、藥效學及各系統常見臨床藥物之作用機轉、適應症與不良反應，為臨床護理給藥奠定基石。', '《護理藥理學》第9版（華杏出版）', '需具備解剖生理學基礎，每單元均有隨堂藥物分類小考。'),
  ('c-gen101', 'GEN101', '大學國文與醫療人文書寫', 2, '日間部', '四技', 1, '通識教育中心', '通識', '通識必修(通識)', '林書瑜', 'T2008', '通識大一A', 'GEN1A', '教學大樓 G102', 60, 49, 0, ARRAY[]::text[], '培養醫療健康領域學生敘事書寫、文本精讀與深度同理溝通力，為通識核心必修基礎。', '《敘事醫學與書寫實踐選讀》', '包含三次主題寫作與同儕文本回饋工作坊。'),
  ('c-gen204', 'GEN204', '醫療人工智慧與數據素養', 2, '日間部', '四技', 2, '通識教育中心', '通識', '通識選修(通識)', '許家銘', 'T2015', '通識跨域班', 'GEN2C', '教學大樓 G302', 60, 60, 5, ARRAY['跨域課程', '遠距輔助課程']::text[], '引導跨領域學生理解生成式 AI 與機器學習在臨床輔助診斷、智慧病房與病歷摘要之應用，並思辨醫療資料隱私與演算法偏誤。', '教師自編數位教材與《AI in Healthcare》精選導讀', '無需程式基礎，著重醫療案例評估與 AI 倫理思辨。'),
  ('c-gen209', 'GEN209', '正念減壓與情緒照護', 2, '日間部', '四技', 2, '通識教育中心', '通識', '通識選修(通識)', '蘇雅雯', 'T2029', '通識選修B', 'GEN2B', '學思樓 F201', 50, 46, 0, ARRAY[]::text[], '協助未來助人專業工作者建立自我覺察、壓力調適與慈悲疲勞預防策略，透過呼吸覺察與身體掃描體驗身心復原力。', '《正念療癒力》（野人文化）與課堂體驗學習單', '課程包含實作靜觀練習，請穿著寬鬆舒適服裝參與。'),
  ('c-gen212', 'GEN212', '台灣醫療史與人文關懷', 2, '日間部', '四技', 1, '通識教育中心', '通識', '通識選修(通識)', '鄭文傑', 'T2041', '通識選修A', 'GEN1B', '教學大樓 G105', 60, 38, 0, ARRAY['混合式遠距教學', '遠距教學課程']::text[], '從日治時期公衛現代化到戰後偏鄉醫療與健保制度演進，理解台灣醫療文化脈絡並深化專業人員的人文關懷視角。', '《台灣醫療四百年》（經典雜誌）與紀錄片選輯', '採實體導讀結合線上紀錄片討論之混合式遠距教學。'),
  ('c-gen215', 'GEN215', '職場溝通與醫療糾紛調解', 2, '日間部', '四技', 3, '通識教育中心', '通識', '通識選修(通識)', '蔡宏毅', 'T2055', '通識週六班', 'GEN3W', '學思樓 F305', 50, 29, 0, ARRAY['跨域課程']::text[], '解析《醫療事故預防及爭議處理法》核心精神，演練同理心溝通與病家衝突降溫技巧，強化職場法律風險意識。', '《醫病溝通與爭議調解實務》（元照出版）', '週六上午集中授課，含律師與臨床關懷員模擬調解工作坊。'),
  ('c-hcm210', 'HCM210', '醫院品質管理與病安指標', 2, '日間部', '四技', 2, '健康事業管理系', '選修', '專業選修(系所)', '郭俊廷', 'T3014', '四醫管二A', 'HCM2A', '學思樓 F501', 45, 33, 0, ARRAY['跨域課程']::text[], '跨系選修課程，介紹醫院評鑑條文、PDCA 品質改善循環與醫療品質指標（TCPI）數據分析，適合對醫療管理有興趣之各系學生。', '《醫療品質管理學》（華格那企業）', '歡迎護理及醫管領域學生跨系修讀，共組品管圈團隊。'),
  ('c-mis205', 'MIS205', '健康照護資訊系統與 FHIR 實作', 3, '日間部', '四技', 2, '資訊管理系', '選修', '專業選修(系所)', '謝秉翰', 'T4022', '四資管二A', 'MIS2A', '資訊電腦教室 C201', 45, 45, 2, ARRAY['跨域課程', '混合式遠距教學']::text[], '探討醫院資訊系統（HIS）、電子病歷交換標準 HL7 FHIR 架構與穿戴式生理數據串接，培養醫護與資訊跨界整合力。', 'HL7 FHIR R4 官方文件與《醫療資訊系統導論》', '使用低程式碼與 JSON 資料檢視工具進行臨床資料建模練習。'),
  ('c-ghc202', 'GHC202', '高齡輔具科技與無障礙評估', 2, '日間部', '四技', 2, '高齡健康照護系', '選修', '專業選修(系所)', '楊婉如', 'T5009', '四高齡二A', 'GHC2A', '國醫館 M203', 40, 28, 0, ARRAY['跨域課程']::text[], '認識行動輔具、智慧居家感測設備與通用設計原則，學會針對高齡失能長者進行居家環境無障礙評估與輔具適配建議。', '《高齡輔助科技與環境設計》（雙葉書廊）', '安排校內高齡模擬體驗室與輔具實物操作演練。'),
  ('c-nur501', 'NUR501', '進階護理理論與實務研討', 2, '日間部', '碩士班', 1, '護理系', '必修', '專業必修(系所)', '李婉菁', 'T1102', '護碩一A', 'GNUR1A', '親仁樓 B402', 25, 18, 0, ARRAY['遠距輔助課程']::text[], '批判性剖析當代護理概念模式與中距理論（Middle-Range Theory），強化碩士生將護理理論轉譯至專科護理師臨床研究與照護指引之能力。', '《Nursing Theorists and Their Work》10th ed.', '夜間研討時段採文獻導讀與情境討論。'),
  ('c-nur701', 'NUR701', '護理哲學與高階質性研究法（EMI）', 3, '日間部', '博士班', 1, '護理系', '必修', '專業必修(系所)', '陳雅惠', 'T1118', '護博一', 'DNUR1', '親仁樓 B408', 15, 9, 0, ARRAY['全英語授課', 'EMI全英語授課']::text[], 'Explore ontological and epistemological foundations of nursing science and conduct rigorous qualitative inquiry in English.', '《Philosophical and Theoretical Perspectives for Advanced Nursing Practice》', '全程 EMI 英語研討與國際期刊發表寫作指導。'),
  ('c-nur402', 'NUR402', '長期照護個案管理實務', 2, '進修部日間班', '二技', 2, '護理系', '選修', '專業選修(系所)', '高玉玲', 'T1134', '二技護二A', 'TNUR2A', '線上同步教室 R01', 50, 38, 0, ARRAY['同步遠距教學', '遠距教學課程']::text[], '針對在職進修護理人員強化出院準備服務、長照個案評估量表（CMS）判讀與跨專業整合照護計畫擬定。', '《長期照護與個案管理》（華杏出版）', '週六同步遠距視訊授課，需開啟視訊並完成線上分組演練。'),
  ('c-nur418', 'NUR418', '職場健康促進與職業衛生護理', 2, '進修部夜間班', '二技(三年)', 3, '護理系', '選修', '專業選修(系所)', '周志豪', 'T1149', '夜三護三A', 'NNUR3A', '線上非同步平台', 55, 42, 0, ARRAY['非同步遠距教學', '遠距教學課程']::text[], '介紹職安衛法規、勞工四大健康保護計畫（人因、過負荷、不法侵害、母性保護）及企業臨場健康服務實務。', '《職業衛生護理學實務》', '進修部夜間非同步遠距課程，每週觀看線上單元並於討論區完成案例回覆。'),
  ('c-pbh105', 'PBH105', '健康資料科學與數位轉型導論', 2, '日間部', '學士後多元專長', 1, '資訊管理系', '必修', '專業必修(系所)', '黃志偉', 'T4051', '後多元一A', 'PMIS1A', '資訊電腦教室 C305', 40, 31, 0, ARRAY['跨域課程', '混合式遠距教學']::text[], '專為學士後多元專長培力學生設計，結合 Python 資料清理與健康公開資料視覺化分析，建立跨域醫療數位轉型實作力。', '《Python 健康數據分析入門》自編講義', '夜間節次 13-14 節授課，採實體實作搭配線上非同步程式預習。'),
  ('c-mw208', 'MW208', 'Global Maternal & Women Health (EMI)', 2, '國際生', '學士後學位學程', 4, '助產及婦女健康照護系', '選修', '專業選修(系所)', 'Dr. Grace Lin', 'T6011', '國學程四A', 'IMW4A', '學思樓 F310', 30, 21, 0, ARRAY['全英語授課', 'EMI全英語授課']::text[], 'Examine global trends in midwifery-led continuity of care, culturally sensitive perinatal support, and WHO maternal health indicators.', 'WHO Midwifery Care & Global Women Health Compendium', 'International program weekend seminar conducted entirely in English.'),
  ('c-ghc512', 'GHC512', '高齡社區整合照護跨校專班研討', 2, '專班', '學士後系', 5, '高齡健康照護系', '選修', '專業選修(系所)', '潘建宏', 'T5042', '高齡專班五', 'SGHC5', '國醫館 M301', 35, 24, 0, ARRAY['跨校', '跨域課程']::text[], '結合北醫、陽明交大與北護三校跨校師資資源，探討高齡友善城市、失智症社區共照網絡與在宅安老政策。', '跨校合編《高齡整合照護實務案例集》', '跨校選課聯盟專班課程，週日下午授課。'),
  ('c-slp106', 'SLP106', '臨床語音科學與聽覺導論', 2, '日間部', '二專', 6, '語言治療與聽力學系', '必修', '專業必修(系所)', '吳佩珊', 'T7003', '語聽專六A', 'SLP6A', '教學大樓 G405', 40, 32, 0, ARRAY['遠距輔助課程']::text[], '建立言語發聲解剖生理、聲學分析（Praat）與基礎聽力檢查判讀觀念，銜接臨床語言與聽力實習。', '《Speech Science Primer》6th ed.', '需於課後完成線上聲學軟體操作練習。'),
  ('c-swc304', 'SWC304', '醫療社會工作與跨校實務', 2, '日間部', '四技', 7, '生死與健康心理諮商系', '選修', '專業選修(系所)', '張家豪', 'T8019', '生死跨校七', 'SWC7A', '線上數位學院', 50, 36, 0, ARRAY['跨校', '非同步遠距教學', '遠距教學課程']::text[], '探討醫務社工於急診、安寧團隊及出院轉銜中之家庭資源評估與跨校聯盟實務案例分享。', '《醫務社會工作實務手冊》', '跨校非同步遠距聯盟課程，歡迎各年級與延修生（7年級）選修。')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.course_schedules (course_id, day, periods) VALUES
  ('c-nur301', 1, ARRAY[2, 3, 4]::integer[]),
  ('c-nur302', 3, ARRAY[3, 4]::integer[]),
  ('c-nur305', 2, ARRAY[2, 3, 4]::integer[]),
  ('c-nur308', 4, ARRAY[2, 3, 4]::integer[]),
  ('c-nur312', 3, ARRAY[5, 6]::integer[]),
  ('c-nur315', 4, ARRAY[6, 7]::integer[]),
  ('c-nur318', 5, ARRAY[1, 2]::integer[]),
  ('c-nur320', 1, ARRAY[3, 4]::integer[]),
  ('c-nur204', 5, ARRAY[6, 7, 8]::integer[]),
  ('c-gen101', 2, ARRAY[9, 10]::integer[]),
  ('c-gen204', 3, ARRAY[3, 4]::integer[]),
  ('c-gen209', 2, ARRAY[5, 6]::integer[]),
  ('c-gen212', 5, ARRAY[3, 4]::integer[]),
  ('c-gen215', 6, ARRAY[2, 3]::integer[]),
  ('c-hcm210', 2, ARRAY[7, 8]::integer[]),
  ('c-mis205', 4, ARRAY[7, 8, 9]::integer[]),
  ('c-ghc202', 1, ARRAY[1, 2]::integer[]),
  ('c-nur501', 2, ARRAY[11, 12]::integer[]),
  ('c-nur701', 4, ARRAY[11, 12]::integer[]),
  ('c-nur402', 6, ARRAY[5, 6]::integer[]),
  ('c-nur418', 1, ARRAY[11, 12, 13]::integer[]),
  ('c-pbh105', 3, ARRAY[13, 14]::integer[]),
  ('c-mw208', 7, ARRAY[3, 4]::integer[]),
  ('c-ghc512', 7, ARRAY[6, 7]::integer[]),
  ('c-slp106', 4, ARRAY[1, 2]::integer[]),
  ('c-swc304', 5, ARRAY[9, 10]::integer[])
ON CONFLICT (course_id, day, periods) DO NOTHING;

INSERT INTO public.course_prerequisites (course_id, prereq_code, prereq_name) VALUES
  ('c-nur301', 'MED102', '解剖學及生理學'),
  ('c-nur301', 'NUR105', '基本護理學（一）'),
  ('c-nur302', 'GEN103', '生物統計學'),
  ('c-nur305', 'NUR201', '健康評估'),
  ('c-nur308', 'NUR201', '健康評估'),
  ('c-nur312', 'NUR204', '藥理學'),
  ('c-nur315', 'NUR204', '藥理學'),
  ('c-nur315', 'NUR208', '病理學'),
  ('c-nur318', 'NUR105', '基本護理學（一）'),
  ('c-nur320', 'GEN103', '生物統計學'),
  ('c-nur204', 'MED102', '解剖學及生理學')
ON CONFLICT (course_id, prereq_code) DO NOTHING;

INSERT INTO public.course_gradings (course_id, label, weight) VALUES
  ('c-nur301', '平時小考與案例討論', 25),
  ('c-nur301', '期中筆試', 30),
  ('c-nur301', 'OSCE 情境測驗', 20),
  ('c-nur301', '期末綜合評量', 25),
  ('c-nur302', '文獻搜尋與評讀報告', 30),
  ('c-nur302', '研究倫理與期中測驗', 25),
  ('c-nur302', '期末研究計畫書發表', 45),
  ('c-nur305', '課堂參與及臨床教具製作', 25),
  ('c-nur305', '期中測驗', 35),
  ('c-nur305', '期末測驗與情境演練', 40),
  ('c-nur308', '治療性遊戲方案設計', 25),
  ('c-nur308', '期中測驗', 35),
  ('c-nur308', '期末測驗', 40),
  ('c-nur312', '藥物不良反應案例分析', 35),
  ('c-nur312', '期中臨床處方判讀測驗', 30),
  ('c-nur312', '期末病安改善提案報告', 35),
  ('c-nur315', '動脈血氣體分析隨堂測驗', 30),
  ('c-nur315', '模擬急救情境實作', 35),
  ('c-nur315', '期末病例統整評量', 35),
  ('c-nur318', '社區資源盤點報告', 30),
  ('c-nur318', '居家訪視紀錄與衛教單張', 35),
  ('c-nur318', '期末健康促進提案成果展', 35),
  ('c-nur320', 'PubMed / Cochrane 檢索作業', 30),
  ('c-nur320', '森林圖與偏差風險評讀', 35),
  ('c-nur320', '期末實證臨床應用簡報', 35),
  ('c-nur204', '隨堂測驗與藥物卡片整理', 25),
  ('c-nur204', '期中筆試', 35),
  ('c-nur204', '期末筆試', 40),
  ('c-gen101', '閱讀札記與課堂討論', 30),
  ('c-gen101', '敘事醫學短文寫作', 35),
  ('c-gen101', '期末專題書寫', 35),
  ('c-gen204', '課堂互動與提示詞實作練習', 30),
  ('c-gen204', '醫療 AI 倫理案例書面反思', 30),
  ('c-gen204', '期末跨領域智慧照護專題', 40),
  ('c-gen209', '每週正念練習日誌', 35),
  ('c-gen209', '課堂參與及小組分享', 30),
  ('c-gen209', '期末自我照護行動計畫', 35),
  ('c-gen212', '紀錄片賞析與導讀討論', 30),
  ('c-gen212', '期中醫療史踏查筆記', 30),
  ('c-gen212', '期末人物訪談專題報告', 40),
  ('c-gen215', '情境演練參與度', 30),
  ('c-gen215', '醫療爭議判決評析', 35),
  ('c-gen215', '期末溝通腳本角色扮演', 35),
  ('c-hcm210', '品管工具（魚骨圖／柏拉圖）實作', 30),
  ('c-hcm210', '期中醫院評鑑案例分析', 30),
  ('c-hcm210', '期末品管圈（QCC）改善發表', 40),
  ('c-mis205', 'FHIR Resource 建模作業', 35),
  ('c-mis205', '期中系統架構測驗', 25),
  ('c-mis205', '期末健康資料整合專題', 40),
  ('c-ghc202', '高齡模擬體驗反思報告', 25),
  ('c-ghc202', '居家環境檢核實務測驗', 35),
  ('c-ghc202', '期末輔具適配個案規劃', 40),
  ('c-nur501', '理論概念剖析報告', 35),
  ('c-nur501', '課堂帶領與批判討論', 30),
  ('c-nur501', '期末理論應用研究構想', 35),
  ('c-nur701', 'Weekly Philosophical Critique', 30),
  ('c-nur701', 'Qualitative Field Memo', 30),
  ('c-nur701', 'Publishable Manuscript Draft', 40),
  ('c-nur402', '線上出席與同步討論', 30),
  ('c-nur402', 'CMS 評估與照顧計畫作業', 35),
  ('c-nur402', '期末個案管理整合簡報', 35),
  ('c-nur418', '線上學習時數與單元測驗', 35),
  ('c-nur418', '職場人因風險評估作業', 30),
  ('c-nur418', '期末健康促進計畫書', 35),
  ('c-pbh105', '每週實作筆記本（Notebook）', 40),
  ('c-pbh105', '期中資料視覺化圖表作業', 25),
  ('c-pbh105', '期末健康議題數據報告', 35),
  ('c-mw208', 'Seminar Participation & Case Critique', 30),
  ('c-mw208', 'Country Maternal Policy Brief', 35),
  ('c-mw208', 'Final Oral Presentation', 35),
  ('c-ghc512', '跨校分組案例研討', 35),
  ('c-ghc512', '社區實地參訪心得', 25),
  ('c-ghc512', '期末跨領域整合方案', 40),
  ('c-slp106', '聲學頻譜分析作業', 35),
  ('c-slp106', '期中測驗', 30),
  ('c-slp106', '期末聽語整合評量', 35),
  ('c-swc304', '非同步影音討論區參與', 35),
  ('c-swc304', '醫院社工個案紀錄分析', 30),
  ('c-swc304', '期末跨專業合作反思報告', 35)
ON CONFLICT (course_id, label) DO NOTHING;

INSERT INTO public.course_weekly_outlines (course_id, week, topic) VALUES
  ('c-nur301', '第 1–4 週', '體液電解質平衡、手術全期護理與疼痛處置'),
  ('c-nur301', '第 5–8 週', '呼吸系統與心血管疾病照護（含心電圖判讀）'),
  ('c-nur301', '第 9–13 週', '內分泌及新陳代謝疾病護理與衛教設計'),
  ('c-nur301', '第 14–18 週', '消化與泌尿系統照護及 OSCE 臨床模擬評量'),
  ('c-nur302', '第 1–4 週', '實證護理 PICO 問題形成與系統性資料庫檢索'),
  ('c-nur302', '第 5–9 週', '量性研究設計、信效度檢定與抽樣方法'),
  ('c-nur302', '第 10–14 週', '質性訪談法、研究倫理審查（IRB）規範'),
  ('c-nur302', '第 15–18 週', '小組研究計畫書口頭報告與同儕互評'),
  ('c-nur305', '第 1–4 週', '受孕與胎兒發育、妊娠期身心調適與產前評估'),
  ('c-nur305', '第 5–9 週', '待產與分娩機轉、減痛分娩護理處置'),
  ('c-nur305', '第 10–14 週', '產褥期護理、新生兒即刻評估與親子依附'),
  ('c-nur305', '第 15–18 週', '高危險妊娠及產科急症之團隊協作照護'),
  ('c-nur308', '第 1–4 週', '兒童生長發展評估、預防接種與安全防護'),
  ('c-nur308', '第 5–9 週', '住院兒童壓力反應與非創傷性照護技巧'),
  ('c-nur308', '第 10–14 週', '兒科常見呼吸、感染與先天性心臟病護理'),
  ('c-nur308', '第 15–18 週', '兒童慢性病居家支持與安寧緩和照護'),
  ('c-nur312', '第 1–5 週', '給藥三讀五對與智慧醫療閉環給藥系統'),
  ('c-nur312', '第 6–10 週', '高警訊藥物（抗凝血劑、胰島素、化療藥）監測'),
  ('c-nur312', '第 11–14 週', '多重用藥長者藥事照護與腎肝功能劑量調整'),
  ('c-nur312', '第 15–18 週', '用藥異常 RCA 分析與改善方案簡報'),
  ('c-nur315', '第 1–4 週', '休克分類與血液動力學進階監測（CVP / Arterial Line）'),
  ('c-nur315', '第 5–9 週', '機械通氣模式設定與呼吸器脫離評估'),
  ('c-nur315', '第 10–14 週', '敗血症組合式照護（Sepsis Bundle）與器官衰竭防治'),
  ('c-nur315', '第 15–18 週', '重症鎮靜止痛評估與家屬決策溝通'),
  ('c-nur318', '第 1–4 週', '社區評估模式（檔風玻璃調查法）與流行病學指標'),
  ('c-nur318', '第 5–9 週', '長照 2.0 服務體系與失能個案轉介流程'),
  ('c-nur318', '第 10–14 週', '居家三管照護、在宅急症與遠距健康監測'),
  ('c-nur318', '第 15–18 週', '社區健康營造方案實地報告與反思'),
  ('c-nur320', '第 1–4 週', '實證五大步驟（5A）與問題架構化進階技巧'),
  ('c-nur320', '第 5–9 週', '隨機對照試驗（RCT）偏差風險評估工具演練'),
  ('c-nur320', '第 10–14 週', '統合分析異質性指標與 GRADE 證據等級判讀'),
  ('c-nur320', '第 15–18 週', '臨床照護標準（SOP）實證修訂發表'),
  ('c-nur204', '第 1–4 週', '藥物動力學、受體作用與自主神經系統藥物'),
  ('c-nur204', '第 5–9 週', '心血管、利尿劑與中樞神經系統藥物'),
  ('c-nur204', '第 10–14 週', '抗感染藥物（抗生素、抗病毒）與內分泌製劑'),
  ('c-nur204', '第 15–18 週', '抗腫瘤藥物、免疫調節劑與解毒劑總整理'),
  ('c-gen101', '第 1–5 週', '語言表達、聆聽與臨床故事結構'),
  ('c-gen101', '第 6–10 週', '病痛敘事與照顧者視角文本分析'),
  ('c-gen101', '第 11–14 週', '跨文化醫療田野觀察紀錄練習'),
  ('c-gen101', '第 15–18 週', '期末故事集朗讀與反思發表'),
  ('c-gen204', '第 1–4 週', '智慧醫療現況與臨床資料特性介紹'),
  ('c-gen204', '第 5–9 週', '醫學影像辨識、穿戴裝置預測模型案例'),
  ('c-gen204', '第 10–14 週', '大型語言模型於護理紀錄與衛教自動化之應用與風險'),
  ('c-gen204', '第 15–18 週', '法規認證（SaMD）與期末小組成果發表'),
  ('c-gen209', '第 1–4 週', '壓力生理反應與自動導航模式的覺察'),
  ('c-gen209', '第 5–9 週', '呼吸靜觀、身體掃描與正念伸展體驗'),
  ('c-gen209', '第 10–14 週', '助人者慈悲疲勞預防與非暴力溝通實踐'),
  ('c-gen209', '第 15–18 週', '整合個人減壓處方箋與期末圓桌分享'),
  ('c-gen212', '第 1–4 週', '台灣早期傳教士醫療與漢醫傳統交會'),
  ('c-gen212', '第 5–9 週', '公共衛生制度建立、傳染病防治與護產教育萌芽'),
  ('c-gen212', '第 10–14 週', '偏鄉醫療奉獻故事與全民健康保險之社會意義'),
  ('c-gen212', '第 15–18 週', '當代醫療人文敘事與口述歷史發表'),
  ('c-gen215', '第 1–4 週', '醫預法架構、告知義務與病歷記載法律效力'),
  ('c-gen215', '第 5–9 週', '壞消息告知（SPIKES）與危機現場情緒安撫'),
  ('c-gen215', '第 10–14 週', '醫療爭議調解程序模擬與關懷小組運作'),
  ('c-gen215', '第 15–18 週', '實務情境腳本演練與專家講評'),
  ('c-hcm210', '第 1–4 週', '病人安全八大目標與異常事件通報文化'),
  ('c-hcm210', '第 5–9 週', '品管七大手法與流程再造（Lean Healthcare）'),
  ('c-hcm210', '第 10–14 週', '醫療品質指標建置與儀表板數據視覺化'),
  ('c-hcm210', '第 15–18 週', '跨專業團隊品管圈成果競賽發表'),
  ('c-mis205', '第 1–4 週', '醫療資訊系統（HIS / NIS）架構與臨床工作流'),
  ('c-mis205', '第 5–9 週', '國際病歷標準 HL7 FHIR Patient / Observation 實作'),
  ('c-mis205', '第 10–14 週', '資安法規、個資去識別化與健保雲端藥歷介面設計'),
  ('c-mis205', '第 15–18 週', '跨系智慧照護原型系統展示'),
  ('c-ghc202', '第 1–4 週', '高齡老化生理限制與通用設計（Universal Design）'),
  ('c-ghc202', '第 5–9 週', '移位、沐浴及溝通類輔具操作與安全評估'),
  ('c-ghc202', '第 10–14 週', '智慧離床感測、防跌系統與無障礙空間改造補助'),
  ('c-ghc202', '第 15–18 週', '長者個案居家環境改善提案發表'),
  ('c-nur501', '第 1–5 週', '護理知識發展哲學與後設典範'),
  ('c-nur501', '第 6–10 週', '自我照顧理論、壓力調適與轉銜照護模型'),
  ('c-nur501', '第 11–14 週', '概念分析法（Walker & Avant）實務演練'),
  ('c-nur501', '第 15–18 週', '碩士論文理論架構口頭發表'),
  ('c-nur701', 'Weeks 1–4', 'Positivism, Interpretivism, and Critical Theory in Nursing'),
  ('c-nur701', 'Weeks 5–9', 'Phenomenology, Grounded Theory, and Ethnographic Inquiry'),
  ('c-nur701', 'Weeks 10–14', 'Trustworthiness, Reflexivity, and Cross-Cultural Translation'),
  ('c-nur701', 'Weeks 15–18', 'Doctoral Colloquium Presentation'),
  ('c-nur402', '第 1–5 週', '台灣長照政策架構與 A/B/C 級據點連動'),
  ('c-nur402', '第 6–10 週', '失能失智評估工具與個別化照顧計畫（ISP）'),
  ('c-nur402', '第 11–14 週', '在宅醫療與機構喘息服務資源協調'),
  ('c-nur402', '第 15–18 週', '同步遠距案例研討發表'),
  ('c-nur418', '第 1–5 週', '職業安全衛生法與勞工健康保護規則解析'),
  ('c-nur418', '第 6–10 週', '異常工作負荷促發疾病預防與健檢分級管理'),
  ('c-nur418', '第 11–14 週', '職場心理健康與母性保護實施案例'),
  ('c-nur418', '第 15–18 週', '企業健康促進提案設計與評析'),
  ('c-pbh105', '第 1–5 週', '健康資料結構、Pandas 基礎與資料清理'),
  ('c-pbh105', '第 6–10 週', '衛福部開放資料探索與統計摘要'),
  ('c-pbh105', '第 11–14 週', '醫療儀表板設計與預測模型概念'),
  ('c-pbh105', '第 15–18 週', '學士後跨域專題成果展示'),
  ('c-mw208', 'Weeks 1–5', 'Global Maternal Mortality Trends & SDG Targets'),
  ('c-mw208', 'Weeks 6–10', 'Midwifery-Led Models & Respectful Maternity Care'),
  ('c-mw208', 'Weeks 11–14', 'Digital Perinatal Monitoring in Low-Resource Settings'),
  ('c-mw208', 'Weeks 15–18', 'Cross-National Case Presentations'),
  ('c-ghc512', '第 1–5 週', '超高齡社會社區整合照護（ICOPE）架構'),
  ('c-ghc512', '第 6–10 週', '失智友善社區與跨專業團隊溝通'),
  ('c-ghc512', '第 11–14 週', '科技賦能高齡照護與智慧社區示範場域參訪'),
  ('c-ghc512', '第 15–18 週', '跨校專題競賽與專家點評'),
  ('c-slp106', '第 1–5 週', '呼吸、發聲與構音系統解剖生理'),
  ('c-slp106', '第 6–10 週', '母音共振峰與語音聲學軟體實作'),
  ('c-slp106', '第 11–14 週', '外耳、中耳與內耳聽覺傳導機轉'),
  ('c-slp106', '第 15–18 週', '臨床語音與聽覺障礙案例初探'),
  ('c-swc304', '第 1–5 週', '醫務社工角色定位與家庭系統評估'),
  ('c-swc304', '第 6–10 週', '病家經濟困境資源連結與社會福利轉介'),
  ('c-swc304', '第 11–14 週', '末期病人悲傷輔導與預立醫療照護諮商'),
  ('c-swc304', '第 15–18 週', '跨校實務講座統整報告')
ON CONFLICT (course_id, week, topic) DO NOTHING;

COMMIT;

-- ----------------------------------------------------------------------------
-- 4. 驗收查詢（於 Neon SQL Editor 執行後確認）
-- ----------------------------------------------------------------------------

-- (A) 五張資料表筆數檢查
SELECT 'courses' AS table_name, COUNT(*) AS row_count FROM public.courses
UNION ALL SELECT 'course_schedules', COUNT(*) FROM public.course_schedules
UNION ALL SELECT 'course_prerequisites', COUNT(*) FROM public.course_prerequisites
UNION ALL SELECT 'course_gradings', COUNT(*) FROM public.course_gradings
UNION ALL SELECT 'course_weekly_outlines', COUNT(*) FROM public.course_weekly_outlines;

-- (B) 主子表 JOIN 與陣列欄位型別驗證（確認 special_flags=text[], periods=integer[]）
SELECT
  c.id,
  c.code,
  c.name,
  c.special_flags,
  pg_typeof(c.special_flags) AS special_flags_type,
  s.day,
  s.periods,
  pg_typeof(s.periods) AS periods_type,
  COUNT(DISTINCT p.id) AS prereq_count,
  COUNT(DISTINCT g.id) AS grading_count,
  COUNT(DISTINCT w.id) AS outline_count
FROM public.courses c
LEFT JOIN public.course_schedules s ON s.course_id = c.id
LEFT JOIN public.course_prerequisites p ON p.course_id = c.id
LEFT JOIN public.course_gradings g ON g.course_id = c.id
LEFT JOIN public.course_weekly_outlines w ON w.course_id = c.id
GROUP BY c.id, c.code, c.name, c.special_flags, s.day, s.periods
ORDER BY c.code ASC
LIMIT 10;

-- (C) 孤立子表資料檢查（預期全部為 0）
SELECT 'orphan_schedules' AS check_name, COUNT(*) AS cnt
  FROM public.course_schedules s LEFT JOIN public.courses c ON c.id = s.course_id WHERE c.id IS NULL
UNION ALL
SELECT 'orphan_prerequisites', COUNT(*)
  FROM public.course_prerequisites p LEFT JOIN public.courses c ON c.id = p.course_id WHERE c.id IS NULL
UNION ALL
SELECT 'orphan_gradings', COUNT(*)
  FROM public.course_gradings g LEFT JOIN public.courses c ON c.id = g.course_id WHERE c.id IS NULL
UNION ALL
SELECT 'orphan_outlines', COUNT(*)
  FROM public.course_weekly_outlines w LEFT JOIN public.courses c ON c.id = w.course_id WHERE c.id IS NULL;
