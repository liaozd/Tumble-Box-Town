# Proposal

## Why

现有的粗格拼块版本（变更 `pastry-box-packing-mvp`）把外壳、拖拽手感和辅助系统跑通了，但点心是方块拼出来的，盒子是粗格，玩起来像俄罗斯方块，和「像码真盒子一样把点心严丝合缝地装进去」的初衷有距离。

目标形态是：点心有真实的俯视轮廓，可以平放也可以立起来，硬碰硬不许重叠，盒子里允许零碎小缝。这一步先做一个最小的试验切片，用占位形状验证新核心的手感，再决定是否整体替换。

## What Changes

- **新增独立试验页 `spike.html`**：不改 `index.html`、`dist/` 和任何现有文件，现有可玩版本原样保留。
- **新增细格轮廓核心 `game/core/mask.js`**：把点心的俯视轮廓量化到细格，支持旋转与姿态，用位运算判定重叠。
- **新增硬碰硬规则 `game/core/packrules.js`**：任何情况下不许重叠；松手时允许在 1 格内微调吸附；完成条件是全部放入且未盖住的面积不超过缝隙预算。
- **新增试验关卡 `game/core/spikelevel.js`**：一个盒子、七块占位点心的参考摆法。盒子尺寸与缝隙预算由参考摆法得出。
- **新增试验页绘制与交互 `game/render/spikeview.js`、`game/spike.js`**：伪 3D 表现（俯视形状、侧面层、落影）；点一下旋转、长按切换姿态、拖动放置。
- **非目标**：正式美术与模型烘焙、任意角度旋转、叠放、任何形式的弹性压缩、卡住检测与提示、多关卡与进度、提盒验收与结算、替换现有版本。

## Capabilities

### New Capabilities

- `pose-packing`：细格轮廓、姿态、硬碰硬放置、落位微调、缝隙预算与完成判定、缝隙可见、三种手势、已放点心的操作、伪 3D 表现。

### Modified Capabilities

（无。`pastry-box-packing-mvp` 的规格尚未归档，本变更不改动它，去留等切片验证后再定。）

## Impact

- **新增文件**：`spike.html`、`game/core/mask.js`、`game/core/packrules.js`、`game/core/spikelevel.js`、`game/render/spikeview.js`、`game/spike.js`，以及对应的新测试文件。
- **现有文件全部不变**：`index.html`、`dist/`、`build.js`、现有测试与规格都不动。新增的核心与渲染文件放在 `game/core/`、`game/render/` 下，会自动被现有的适配层边界测试覆盖。
- **运行方式**：试验页直接打开 `spike.html`，不进入单文件产物。
- **后续**：切片验证通过后另起变更，决定是否用新核心替换现有版本。
