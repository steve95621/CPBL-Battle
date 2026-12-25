# CPBL Sabermetrics Arena｜中職進階數據對戰站

整合 **1990–2024 年中華職棒（CPBL）** 歷年投打與守備數據，提供 **120 場逐打席模擬對戰**、**最佳九人 / 金手套資格過濾**、**連線房間即時選秀** 與 **球員進階數據分析** 的全端網頁應用。

---

## 核心功能

### 1. 120 場進階數據模擬對戰競技場
- **完整編制**：`5 先發輪值 (SP1–SP5)` + `3 中繼投手 (RP1–RP3)` + `9 棒先發打線 (1棒–9棒)`，支援自訂棒次、先發/中繼順序與守備位置（`C / 1B / 2B / 3B / SS / LF / CF / RF / DH`）。
- **逐打席 Log5 機率模型**：依指定年份的真實打擊（`AVG / OBP / SLG / 1B / 2B / 3B / HR / BB / SO / GIDP`）、跑壘（`SB / CS / SB%`）、守備（`FLD% / E / DP`）與投球數據模擬完整 120 場例行賽（含延長賽），產出戰績、勝差走勢圖與 7 項深度賽後分析。
- **CPBL 規章與資格審查**：
  - 自動套用 **最佳九人暨 DH 規則** / **金手套守備規則**，場次、打席或局數未達門檻之年份自動擋掉，並預設鎖定最強合格年（亦可在對戰表下拉自選其他合格年份）。
  - **洋將名額上限 3 名**，並內建 **羅力條款（一軍滿 9 年視同本土）** 與 **永田條款（旅台外籍生/業餘達標視同本土）** 開關。
- **連線房間 & 自訂選角順序**：
  - 支援建立/加入 **房號＋驗證碼** 即時連線房間（Server-Sent Events 同步選角、棒次與模擬結果）。
  - 支援自訂先選方與每輪選角人數序列（預設蛇形選秀 `1-2-2-2-2-2`）。

### 2. 球員進階分析 & 聯盟排行榜
- **1,472 位歷代球員（1990–2024）**：支援 `Ctrl+K` 指令面板快搜中文姓名、英文全名與國籍。
- **進階指標與視覺化**：計算 `wRC+`、`OPS+`、`wOBA`、`ISO`、`BABIP`、`ERA+`、`FIP`、`LOB%` 與聯盟 PR 百分位數（0–99），搭配 `Recharts` 五維雷達圖（支援雙人 PK 對比）與歷年走勢圖。
- **可排序排行榜**：使用 `@tanstack/react-table` 實作即時多欄排序排行榜，並附有「野球革命 Rebas」與「中職官網」快速交叉查閱連結。

---

## 技術棧
- **Frontend**: React 19, Vite, Tailwind CSS v4, Framer Motion, Lucide React, Recharts, TanStack Table v8, Radix UI, cmdk
- **Backend**: Node.js 原生 HTTP Server + SSE 即時同步（零外部後端依賴）

---

## 快速啟動

```bash
# 1. 安裝套件
npm install

# 2. 建置前端頁面
npm run build

# 3. 啟動伺服器（預設埠號 3456）
npm start
```

啟動後在瀏覽器開啟 `http://localhost:3456` 即可使用。

> 開發模式可同時執行 `node server.js` 與 `npm run dev`（Vite 預設會將 `/api` 代理至 `http://localhost:3456`）。

---

## 資料來源與授權
- 歷年球員與投打守備統計資料整理自 [ldkrsi/cpbl-opendata](https://github.com/ldkrsi/cpbl-opendata)
- 進階數據架構參考 [rebas-tw/rebas.tw-open-data](https://github.com/rebas-tw/rebas.tw-open-data)（ODC-By 授權）
- 本專案程式碼採用 MIT License。
