"use client";
// Search every listed stock worldwide (Yahoo Finance symbols), keyboard friendly.
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search } from "lucide-react";

type Hit = { symbol: string; name: string; exchange: string; type: string };
const TICKER = /^[A-Z0-9^][A-Z0-9.\-=^]{0,19}$/i;

export default function StockSearch({ autoFocus = false, compact = false }: { autoFocus?: boolean; compact?: boolean }) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(-1);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setHits([]);
      setError("");
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await fetch("/api/stocks/search?q=" + encodeURIComponent(term), { signal: ctrl.signal });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Search unavailable");
        setHits(d.items ?? []);
        setSearched(term);
        setError("");
        setActive(-1);
        setOpen(true);
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setHits([]);
          setError((e as Error).message);
          setOpen(true);
        }
      } finally {
        setBusy(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function go(symbol: string) {
    setOpen(false);
    router.push("/stocks/" + encodeURIComponent(symbol.toUpperCase()));
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(hits.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(-1, a - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (active >= 0 && hits[active]) go(hits[active].symbol);
      else if (hits[0]) go(hits[0].symbol);
      else if (TICKER.test(q.trim())) go(q.trim());
    }
  }

  const listId = id + "-list";
  return (
    <div className={"ms-search " + (compact ? "ms-search-compact" : "")} ref={box}>
      <label htmlFor={id + "-input"} className="ms-sr">Search any stock by name or ticker</label>
      <Search size={compact ? 15 : 18} aria-hidden />
      <input
        id={id + "-input"}
        role="combobox"
        aria-expanded={open && (hits.length > 0 || !!error)}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        maxLength={40}
        value={q}
        placeholder={compact ? "Search any stock…" : "Search any stock in the world: Apple, LVMH, Toyota, MC.PA…"}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
      />
      {busy && <Loader2 size={16} className="spin" aria-label="Searching" />}
      {open && (hits.length > 0 || error) && (
        <ul className="ms-search-list" id={listId} role="listbox">
          {error && <li className="ms-search-empty" role="option" aria-selected={false}>{error}</li>}
          {hits.map((h, i) => (
            <li
              key={h.symbol}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? "active" : ""}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                go(h.symbol);
              }}
            >
              <b>{h.symbol}</b>
              <span>{h.name}</span>
              <small>{h.exchange}{h.type !== "EQUITY" ? " · " + h.type.toLowerCase() : ""}</small>
            </li>
          ))}
        </ul>
      )}
      {open && q.trim() && searched === q.trim() && !busy && !hits.length && !error && (
        <ul className="ms-search-list" id={listId} role="listbox">
          <li className="ms-search-empty" role="option" aria-selected={false}>
            No match yet. {TICKER.test(q.trim()) ? <>Press Enter to open <b>{q.trim().toUpperCase()}</b> directly.</> : "Try a company name or a ticker."}
          </li>
        </ul>
      )}
    </div>
  );
}
