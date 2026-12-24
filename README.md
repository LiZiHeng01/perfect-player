# Perfect Player · 完美球员

纯静态篮球游戏。打开 [玩法大厅](index.html) 选择玩法，或者进入 [球员资料库](index.html?mode=players) 按中英文姓名、球队查询本季数据。

| 玩法 | 规则 | 何时保存 |
| --- | --- | --- |
| [最后 24 秒](index.html?mode=clutch) | 带领 8 号科比挑战八个关键回合，决定战术、出手时机和防守策略。集齐八胜解锁纪念卡 | 每次操作后，切换关卡保留通关记录 |
| [球星单挑](index.html?mode=solo) | 默认 8 号科比对艾弗森，可更换双方球员。与电脑轮流攻防，先到 11 分获胜 | 更换球员和每个攻防回合后 |
| [球员九宫格](index.html?mode=grid) | 选“8 号年代”或“现役赛季”，用九位不同球员填满球队和统计条件交叉的九格 | 每次选择后，两套题库分别记录最高分 |
| [随机球队盲选](index.html?mode=blind) | 每轮抽一支球队，锁定一名球员和一个位置。每局可换队两次，选齐五人后选择战术，模拟 82 场比赛 | 换队、锁定位置、确定战术和赛季结算后 |
| [猜猜我是谁](index.html?mode=guess) | 八次内猜出现役球员。根据球队、分区、游戏主位置、年龄和身高推理，可筛选符合线索的球员 | 每次猜测后，每日一题和[无限练习](index.html?mode=guess&play=free)独立记录 |
| [双人选秀大战](index.html?mode=draft) | 两人共用一台设备，轮流选人。开局可各禁一人，选齐后按七场四胜制逐场对战 | 禁用、签约、切换战术和每场比赛后 |
| [生涯模式](nba-perfect-player.html) | 每轮五选一，锁定 13 项属性，参加选秀并度过多个赛季。每轮有 20% 概率出现一张历史卡 | 每个赛季结算时 |
| [巨星模式](nba-perfect-player.html?mode=superstar) | 从名人堂卡中抽取属性，每季获得更多技能点 | 每个赛季结算时 |
| [限薪组队](index.html?mode=gm) | 100 点签下五个位置的首发，开赛前可换人。逐场选择战术，五场赢三场过关 | 每次签约、换人和比赛后 |
| [数据竞猜](index.html?mode=quiz) | 从得分、篮板、助攻、抢断和盖帽中出十题。出场至少 10 场且场均至少 15 分钟才会入选，按显示的一位小数判定高低 | 每次答题和翻页后 |

## 打开游戏

在仓库根目录启动本地服务器，无需构建。

```powershell
python tools/serve.py
```

