import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "./components/theme-provider";
import { lazy, Suspense, useState } from "react";
import { Skeleton } from "./components/ui/skeleton";
import { Helper2026 } from "./components/Helper2026";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./components/ui/tabs";
import { Alert, AlertDescription } from "./components/ui/alert";
import { ModeToggle } from "./components/mode-toggle";

import BjcpChatProvider from "./components/FloatingBjcpChat";

const LegacyHelper = lazy(() => import("./components/LegacyHelper"));

const queryClient = new QueryClient();

function App() {
  const [edition, setEdition] = useState("2026");
  const [legacyVisited, setLegacyVisited] = useState(false);

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BjcpChatProvider>
          <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
            <header className="mb-8 flex items-start justify-between gap-4">
              <div>
                <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-primary">
                  From recipe to entry
                </p>
                <h1 className="text-3xl font-bold sm:text-4xl">
                  BJCP Mead Style Helper
                </h1>
                <p className="mt-3 text-muted-foreground">
                  Find a style. Understand the fit. Prepare your entry.
                </p>
              </div>
              <ModeToggle />
            </header>
            <Tabs
              value={edition}
              onValueChange={(value) => {
                setEdition(value);
                if (value === "2015") setLegacyVisited(true);
              }}
            >
              <TabsList className="mb-6 w-full sm:w-fit" aria-label="Helper mode">
                <TabsTrigger value="2026" aria-label="2026 guidelines">
                  <span className="sm:hidden">2026</span>
                  <span className="hidden sm:inline">2026 guidelines</span>
                </TabsTrigger>
                <TabsTrigger value="2015">2015 · Legacy</TabsTrigger>
              </TabsList>
              <TabsContent value="2026" forceMount hidden={edition !== "2026"}>
                <Helper2026 />
              </TabsContent>
              <TabsContent value="2015" forceMount hidden={edition !== "2015"}>
                <Alert className="mb-6">
                  <AlertDescription>
                    Archived 2015 helper. Use this edition when your competition
                    specifically requests the 2015 guidelines.
                  </AlertDescription>
                </Alert>
                {legacyVisited && (
                  <Suspense fallback={<Skeleton className="h-64 w-full" />}>
                    <LegacyHelper />
                  </Suspense>
                )}
              </TabsContent>
            </Tabs>
            <footer className="mt-12 mb-20 space-y-3 border-t pt-5 text-sm text-muted-foreground">
              <p>
                Built by{" "}
                <a className="underline" href="https://github.com/ljreaux">
                  ljreaux
                </a>
                , a BJCP Certified judge.
              </p>

              <p>
                This independent helper and its author are not officially
                affiliated with or endorsed by the Beer Judge Certification
                Program (BJCP). Confirm your competition’s guideline edition and
                entry requirements.
              </p>
            </footer>
          </div>
        </BjcpChatProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
