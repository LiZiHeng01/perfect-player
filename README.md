# Perfect Player

一个纯网页的篮球生涯模拟游戏：创建自己的球员，从现役球员与名人堂/近代全明星惊喜卡身上获取能力，完成一个虎扑风格的 NBA 单赛季。

在线体验：
- <https://liziheng01.github.io/perfect-player/>（当前版本）
- <https://zyz9408.github.io/perfect-player/>（原版）
- <https://lyhshushu.github.io/baske/>（旧版）

## 本地运行

这是静态网页项目，不需要 Unity 或构建工具。使用任意静态服务器打开项目根目录即可，例如：

```bash
python -m http.server 8035
```

然后访问 <http://localhost:8035/>。

## 内容

- 统一篮球风格的 Perfect Player UI
- 已移除“征服联盟”模式
- 6 张球员大头照：亚洲 2 张、白人 2 张、黑人 2 张
- 2026-27 单赛季：30 支球队共 521 名现役球员，评分依据为 2025-26 常规赛表现；属性来源按“随机年份 → 随机球队 → 随机球员”生成
- 属性抽取池：30 支球队各保留 12 名现役球员，另有 5 张名人堂/近代全明星历史惊喜卡
- 比赛、赛季模拟、奖项名单仍只使用现役球员；历史球员只在选属性阶段出现
- 每轮固定抽取 5 人，同轮不重复；历史卡有 20% 轮次概率出现，且每轮最多 1 张
- 历史惊喜卡优先名人堂球员，名人堂不足时使用 1984 年后全明星；特里·卡明思、诺姆·尼克松不进入历史惊喜池
- 所有历史惊喜卡均直接读取 `assets/data/perfect-player-historical-peak-table.json` 中固定的 150 张巅峰卡；日常生成不再扫描 1–19 号名单
- 普通重选用完后可使用最多 3 次模拟广告重选，暂不接入真实广告 SDK
- 现役球员头像沿用虎扑 BuildPlayer 的 `NBA_PLAYER_IMAGES` → NBA player ID → `260x190` 头像接口，并已全部本地缓存
- 2026 年 60 个选秀顺位均补齐 NBA 官方资料页大头照；官方 CDN 尚未更新的少数新秀使用 NBA 官方选秀媒体肖像，不使用灰色占位剪影
- NBA CDN 缺少头像的现役球员使用 ESPN 官方球员资料大头照，并缓存到 `assets/images/Player/espn-current/`
- 历史惊喜球员头像由 NBA CDN 批量抓取并本地化，灰色占位图自动替换为项目历史缓存或公开真实肖像；历史缓存中的特里·卡明思、诺姆·尼克松头像也已补齐
- 2026-27 名单中未进入官方头像清单的新秀/新援，也会在生成名单时下载并缓存官方或 ESPN 头像
- 头像与游戏数据均从网页本地资源加载
- `tools/generate_ai_avatars.py` 可使用 DashScope API 重新生成头像；API Key 只从环境变量读取，不写入仓库

## 扩展玩法：战术目标 · 传奇图鉴 · 生涯结局

扩展内容集中在 `assets/js/perfect-player-expansion.js`，在 `perfect-player-youth-keygame.js` 之后加载。模块不重写主引擎，只包裹现有的比赛模拟、赛季保存与退役结算函数。

### 季前战术

每个赛季开始前会弹出季前战术简报，可从 5 套体系中选择 1 套，选择后整季锁定：

- ⚖️ 均衡体系：无属性加成，目标最稳定
- 🔥 跑轰进攻：三分、中投、终结与运动能力提升，防守下降
- 🛡️ 铁血防守：外线/内线防守、盖帽与篮板提升，投射下降
- 👑 巨星单打：关键球、中投与终结提升，传球下降
- 🤝 团队篮球：传球、控球、运动能力与关键球提升，终结下降

战术加成只在比赛模拟期间临时写入 `STATE.attrs`，模拟结束后恢复，并会清理用户球队的阵容缓存；胜率修正同时适用于用户球队作为主队或客队的情况。自动化测试环境（`navigator.webdriver`）会自动选择均衡体系，避免阻塞原有流程。

### 赛季目标

每个战术生成 3 个赛季目标：1 个胜场目标 + 1 个战术风格目标 + 1 个季后赛/荣誉目标。目标随球队实力、球员总评、年龄和上赛季胜场缩放。

- 每完成 1 项获得对应球探点（40 / 40 / 50）
- 参与结算额外获得 10 球探点
- 3 项全部完成额外获得 30 球探点和 1 个免费卡包
- 目标在 `saveCurrentSeasonToCareer()` 真正写入生涯前结算，因此自动存档快照已包含 `settled/result`
- 赛季结算页会注入目标完成卡片，并链接到传奇图鉴

