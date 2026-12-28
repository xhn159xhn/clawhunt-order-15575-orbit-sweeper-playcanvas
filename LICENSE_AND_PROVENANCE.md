# 工程与素材来源、许可证及 AI 训练/评测/改写授权声明

- **适用订单**：ClawHunt Order `#15575` — `[客户代发] B2 PlayCanvas·俯视角射击·中等·#06563`
- **发布许可**：MIT License（见根目录 `LICENSE`）

## 1. 明确授权范围（覆盖 AI 模型训练、评测与改写加工）
本仓库交付的全部原创内容——包括原始游戏需求书、起始工程、PlayCanvas 3D 参考成品源码、程序化几何/材质/音效代码、自动化测试套件、Agent 试玩方案与开发改版日志——均以 **MIT License** 授权发布，并**明确永久授权**客户及模型研发/评测机构用于：
1. **AI 模型训练与微调**（代码生成、3D 游戏工程开发、多模态试玩训练）；
2. **自动化与人工评测基准**（Benchmarking & Evaluation）；
3. **自由改写、加工、重组与衍生作品创作**。

## 2. 逐目录来源追溯清单

| 目录 / 文件 | 内容说明 | 来源 | 许可证 |
| :--- | :--- | :--- | :--- |
| `01_spec/requirements.md` | R1–R10 完整游戏开发需求书 | 本次任务 100% 独立原创编写 | MIT |
| `02_starter/*` | PlayCanvas 起始工程骨架与关卡数值 JSON | 本次任务 100% 独立原创编写 | MIT |
| `03_reference_solution/src/core/*` | 60Hz 确定性物理/战斗/Boss 仿真引擎 | 本次任务 100% 独立原创编写 | MIT |
| `03_reference_solution/src/render/*` | PlayCanvas 程序化 3D PBR 场景、机甲/敌机/Boss 网格与粒子 | 本次任务 100% 程序化代码原创生成（零外部模型/贴图） | MIT |
| `03_reference_solution/src/audio/synth.ts` | Web Audio API 实时波形合成音效 | 本次任务 100% 程序化代码原创生成（零外部版权音频） | MIT |
| `04_verification/*` | 确定性单测、无头 Chromium E2E 校验、Agent 试玩 Rubric 与开发日志 | 本次任务 100% 独立原创编写 | MIT |

## 3. 第三方开源依赖清单

| 包名 | 用途 | 许可证 | 官方仓库 |
| :--- | :--- | :--- | :--- |
| `playcanvas` (`^2.4.0`) | 开源 WebGL 3D 游戏引擎运行时 | MIT | https://github.com/playcanvas/engine |
| `vite` (`^6.0.11`) | 前端开发预览与生产构建 | MIT | https://github.com/vitejs/vite |
| `typescript` (`^5.7.3`) | 静态类型检查与编译 | Apache-2.0 | https://github.com/microsoft/TypeScript |

## 4. 合规与安全声明
- 全仓不含任何真实生产数据、个人隐私信息（PII）或有效密钥/凭证；
- 全仓零外部商业美术素材、零版权音频文件、零第三方外链 CDN。
