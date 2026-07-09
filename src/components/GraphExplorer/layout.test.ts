import { describe, expect, it } from 'vitest';
import { buildGraphModel, traceGraph } from './layout.js';
import type { GraphExplorerEdge, GraphExplorerNode } from './types.js';

const nodes: GraphExplorerNode[] = [
  { id: 'kernel', title: 'Kernel', group: 'Core', importance: 1 },
  { id: 'memory', title: 'Memory', group: 'Core', importance: 0.6 },
  { id: 'runtime', title: 'Runtime', group: 'Runtime', importance: 0.8 },
  { id: 'agent', title: 'Agent', group: 'Runtime', importance: 0.4 }
];

const edges: GraphExplorerEdge[] = [
  { sourceId: 'memory', targetId: 'kernel', strength: 'hard' },
  { sourceId: 'runtime', targetId: 'memory', strength: 'hard' },
  { sourceId: 'agent', targetId: 'runtime', strength: 'soft' }
];

describe('buildGraphModel', () => {
  it('derives stable layered coordinates from dependency edges', () => {
    const model = buildGraphModel({ nodes, edges });

    expect(model.groups).toEqual(['Core', 'Runtime']);
    expect(model.nodes.map((node) => [node.id, node.level])).toEqual([
      ['kernel', 0],
      ['memory', 1],
      ['runtime', 2],
      ['agent', 3]
    ]);
    expect(model.edges).toHaveLength(3);
    expect(model.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y) && Number.isFinite(node.z))).toBe(true);
  });

  it('preserves caller-provided coordinates for precomputed layouts', () => {
    const model = buildGraphModel({
      nodes: [
        {
          id: 'precomputed',
          title: 'Precomputed',
          group: 'Core',
          level: 7,
          x: 12,
          y: 34,
          z: 56
        }
      ],
      edges: []
    });

    expect(model.nodes[0]).toMatchObject({ level: 7, x: 12, y: 34, z: 56 });
  });
});

describe('traceGraph', () => {
  it('traces upstream prerequisites from a selected node', () => {
    const model = buildGraphModel({ nodes, edges });
    const trace = traceGraph(model, 'agent', 'upstream');

    expect([...trace.nodeIds].sort()).toEqual(['agent', 'kernel', 'memory', 'runtime']);
    expect(trace.edgeIds.size).toBe(3);
  });

  it('traces downstream dependents from a selected node', () => {
    const model = buildGraphModel({ nodes, edges });
    const trace = traceGraph(model, 'kernel', 'downstream');

    expect([...trace.nodeIds].sort()).toEqual(['agent', 'kernel', 'memory', 'runtime']);
    expect(trace.edgeIds.size).toBe(3);
  });
});
