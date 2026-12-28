# 《轨道清道夫（Orbit Sweeper）》— PlayCanvas 3D 俯视角射击完整开发题包

- **任务编号**：ClawHunt Order `#15575`（`B2 PlayCanvas · 俯视角射击 · 中等 · #06563`）
- **目标引擎**：PlayCanvas Engine（开源 `playcanvas` npm 模块 + TypeScript 5 + Vite 6，全离线本地构建，无需 PlayCanvas 云端账号）
- **许可证**：MIT License（明确覆盖 AI 模型训练、评测与衍生改写加工，详见 [LICENSE_AND_PROVENANCE.md](./LICENSE_AND_PROVENANCE.md)）

---

## 一、仓库目录结构（四件套 + 双验收材料 + 加分开发日志齐全）

```text
.
├── README.md                                        # 本总览与干净环境复现指南
├── LICENSE                                          # MIT 开源许可证
├── LICENSE_AND_PROVENANCE.md                        # 逐文件来源追溯与 AI 训练/评测/改写授权声明
├── UNIQUENESS_DECLARATION.md                        # 订单 #15575 专属性与零重复声明
├── 01_spec/
│   └── requirements.md                              # 原始游戏开发需求书（编号 R1–R10）
├── 02_starter/
│   ├── README.md                                    # 起始工程说明
│   ├── index.html                                   # PlayCanvas 起始页面
│   ├── package.json / package-lock.json             # 锁定 PlayCanvas + Vite + TS 依赖
│   ├── tsconfig.json / vite.config.ts               # 编译构建配置
│   └── src/
│       ├── arena_config.json                        # 竞技场、4 立柱、3 波次与 Boss 数值配置
│       ├── main.ts                                  # 起始主循环
│       ├── core/types.ts                            # 核心数据结构契约
│       ├── core/simulation_stub.ts                  # 待实现核心仿真接口桩（R2–R7）
│       └── render/playcanvas_scene.ts               # PlayCanvas 3D 基础竞技场场景
├── 03_reference_solution/
│   ├── README.md                                    # 参考成品启动与操作说明
│   ├── index.html                                   # 战术 HUD 与 PlayCanvas 视口
│   ├── package.json / package-lock.json             # 锁定依赖支持 npm ci 干净复现
│   ├── tsconfig.json / vite.config.ts               # 严格 TS + Vite 6 离线配置
│   └── src/
│       ├── main.ts                                  # 固定步长主循环、键鼠控制、HUD 与遥测桥接
│       ├── styles.css                               # 战术 HUD、Boss 血条与结算弹窗样式
│       ├── core/simulation.mjs & simulation.d.mts   # 零 DOM 依赖 60Hz 确定性仿真引擎
│       ├── render/playcanvas_renderer.ts            # 多部件 PlayCanvas 3D 渲染器（机甲/3敌机/Boss/粒子）
│       └── audio/synth.ts                           # Web Audio 程序化音效合成与无头降级
└── 04_verification/
    ├── test_shooter_core.mjs                        # 可执行测试 ①：9 项 60Hz 核心确定性单测（零外部依赖）
    ├── test_e2e_playcanvas.mjs                      # 可执行测试 ②：无头 Chromium PlayCanvas WebGL2 E2E 校验
    ├── agent_playtest_plan.md                       # Agent 试玩方案（操作说明 / 通关目标 / 遥测契约）
    ├── rubric.json                                  # 12 项严格「是/否」二元验收 Rubric
    ├── traceability_matrix.md                       # R1–R10 到测试与 Rubric 的逐条追踪表
    ├── dev_log.md                                   # 加分项：设计改版记录、AI 开发轨迹与试玩调优反馈
    ├── verification_report.json                     # 实测 12/12 + 9/9 PASS 结构化验收报告
    └── artifacts/
        ├── arena_gameplay.png                       # 实跑 PlayCanvas 3D 战斗画面截图
        ├── boss_fight.png                           # 实跑 Boss Phase 2 旋转弹幕画面截图
        └── victory_screen.png                       # 实跑击败 Boss 胜利结算截图
```

---

## 二、干净环境一键构建与双验收执行

要求：Node.js 20+（已在 Node `v22.23.5` / Linux x64 / Headless Chromium SwiftShader WebGL2 实测通过）。

```bash
# 1. 验证起始工程干净构建
(cd 02_starter && npm ci && npm run typecheck && npm run build)

# 2. 验证参考成品干净构建
(cd 03_reference_solution && npm ci && npm run typecheck && npm run build)

# 3. 运行 9 项确定性 60Hz 核心仿真单测
node 04_verification/test_shooter_core.mjs

# 4. 运行 12 项 PlayCanvas 3D 无头浏览器 E2E 验收（零额外 npm 依赖）
node 04_verification/test_e2e_playcanvas.mjs
```

本地游玩体验：
```bash
cd 03_reference_solution && npm run preview
# 访问 http://127.0.0.1:4175/
```
