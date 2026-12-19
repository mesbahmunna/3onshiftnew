import { useEffect, useState } from "react";
import { LoaderCircle, MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { getPlaceDetails, searchPlaces } from "@/lib/places.functions";
import type { ParsedGooglePlace } from "@/lib/places";

type Suggestion = {
  placeId: string;
  name: string;
  secondaryText: string;
  text: string;
};

export function GooglePlaceSearch({
  onSelect,
  placeholder = "Search your restaurant name or address...",
}: {
  onSelect: (place: ParsedGooglePlace) => void | Promise<void>;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [configured, setConfigured] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [loadingPlace, setLoadingPlace] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setErrorMsg(null);
      setOpen(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setErrorMsg(null);
      try {
        const res = await searchPlaces({ data: { query: trimmed } });
        if (cancelled) return;
        setConfigured(res.configured);
        setSuggestions(res.suggestions);
        setOpen(res.configured && res.suggestions.length > 0);
      } catch (error) {
        if (!cancelled) {
          setSuggestions([]);
          setOpen(false);
          setErrorMsg(
            error instanceof Error ? error.message : "Could not search Google Maps right now",
          );
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  async function pick(item: Suggestion) {
    setLoadingPlace(true);
    setOpen(false);
    setErrorMsg(null);
    try {
      const details = await getPlaceDetails({ data: { placeId: item.placeId } });
      setQuery(details.name || item.name);
      await onSelect(details);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load Google Maps details");
    } finally {
      setLoadingPlace(false);
    }
  }

  return (
    <div className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          placeholder={placeholder}
          className="h-11 pl-9 pr-9"
          aria-label="Search your restaurant on Google Maps"
        />
        {(searching || loadingPlace) && (
          <LoaderCircle className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-primary" />
        )}
      </div>

      {!configured && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          Google Maps lookup is not configured yet—enter your details manually below.
        </p>
      )}
      {errorMsg && <p className="mt-1.5 text-xs text-destructive">{errorMsg}</p>}

      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-20 mt-1.5 max-h-64 w-full overflow-auto rounded-2xl border bg-card p-1.5 shadow-lg"
        >
          {suggestions.map((item) => (
            <li key={item.placeId}>
              <button
                type="button"
                onClick={() => void pick(item)}
                className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted"
              >
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{item.name}</span>
                  {item.secondaryText && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {item.secondaryText}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
