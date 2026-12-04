import { isDemoMode } from "../demo/mode";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { Mic, Search, Square, Volume2, VolumeX, X } from "lucide-react";
import { useAuth } from "../auth";
import { useCustomers, useOrders, useProducts } from "../hooks/use-data";
import { useVoiceSearch } from "../hooks/use-voice-search";
import {
  searchRecords,
  summarizeResults,
  type SearchResult,
} from "../utils/global-search";
import { interpretInventoryQuery } from "../utils/fuzzy-search";

export function GlobalSearch() {
  const { can, role } = useAuth();
  const customers = useCustomers();
  const products = useProducts();
  const orders = useOrders();
  const salesAccess = can("view_sales");
  const loading =
    products.isPending ||
    (salesAccess && (customers.isPending || orders.isPending));
  const error =
    products.isError || (salesAccess && (customers.isError || orders.isError));
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const find = (text: string) =>
    searchRecords(
      text,
      customers.data || [],
      products.data || [],
      orders.data || [],
      salesAccess,
    );
  const results = find(query);
  const criteria = interpretInventoryQuery(query).criteria;
  const voice = useVoiceSearch(
    (text) => {
      setQuery(text);
      setOpen(true);
      // A refresh can fail while the microphone is open; never announce partial data as complete.
      if (!loading && !error) return summarizeResults(find(text));
    },
    (text) => {
      setQuery(text);
      setOpen(true);
    },
    isDemoMode,
  );

  const submit = () => {
    setOpen(true);
    if (voice.listening || voice.finishing || loading || error || !query.trim())
      return;
    voice.speak(summarizeResults(results));
  };
  const startVoice = () => {
    setQuery("");
    setOpen(true);
    voice.start();
  };
  const cancelVoice = voice.cancel;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
      }
    };
    const onOutside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) {
        cancelVoice();
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onOutside);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutside);
    };
  }, [cancelVoice]);

  useEffect(() => () => cancelVoice(), [pathname, role, cancelVoice]);

  const choose = (result: SearchResult) => {
    voice.cancel();
    setOpen(false);
    setQuery("");
    if (result.kind === "customer")
      void navigate({
        to: "/customers/$customerId",
        params: { customerId: result.id },
      });
    else if (result.kind === "order")
      void navigate({ to: "/orders/$orderId", params: { orderId: result.id } });
    else if (salesAccess)
      void navigate({ to: "/products", search: { productId: result.id } });
    else void navigate({ to: "/inventory" });
  };

  return (
    <div
      className="global-search voice-search"
      ref={container}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          voice.cancel();
          input.current?.focus();
          setOpen(false);
        }
      }}
    >
      <Search aria-hidden="true" />
      <input
        ref={input}
        type="search"
        aria-label="Global search"
        aria-describedby={open ? "global-search-help" : undefined}
        aria-expanded={open}
        aria-controls={open ? "global-search-results" : undefined}
        placeholder={
          salesAccess
            ? "Search customers, orders, products…"
            : "Search name, SKU, or description…"
        }
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          voice.cancel();
          setQuery(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            setOpen(true);
            submit();
          }
        }}
      />
      <div className="voice-search-controls">
        {voice.speaking && (
          <button
            type="button"
            className="voice-search-control"
            aria-label="Stop speaking"
            onClick={voice.stopSpeaking}
          >
            <Square aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className={`voice-search-control${voice.listening ? " is-listening" : ""}`}
          disabled={!voice.supported || voice.finishing || loading || error}
          aria-label={
            voice.listening ? "Cancel voice search" : "Start voice search"
          }
          aria-pressed={voice.listening}
          title={
            !voice.supported
              ? "Voice input is unavailable in this browser. Type your search."
              : loading
                ? "Loading search records…"
                : error
                  ? "Search data could not load"
                  : voice.listening
                    ? "Cancel voice search"
                    : "Search by voice"
          }
          onClick={() => {
            setOpen(true);
            if (voice.listening) voice.cancel();
            else startVoice();
          }}
        >
          {voice.listening ? (
            <X aria-hidden="true" />
          ) : (
            <Mic aria-hidden="true" />
          )}
        </button>
        {voice.speechSupported && (
          <button
            type="button"
            className="voice-search-control"
            aria-label="Read results aloud"
            aria-pressed={voice.readAloud}
            title={
              voice.readAloud
                ? "Turn off spoken results"
                : "Turn on spoken results"
            }
            onClick={voice.toggleReadAloud}
          >
            {voice.readAloud ? (
              <Volume2 aria-hidden="true" />
            ) : (
              <VolumeX aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {open && (
        <div className="search-popover" id="global-search-results">
          <p className="voice-search-help" id="global-search-help">
            {voice.supported
              ? "Tap the microphone and speak. After a short pause, search runs and results are read aloud automatically when the speaker is on. Try “18 gauge two conductors FT6 yellow”. Voice input may use your browser’s online speech service."
              : "Voice input is unavailable in this browser. Type a name, SKU, or description."}
            {!voice.speechSupported &&
              " Spoken playback is unavailable in this browser."}
          </p>
          <p className="voice-search-status" role="status">
            {voice.message || (voice.speaking ? "Reading results…" : "")}
          </p>
          {voice.transcript && (
            <p className="voice-search-help">Heard: {voice.transcript}</p>
          )}
          {!!criteria.length && (
            <div
              className="voice-search-criteria"
              aria-label="Interpreted cable specifications"
            >
              {criteria.map(({ label, value }) => (
                <span key={`${label}-${value}`}>
                  <b>{label}:</b> {value}
                </span>
              ))}
            </div>
          )}
          <div className="voice-search-actions">
            {!voice.listening && !voice.finishing && (
              <button
                type="button"
                className="voice-search-submit"
                disabled={loading || error || !query.trim()}
                onClick={submit}
              >
                Search
              </button>
            )}
            {(voice.listening || voice.finishing) && (
              <button type="button" onClick={voice.cancel}>
                <X aria-hidden="true" /> Cancel
              </button>
            )}
            {!voice.listening &&
              !voice.finishing &&
              voice.supported &&
              !!voice.message && (
                <button
                  type="button"
                  disabled={loading || error}
                  onClick={startVoice}
                >
                  Try voice again
                </button>
              )}
          </div>
          {loading ? (
            <div className="no-result" role="status">
              Loading search records…
            </div>
          ) : error ? (
            <div className="no-result" role="alert">
              Search records could not load. Reload the page to try again.
            </div>
          ) : voice.listening || voice.finishing ? (
            <div className="no-result">
              Listening and interpreting your request. Pause when finished;
              search and spoken results follow automatically.
            </div>
          ) : query.trim() ? (
            <>
              <p className="voice-search-count" role="status">
                {results.length
                  ? `${results.length} matching ${results.length === 1 ? "record" : "records"}`
                  : "No matching records found"}
              </p>
              {results.slice(0, 12).map((result) => (
                <button
                  type="button"
                  key={`${result.kind}-${result.id}`}
                  onClick={() => choose(result)}
                >
                  <span>{result.label}</span>
                  <small>{result.detail}</small>
                </button>
              ))}
              {results.length > 12 && (
                <p className="voice-search-help">
                  Showing the first 12 matches. Refine your search to find more.
                </p>
              )}
            </>
          ) : (
            <div className="no-result">
              Search by name, SKU, description
              {salesAccess ? ", or order number" : ""}.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
