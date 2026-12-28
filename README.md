# 北護智慧課程預選與規劃系統

一個結合課程查詢、多條件篩選、課表預排與學期資料分流（`1151` / `1142` / `demo` 示範模式）的 Web 應用系統。

## 功能特色

- **多學期資料分流**：支援透過網址參數與介面切換 `115學年度 第1學期` (`1151`)、`1142` 及內建 `示範` (`demo`) 學期，不同學期資料彼此獨立互不覆蓋。
- **課程搜尋與進階篩選**：支援關鍵字搜尋、部別、學制、年級、系所、課別、節次與特殊課程標籤篩選。
- **即時預選課表**：右側提供週一至週五／週末與夜間節次的課表視覺化檢視、學分統計與預排清單。
- **雲端資料庫串接**：透過 Vercel Serverless Functions (`/api/courses`) 串接 Neon PostgreSQL，並提供安全的 `demo` 示範資料匯入腳本。

## 技術架構

- **前端**：React / Vite / TypeScript
- **後端 API**：Vercel Serverless Functions (`api/courses.ts`)
- **資料庫**：Neon (PostgreSQL)
- **部署平台**：GitHub + Vercel

## 本地開發

1. **安裝依賴套件**

```bash
npm install
```

2. **設定環境變數**

將 `.env.example` 複製一份命名為 `.env`，並填入你的 Neon PostgreSQL 連線字串（例如 `DATABASE_URL`）。

> 請勿將包含真實密碼的 `.env` 檔案提交至 GitHub。

3. **啟動開發伺服器**

```bash
npm run dev
```

## 資料庫設定（Neon PostgreSQL）

若要初始化資料庫或新增 `demo` 示範學期，請於 **Neon SQL Editor** 依序執行專案 `sql/` 目錄下的腳本：

1. `sql/neon_init.sql`：建立基礎資料表結構。
2. `sql/neon_add_semester_and_demo.sql`：安全新增 `semester` 欄位（既有資料預設歸屬 `1151`），並以 `demo-c-*` 獨立前綴匯入 26 門示範課程與相關子表（不含 `TRUNCATE` 或 `DROP`）。

### 驗收查詢

```sql
SELECT semester, COUNT(*) AS course_count
FROM public.courses
GROUP BY semester
ORDER BY semester;
```

## 部署至 Vercel

1. 將專案推送至 GitHub 分支。
2. 在 Vercel 匯入此 Repository，並於 **Settings → Environment Variables** 設定與 `.env` 相同的 `DATABASE_URL`。
3. 推送後 Vercel 會自動觸發建置與部署。

> 注意：Vercel Serverless Functions 使用 Node.js ESM 解析，`api/` 目錄下若引用其他本機 TypeScript/JS 模組，相對路徑 `import` 需加上 `.js` 副檔名（例如 `../src/utils/sanitize.js`），以避免 `ERR_MODULE_NOT_FOUND` 錯誤。
