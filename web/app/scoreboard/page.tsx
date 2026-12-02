"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { Space_Mono } from "next/font/google";
import { QRCodeSVG } from "qrcode.react";
import { useSiteOrigin } from "@/lib/useSiteOrigin";

const spaceMono = Space_Mono({ weight: ["400", "700"], subsets: ["latin"] });

const AUTO_REFRESH_MS = 60_000;    // reload data every 60s
const AUTO_PAGE_MS   = 15_000;     // cycle page every 15s

// Player ranking rows carry username (+ team_name in team seasons); team rows carry name.
interface LeaderboardEntry {
  rank: number;
  score: number;
  username?: string;
  team_name?: string | null;
  team_id?: string;
  name?: string;
  member_count?: number;
  dissolved?: boolean;
}

type RankingType = "players" | "teams";

interface TeamDetail {
  members: { username: string; score: number; current_member: boolean }[];
}

interface PlayerProfile {
  rank: number;
  username: string;
  season_score: number;
  team?: { id: string; name: string } | null;
}

function formatScore(n: number): string {
  return n.toLocaleString("en-US");
}

function rankColorClass(rank: number): string {
  if (rank === 1) return "text-loot-gold";
  if (rank === 2) return "text-[#C0C0C0]";
  if (rank === 3) return "text-[#CD7F32]";
  return "text-primary";
}

function rankSizes(rank: number) {
  if (rank === 1) return { index: "text-xl md:text-3xl", name: "text-2xl md:text-4xl", score: "text-xl md:text-3xl", py: "py-3 md:py-5" };
  if (rank === 2) return { index: "text-lg md:text-2xl", name: "text-xl md:text-3xl", score: "text-lg md:text-2xl", py: "py-3 md:py-5" };
  if (rank === 3) return { index: "text-lg md:text-2xl", name: "text-xl md:text-3xl", score: "text-lg md:text-2xl", py: "py-3 md:py-5" };
  return { index: "text-base md:text-xl", name: "text-base md:text-2xl", score: "text-base md:text-xl", py: "py-2 md:py-4" };
}

function rowOpacityClass(rank: number): string {
  if (rank <= 3)   return "";
  if (rank <= 5)   return "opacity-90";
  if (rank <= 10)  return "opacity-80";
  if (rank <= 20)  return "opacity-70";
  if (rank <= 50)  return "opacity-60";
  return "opacity-50";
}

const PAGE_SIZE = 20;

