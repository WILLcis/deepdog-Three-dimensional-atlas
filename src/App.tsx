import { GraphExplorer } from './components/GraphExplorer/index.js';
import { biosGraphEdges, biosGraphNodes } from './components/GraphExplorer/demoData.js';

export function App() {
  return (
    <main className="atlasShell">
      <header className="atlasHeader">
        <div>
          <h1>DeepDog Three-dimensional Atlas</h1>
          <p>Reusable dense dependency graph plugin for BIOS-style module maps.</p>
        </div>
        <a href="https://github.com/WILLcis/deepdog-Three-dimensional-atlas">GitHub</a>
      </header>

      <GraphExplorer
        autoRotate
        edges={biosGraphEdges}
        height={660}
        nodes={biosGraphNodes}
        subtitle="200 demo nodes, 463 dependency links, 8 module groups"
        title="BIOS Module Atlas"
      />
    </main>
  );
}
