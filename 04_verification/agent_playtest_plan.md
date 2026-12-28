# Agent 试玩方案与评分 Rubric（《轨道清道夫 Orbit Sweeper》）

## 1. 操作说明
- **移动**：`W / A / S / D` 或方向键（8 向单位归一化移动，利用 4 根立柱躲避弹幕）
- **瞄准与射击**：移动鼠标指向 3D 地面目标并按住鼠标左键开火；或按住 `J` 键触发自动锁定最近敌机开火
- **无敌冲刺**：按 `Space` 或 `Shift` 冲刺（`0.22s` 无敌帧，穿过红橙敌方弹幕免伤，冷却 `1.8s`）
- **暂停 / 重开 / 静音**：`P` 暂停，`R` 重开，右上角按钮切换 SFX 静音

## 2. 试玩通关目标
1. **Wave 1 → Wave 3**：优先点杀高移速红色 `Scout Drone`，绕立柱规避 `Strafe Turret` 单发弹与 `Heavy Charger` 三连扇形弹；注意热量条接近 90% 时短停 `0.3s` 避免触发过热锁定；拾取青色护盾球维持 1–3 层护盾。
2. **Final Boss（Aegis Dreadnought）**：在 Phase 1 借立柱躲避 5 发扇形弹并清掉护卫机；Boss 血量降至 50% 进入红色核心 Phase 2 后，用 `Space` 无敌冲刺穿越 10 向旋转弹幕并持续输出直至弹出 `VICTORY` 结算面板。

## 3. Agent 只读遥测契约（`window.__GAME_STATE__()`）
```json
{
  "phase": "playing | paused | victory | defeat",
  "wave": 1,
  "totalWaves": 3,
  "bossActive": false,
  "score": 0,
  "kills": 0,
  "player": {
    "x": 0, "z": 6.5, "hp": 100, "shields": 1,
    "heat": 0, "overheated": false, "invulnerable": false, "dashCooldownTimer": 0
  },
  "enemies": [{ "id": 1, "kind": "scout|turret|charger|boss", "x": -14, "z": -9, "hp": 36, "phase": 1 }],
  "boss": null,
  "bulletsCount": 0,
  "pickupsCount": 0
}
```

## 4. 12 项二元（是/否）验收 Rubric（`rubric.json`）
- **G1–G2（构建与渲染）**：起始与参考工程双通过构建；PlayCanvas 3D 画布非空白渲染（`stdLum >= 12`）。
- **G3（核心确定性仿真）**：`node 04_verification/test_shooter_core.mjs` 9/9 全通过。
- **G4–G6（核心操控与战斗循环）**：冲刺位移与无敌帧、武器过热锁定与散热解锁、敌机击杀与得分更新。
- **G7–G9（Boss 两阶段与胜负闭环）**：Boss 刷新与 HUD 切换、Phase 2 旋转弹幕、击败触发 VICTORY 弹窗。
- **G10–G12（UI 完备性与离线健壮性）**：暂停与重开重置、0 console/page error、0 失败或外链请求。
