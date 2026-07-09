import type { GraphEdgeStrength, GraphExplorerEdge, GraphExplorerNode } from './types.js';

const BIOS_NODE_COUNT = 200;

const GROUPS = [
  'Foundation',
  'Runtime',
  'Agents',
  'Apps',
  'Insights',
  'Integrations',
  'Governance',
  'Automation'
] as const;

const DOMAINS = [
  'Identity',
  'Memory',
  'Events',
  'Policy',
  'Routing',
  'Workflow',
  'Knowledge',
  'Analytics',
  'Audit',
  'Marketplace',
  'Billing',
  'Search',
  'Notifications',
  'Scheduling',
  'Sandbox',
  'Observability'
] as const;

export const biosGraphNodes: GraphExplorerNode[] = Array.from({ length: BIOS_NODE_COUNT }, (_, index) => {
  const group = GROUPS[index % GROUPS.length] ?? 'Foundation';
  const domain = DOMAINS[index % DOMAINS.length] ?? 'Module';
  const level = Math.floor(index / 14);
  const isCore = index < 12;
  const number = String(index + 1).padStart(3, '0');

  return {
    id: `bios-${number}`,
    title: isCore ? `${domain} Core` : `${domain} Module ${number}`,
    group,
    description: `${group} capability used by BIOS module graph density testing.`,
    importance: isCore ? 0.84 + (12 - index) * 0.01 : 0.12 + ((index * 17) % 70) / 100,
    level,
    status: index % 11 === 0 ? 'critical' : index % 5 === 0 ? 'active' : 'candidate'
  };
});

export const biosGraphEdges: GraphExplorerEdge[] = createDenseEdges(biosGraphNodes);

function createDenseEdges(nodes: readonly GraphExplorerNode[]) {
  const edges: GraphExplorerEdge[] = [];

  for (let index = 1; index < nodes.length; index += 1) {
    addEdge(edges, nodes, index, Math.max(0, index - 1 - (index % 7)), 'hard');

    if (index > 3) {
      addEdge(edges, nodes, index, Math.max(0, index - 3 - ((index * 3) % 13)), index % 4 === 0 ? 'hard' : 'soft');
    }

    if (index > 10 && index % 3 === 0) {
      addEdge(edges, nodes, index, Math.max(0, index - 8 - ((index * 5) % 29)), 'soft');
    }

    if (index > 25 && index % 9 === 0) {
      addEdge(edges, nodes, index, Math.max(0, index - 19 - ((index * 7) % 37)), 'hard');
    }
  }

  return edges;
}

function addEdge(
  edges: GraphExplorerEdge[],
  nodes: readonly GraphExplorerNode[],
  sourceIndex: number,
  targetIndex: number,
  strength: GraphEdgeStrength
) {
  const source = nodes[sourceIndex];
  const target = nodes[targetIndex];
  if (!source || !target || source.id === target.id) return;

  const id = `${source.id}->${target.id}`;
  if (edges.some((edge) => edge.id === id)) return;

  edges.push({
    id,
    sourceId: source.id,
    targetId: target.id,
    strength
  });
}
