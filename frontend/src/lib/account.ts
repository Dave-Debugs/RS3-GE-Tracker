import { useEffect, useState } from "react";
import { readStorage, writeStorage } from "./storage";

const EVENT_NAME = "rs3ge:active-account-changed";

export function getActiveGeAccount(): string {
  const v = readStorage<string>("activeGeAccount", "Main");
  return (v || "Main").trim() || "Main";
}

export function setActiveGeAccount(account: string): void {
  const cleaned = (account || "Main").trim() || "Main";
  writeStorage("activeGeAccount", cleaned);
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: cleaned }));
}

export function useActiveGeAccount(): [string, (next: string) => void] {
  const [account, setAccount] = useState<string>(getActiveGeAccount);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      setAccount(detail || getActiveGeAccount());
    };
    window.addEventListener(EVENT_NAME, handler);
    return () => window.removeEventListener(EVENT_NAME, handler);
  }, []);

  return [account, setActiveGeAccount];
}
