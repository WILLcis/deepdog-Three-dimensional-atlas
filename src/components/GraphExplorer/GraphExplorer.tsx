import { RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { GraphCanvas } from './GraphCanvas.js';
import './GraphExplorer.css';
import { buildGraphModel, traceGraph } from './layout.js';
import type { GraphExplorerEdge, GraphExplorerNode, GraphModelNode, GraphTraceDirection } from './types.js';

export interface GraphExplorerProps {
  nodes: readonly GraphExplorerNode[];
  edges: readonly GraphExplorerEdge[];
  title?: string;
  subtitle?: string;
  height?: number;
  traceDirection?: GraphTraceDirection;
  autoRotate?: boolean;
  selectedNodeId?: string;
  onSelectNode?: (node: GraphModelNode | null) => void;
}

export function GraphExplorer({
  nodes,
  edges,
  title = 'Graph explorer',
  subtitle,
  height = 560,
  traceDirection = 'upstream',
  autoRotate = false,
  selectedNodeId,
  onSelectNode
}: GraphExplorerProps) {
  const model = useMemo(() => buildGraphModel({ nodes, edges }), [edges, nodes]);
  const [activeGroups, setActiveGroups] = useState<Set<string>>(() => new Set(model.groups));
  const [internalSelectedId, setInternalSelectedId] = useState<string | undefined>();
  const [resetToken, setResetToken] = useState(0);
  const selectedId = selectedNodeId ?? internalSelectedId;
  const selectedNode = selectedId ? model.nodeById.get(selectedId) : undefined;
  const trace = selectedNode ? traceGraph(model, selectedNode.id, traceDirection) : undefined;
  const visibleNodeCount = model.nodes.filter((node) => activeGroups.has(node.group)).length;
  const groupKey = model.groups.join('|');

  useEffect(() => {
    setActiveGroups(new Set(model.groups));
  }, [groupKey, model.groups]);

  function updateSelection(nodeId: string | undefined) {
    if (selectedNodeId === undefined) {
      setInternalSelectedId(nodeId);
    }
    onSelectNode?.(nodeId ? model.nodeById.get(nodeId) ?? null : null);
  }

  function toggleGroup(group: string) {
    setActiveGroups((current) => {
      const next = new Set(current);
      if (next.has(group)) {
        next.delete(group);
      } else {
        next.add(group);
      }
      return next;
    });
  }

  return (
    <section className="graphExplorer" aria-label={title}>
      <header className="graphExplorerHeader">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        <div className="graphExplorerActions">
          <span className="graphExplorerCount">
            {visibleNodeCount}/{model.nodes.length} nodes · {model.edges.length} links
          </span>
          <button
            aria-label="Reset graph view"
            className="graphExplorerIconButton"
            onClick={() => setResetToken((current) => current + 1)}
            title="Reset graph view"
            type="button"
          >
            <RotateCcw size={16} />
          </button>
          <button
            aria-label="Clear graph selection"
            className="graphExplorerIconButton"
            disabled={!selectedNode}
            onClick={() => updateSelection(undefined)}
            title="Clear graph selection"
            type="button"
          >
            <X size={16} />
          </button>
        </div>
      </header>

      <div className="graphExplorerBody">
        <div>
          <GraphCanvas
            activeGroups={activeGroups}
            autoRotate={autoRotate}
            height={height}
            model={model}
            onSelectNode={updateSelection}
            resetToken={resetToken}
            selectedId={selectedNode?.id}
            traceDirection={traceDirection}
          />
          <div className="graphExplorerLegend" aria-label="Graph groups">
            {model.groups.map((group) => {
              const firstNode = model.nodes.find((node) => node.group === group);
              const isActive = activeGroups.has(group);
              return (
                <button
                  aria-pressed={isActive}
                  className={isActive ? 'graphExplorerChip active' : 'graphExplorerChip'}
                  key={group}
                  onClick={() => toggleGroup(group)}
                  type="button"
                >
                  <span className="graphExplorerSwatch" style={{ background: firstNode?.color }} />
                  <span>{group}</span>
                </button>
              );
            })}
          </div>
        </div>

        <GraphInspector modelNodes={model.nodes} selectedNode={selectedNode} traceSize={trace?.nodeIds.size ?? 0} upstream={selectedNode ? model.upstreamById.get(selectedNode.id) ?? [] : []} downstream={selectedNode ? model.downstreamById.get(selectedNode.id) ?? [] : []} onSelectNode={updateSelection} />
      </div>
    </section>
  );
}

function GraphInspector({
  modelNodes,
  selectedNode,
  traceSize,
  upstream,
  downstream,
  onSelectNode
}: {
  modelNodes: GraphModelNode[];
  selectedNode: GraphModelNode | undefined;
  traceSize: number;
  upstream: ReturnType<typeof buildGraphModel>['edges'];
  downstream: ReturnType<typeof buildGraphModel>['edges'];
  onSelectNode: (nodeId: string | undefined) => void;
}) {
  if (!selectedNode) {
    return (
      <aside className="graphExplorerInspector">
        <h3>No node selected</h3>
        <div className="graphExplorerStatGrid">
          <span>
            <strong>{modelNodes.length}</strong>
            nodes
          </span>
          <span>
            <strong>{new Set(modelNodes.map((node) => node.group)).size}</strong>
            groups
          </span>
        </div>
      </aside>
    );
  }

  return (
    <aside className="graphExplorerInspector">
      <div className="graphExplorerInspectorTitle">
        <span className="graphExplorerSwatch large" style={{ background: selectedNode.color }} />
        <div>
          <h3>{selectedNode.title}</h3>
          <p>
            {selectedNode.group} · L{selectedNode.level}
          </p>
        </div>
      </div>

      {selectedNode.description ? <p className="graphExplorerDescription">{selectedNode.description}</p> : null}

      <div className="graphExplorerStatGrid">
        <span>
          <strong>{Math.max(0, traceSize - 1)}</strong>
          traced
        </span>
        <span>
          <strong>{upstream.length}</strong>
          upstream
        </span>
        <span>
          <strong>{downstream.length}</strong>
          downstream
        </span>
      </div>

      <GraphEdgeList edges={upstream} heading="Depends on" modelNodes={modelNodes} nodeIdForEdge={(edge) => edge.targetId} onSelectNode={onSelectNode} />
      <GraphEdgeList edges={downstream} heading="Unlocks" modelNodes={modelNodes} nodeIdForEdge={(edge) => edge.sourceId} onSelectNode={onSelectNode} />
    </aside>
  );
}

function GraphEdgeList({
  edges,
  heading,
  modelNodes,
  nodeIdForEdge,
  onSelectNode
}: {
  edges: ReturnType<typeof buildGraphModel>['edges'];
  heading: string;
  modelNodes: GraphModelNode[];
  nodeIdForEdge: (edge: ReturnType<typeof buildGraphModel>['edges'][number]) => string;
  onSelectNode: (nodeId: string | undefined) => void;
}) {
  const nodeById = new Map(modelNodes.map((node) => [node.id, node]));

  return (
    <div className="graphExplorerEdgeList">
      <h4>{heading}</h4>
      {edges.length ? (
        edges.slice(0, 8).map((edge) => {
          const node = nodeById.get(nodeIdForEdge(edge));
          if (!node) return null;
          return (
            <button key={edge.id} onClick={() => onSelectNode(node.id)} type="button">
              <span className="graphExplorerSwatch" style={{ background: node.color }} />
              <span>{node.title}</span>
              <small>{edge.strength}</small>
            </button>
          );
        })
      ) : (
        <p>None</p>
      )}
    </div>
  );
}
