export type GraphEdgeStrength = 'hard' | 'soft';

export type GraphTraceDirection = 'upstream' | 'downstream' | 'both';

export interface GraphExplorerNode {
  id: string;
  title: string;
  group?: string;
  description?: string;
  metric?: string | number;
  status?: string;
  importance?: number;
  level?: number;
  color?: string;
  x?: number;
  y?: number;
  z?: number;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface GraphExplorerEdge {
  id?: string;
  sourceId: string;
  targetId: string;
  strength?: GraphEdgeStrength;
  label?: string;
}

export interface GraphModelNode {
  id: string;
  title: string;
  group: string;
  groupIndex: number;
  description?: string;
  metric?: string | number;
  status?: string;
  metadata?: Record<string, string | number | boolean | null>;
  importance: number;
  radius: number;
  level: number;
  color: string;
  x: number;
  y: number;
  z: number;
  index: number;
}

export interface GraphModelEdge {
  id: string;
  sourceId: string;
  targetId: string;
  sourceIndex: number;
  targetIndex: number;
  strength: GraphEdgeStrength;
  label?: string;
}

export interface GraphModel {
  nodes: GraphModelNode[];
  edges: GraphModelEdge[];
  groups: string[];
  nodeById: Map<string, GraphModelNode>;
  upstreamById: Map<string, GraphModelEdge[]>;
  downstreamById: Map<string, GraphModelEdge[]>;
}

export interface GraphTrace {
  nodeIds: Set<string>;
  edgeIds: Set<string>;
}
