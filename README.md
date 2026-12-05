# 数独 (Sudoku)

一款面向移动端与桌面端的数独网页游戏，支持 PWA 添加到主屏幕离线畅玩，并支持 Google / GitHub 账号登录与云端存档同步。

## 功能特性

- **分级关卡与随机出题**
  - 内置 **1~5 星**共 **45 个唯一解固定关卡**（每星级 9 关），按星级递进解锁。
  - 通关任意星级全部 9 关后，解锁该星级的**随机关**模式；已解锁的星级支持在空闲时通过后台预生成缓存下一题，降低等待时间。
  - 随机关通过 **Web Worker** 在后台线程生成（含并发竞态保护与异常自动重置降级），采用 **180° 旋转对称挖洞** 与人手逻辑技巧评级（Naked/Hidden Singles、Pointing/Claiming、Naked/Hidden Pairs、Naked Triples、X-Wing），核心评级器采用静态单元表与位运算优化。
- **双九宫格操作体验**
  - 左侧九宫格填入确认数字，右侧九宫格（`➊`~`➒`）标记候选笔记，支持手机端触控震动反馈。
  - 已确认满 9 个的数字按钮自动切换为柔和完成态标识；针对移动端触摸优化交互反馈（`@media (hover: hover)` + `:active`）。
  - **智能提示**：自动为所有空格填充当前有效候选数字。
  - **错误检查**：底部工具栏提供检查按钮，点击后比对唯一解并将填错的格子以红底红字高亮标红，修改或清除对应格子后自动取消红标；当前无错时按钮短暂绿色反馈。
  - **撤销 / 重做**：支持最多 200 步历史记录回退与恢复。
  - **自动高亮**：选中空格时高亮同行/同列/同宫；选中已填数字或点击键盘数字时高亮棋盘对应数字与候选。
- **账号登录与云端存档同步**
  - 支持 **Google** 与 **GitHub** 一键登录，登录后展示用户头像与同步状态，可在首页底部或设置弹窗中随时退出。
  - **游客模式保持不变**：未登录时所有进度完整保存于 `localStorage`（`sudoku_app_v1`），计时器采用轻量更新以减少高频全量序列化开销。
  - **同步策略**：新用户首次登录（云端无存档）时自动将当前本地进度上传上云；老用户登录时一律以账号云端最新存档为准；日常打开页面按更新时间对齐多端或离线进度。
  - **自动保存与无感容错**：操作时先立即写入本地 `localStorage`，再以 **2 秒防抖**后台同步上云；切换后台（`visibilitychange`）或关闭页面前（`beforeunload`）触发带去重保护的 `keepalive` 立即保存；断网静默重试，`401` 自动回退游客模式。
- **个性化主题与离线支持**
  - 内置 **CSS `--theme-hue`** 动态色调系统，支持预设色板与 0°~360° 自由调色，语义状态色保持稳定不变，调色持久化带 300ms 防抖。
  - 棋盘容器启用 `container-type: inline-size`，数字与候选笔记基于棋盘宽度自适应缩放。
  - 所有字体（内联 `GoogleSansFlex-number` 数字字体）与 SVG 图标均本地打包，不依赖外部 CDN。
  - 接入 **vite-plugin-pwa**，排除 `/api/` 导航回退，手机浏览器“添加到主屏幕”后可离线运行。

## 技术栈

- **框架**：Vue 3 (`<script setup>`)
- **构建与 PWA**：Vite 6 + `vite-plugin-pwa` (Workbox)
- **样式**：Tailwind CSS 3 + CSS Custom Properties
- **测试**：Vitest

## 目录结构

```text
├── index.html                  # 页面入口与 PWA/Favicon 配置
├── public/favicon.svg          # 网页与 PWA Manifest 共用图标
├── src/
│   ├── App.vue                 # 根组件、主题变量同步与全局云同步生命周期
│   ├── main.js                 # 应用挂载入口
│   ├── style.css               # 主题变量、内联字体与基础样式
│   ├── assets/favicon.svg      # 图标源文件
│   ├── components/
│   │   ├── AppIcon.vue         # 本地内联 SVG 图标集（含登录/退出/星级/检查等）
│   │   ├── DualKeypad.vue      # 确认/候选双九宫格键盘
│   │   ├── GameToolbar.vue     # 撤销/重做/提示/检查/设置/首页工具栏
│   │   ├── SettingsModal.vue   # 主题色调、重开与退出登录弹窗
│   │   ├── SudokuBoard.vue     # 9×9 数独棋盘渲染组件（含错误标红与容器查询缩放）
│   │   └── VictoryModal.vue    # 通关结算弹窗（含随机关异步生成加载态）
│   ├── core/
│   │   ├── constants.js        # 共享常量（圆形数字映射等）
│   │   ├── levelsData.js       # 45 个唯一解固定关卡数据
│   │   └── sudokuEngine.js     # 位掩码求解器、评级器与题目生成器
│   ├── store/
│   │   ├── authStore.js        # OAuth Token 解析、鉴权与云端存档防抖/去重同步
│   │   └── gameStore.js        # 关卡进度、随机关预生成缓存与 localStorage 持久化管理
│   ├── views/
│   │   ├── HomeView.vue        # 首页、选关与底部账号登录栏视图
│   │   └── GameView.vue        # 对局主视图、错误检查与快捷键控制
│   └── workers/
│       └── puzzleWorker.js     # 随机出题 Web Worker
└── tests/
    └── sudoku.test.js          # 关卡唯一解、状态管理与云存档同步单元测试
```

## 快速开始

```bash
# 安装依赖
pnpm install

# 启动本地开发服务器
pnpm dev

# 运行单元测试
pnpm test

# 构建生产版本（含 PWA Service Worker 与离线资源清单）
pnpm build

# 本地预览生产构建
pnpm preview
```

## 桌面端快捷键

| 按键 | 功能 |
| --- | --- |
| `1` ~ `9` | 填入确认数字（未选空格时高亮对应数字） |
| `Shift + 1` ~ `9` | 切换选中格的候选笔记 |
| `方向键` | 移动当前选中的单元格 |
| `Backspace` / `Delete` / `0` | 清除当前选中格的数字与笔记 |
| `Ctrl/Cmd + Z` | 撤销 |
| `Ctrl/Cmd + Y` / `Ctrl/Cmd + Shift + Z` | 重做 |
