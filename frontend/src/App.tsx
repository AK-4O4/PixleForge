import { ThemeProvider } from "@/components/theme-provider";
import { Workspace } from "@/components/editor/Workspace";

function App() {
  return (
    // We force dark mode by default to match the "Engine Room" aesthetic
    <ThemeProvider defaultTheme="dark" storageKey="engine-room-theme">
      <Workspace />
    </ThemeProvider>
  );
}

export default App;