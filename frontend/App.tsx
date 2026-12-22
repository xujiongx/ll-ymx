import { useLocalStorage } from "@mantine/hooks";
import { RankSearchModule } from "./components/RankSearchModule";
import { ToolboxRail } from "./components/ToolboxRail";

export function App() {
  const [railCollapsed, setRailCollapsed] = useLocalStorage({
    key: "amazonbox-rail-collapsed",
    defaultValue: false,
  });

  return (
    <div className={`app-frame${railCollapsed ? " app-frame--rail-collapsed" : ""}`}>
      <aside
        className={`toolbox-rail${railCollapsed ? " toolbox-rail--collapsed" : ""}`}
        aria-label="工具导航"
        aria-expanded={!railCollapsed}
      >
        <ToolboxRail
          activeTool="rank"
          collapsed={railCollapsed}
          onToggleCollapsed={() => setRailCollapsed((v) => !v)}
        />
      </aside>
      <main className="tool-stage-main">
        <RankSearchModule />
      </main>
    </div>
  );
}