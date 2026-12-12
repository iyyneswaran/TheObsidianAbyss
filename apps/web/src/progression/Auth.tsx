import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Navigate, Outlet } from "react-router-dom";
import { api } from "./api";
import { party } from "../multiplayer/party";

type Account = { displayName: string; permanent: boolean };
const AuthContext = createContext<{
  account: Account | null;
  pending: boolean;
  error: string;
  refresh: () => Promise<void>;
} | null>(null);
export function useAccount() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("Account provider missing");
  return value;
}
export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const revision = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++revision.current;
    try {
      const session = await api<Account | null>("/auth/session");
      if (request !== revision.current) return;
      setAccount(session?.permanent ? session : null);
      setError("");
    } catch {
      if (request !== revision.current) return;
      setAccount(null);
      setError("Unable to reach the account server. Please try again.");
    } finally {
      if (request === revision.current) setPending(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const check = () => void refresh();
    const invalidate = () => {
      revision.current++;
    };
    const expired = () => {
      invalidate();
      setAccount(null);
      setPending(false);
    };
    window.addEventListener("focus", check);
    window.addEventListener("account-expired", expired);
    const timer = window.setInterval(check, 60_000);
    return () => {
      invalidate();
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("account-expired", expired);
    };
  }, [refresh]);
  useEffect(() => {
    if (!pending && !account && party.getSnapshot().connection !== "idle")
      void party.leave(true);
  }, [account, pending]);
  return (
    <AuthContext.Provider value={{ account, pending, error, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}
export function RequireAccount() {
  const { account, pending, error, refresh } = useAccount();
  if (pending)
    return (
      <main className="account-gateway">
        <section className="account-panel" role="status">
          Opening the gates…
        </section>
      </main>
    );
  if (error)
    return (
      <main className="account-gateway">
        <section className="account-panel">
          <p role="alert">{error}</p>
          <button className="action" onClick={() => void refresh()}>
            Try again
          </button>
        </section>
      </main>
    );
  return account ? <Outlet /> : <Navigate to="/login" replace />;
}
