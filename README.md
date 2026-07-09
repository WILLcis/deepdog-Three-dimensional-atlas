# DeepDog Three-dimensional Atlas

Reusable React Canvas plugin for dense three-dimensional dependency atlas visualizations.

The demo ships with a generated BIOS-style graph:

- 200 nodes
- 463 dependency links
- 8 module groups
- drag to rotate, wheel to zoom
- click a node to trace upstream dependencies and downstream impact

## Run

```bash
pnpm install
pnpm dev
```

Open `http://127.0.0.1:5173/`.

## Use The Plugin

```tsx
import { GraphExplorer } from './components/GraphExplorer/index.js';

<GraphExplorer
  nodes={[
    { id: 'runtime', title: 'Runtime', group: 'Core', importance: 0.8 },
    { id: 'agent-router', title: 'Agent Router', group: 'Agents', importance: 0.6 }
  ]}
  edges={[
    { sourceId: 'agent-router', targetId: 'runtime', strength: 'hard' }
  ]}
  title="Module Atlas"
/>
```

Edge direction is dependency-first: `sourceId` depends on `targetId`.

Nodes may provide precomputed `x`, `y`, and `z` coordinates. If omitted, the component derives a deterministic funnel layout from dependency depth.

## Project Structure

```text
src/components/GraphExplorer/
  GraphExplorer.tsx   # reusable React wrapper
  GraphCanvas.tsx     # Canvas 2D pseudo-3D renderer
  layout.ts           # deterministic layout and trace utilities
  types.ts            # public node/edge/model types
  demoData.ts         # 200-node sample graph
```

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```
