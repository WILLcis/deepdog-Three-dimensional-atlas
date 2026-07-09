import { useEffect, useMemo, useRef, useState } from 'react';
import { traceGraph } from './layout.js';
import type { GraphModel, GraphModelNode, GraphTrace, GraphTraceDirection } from './types.js';

interface GraphCanvasProps {
  model: GraphModel;
  activeGroups: ReadonlySet<string>;
  selectedId: string | undefined;
  traceDirection: GraphTraceDirection;
  height: number;
  autoRotate: boolean;
  resetToken: number;
  onSelectNode: (nodeId: string | undefined) => void;
}

interface CanvasSize {
  width: number;
  height: number;
}

interface Camera {
  rotY: number;
  tilt: number;
  zoom: number;
}

interface PointerState {
  dragging: boolean;
  moved: boolean;
  lastX: number;
  lastY: number;
}

const FOV = 1400;

export function GraphCanvas({
  model,
  activeGroups,
  selectedId,
  traceDirection,
  height,
  autoRotate,
  resetToken,
  onSelectNode
}: GraphCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraRef = useRef<Camera>({ rotY: 0.55, tilt: -0.28, zoom: 1 });
  const pointerRef = useRef<PointerState>({ dragging: false, moved: false, lastX: 0, lastY: 0 });
  const projectedRef = useRef<Float32Array>(new Float32Array(model.nodes.length * 3));
  const [size, setSize] = useState<CanvasSize>({ width: 0, height: 0 });
  const [hoveredId, setHoveredId] = useState<string | undefined>();

  const trace = useMemo<GraphTrace | undefined>(
    () => (selectedId ? traceGraph(model, selectedId, traceDirection) : undefined),
    [model, selectedId, traceDirection]
  );

  useEffect(() => {
    cameraRef.current = { rotY: 0.55, tilt: -0.28, zoom: 1 };
  }, [resetToken]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const resize = () => {
      setSize({ width: wrap.clientWidth, height: wrap.clientHeight });
    };
    resize();

    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || size.width === 0 || size.height === 0) return;

    let frame = 0;
    let lastTime = performance.now();

    const render = (time: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(size.width * dpr);
      canvas.height = Math.floor(size.height * dpr);
      canvas.style.width = `${size.width}px`;
      canvas.style.height = `${size.height}px`;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, size.width, size.height);

      const delta = Math.min(48, time - lastTime);
      lastTime = time;
      if (autoRotate && !pointerRef.current.dragging && !hoveredId && !selectedId) {
        cameraRef.current.rotY += delta * 0.00016;
      }

      projectNodes(model.nodes, cameraRef.current, size, projectedRef);
      drawEdges(context, model, activeGroups, trace, projectedRef);
      drawNodes(context, model, activeGroups, trace, projectedRef, selectedId, hoveredId);
      frame = requestAnimationFrame(render);
    };

    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [activeGroups, autoRotate, hoveredId, model, selectedId, size, trace]);

  function pickNode(clientX: number, clientY: number) {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    projectNodes(model.nodes, cameraRef.current, size, projectedRef);

    let best: GraphModelNode | undefined;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const node of model.nodes) {
      if (!activeGroups.has(node.group)) continue;

      const index = node.index * 3;
      const dx = projectedRef.current[index]! - x;
      const dy = projectedRef.current[index + 1]! - y;
      const distance = dx * dx + dy * dy;
      const targetRadius = Math.max(12, node.radius * projectedRef.current[index + 2]! + 7);

      if (distance <= targetRadius * targetRadius && distance < bestDistance) {
        best = node;
        bestDistance = distance;
      }
    }

    return best?.id;
  }

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    pointerRef.current = {
      dragging: true,
      moved: false,
      lastX: event.clientX,
      lastY: event.clientY
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const pointer = pointerRef.current;
    if (pointer.dragging) {
      const dx = event.clientX - pointer.lastX;
      const dy = event.clientY - pointer.lastY;
      pointer.moved = pointer.moved || Math.abs(dx) + Math.abs(dy) > 3;
      pointer.lastX = event.clientX;
      pointer.lastY = event.clientY;
      cameraRef.current.rotY += dx * 0.006;
      cameraRef.current.tilt = clamp(cameraRef.current.tilt - dy * 0.003, -1.1, 0.2);
      return;
    }

    const nextHoveredId = pickNode(event.clientX, event.clientY);
    setHoveredId((current) => (current === nextHoveredId ? current : nextHoveredId));
  }

  function handlePointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    const pointer = pointerRef.current;
    pointer.dragging = false;
    if (!pointer.moved) {
      onSelectNode(pickNode(event.clientX, event.clientY));
    }
  }

  function handleWheel(event: React.WheelEvent<HTMLCanvasElement>) {
    event.preventDefault();
    cameraRef.current.zoom = clamp(cameraRef.current.zoom * Math.exp(-event.deltaY * 0.0015), 0.48, 4.4);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLCanvasElement>) {
    if (event.key === 'ArrowLeft') {
      cameraRef.current.rotY -= 0.14;
      event.preventDefault();
    } else if (event.key === 'ArrowRight') {
      cameraRef.current.rotY += 0.14;
      event.preventDefault();
    } else if (event.key === 'ArrowUp') {
      cameraRef.current.tilt = clamp(cameraRef.current.tilt + 0.08, -1.1, 0.2);
      event.preventDefault();
    } else if (event.key === 'ArrowDown') {
      cameraRef.current.tilt = clamp(cameraRef.current.tilt - 0.08, -1.1, 0.2);
      event.preventDefault();
    } else if (event.key === '+' || event.key === '=') {
      cameraRef.current.zoom = clamp(cameraRef.current.zoom * 1.12, 0.48, 4.4);
      event.preventDefault();
    } else if (event.key === '-') {
      cameraRef.current.zoom = clamp(cameraRef.current.zoom / 1.12, 0.48, 4.4);
      event.preventDefault();
    } else if (event.key === 'Escape') {
      onSelectNode(undefined);
    }
  }

  return (
    <div className="graphExplorerCanvasWrap" ref={wrapRef} style={{ minHeight: height }}>
      <canvas
        ref={canvasRef}
        aria-label="Module dependency graph"
        className="graphExplorerCanvas"
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerLeave={() => setHoveredId(undefined)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        role="img"
        tabIndex={0}
      />
      {hoveredId ? <GraphTooltip node={model.nodeById.get(hoveredId)} /> : null}
    </div>
  );
}