export default function ScoreboardPage() {
  const siteUrl = `${useSiteOrigin()}/`;
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [player, setPlayer] = useState<PlayerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [retryKey, setRetryKey] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  // null = whatever the backend serves by default for the active season
  const [view, setView] = useState<RankingType | null>(null);
  const [shownType, setShownType] = useState<RankingType>("players");
  const [seasonMode, setSeasonMode] = useState<string | null>(null);
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null);
  const [teamDetails, setTeamDetails] = useState<Record<string, TeamDetail | "error">>({});
  const listRef = useRef<HTMLDivElement>(null);
  const isAuthenticated = player !== null;

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [page]);

  // Fetches a page without touching loading/error up front
  const fetchData = useCallback(async (targetPage: number, rankingType: RankingType | null) => {
    const offset = targetPage * PAGE_SIZE;
    const typeParam = rankingType ? `&type=${rankingType}` : "";
    try {
      const [lbData, meData] = await Promise.all([
        fetch(`/api/leaderboard?offset=${offset}&limit=${PAGE_SIZE}${typeParam}`)
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
          .catch((e: Error) => { throw e; }),
        fetch("/api/players/me", { credentials: "include" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      setEntries(Array.isArray(lbData?.items) ? lbData.items : []);
      setTotal(typeof lbData?.total === "number" ? lbData.total : null);
      setShownType(lbData?.type === "teams" ? "teams" : "players");
      setSeasonMode(lbData?.season_mode ?? null);
      setPlayer(meData ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar el ranking");
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Refresh with visible loading state (used by the auto-refresh interval)
  const loadData = useCallback(async (targetPage: number, rankingType: RankingType | null) => {
    setLoading(true);
    setError(null);
    await fetchData(targetPage, rankingType);
  }, [fetchData]);

  // When page/retryKey/view change, flag loading and clear the error during render
  // (React-recommended alternative to setting state inside an effect)
  const requestKey = `${page}:${retryKey}:${view}`;
  const [prevRequestKey, setPrevRequestKey] = useState(requestKey);
  if (prevRequestKey !== requestKey) {
    setPrevRequestKey(requestKey);
    setLoading(true);
    setError(null);
  }

  // Initial load + dependency on page/retryKey
  useEffect(() => {
    async function run() { await fetchData(page, view); }
    run();
  }, [page, retryKey, view, fetchData]);

  // Auto-refresh: reload current page data every 60s
  useEffect(() => {
    const id = setInterval(() => {
      loadData(page, view);
    }, AUTO_REFRESH_MS);
    return () => clearInterval(id);
  }, [page, view, loadData]);

  function selectView(next: RankingType) {
    if (next === shownType) return;
    setView(next);
    setPage(0);
    setExpandedTeam(null);
  }

  async function toggleTeam(teamId: string) {
    if (expandedTeam === teamId) {
      setExpandedTeam(null);
      return;
    }
    setExpandedTeam(teamId);
    if (teamDetails[teamId]) return;
    try {
      const res = await fetch(`/api/leaderboard/teams/${encodeURIComponent(teamId)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const detail: TeamDetail = await res.json();
      setTeamDetails((prev) => ({ ...prev, [teamId]: detail }));
    } catch {
      setTeamDetails((prev) => ({ ...prev, [teamId]: "error" }));
    }
  }

  const showingTeams = shownType === "teams";

  const totalPages = total !== null ? Math.ceil(total / PAGE_SIZE) : null;

  // Auto-pagination: cycle pages every 15s (only when more than 1 page)
  useEffect(() => {
    if (totalPages === null || totalPages <= 1) return;
    const id = setInterval(() => {
      setPage((p) => (p + 1 >= totalPages ? 0 : p + 1));
    }, AUTO_PAGE_MS);
    return () => clearInterval(id);
  }, [totalPages]);

  return (
    <div
      className={`${spaceMono.className} fixed inset-0 flex flex-col bg-surface text-primary overflow-hidden`}
    >
      {/* CRT scanlines */}
      <div className="scanlines" />

      {/* Dot grid background */}
      <div
        className="fixed inset-0 pointer-events-none opacity-20"
        style={{
          backgroundImage: "radial-gradient(rgba(0,255,255,0.3) 1px, transparent 0)",
          backgroundSize: "40px 40px",
        }}
      />

      {/* Holographic radial glow */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{ background: "radial-gradient(circle at center, rgba(0,255,255,0.05) 0%, transparent 70%)" }}
      />

      {/* Corner brackets */}
      <div className="fixed top-4 left-4 size-16 border-t border-l border-primary/30 pointer-events-none" />
      <div className="fixed top-4 right-4 size-16 border-t border-r border-primary/30 pointer-events-none" />
      <div className="fixed bottom-4 left-4 size-16 border-b border-l border-primary/30 pointer-events-none" />
      <div className="fixed bottom-4 right-4 size-16 border-b border-r border-primary/30 pointer-events-none" />

      {/* ─── HEADER ─── */}
      <header className="flex items-center justify-between border-b border-primary/20 bg-surface/80 px-4 md:px-8 py-3 backdrop-blur-md z-10 sticky top-0 shrink-0">
        <div className="flex items-center gap-2 md:gap-4">
          <div className="size-6 text-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-xl md:text-2xl">leaderboard</span>
          </div>
          <div className="flex flex-col">
            <h1 className="text-white text-xs md:text-xs font-mono font-bold leading-tight tracking-wider uppercase">
              RANKING_GLOBAL_v2.0.0
            </h1>
            <p className="text-primary text-xs md:text-xs font-mono">
             ¿QUIÉN DOMINARÁ EL RANKING GLOBAL?
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 md:gap-4">
          {seasonMode === "team" && (
            <div className="flex border border-primary/30" role="tablist">
              {(["teams", "players"] as const).map((tab) => (
                <button
                  key={tab}
                  role="tab"
                  aria-selected={shownType === tab}
                  onClick={() => selectView(tab)}
                  className={`px-3 py-1.5 text-xs uppercase tracking-widest font-mono transition-colors cursor-pointer ${shownType === tab ? "bg-primary/25 text-white" : "text-primary hover:bg-primary/10"}`}
                >
                  {tab === "teams" ? "Equipos" : "Individual"}
                </button>
              ))}
            </div>
          )}
          {isAuthenticated && (
            <Link
              href="/dashboard"
              className="flex items-center gap-1 px-3 py-1.5 border border-primary/30 hover:bg-primary/20 text-primary transition-colors font-mono text-xs uppercase tracking-widest"
            >
              <span className="material-symbols-outlined text-sm">arrow_back</span>
              <span className="hidden sm:inline">DASHBOARD</span>
            </Link>
          )}
        </div>
      </header>

      {/* ─── BODY: two-column (public) or single-column (authenticated) ─── */}
      <div className={`flex-1 flex min-h-0 overflow-hidden ${!isAuthenticated ? "flex-row" : "flex-col"}`}>

        {/* ─── LEFT PANEL: QR + CTA (public only) ─── */}
        {!isAuthenticated && (
          <aside className="w-[340px] shrink-0 flex flex-col items-center justify-center gap-8 border-r border-primary/20 px-8">
            <div className="border-2 border-primary/50 p-3 bg-white rounded-sm shadow-[0_0_30px_rgba(0,255,255,0.15)]">
              <QRCodeSVG value={siteUrl} size={220} level="M" />
            </div>
            <div className="flex flex-col items-center gap-2 text-center">
              <span className="text-lg tracking-[0.2em] uppercase text-loot-gold font-bold animate-pulse">
                ¿PUEDES DERROTAR A LA IA?
              </span>
              <span className="text-xs tracking-[0.15em] uppercase text-slate-400">
                UN JUEGO DE ATAQUE Y DEFENSA CONTRA BOTS INTELIGENTES
              </span>
              <span className="text-[10px] tracking-[0.1em] text-primary/50 mt-2 break-all">
                {siteUrl}
              </span>
            </div>
          </aside>
        )}

        {/* ─── RIGHT PANEL: leaderboard ─── */}
        <div className="flex-1 flex flex-col min-h-0 min-w-0">
          {/* ─── LEADERBOARD TABLE ─── */}
          <main className="w-full flex-1 scoreboard-stream overflow-hidden min-h-0 px-4 md:px-8 flex flex-col">
            {/* Column headers */}
            <div className="grid grid-cols-12 gap-4 md:gap-6 px-2 md:px-4 py-3 text-xs md:text-xs tracking-[0.2em] md:tracking-[0.4em] uppercase  mb-2 md:mb-4 border-b border-primary/20">
              <div className="col-span-2">Pos.</div>
              <div className="col-span-7">{showingTeams ? "Equipo" : "Usuario"}</div>
              <div className="col-span-3 text-right">Puntuación</div>
            </div>

            {loading ? (
              <div className="flex items-center justify-center h-40 text-primary text-xs animate-pulse uppercase tracking-widest">
                SINCRONIZANDO DATOS...
              </div>
            ) : error ? (
              <div className="flex flex-col items-center justify-center h-40 gap-2">
                <span className="text-red-400/70 text-xs uppercase tracking-widest">ERROR_DE_CONEXION</span>
                <span className="text-slate-400 text-xs">{error}</span>
                <button
                  onClick={() => setRetryKey((k) => k + 1)}
                  className="mt-2 px-4 py-1.5 border border-primary/30 hover:bg-primary/20 text-primary text-xs uppercase tracking-widest transition-colors cursor-pointer"
                >
                  REINTENTAR
                </button>
              </div>
            ) : entries.length === 0 ? (
              <div className="flex items-center justify-center h-40 text-slate-400 text-xs uppercase tracking-widest">
                NO_DATA_FOUND
              </div>
            ) : (
              <div ref={listRef} className="space-y-1 overflow-y-auto flex-1 min-h-0 custom-scrollbar pr-1 pb-2">
                {entries.map((entry) => {
                  const sizes = rankSizes(entry.rank);
                  const color = rankColorClass(entry.rank);
                  const opacity = rowOpacityClass(entry.rank);
                  const isFirst = entry.rank === 1;
                  const teamId = showingTeams ? entry.team_id : undefined;
                  const detail = teamId ? teamDetails[teamId] : undefined;

                  return (
                    <div key={`${shownType}-${entry.rank}`}>
                      <div
                        onClick={teamId ? () => toggleTeam(teamId) : undefined}
                        className={`grid grid-cols-12 gap-4 md:gap-6 px-2 md:px-4 ${sizes.py} items-center transition-all scoreboard-row-hover ${color} ${opacity} ${teamId ? "cursor-pointer" : ""}`}
                      >
                        <div className={`col-span-2 ${sizes.index} font-bold tracking-tighter`}>
                          {String(entry.rank).padStart(2, "0")}
                        </div>
                        <div className="col-span-7 min-w-0">
                          <div className={`${sizes.name} font-bold tracking-tight uppercase truncate ${isFirst ? "scoreboard-glitch" : ""}`}>
                            {showingTeams ? entry.name : entry.username}
                          </div>
                          {showingTeams ? (
                            <div className="text-[10px] md:text-xs tracking-widest uppercase text-slate-400">
                              {entry.dissolved ? "Disuelto" : `${entry.member_count ?? 0} miembros`}
                            </div>
                          ) : seasonMode === "team" && (
                            <div className="text-[10px] md:text-xs tracking-widest uppercase text-slate-400 truncate">
                              {entry.team_name ?? "Sin equipo"}
                            </div>
                          )}
                        </div>
                        <div className={`col-span-3 text-right ${sizes.score} font-light tracking-wide`}>
                          {formatScore(entry.score)}
                        </div>
                      </div>
                      {teamId && expandedTeam === teamId && (
                        <div className="ml-[16.6%] mr-2 md:mr-4 mb-2 border-l border-primary/30 pl-3 py-1 space-y-1 text-xs font-mono">
                          {!detail ? (
                            <div className="text-slate-500 animate-pulse uppercase tracking-widest">Cargando miembros...</div>
                          ) : detail === "error" ? (
                            <div className="text-red-400/70 uppercase tracking-widest">No se pudieron cargar los miembros</div>
                          ) : detail.members.map((member) => (
                            <div key={member.username} className="flex justify-between gap-4 text-slate-300">
                              <span className={member.current_member ? "" : "text-slate-500 line-through"}>{member.username}</span>
                              <span className="text-primary">{formatScore(member.score)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </main>

          {/* ─── FOOTER ─── */}
          <footer className="w-full px-4 md:px-8 py-3 md:py-4 flex flex-row justify-between items-center gap-4 border-t border-primary/30 shrink-0">
            {/* Stat: total players */}
            <div className="flex flex-col">
              <span className="text-xs md:text-xs tracking-[0.2em] uppercase text-slate-300">{showingTeams ? "Equipos totales" : "Jugadores totales"}</span>
              <span className="text-base md:text-xl font-bold">{loading ? "—" : (total ?? entries.length).toLocaleString()}</span>
            </div>

            {/* Pagination controls */}
            <div className="flex items-center gap-2 md:gap-3">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={loading || page === 0}
                className="flex items-center justify-center size-8 md:size-9 border border-primary/30 hover:bg-primary/20 text-primary disabled:opacity-20 disabled:cursor-not-allowed transition-colors cursor-pointer"
                aria-label="Página anterior"
              >
                <span className="material-symbols-outlined text-sm">chevron_left</span>
              </button>
              <span className="text-xs md:text-xs font-mono tracking-widest text-primary min-w-[5rem] text-center">
                {loading ? "…" : totalPages !== null ? `${page + 1} / ${totalPages}` : `PÁG. ${page + 1}`}
              </span>
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={loading || (totalPages !== null && page + 1 >= totalPages) || entries.length < PAGE_SIZE}
                className="flex items-center justify-center size-8 md:size-9 border border-primary/30 hover:bg-primary/20 text-primary disabled:opacity-20 disabled:cursor-not-allowed transition-colors cursor-pointer"
                aria-label="Página siguiente"
              >
                <span className="material-symbols-outlined text-sm">chevron_right</span>
              </button>
            </div>

            {/* Player rank (authenticated only) */}
            {isAuthenticated ? (
              <div className="flex items-center gap-3 md:gap-4">
                <div className="flex flex-col text-right">
                  <span className="text-xs md:text-xs tracking-[0.2em] uppercase text-slate-300">{showingTeams ? "Mi equipo" : "Mi posición"}</span>
                  <span className="text-base md:text-xl font-bold truncate max-w-[12rem]">
                    {showingTeams ? (player?.team?.name ?? "—") : player ? `#${player.rank.toLocaleString()}` : "—"}
                  </span>
                </div>
              </div>
            ) : (
              <div />
            )}
          </footer>
        </div>
      </div>
    </div>
  );
}
