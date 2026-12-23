import { useEffect, useState, useRef } from "react";
import { api } from "../api";
import type { SearchResult } from "../types";
import { formatGP } from "../lib/format";

interface Props {
  value: string;
  onChange: (id: string) => void;
  onSelect?: (item: SearchResult) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
}

export default function ItemSearchInput({
  value,
  onChange,
  onSelect,
  placeholder = "Search item name…",
  className = "",
  style,
}: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedName, setSelectedName] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!value) {
      setQuery("");
      setSelectedName("");
      return;
    }
    if (!selectedName && /^\d+$/.test(value)) {
      api
        .search(value, 1)
        .then((res) => {
          const hit = res.results.find((r) => String(r.item_id) === String(value));
          if (hit) {
            setQuery(hit.name);
            setSelectedName(hit.name);
          }
        })
        .catch(() => {});
    }
  }, [value, selectedName]);

  useEffect(() => {
    const q = query.trim();
    if (!q || q === selectedName) {
      setResults([]);
      setOpen(false);
      return;
    }

    const handle = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.search(q, 20);
        setResults(res.results);
        setActiveIdx(0);
        setOpen(true);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => clearTimeout(handle);
  }, [query, selectedName]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const choose = (item: SearchResult) => {
    setQuery(item.name);
    setSelectedName(item.name);
    onChange(String(item.item_id));
    if (onSelect) onSelect(item);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(results[activeIdx]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={wrapperRef} style={{ position: "relative", ...style }}>
      <input
        type="text"
        className={className}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setSelectedName("");
          if (!e.target.value) {
            onChange("");
          }
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (results.length > 0) setOpen(true);
        }}
        placeholder={placeholder}
        style={{ width: "100%", height: "36px", boxSizing: "border-box" }}
      />
      {loading && (
        <span
          className="muted"
          style={{
            position: "absolute",
            right: "10px",
            top: "50%",
            transform: "translateY(-50%)",
            fontSize: "11px",
          }}
        >
          …
        </span>
      )}
      {open && results.length > 0 && (
        <div className="search-dropdown">
          {results.map((item, idx) => (
            <div
              key={item.item_id}
              className={`search-row ${idx === activeIdx ? "active" : ""}`}
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => choose(item)}
            >
              {item.icon_url ? (
                <img src={item.icon_url} alt="" className="item-icon sm" />
              ) : (
                <span className="item-icon sm placeholder" />
              )}
              <div className="search-meta">
                <span className="search-name">{item.name}</span>
                <span className="search-id">
                  ID {item.item_id}
                  {item.buy_limit ? ` · Lim ${item.buy_limit.toLocaleString()}` : ""}
                </span>
              </div>
              {item.current_price != null && (
                <span className="search-price">{formatGP(item.current_price)}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
