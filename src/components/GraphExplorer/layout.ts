import type {
  GraphExplorerEdge,
  GraphExplorerNode,
  GraphModel,
  GraphModelEdge,
  GraphModelNode,
  GraphTrace,
  GraphTraceDirection
} from './types.js';

const DEFAULT_GROUP = 'Ungrouped';
const FALLBACK_COLOR = '#176a4d';
const WORLD_HEIGHT = 1200;
const PALETTE = ['#176a4d', '#2f6ecb', '#d94f30', '#b75b7a', '#7a6a30', '#37808a', '#6f5fb3', '#c06c37'];

export function buildGraphModel(input: {
  nodes: readonly GraphExplorerNode[];
  edges: readonly GraphExplorerEdge[];
}): GraphModel {
  const groups = collectGroups(input.nodes);
  const groupIndexByName = new Map(groups.map((group, index) => [group, index]));
  const rawNodeById = new Map(input.nodes.map((node) => [node.id, node]));
  const validEdges = input.edges.filter(
    (edge) => edge.sourceId !== edge.targetId && rawNodeById.has(edge.sourceId) && rawNodeById.has(edge.targetId)
  );
  const levels = deriveLevels(input.nodes, validEdges);
  const minLevel = Math.min(...levels.values(), 0);
  const maxLevel = Math.max(...levels.values(), 0);
  const levelSpan = Math.max(1, maxLevel - minLevel);
  const levelPositions = countLevelPositions(input.nodes, levels);

  const nodes = input.nodes.map((node, index): GraphModelNode => {
    const group = node.group ?? DEFAULT_GROUP;
    const groupIndex = groupIndexByName.get(group) ?? 0;
    const level = levels.get(node.id) ?? 0;
    const hasPosition = isFiniteNumber(node.x) && isFiniteNumber(node.y) && isFiniteNumber(node.z);
    const levelRatio = (level - minLevel) / levelSpan;
    const position = levelPositions.get(node.id) ?? { index: 0, count: 1 };
    const coordinates = hasPosition
      ? { x: node.x as number, y: node.y as number, z: node.z as number }
      : buildDeterministicCoordinates(node.id, groupIndex, levelRatio, position);
    const importance = clamp(node.importance ?? 0.18, 0, 1);

    return {
      id: node.id,
      title: node.title,
      group,
      groupIndex,
      ...(node.description ? { description: node.description } : {}),
      ...(node.metric !== undefined ? { metric: node.metric } : {}),
      ...(node.status ? { status: node.status } : {}),
      ...(node.metadata ? { metadata: node.metadata } : {}),
      importance,
      radius: 3.2 + Math.sqrt(importance) * 8.4,
      level,
      color: node.color ?? PALETTE[groupIndex % PALETTE.length] ?? FALLBACK_COLOR,
      x: coordinates.x,
      y: coordinates.y,
      z: coordinates.z,
      index
    };
  });

  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const edgeModels: GraphModelEdge[] = validEdges.map((edge, index) => {
    const modelEdge: GraphModelEdge = {
      id: edge.id ?? `${edge.sourceId}->${edge.targetId}:${index}`,
      sourceId: edge.sourceId,
      targetId: edge.targetId,
      sourceIndex: nodeById.get(edge.sourceId)!.index,
      targetIndex: nodeById.get(edge.targetId)!.index,
      strength: edge.strength ?? 'hard'
    };
    if (edge.label) {
      modelEdge.label = edge.label;
    }
    return modelEdge;
  });

  const upstreamById = new Map(nodes.map((node): [string, GraphModelEdge[]] => [node.id, []]));
  const downstreamById = new Map(nodes.map((node): [string, GraphModelEdge[]] => [node.id, []]));
  for (const edge of edgeModels) {
    upstreamById.get(edge.sourceId)?.push(edge);
    downstreamById.get(edge.targetId)?.push(edge);
  }

  return { nodes, edges: edgeModels, groups, nodeById, upstreamById, downstreamById };
}

export function traceGraph(model: GraphModel, selectedId: string, direction: GraphTraceDirection): GraphTrace {
  const trace: GraphTrace = {
    nodeIds: new Set([selectedId]),
    edgeIds: new Set()
  };

  if (direction === 'upstream' || direction === 'both') {
    walkTrace(model.upstreamById, trace, selectedId, (edge) => edge.targetId);
  }
  if (direction === 'downstream' || direction === 'both') {
    walkTrace(model.downstreamById, trace, selectedId, (edge) => edge.sourceId);
  }

  return trace;
}

