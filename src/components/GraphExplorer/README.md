# GraphExplorer

Reusable dependency graph surface for module maps, runtime lineage, workflow impact, and BIOS-style capability graphs.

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
  title="Module Graph"
/>
```

Edge direction is dependency-first: `sourceId` depends on `targetId`.

Nodes may provide precomputed `x`, `y`, and `z` coordinates. If omitted, the component derives a deterministic funnel layout from dependency depth.
