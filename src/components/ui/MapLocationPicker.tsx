"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Crosshair,
  MapPin,
  Minus,
  Plus,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";

interface GeoResult {
  displayName: string;
  lat: number;
  lng: number;
}

interface MapLocationPickerProps {
  value: string;
  onChange: (nextUrl: string) => void;
  defaultQuery?: string;
}

const TILE_SIZE = 256;
const DEFAULT_CENTER = { lat: 18.5204, lng: 73.8567 }; // Pune default fallback

function lonToWorldX(lng: number, zoom: number): number {
  return ((lng + 180) / 360) * Math.pow(2, zoom) * TILE_SIZE;
}

function latToWorldY(lat: number, zoom: number): number {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = (clamped * Math.PI) / 180;
  const n = Math.log(Math.tan(rad) + 1 / Math.cos(rad));
  return ((1 - n / Math.PI) / 2) * Math.pow(2, zoom) * TILE_SIZE;
}

function worldXToLon(x: number, zoom: number): number {
  return (x / (Math.pow(2, zoom) * TILE_SIZE)) * 360 - 180;
}

function worldYToLat(y: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * y) / (Math.pow(2, zoom) * TILE_SIZE);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

export function extractCoordsFromMapsUrl(
  raw: string
): { lat: number; lng: number } | null {
  if (!raw) return null;
  const qMatch = raw.match(/[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (qMatch) {
    const lat = Number(qMatch[1]);
    const lng = Number(qMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  const atMatch = raw.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  return null;
}

/**
 * Interactive OpenStreetMap slippy-tile picker with Nominatim place search,
 * drag-to-pan, click-to-drop-pin, and Google Maps link generation.
 */
export function MapLocationPicker({
  value,
  onChange,
  defaultQuery = "",
}: MapLocationPickerProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState(defaultQuery);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<GeoResult[]>([]);

  const initialCoords = useMemo(
    () => extractCoordsFromMapsUrl(value) || DEFAULT_CENTER,
    [value]
  );

  const [center, setCenter] = useState<{ lat: number; lng: number }>(initialCoords);
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(() =>
    extractCoordsFromMapsUrl(value)
  );
  const [zoom, setZoom] = useState<number>(15);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({
    w: 480,
    h: 280,
  });

  const dragRef = useRef<{
    startX: number;
    startY: number;
    startCenter: { lat: number; lng: number };
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    const parsed = extractCoordsFromMapsUrl(value);
    if (parsed) {
      setCenter(parsed);
      setPin(parsed);
    }
    if (!searchQuery && defaultQuery) {
      setSearchQuery(defaultQuery);
    }
  }, [open, value, defaultQuery, searchQuery]);

  useEffect(() => {
    if (!open || !viewportRef.current) return;
    const measure = () => {
      if (!viewportRef.current) return;
      setViewportSize({
        w: viewportRef.current.clientWidth || 480,
        h: viewportRef.current.clientHeight || 280,
      });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open]);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/geo/search?q=${encodeURIComponent(q)}`);
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        results?: GeoResult[];
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        setSearchError(json?.error || "Search failed. Try another query.");
        setResults([]);
        return;
      }
      const list = json.results || [];
      setResults(list);
      if (list.length === 0) {
        setSearchError("No matching locations found. Try adding city or pincode.");
      } else {
        setCenter({ lat: list[0].lat, lng: list[0].lng });
        setPin({ lat: list[0].lat, lng: list[0].lng });
        setZoom(16);
      }
    } catch {
      setSearchError("Network error while searching location.");
    } finally {
      setSearching(false);
    }
  };

  const handleUseCurrentGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setSearchError("Geolocation is not supported in this browser.");
      return;
    }
    setSearchError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setCenter(next);
        setPin(next);
        setZoom(17);
      },
      () => {
        setSearchError("Could not read GPS location. Search by address instead.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const cx = lonToWorldX(center.lng, zoom);
  const cy = latToWorldY(center.lat, zoom);
  const topLeftX = cx - viewportSize.w / 2;
  const topLeftY = cy - viewportSize.h / 2;

  const tiles = useMemo(() => {
    const maxTile = Math.pow(2, zoom);
    const minTx = Math.floor(topLeftX / TILE_SIZE);
    const maxTx = Math.floor((topLeftX + viewportSize.w) / TILE_SIZE);
    const minTy = Math.floor(topLeftY / TILE_SIZE);
    const maxTy = Math.floor((topLeftY + viewportSize.h) / TILE_SIZE);

    const out: Array<{ key: string; url: string; left: number; top: number }> = [];
    for (let ty = minTy; ty <= maxTy; ty++) {
      if (ty < 0 || ty >= maxTile) continue;
      for (let tx = minTx; tx <= maxTx; tx++) {
        const wrappedTx = ((tx % maxTile) + maxTile) % maxTile;
        out.push({
          key: `${zoom}-${tx}-${ty}`,
          url: `https://tile.openstreetmap.org/${zoom}/${wrappedTx}/${ty}.png`,
          left: tx * TILE_SIZE - topLeftX,
          top: ty * TILE_SIZE - topLeftY,
        });
      }
    }
    return out;
  }, [zoom, topLeftX, topLeftY, viewportSize.w, viewportSize.h]);

  const pinScreenPos = useMemo(() => {
    if (!pin) return null;
    const px = lonToWorldX(pin.lng, zoom) - topLeftX;
    const py = latToWorldY(pin.lat, zoom) - topLeftY;
    return { x: px, y: py };
  }, [pin, zoom, topLeftX, topLeftY]);

  return (
    <>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://maps.google.com/?q=..."
          className="flex-1 min-w-0 min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
        />
        <Button
          type="button"
          variant="secondary"
          onClick={() => setOpen(true)}
          className="shrink-0"
        >
          <MapPin className="w-4 h-4 text-accent" />
          <span>Pick on Map</span>
        </Button>
      </div>

      <Drawer
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Select Branch Location"
        subtitle="Search an address or tap directly on the map to drop your pin."
        width="max-w-[560px]"
      >
        <div className="space-y-4 text-caption">
          {/* Search Bar */}
          <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-fg-3 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleSearch();
                  }
                }}
                placeholder="Search landmark, street, area, or city..."
                className="w-full min-h-10 pl-9 pr-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
              />
            </div>
            <Button
              type="button"
              variant="primary"
              loading={searching}
              onClick={() => void handleSearch()}
            >
              Search
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              title="Use current GPS location"
              aria-label="Use current GPS location"
              onClick={handleUseCurrentGps}
            >
              <Crosshair className="w-4 h-4 text-accent" />
            </Button>
          </div>

          {searchError && (
            <p className="text-caption text-warn font-medium">{searchError}</p>
          )}

          {/* Search Suggestions */}
          {results.length > 0 && (
            <div className="max-h-36 overflow-y-auto divide-y divide-line rounded-control border border-line bg-surface">
              {results.map((r, idx) => (
                <Button
                  key={`${r.lat}-${r.lng}-${idx}`}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCenter({ lat: r.lat, lng: r.lng });
                    setPin({ lat: r.lat, lng: r.lng });
                    setZoom(16);
                  }}
                  className="w-full !justify-start !px-3 !py-2 !h-auto !min-h-9 !rounded-none !border-0 text-left hover:!bg-sunken"
                >
                  <MapPin className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="truncate text-fg font-normal">{r.displayName}</span>
                </Button>
              ))}
            </div>
          )}

          {/* Interactive Slippy Tile Map */}
          <div className="relative rounded-control border border-line overflow-hidden bg-sunken">
            <div
              ref={viewportRef}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                dragRef.current = {
                  startX: e.clientX,
                  startY: e.clientY,
                  startCenter: center,
                  moved: false,
                };
              }}
              onPointerMove={(e) => {
                const d = dragRef.current;
                if (!d) return;
                const dx = e.clientX - d.startX;
                const dy = e.clientY - d.startY;
                if (!d.moved && Math.hypot(dx, dy) < 5) return;
                d.moved = true;
                const startCx = lonToWorldX(d.startCenter.lng, zoom);
                const startCy = latToWorldY(d.startCenter.lat, zoom);
                setCenter({
                  lat: worldYToLat(startCy - dy, zoom),
                  lng: worldXToLon(startCx - dx, zoom),
                });
              }}
              onPointerUp={(e) => {
                const d = dragRef.current;
                dragRef.current = null;
                if (!d || d.moved || !viewportRef.current) return;
                const rect = viewportRef.current.getBoundingClientRect();
                const clickWorldX = topLeftX + (e.clientX - rect.left);
                const clickWorldY = topLeftY + (e.clientY - rect.top);
                setPin({
                  lat: Number(worldYToLat(clickWorldY, zoom).toFixed(6)),
                  lng: Number(worldXToLon(clickWorldX, zoom).toFixed(6)),
                });
              }}
              onPointerCancel={() => {
                dragRef.current = null;
              }}
              className="relative w-full h-[280px] select-none touch-none cursor-crosshair overflow-hidden"
            >
              {tiles.map((t) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={t.key}
                  src={t.url}
                  alt=""
                  draggable={false}
                  style={{
                    position: "absolute",
                    left: `${t.left}px`,
                    top: `${t.top}px`,
                    width: `${TILE_SIZE}px`,
                    height: `${TILE_SIZE}px`,
                  }}
                  className="pointer-events-none select-none"
                />
              ))}

              {pinScreenPos && (
                <div
                  style={{
                    left: `${pinScreenPos.x}px`,
                    top: `${pinScreenPos.y}px`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-full pointer-events-none z-10"
                >
                  <div className="w-8 h-8 rounded-full bg-accent text-on-accent border-2 border-white elevation-1 flex items-center justify-center">
                    <MapPin className="w-4 h-4" />
                  </div>
                </div>
              )}
            </div>

            {/* Map Zoom Controls */}
            <div className="absolute right-2.5 bottom-2.5 z-20 flex flex-col rounded-control border border-line bg-surface overflow-hidden divide-y divide-line elevation-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Zoom in map"
                onClick={() => setZoom((z) => Math.min(18, z + 1))}
                className="!w-8 !h-8 !min-h-8 !p-0 !rounded-none !border-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Zoom out map"
                onClick={() => setZoom((z) => Math.max(4, z - 1))}
                className="!w-8 !h-8 !min-h-8 !p-0 !rounded-none !border-0"
              >
                <Minus className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* Selected Coordinate & Confirm Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
            <span className="font-mono text-fg-2 tabular-nums">
              {pin
                ? `Pinned: ${pin.lat.toFixed(6)}, ${pin.lng.toFixed(6)}`
                : "Tap anywhere on the map to drop pin"}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={!pin}
                onClick={() => {
                  if (!pin) return;
                  const url = `https://www.google.com/maps/search/?api=1&query=${pin.lat.toFixed(
                    6
                  )},${pin.lng.toFixed(6)}`;
                  onChange(url);
                  setOpen(false);
                }}
              >
                Use This Location
              </Button>
            </div>
          </div>
        </div>
      </Drawer>
    </>
  );
}