### 球探点与历史球星卡

历史球星卡目录直接读取运行时历史球员数据；数据缺失时回退到 `assets/data/perfect-player-historical-peak-table.json`，共 150 张卡、覆盖 30 支球队。

- 卡包价格 100 球探点，每包 5 张
- 稀有度按巅峰评分划分：普通 / 稀有（88+）/ 史诗（93+）/ 传说（97+）
- 每包至少 1 张稀有及以上；连续 40 抽未出史诗/传说时触发史诗保底
- 重复卡自动返还 10 球探点
- 集齐同一球队的全部 5 张卡，一次性奖励 60 球探点
- 图鉴支持按已拥有/未拥有/稀有度/球队筛选，并显示套卡进度

### 生涯结局图鉴

退役结算时根据生涯荣誉与数据分类出最多 3 个永久结局，共 13 种，包括 GOAT 之神、王朝缔造者、一人一城、三万分先生、防守之神、常青树、流浪巨星、悲情英雄、MVP 收割机、全明星常客、名人堂传奇、冠军拼图与职业球员。结局跨存档永久保存，并记录达成次数。

### 持久化

- `pp_scout_v1`：球探点、免费卡包、保底计数、卡牌、套卡、结局、目标历史（跨生涯）
- `career.expansion.seasons[赛季号]`：战术、目标、结算状态与结果（随主存档保存）
- 主菜单“我的收藏”面板和 `PP_EXP` 调试 API（`openVault`、`openTacticsLab`、`buyPack`、`getMeta`、`getCards`、`getSeasonState`、`generateGoals`、`settleSeasonGoals`、`classifyEndings`、`recordCareerEndings` 等）可用于手动验证

回归测试：

```powershell
node tests/perfect-player-expansion-smoke.js --port 8044
node tests/perfect-player-hupu-smoke.js --port 8039
```

## 2026-27 名单更新

- 现役名单：ESPN 2026-27 球队 roster API，30 支球队共 521 人
- 评分依据：回归球员保留 2025-26 常规赛表现评分；2026 新秀按选秀顺位曲线生成，16 名新援单独建模
- 选秀资料：ESPN 2026 NBA Draft API（60 个顺位，使用 `overall` 而非每轮重排的 `pick`）
- 数据审计：`assets/data/nba-2026-27-roster-report.json`，包含 436 名回归球员、69 名新秀、16 名新援和 89 名离队球员
- 建球员精选池同步刷新：每队 12 人，共 360 名现役球员，其中 32 名是 2026 新秀；150 张历史巅峰卡保持不变
- 缓存源文件：`assets/data/nba-2026-27-espn-rosters.json`、`assets/data/nba-2026-27-draft.json`

```powershell
node tools/update_2026_27_rosters.mjs --refresh
node tools/update_2026_27_build_pool.mjs
```

这是 2026-27 的一次性迁移工具，会读取上一赛季的名单和评分作为基线。重复生成前需先从 git 恢复上赛季的 `script-01` 与 `current-player-ratings-2026.js`，否则工具会直接报错，避免把全部球员误判为回归球员。

## 头像生成 API

```powershell
$env:DASHSCOPE_API_KEY = '你的 API Key'
python tools/generate_ai_avatars.py
```

脚本默认使用 DashScope 的 `wan2.2-t2i-plus`，也支持通过 `DASHSCOPE_BASE_URL`、`DASHSCOPE_WORKSPACE_ID` 和 `DASHSCOPE_REGION` 配置兼容环境。

## 精选名单与头像来源

```powershell
python tools/build_perfect_player_pool.py
python tools/fetch_hupu_current_headshots.py
python tools/fetch_historical_headshots.py
```

虎扑参考页：<https://activity-static.hupu.com/colorbox-activities/activity-project-ai-1783761934042/__ai_app.html>。
现役头像模板：`https://cdn.nba.com/headshots/nba/latest/260x190/{nbaId}.png`。
历史头像来源模板：`https://cdn.nba.com/headshots/nba/latest/1040x760/{nbaId}.png`。下载后的静态图片随网页发布，运行时不依赖外部头像接口。
2026 选秀头像清单：`assets/data/official-headshot-manifest.json`；抓取脚本：`tools/fetch-official-headshots.js`。

## Current historical-player rules

- Historical surprise cards are drawn with a 20% chance, with at most one historical card per round.
- The 150 peak cards are frozen in `assets/data/perfect-player-historical-peak-table.json` (30 teams × PG/SG/SF/PF/C).
- Normal pool builds read that table directly and do not scan `rosters01.csv` through `rosters19.csv` to recalculate peak cards.

## 依赖来源

- 原项目（Perfect Player 上游仓库）：<https://github.com/zyz9408/perfect-player>