function GraphTooltip({ node }: { node: GraphModelNode | undefined }) {
  if (!node) return null;

  return (
    <div className="graphExplorerTooltip" role="status">
      <span className="graphExplorerSwatch" style={{ background: node.color }} />
      <strong>{node.title}</strong>
      <span>
        {node.group} · L{node.level}
      </span>
    </div>
  );
}

function projectNodes(nodes: GraphModelNode[], camera: Camera, size: CanvasSize, projectedRef: React.MutableRefObject<Float32Array>) {
  if (projectedRef.current.length !== nodes.length * 3) {
    projectedRef.current = new Float32Array(nodes.length * 3);
  }

  const cosY = Math.cos(camera.rotY);
  const sinY = Math.sin(camera.rotY);
  const cosTilt = Math.cos(camera.tilt);
  const sinTilt = Math.sin(camera.tilt);
  const centerX = size.width * 0.5;
  const centerY = size.height * 0.54;
  const scale = Math.min(size.width / 1280, size.height / 1480) * camera.zoom;
  const projected = projectedRef.current;

  for (const node of nodes) {
    const centeredY = node.y - 600;
    const x = node.x * cosY + node.z * sinY;
    const z = -node.x * sinY + node.z * cosY;
    const y = centeredY * cosTilt - z * sinTilt;
    const zTilted = centeredY * sinTilt + z * cosTilt;
    const perspective = FOV / (FOV + zTilted * scale * 1.6);
    const index = node.index * 3;
    projected[index] = centerX + x * scale * perspective;
    projected[index + 1] = centerY - y * scale * perspective;
    projected[index + 2] = perspective;
  }
}

function drawEdges(
  context: CanvasRenderingContext2D,
  model: GraphModel,
  activeGroups: ReadonlySet<string>,
  trace: GraphTrace | undefined,
  projectedRef: React.MutableRefObject<Float32Array>
) {
  const projected = projectedRef.current;

  for (const edge of model.edges) {
    const source = model.nodes[edge.sourceIndex];
    const target = model.nodes[edge.targetIndex];
    if (!source || !target || !activeGroups.has(source.group) || !activeGroups.has(target.group)) continue;

    const traced = trace?.edgeIds.has(edge.id) ?? false;
    const dimmed = trace && !traced;
    const sourceIndex = source.index * 3;
    const targetIndex = target.index * 3;
    const depth = (projected[sourceIndex + 2]! + projected[targetIndex + 2]!) / 2;

    context.strokeStyle = traced
      ? `${hexToRgba(target.color, 0.74)}`
      : `rgba(130, 148, 174, ${dimmed ? 0.04 : edge.strength === 'hard' ? 0.18 * depth : 0.09 * depth})`;
    context.lineWidth = traced ? 1.7 : edge.strength === 'hard' ? 1 : 0.8;
    context.beginPath();
    context.moveTo(projected[sourceIndex]!, projected[sourceIndex + 1]!);
    context.lineTo(projected[targetIndex]!, projected[targetIndex + 1]!);
    context.stroke();
  }
}

function drawNodes(
  context: CanvasRenderingContext2D,
  model: GraphModel,
  activeGroups: ReadonlySet<string>,
  trace: GraphTrace | undefined,
  projectedRef: React.MutableRefObject<Float32Array>,
  selectedId: string | undefined,
  hoveredId: string | undefined
) {
  const projected = projectedRef.current;
  const order = [...model.nodes].sort((left, right) => projected[left.index * 3 + 2]! - projected[right.index * 3 + 2]!);

  for (const node of order) {
    if (!activeGroups.has(node.group)) continue;

    const index = node.index * 3;
    const traced = trace?.nodeIds.has(node.id) ?? false;
    const dimmed = trace && !traced;
    const selected = node.id === selectedId;
    const hovered = node.id === hoveredId;
    const perspective = projected[index + 2]!;
    const radius = node.radius * perspective * (selected || hovered ? 1.55 : 1);
    const opacity = dimmed ? 0.12 : 0.78 + Math.min(0.2, perspective * 0.08);

    context.fillStyle = hexToRgba(node.color, opacity);
    context.shadowColor = node.color;
    context.shadowBlur = selected || hovered || traced ? 12 : 0;
    context.beginPath();
    context.arc(projected[index]!, projected[index + 1]!, radius, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = dimmed ? 'rgba(10, 12, 16, 0.36)' : 'rgba(255, 255, 255, 0.26)';
    context.lineWidth = 1;
    context.stroke();

    if (selected || hovered) {
      context.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      context.lineWidth = 1.8;
      context.beginPath();
      context.arc(projected[index]!, projected[index + 1]!, radius + 3, 0, Math.PI * 2);
      context.stroke();
    }
  }
}

function hexToRgba(hex: string, alpha: number) {
  const value = Number.parseInt(hex.slice(1), 16);
  const red = value >> 16;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
