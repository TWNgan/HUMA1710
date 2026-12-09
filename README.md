# HUMA1710 溫習網站

HKUST HUMA1710 *The Art of Thinking in the Hong Kong Context* 溫習網站。每個網站都係**單一 HTML 檔**，可離線使用，手機都用得；進度只儲存喺你自己部機嘅瀏覽器（localStorage）。

| 網站 | 範圍 | 連結 |
|---|---|---|
| **Final 衝刺站** | Modules 4–6 | 👉 https://twngan.github.io/HUMA1710/HUMA1710_Final_Study.html |
| **Midterm 衝刺站** | Modules 2 & 3 | 👉 https://twngan.github.io/HUMA1710/ |

## Final 衝刺站（Modules 4–6）

期末考：Modules 4–6、80 分鐘、MC＋True/False＋proof of validity。

- 📚 **筆記**（繁體中文＋英文關鍵詞）：對確性與論證形式、符號邏輯與真值表、簡捷法（proof of validity）、定言命題與四角對當、定言三段論、謬誤（「四不」框架）
- 🧮 **Proof 訓練器**：照官方格式逐步示範簡捷法（Truth-value 行＋Step 行＋紅色矛盾格＋結論句）；題庫有 slides、handout sample questions、optional class 練習，仲可以隨機出新題
- 🔺 **三段論訓練器**（S/P/M、樣態格、Salmon／Copi 規則、范恩圖）、🔲 **四角對當訓練器**（傳統 vs 布氏、換位／換質／換質位、翻譯標準式）、🎭 **謬誤情境訓練**（先揀「四不」大類，再揀具體謬誤）
- ✍️ **練習**：約 750 條 MC + True/False，即時對答案＋解釋；⏱️ **模擬考**：80 分鐘，Part A/B/C（proof 題用紙筆做）
- 🃏 **閃卡**、❌ **錯題本**、⚡ **速記表**、🔀 **易混淆對照**、🧭 **讀書方法**（有研究根據嘅衝刺計劃）

## Midterm 衝刺站（Modules 2 & 3）

- 📚 **筆記**（繁體中文＋英文關鍵詞）：語理分析、問題分類、語言的陷阱（李天命 6 陷阱／講者 4 陷阱＋謬誤）、Copi: Language、定義、意義判準、兩個基要的方法學區分
- ✍️ **練習**：約 700 條 MC + True/False，即時對答案＋解釋；答錯會間隔再出（spaced retrieval）
- ⏱️ **模擬考**：計時、同真考試一樣格式
- 🃏 **閃卡**（Leitner boxes）、❌ **錯題本**、⚡ **速記表**、🔀 **易混淆對照**、🎙️ **課堂補充**（考試提示）

設計根據學習科學研究：practice testing（retrieval practice）同 distributed practice 係 Dunlosky et al. (2013) 評為最高效用嘅兩種方法；練習題型同考試一致（Adesope et al., 2017）。

## 結構

```
index.html                 ← GitHub Pages 入口：Midterm 網站（build 出嚟嘅單一檔案）
HUMA1710_Midterm_Study.html← 同一個檔案（離線用）
HUMA1710_Final_Study.html  ← Final 網站（build 出嚟嘅單一檔案）
notes/                     ← Midterm 各章筆記（Markdown）
notes/final/               ← Final 各章筆記（Markdown）
study-site/                ← Midterm 網站原始碼
  build.js                 ← node build.js：notes + data + content → index.html
  src/                     ← template / styles / app.js
  data/                    ← mc.js（MC 題）、cards.js（閃卡）、lecture_q_*.json（課堂題）
  content/                 ← 讀書方法、速記表、易混淆、課堂補充
final-site/                ← Final 網站原始碼
  build.js                 ← node build.js：notes/final + data + content → HUMA1710_Final_Study.html
  gen.js                   ← 自動出題（三段論、四角對當、proof、謬誤）
  src/logic.js             ← 邏輯引擎（真值表、簡捷法、三段論規則、范恩圖）
  data/                    ← mc.js、cards.js、proofs.js（proof 題庫）、fallacy.js（謬誤情境）
  content/                 ← 讀書方法、速記表、易混淆
  test/                    ← node test/logic.test.js
```

重新 build：

- Midterm：`cd study-site && npm install && node build.js`
- Final：`cd final-site && npm install && node build.js`

> 課程原始材料（lecture notes、slides、readings、handouts、錄音）屬版權材料，冇放入此 repo。