function collectGroups(nodes: readonly GraphExplorerNode[]) {
  const groups: string[] = [];
  for (const node of nodes) {
    const group = node.group ?? DEFAULT_GROUP;
    if (!groups.includes(group)) {
      groups.push(group);
    }
  }
  return groups.length ? groups : [DEFAULT_GROUP];
}

function deriveLevels(nodes: readonly GraphExplorerNode[], edges: readonly GraphExplorerEdge[]) {
  const levels = new Map<string, number>();
  const indegree = new Map<string, number>();
  const dependentsByPrerequisite = new Map<string, string[]>();

  for (const node of nodes) {
    indegree.set(node.id, 0);
    dependentsByPrerequisite.set(node.id, []);
    if (isFiniteNumber(node.level)) {
      levels.set(node.id, node.level);
    }
  }

  for (const edge of edges) {
    indegree.set(edge.sourceId, (indegree.get(edge.sourceId) ?? 0) + 1);
    dependentsByPrerequisite.get(edge.targetId)?.push(edge.sourceId);
  }

  const queue = nodes.filter((node) => (indegree.get(node.id) ?? 0) === 0).map((node) => node.id);
  const visited = new Set<string>();

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const id = queue[cursor]!;
    visited.add(id);
    const baseLevel = levels.get(id) ?? 0;
    for (const dependentId of dependentsByPrerequisite.get(id) ?? []) {
      const nextLevel = Math.max(levels.get(dependentId) ?? 0, baseLevel + 1);
      levels.set(dependentId, nextLevel);
      indegree.set(dependentId, (indegree.get(dependentId) ?? 0) - 1);
      if ((indegree.get(dependentId) ?? 0) === 0) {
        queue.push(dependentId);
      }
    }
  }

  if (visited.size < nodes.length) {
    for (let pass = 0; pass < nodes.length; pass += 1) {
      for (const edge of edges) {
        const prerequisiteLevel = levels.get(edge.targetId) ?? 0;
        levels.set(edge.sourceId, Math.max(levels.get(edge.sourceId) ?? 0, prerequisiteLevel + 1));
      }
    }
  }

  for (const node of nodes) {
    if (!levels.has(node.id)) {
      levels.set(node.id, 0);
    }
  }

  return levels;
}

function countLevelPositions(nodes: readonly GraphExplorerNode[], levels: Map<string, number>) {
  const buckets = new Map<number, string[]>();
  for (const node of nodes) {
    const level = levels.get(node.id) ?? 0;
    const bucket = buckets.get(level) ?? [];
    bucket.push(node.id);
    buckets.set(level, bucket);
  }

  const positions = new Map<string, { index: number; count: number }>();
  for (const bucket of buckets.values()) {
    bucket.forEach((id, index) => positions.set(id, { index, count: bucket.length }));
  }
  return positions;
}

function buildDeterministicCoordinates(
  id: string,
  groupIndex: number,
  levelRatio: number,
  position: { index: number; count: number }
) {
  const hash = hashString(id);
  const angle = (position.index / Math.max(1, position.count)) * Math.PI * 2 + groupIndex * 0.52 + (hash % 97) * 0.002;
  const funnelRadius = 70 + levelRatio * 440 + Math.sqrt(position.count) * 12;
  const jitter = ((hash % 1000) / 1000 - 0.5) * 40;

  return {
    x: roundCoordinate(Math.cos(angle) * funnelRadius + jitter),
    y: roundCoordinate(levelRatio * WORLD_HEIGHT),
    z: roundCoordinate(Math.sin(angle) * funnelRadius - jitter)
  };
}

function walkTrace(
  adjacency: Map<string, GraphModelEdge[]>,
  trace: GraphTrace,
  selectedId: string,
  nextId: (edge: GraphModelEdge) => string
) {
  const queue = [selectedId];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const id = queue[cursor]!;
    for (const edge of adjacency.get(id) ?? []) {
      const next = nextId(edge);
      trace.edgeIds.add(edge.id);
      if (!trace.nodeIds.has(next)) {
        trace.nodeIds.add(next);
        queue.push(next);
      }
    }
  }
}

function hashString(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function roundCoordinate(value: number) {
  return Math.round(value * 10) / 10;
}
