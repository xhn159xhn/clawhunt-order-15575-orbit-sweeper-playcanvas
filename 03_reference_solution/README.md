# 03_reference_solution — 《轨道清道夫（Orbit Sweeper）》PlayCanvas 完整参考成品

基于开源 **PlayCanvas Engine (`playcanvas` npm)** + TypeScript 5 + Vite 6 构建的 3D 俯视角射击完整可玩成品，零外部 3D 模型/图床/云端账号依赖。

## 干净环境启动

```bash
npm ci
npm run typecheck
npm run build
npm run preview
```

打开 `http://127.0.0.1:4175/`：
- `WASD` / 方向键移动（归一化防斜跑超速，自动与 4 根掩体立柱碰撞分离）
- 鼠标移动瞄准，鼠标左键或 `J` 开火（注意热量条，满 100 触发过热锁定至 `<= 35` 解锁）
- `Space` / `Shift` 朝移动或瞄准方向无敌冲刺（`0.22s` 无敌帧，穿过弹幕免伤）
- 清空 3 波次敌机后挑战两阶段母舰 Boss **Aegis Dreadnought**，`P` 暂停，`R` 重开