访问 [本地大厅](http://127.0.0.1:8195/)。[GitHub Pages](https://liziheng01.github.io/perfect-player/) 显示已发布版本，本地修改需发布后才会上线。项目沿用 [上游项目](https://github.com/zyz9408/perfect-player)、[原版](https://zyz9408.github.io/perfect-player/) 和 [旧版](https://lyhshushu.github.io/baske/) 的部分内容。

## 进度与兼容性

- 保存位置是当前浏览器的 IndexedDB 和 localStorage。沿用相同的浏览器、协议、主机和端口才能看到原存档。清理网站数据会丢失进度。
- 生涯和巨星各有一个赛季存档，分别为 `pp_save_v2_current` 和 `pp_save_v2_superstar`。赛季中途离开会回到最近一次结算，建议等总结页提示保存成功后再返回大厅。新开生涯在第一次结算时覆盖本模式的旧存档。
- 旧版共享存档 `lenf_auto_slot` 只在对应玩法没有新档时读取，缺失玩法标识时归入生涯。旧档保留存档内的联盟和球员成长情况。清除单个模式的存档不会删除另一模式，也不会再次读出已清除的旧档。
- 角色、球探点、成就、收藏、结局、历史榜单各自独立。以前共用的记录保留在生涯，巨星模式为这些记录使用 `superstar_` 前缀。
- 各短局玩法使用独立键。限薪组队和数据竞猜为 `pp_manager_v1`、`pp_quiz_v1`，盲选和双人选秀为 `pp_blind_v1`、`pp_draft_v1`，猜球员的两个模式为 `pp_daily_v1`、`pp_freeguess_v1`。更新数据快照后短局重开，历史成绩保留。

- 最后 24 秒、球星单挑和球员九宫格分别保存到 `pp_clutch_v1`、`pp_solo_v1`、`pp_grid_v1`。

## 科比的 8 号年代

- **最后 24 秒**的前两关取材于 [2006 年湖人对太阳的第四场](https://www.nba.com/lakers/news/160203_mambamuseum)，分别从加时剩 6.1 秒和第四节剩 7.9 秒开始。后六关使用虚构开局。所有战术概率和赛果都是模拟值。思考时不走表，打平后用一次 5 秒决胜球定输赢。
- **球星单挑**中的科比采用项目 [2005–06 游戏名单](assets/data/rosters13.csv) 的评分，其他历史球员各保留一张总评最高的卡。突破、中投各得 1 分，远投得 2 分。体能、重复动作和对手防守会影响命中率。认输计一负。
- **球员九宫格**每格 10 分，答错扣 5 分，第三次答错后揭晓参考答案。提示会代填一格，该格不计分。若当前选择会让其余格子无解，可以免费换人。每格可查球队、赛季和对应场均值。切换题库会重开当前题板。
- 历史题库提取自[仓库的逐季统计](assets/data/historical/)，覆盖 1996–97 至 2005–06 赛季。仅纳入可匹配历史卡且单季为同队出场至少 20 场的常规赛记录，共 59 人、377 条。现役题库按快照当天的球队及当季场均出题，要求出场至少 10 场，包含转队前数据。
- 这三个页面下方均可展开“8 号档案”，查阅[科比十季常规赛数据](https://www.nba.com/lakers/history/alumni/kobe-bryant)和[单场 81 分的比赛报道](https://www.nba.com/lakers/news/kobe_history_060123.html)。[8 号球衣扣篮照](https://commons.wikimedia.org/wiki/File:Kobe_Bryant_dunk.jpg)拍摄于 2005 年 10 月，摄影 Cpl. Megan Stiner，美国海军陆战队，公有领域。

## 快速挑战的细则

- **随机球队盲选**可从现役或历史巅峰卡池选人，可选主位置和副位置。已出现的球队不会重抽，不能重复选择同一人。模拟赛程包含 41 个主场、41 个客场，30 支现役球队各交手两至三次。玩家签下的球员从对手阵容中排除。
- **猜猜我是谁**每天北京时间零点换题。同一快照的每日答案一致。箭头指向目标值，例如年龄向上意味着目标年龄更大。复制战绩只包含结果和线索，不含球员姓名。无限练习独立统计连胜。
- **双人选秀大战**每个主位置发六名候选，同一人只出现一次。A 队先选时顺序为 A、B、B、A、A、B、B、A、A、B。主场优势归后选方，主客场采用 2–2–1–1–1。双方可在每场开球前调整战术。仅支持本机同屏。
- 盲选和双人比赛共用五人阵容模拟，战力由 70% 的平均总评和 30% 的战术相关属性组成。主场、战术克制、随机发挥影响比分，平分进入加时。两种玩法的赛果均为游戏模拟。

## 真实数据和模拟数据

| 内容 | 依据与限制 |
| --- | --- |
| 现役名单 | [NBA 各队官网](https://www.nba.com/team/1610612747/roster) 的归属、年龄、身高和球龄。按同队同名匹配 ESPN ID，有歧义时中止生成 |
| 现实统计 | [ESPN 常规赛统计](https://www.espn.com/nba/stats/player) 的赛季总数除以出场数，包含转队前数据。缺失显示“本季暂无样本” |
| 赛程 | [ESPN 赛程](https://www.espn.com/nba/schedule) 按美国东部日期汇总，核对主客双方，排除 NBA 杯决赛。第一季使用 2026–27 赛程，后续虚拟赛季复用比赛间隔 |
| 总评与技能 | 游戏估值。沿用固定上赛季基线，新增球员按选秀顺位、位置或模板估算。本季出场至少 60 分钟后，按样本量调整总评、篮板、传球、盖帽、三分和终结。游戏主位置也由模板划分 |
| 模拟数据 | 限薪点数、历史巅峰能力、比赛结果、奖项、剧情和未来新秀都是游戏设定。完整新赛季的常规赛奖项使用模拟技术统计，缺少完整记录的旧档可能用估算值补足 |

2026-12-24 快照包含 30 队、527 名现役球员和 1,230 场常规赛。494 人有统计，33 人缺少样本，421 人达到了评分调整门槛。抓取时间和各队来源保存在[数据快照](assets/data/nba-2026-27-espn-rosters.json)，未匹配的球员和来源分歧见[核对报告](assets/data/nba-2026-27-roster-report.json)。网页读取本地快照，实际更新日期以大厅为准。

生涯抽卡池每队选 12 名现役球员，优先覆盖五个位置。抽卡和比赛共用同一份初始评分。150 张历史卡从[历史巅峰表](assets/data/perfect-player-historical-peak-table.json)读取，用于属性选择、图鉴、盲选和双人选秀，按球员 NBA ID 识别不同球队的同一人。

## 更新 2026–27 数据

使用支持内置 `fetch` 的 Node.js。日常更新只需运行第一条命令。

```powershell
node tools/update_2026_27_rosters.mjs --refresh
```

脚本核对赛季、身份、统计、比赛场次和本地头像后，生成名单、赛程、评分、卡池和报告，并同步两个页面的数据版本。抓取或校验失败时保留原先的快照。请把生成的静态文件一起发布。

```powershell
# 联网预检，不写文件
node tools/update_2026_27_rosters.mjs --refresh --dry-run
# 使用本地快照和固定评分基线重建
node tools/update_2026_27_rosters.mjs
# 仅检查现有数据及生成结果
node tests/season-data.mjs
```

固定基线在 `assets/data/nba-2025-26-rating-baseline.json`。脚本从这份基线重新计算，同一份快照重复执行不会累计加成。只改历史巅峰表时可用 `node tools/update_2026_27_build_pool.mjs` 重建卡池 JSON 和浏览器脚本。

## 回归测试

基础校验依赖 Node.js。浏览器测试还需要 Python、Playwright 和 Chrome 或 Edge，测试会启动独立的本地服务并使用临时浏览器环境。

```powershell
node tests/season-data.mjs
node tests/pickup-engine.js
node tools/build-eight-era.mjs --check
node tests/eight-engine.mjs
node tests/current-ratings-simulation.js
node tests/perfect-player-sixthman-regression.js
node tests/perfect-player-smoke.js --port 8185
node tests/perfect-player-hupu-smoke.js --port 8182
node tests/perfect-player-expansion-smoke.js --port 8183
```

`perfect-player-smoke.js` 覆盖十种玩法的进度隔离、短局结算、真实场均、完整常规赛、关键比赛、附加赛、写入失败重试和旧存档兼容。常规赛测试禁用随机事件并设置三场伤停，便于逐场核对数据。浏览器截图输出在 `output/` 下。发布后可用 `node tests/perfect-player-smoke.js --published` 在独立的浏览器环境验证线上版本。

## 生涯和巨星的扩展玩法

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

每套战术包含胜场、战术风格和季后赛或荣誉三项目标。目标随球队实力、球员总评、年龄和上赛季胜场缩放。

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

退役结算时根据生涯荣誉与数据分类出最多 3 个永久结局，共 13 种，包括 GOAT 之神、王朝缔造者、一人一城、三万分先生、防守之神、常青树、流浪巨星、悲情英雄、MVP 收割机、全明星常客、名人堂传奇、冠军拼图与职业球员。结局在当前模式跨生涯保存，并记录达成次数。

## 头像生成 API

```powershell
$env:DASHSCOPE_API_KEY = '你的 API Key'
python tools/generate_ai_avatars.py
```

脚本默认使用 DashScope 的 `wan2.2-t2i-plus`，也支持通过 `DASHSCOPE_BASE_URL`、`DASHSCOPE_WORKSPACE_ID` 和 `DASHSCOPE_REGION` 配置兼容环境。

## 头像来源

虎扑参考页：<https://activity-static.hupu.com/colorbox-activities/activity-project-ai-1783761934042/__ai_app.html>。
现役头像模板：`https://cdn.nba.com/headshots/nba/latest/260x190/{nbaId}.png`。
历史头像来源模板：`https://cdn.nba.com/headshots/nba/latest/1040x760/{nbaId}.png`。下载后的静态图片随网页发布，运行时不依赖外部头像接口。
2026 选秀头像清单：`assets/data/official-headshot-manifest.json`；抓取脚本：`tools/fetch-official-headshots.js`。
