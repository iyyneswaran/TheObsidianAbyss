import { DescentPage } from "./pages/Descent";
import { Royale } from "./pages/Royale";
import "./styles/royale.css";
import { Companions } from "./pages/Companions";
import { AccountProvider, RequireAccount } from "./progression/Auth";
import { StrictMode, useRef, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Outlet,
  Navigate,
  Route,
  Routes,
  useLocation,
  Link,
} from "react-router-dom";
import { CharacterSelection } from "./pages/CharacterSelection";
import { Dungeon, PlayDungeon } from "./pages/Dungeon";
import { PixelProof } from "./pages/PixelProof";
import { Landing } from "./pages/Landing";
import { Arena } from "./pages/Arena";
import { Kingdom } from "./pages/Kingdom";
import { Playground } from "./pages/Playground";
import { Party } from "./pages/Party";
import { OnlineDungeon } from "./pages/OnlineDungeon";
import { PartyRouteLifecycle } from "./multiplayer/useParty";
import { AccountForm, Profile } from "./progression/Account";
import { ProgressionNav } from "./progression/common";
import { Store, Vault } from "./progression/Equipment";
import { Quests } from "./progression/Quests";
import { PlayerPreferences, Settings } from "./settings/Settings";
import "./styles/main.css";
import "./styles/interface.css";
import "./styles/raid.css";
import "./styles/game-menu.css";
import "@fontsource/macondo/latin-400.css";
import "@fontsource/cormorant-garamond/latin-500.css";
import "./styles/court.css";
import "./styles/court-panels.css";
import "./styles/arena.css";
import "./styles/kingdom.css";
import "./styles/companions.css";
import "./styles/descent.css";

function GameScreenTheme() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.documentElement.dataset.gameScreen =
      pathname === "/dungeon/play" ? "solo" : pathname.split("/")[1] || "home";
  }, [pathname]);
  return null;
}
function SettingsNavigation() {
  const { pathname } = useLocation();
  const immersive = ["/dungeon/online", "/dungeon/play"].includes(pathname);
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) ref.current?.showModal();
  }, [open]);
  useEffect(() => {
    if (!immersive) return;
    function escape(e: KeyboardEvent) {
      if (
        e.key === "Escape" &&
        !e.defaultPrevented &&
        !document.querySelector("dialog[open],[aria-modal=true]") &&
        !(e.target instanceof Element && e.target.closest("input,textarea"))
      ) {
        e.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [immersive]);
  if (
    [
      "/",
      "/arena",
      "/royale",
      "/world-boss",
      "/kingdom",
      "/descent",
      "/companions",
      "/settings",
      "/vault",
      "/characters",
    ].includes(pathname)
  )
    return null;
  return (
    <>
      {immersive ? (
        <div className="raid-tools">
          <Link aria-label="Home" title="Home" to="/">
            <span aria-hidden="true">⌂</span>
          </Link>
          <a
            aria-label="Settings"
            title="Settings (Escape)"
            href="/settings"
            onClick={(e) => {
              e.preventDefault();
              setOpen(true);
            }}
          >
            ⚙
          </a>
        </div>
      ) : (
        <ProgressionNav openSettings={() => setOpen(true)} />
      )}
      {open && (
        <dialog
          ref={ref}
          onClose={() => setOpen(false)}
          aria-label="Session settings"
          className="m-auto max-h-[90vh] w-[min(95vw,1100px)] overflow-auto rounded-xl bg-panel text-white backdrop:bg-black/75"
        >
          <form
            method="dialog"
            className="sticky top-0 z-10 flex justify-end bg-panel p-3"
          >
            <button className="action">Return to game</button>
          </form>
          <Settings session />
        </dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <GameScreenTheme />
      <AccountProvider>
        <Routes>
          <Route
            path="/register"
            element={<AccountForm key="register" mode="register" />}
          />
          <Route
            path="/login"
            element={<AccountForm key="login" mode="login" />}
          />
          <Route element={<RequireAccount />}>
            <Route
              element={
                <>
                  <PlayerPreferences />
                  <PartyRouteLifecycle />
                  <SettingsNavigation />
                  <Outlet />
                </>
              }
            >
              <Route path="/art-proof" element={<PixelProof />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/" element={<Landing />} />
              <Route path="/playground" element={<Playground />} />
              <Route path="/dungeon" element={<Dungeon />} />
              <Route path="/dungeon/play" element={<PlayDungeon />} />
              <Route path="/characters" element={<CharacterSelection />} />
              <Route path="/party" element={<Party />} />
              <Route path="/world-boss" element={<Royale key="boss" raid />} />
              <Route path="/royale" element={<Royale />} />
              <Route path="/arena" element={<Arena />} />
              <Route path="/companions" element={<Companions />} />
              <Route path="/descent" element={<DescentPage />} />
              <Route path="/kingdom" element={<Kingdom />} />
              <Route path="/dungeon/online" element={<OnlineDungeon />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/store" element={<Store />} />
              <Route path="/vault" element={<Vault />} />
              <Route path="/quests" element={<Quests />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Route>
        </Routes>
      </AccountProvider>
    </BrowserRouter>
  </StrictMode>,
);
