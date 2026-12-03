import { Award, Check, Copy, Eye, Play, Plus, Radio, Swords, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getDivisionForElo } from '../data/challenges.ts';
import { ChallengePack, Discipline, FriendDuel, LiveDuelRoom, PlayerProfile } from '../types.ts';
import { AvatarBadge } from './AvatarBadge.tsx';

interface DuelsViewProps {
  duels: FriendDuel[];
  allPacks: ChallengePack[];
  currentPlayer: PlayerProfile;
  sessionToken?: string;
  onStartDuelChallenge: (duel: FriendDuel) => void;
  onPlayPackToCreateDuel: (pack: ChallengePack) => void;
  onCreateLiveRoom: (pack: ChallengePack, mode: 'duel' | 'party', isRanked?: boolean) => Promise<string | null>;
  onJoinLiveRoom: (roomCode: string, spectate?: boolean) => Promise<string | null>;
  onMatchedLiveRoom: (roomCode: string, packId: string) => void;
  onOpenPackBuilder: () => void;
  onLookupCode: (code: string) => Promise<FriendDuel | null>;
}

export function DuelsView({
  duels,
  allPacks,
  currentPlayer,
  sessionToken = '',
  onStartDuelChallenge,
  onPlayPackToCreateDuel,
  onCreateLiveRoom,
  onJoinLiveRoom,
  onMatchedLiveRoom,
  onOpenPackBuilder,
  onLookupCode,
}: DuelsViewProps) {
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [selectedPackId, setSelectedPackId] = useState(allPacks[0]?.id ?? '');
  const [livePackId, setLivePackId] = useState(allPacks[0]?.id ?? '');
  const [liveMode, setLiveMode] = useState<'duel' | 'party'>('duel');
  const [hostRanked, setHostRanked] = useState(true);
  const [liveRooms, setLiveRooms] = useState<LiveDuelRoom[]>([]);
  const [creatingLive, setCreatingLive] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [copiedRef, setCopiedRef] = useState(false);

  // Ranked Quick Match Queue state
  const [queueDiscipline, setQueueDiscipline] = useState<Discipline>('mixed');
  const [isQueuing, setIsQueuing] = useState(false);
  const [queueCount, setQueueCount] = useState(0);
  const [queueError, setQueueError] = useState('');
  const queueWsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    fetch('/api/live-duels')
      .then((r) => (r.ok ? r.json() : { rooms: [] }))
      .then((data: { rooms?: LiveDuelRoom[] }) => {
        setLiveRooms(data.rooms ?? []);
      })
      .catch(() => {});

    fetch('/api/ranked/queue')
      .then((r) => (r.ok ? r.json() : { waitingCount: 0 }))
      .then((data: { waitingCount?: number }) => {
        setQueueCount(data.waitingCount ?? 0);
      })
      .catch(() => {});

    return () => {
      queueWsRef.current?.close();
    };
  }, []);

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;

    if (clean.startsWith('LIVE-')) {
      const err = await onJoinLiveRoom(clean);
      if (err) setJoinError(err);
      return;
    }

    const duel = await onLookupCode(clean);
    if (!duel) {
      setJoinError(`No duel or live room found with code "${clean}".`);
      return;
    }
    onStartDuelChallenge(duel);
  };

  const handleCopyInvite = async (code: string) => {
    const url = `${window.location.origin}/?duel=${code}&ref=${encodeURIComponent(currentPlayer.handle)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyReferral = async () => {
    const url = `${window.location.origin}/?ref=${encodeURIComponent(currentPlayer.handle)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleToggleQueue = () => {
    setQueueError('');
    if (isQueuing) {
      queueWsRef.current?.close();
      queueWsRef.current = null;
      setIsQueuing(false);
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const tokenParam = sessionToken ? `&token=${encodeURIComponent(sessionToken)}` : '';
    const wsUrl = `${protocol}//${window.location.host}/ws/matchmaking?playerId=${encodeURIComponent(currentPlayer.id)}&discipline=${encodeURIComponent(queueDiscipline)}${tokenParam}`;
    const ws = new WebSocket(wsUrl);
    queueWsRef.current = ws;
    setIsQueuing(true);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          type: string;
          waitingCount?: number;
          roomCode?: string;
          packId?: string;
          message?: string;
        };
        if (msg.type === 'matchmaking:queued') {
          setQueueCount(msg.waitingCount ?? 1);
        } else if (msg.type === 'matchmaking:matched' && msg.roomCode && msg.packId) {
          setIsQueuing(false);
          queueWsRef.current = null;
          onMatchedLiveRoom(msg.roomCode, msg.packId);
        } else if (msg.type === 'matchmaking:error') {
          setQueueError(msg.message || 'Unable to enter ranked queue.');
          setIsQueuing(false);
        }
      } catch {
        // ignore invalid WS frames
      }
    };

    ws.onerror = () => {
      setQueueError('Matchmaking WebSocket disconnected.');
      setIsQueuing(false);
    };

    ws.onclose = () => {
      setIsQueuing(false);
    };
  };

  const handleCreateLive = async () => {
    const pack = allPacks.find((p) => p.id === livePackId) ?? allPacks[0];
    if (!pack || creatingLive) return;
    setLiveError('');
    setCreatingLive(true);
    try {
      const err = await onCreateLiveRoom(pack, liveMode, liveMode === 'duel' ? hostRanked : false);
      if (err) setLiveError(err);
    } finally {
      setCreatingLive(false);
    }
  };

  const openDuels = duels.filter((d) => d.status === 'open');
  const completedDuels = duels.filter((d) => d.status === 'completed');
  const division = getDivisionForElo(currentPlayer.eloRating);

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            Real-Time WebSocket Races &amp; Asynchronous Duels
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900">
            Friend Duels &amp; Live Arena
          </h1>
        </div>
        <button
          onClick={onOpenPackBuilder}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Build Custom Duel Pack
        </button>
      </div>

      {/* Ranked Elo Quick Matchmaking Queue */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-xl">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 mb-1.5">
            <Award className="w-3.5 h-3.5" />
            Season 1 Ranked Matchmaking · {division.tier} Division ({currentPlayer.eloRating} Elo)
          </p>
          <h2 className="font-display text-2xl font-bold mb-2">
            Ranked 1v1 Quick Match
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Pair directly via WebSocket with an online challenger near your Elo rating. Victories climb seasonal divisions from Bronze to Grandmaster.
          </p>
          <p className="font-mono-tabular text-xs text-slate-400 mt-2">
            {queueCount} challenger{queueCount === 1 ? '' : 's'} currently waiting in live queue
          </p>
          {queueError && <p className="text-xs text-red-300 mt-2">{queueError}</p>}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <select
            value={queueDiscipline}
            disabled={isQueuing}
            onChange={(e) => setQueueDiscipline(e.target.value as Discipline)}
            aria-label="Ranked matchmaking discipline"
            className="px-3.5 py-2.5 text-sm bg-slate-800 text-white border border-slate-700 rounded-lg focus:outline-none focus:border-[#2563EB] disabled:opacity-60"
          >
            <option value="mixed">Any Discipline (Championship)</option>
            <option value="riddles">Lateral Riddles</option>
            <option value="iq">Visual IQ Matrices</option>
            <option value="english">English Mastery</option>
          </select>
          <button
            type="button"
            onClick={handleToggleQueue}
            className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              isQueuing
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
            }`}
          >
            {isQueuing ? <X className="w-4 h-4" /> : <Swords className="w-4 h-4" />}
            {isQueuing ? 'Searching... Cancel' : 'Find Ranked Match'}
          </button>
        </div>
      </div>

      {/* Real-Time WebSocket Live Duel & Party Mode Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669] mb-1.5">
              <Radio className="w-3.5 h-3.5" />
              Synchronized Real-Time Race (WebSockets)
            </p>
            <h2 className="font-display text-2xl font-bold text-slate-900 mb-2">
              Host a Live 1v1 Duel or Party Lobby
            </h2>
            <p className="text-sm text-slate-600 mb-3">
              Race head-to-head (2 players) or open a Multi-Player Party Lobby (up to 8 players) with live standings, podium finishes, and one-click rematch voting.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setLiveMode('duel')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    liveMode === 'duel' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  1v1 Duel (2 Players)
                </button>
                <button
                  type="button"
                  onClick={() => setLiveMode('party')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    liveMode === 'party' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Party Mode (3–8 Players)
                </button>
              </div>
              {liveMode === 'duel' && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hostRanked}
                    onChange={(e) => setHostRanked(e.target.checked)}
                    className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  Ranked Elo Match
                </label>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <select
              value={livePackId}
              onChange={(e) => setLivePackId(e.target.value)}
              className="px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            >
              {allPacks.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.questions.length} Qs)
                </option>
              ))}
            </select>
            <button
              onClick={handleCreateLive}
              disabled={creatingLive}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#059669] text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Radio className="w-4 h-4" />
              {creatingLive ? 'Opening Room...' : liveMode === 'party' ? 'Open Party Lobby' : 'Open Live Duel'}
            </button>
          </div>
        </div>

        {liveError && <p className="text-xs font-medium text-[#DC2626] mt-3">{liveError}</p>}

        {liveRooms.length > 0 && (
          <div className="mt-5 pt-5 border-t border-slate-200">
            <p className="text-xs font-semibold text-slate-500 mb-3">Active Live Lobbies</p>
            <div className="flex flex-wrap gap-3">
              {liveRooms.map((room) => {
                const isLive = room.status === 'active';
                const isFull = room.participants.length >= (room.maxPlayers ?? 2);
                const specCount = (room.spectators ?? []).filter((s) => s.connected).length;
                return (
                  <div
                    key={room.roomCode}
                    className="inline-flex flex-wrap items-center gap-3 px-4 py-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC]"
                  >
                    <span className="font-mono-tabular text-xs font-bold text-[#059669]">
                      {room.roomCode}
                    </span>
                    <span className="text-xs font-semibold text-slate-900">
                      {room.packTitle} ({room.mode === 'party' ? 'Party' : room.isRanked ? 'Ranked 1v1' : '1v1'})
                    </span>
                    <span className="font-mono-tabular text-xs text-slate-500">
                      {room.participants.length}/{room.maxPlayers ?? 2} players
                      {specCount > 0 ? ` · ${specCount} watching` : ''}
                      {isLive ? ' · In Progress' : ''}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {!isLive && !isFull && (
                        <button
                          type="button"
                          onClick={async () => {
                            setLiveError('');
                            const err = await onJoinLiveRoom(room.roomCode, false);
                            if (err) setLiveError(err);
                          }}
                          className="px-2.5 py-1 rounded-md bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8]"
                        >
                          Join
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          setLiveError('');
                          const err = await onJoinLiveRoom(room.roomCode, true);
                          if (err) setLiveError(err);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100"
                      >
                        <Eye className="w-3 h-3" />
                        Watch
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            Referral Bonus: Invite a friend with your link — you both earn <span className="font-semibold text-slate-900">+100 pts</span> when they finish their first challenge ({currentPlayer.referralCount} referred).
          </p>
          <button
            type="button"
            onClick={handleCopyReferral}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copiedRef ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedRef ? 'Referral Link Copied' : 'Copy Referral Link'}
          </button>
        </div>
      </div>

      {/* Two-Column Async Duel Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-xl font-bold text-slate-900 mb-2">
            Start an Async Friend Challenge
          </h2>
          <p className="text-sm text-slate-600 mb-5">
            Play any pack to lock in your benchmark score and generate a shareable duel link for friends to beat later.
          </p>

          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Select Challenge Pack
          </label>
          <select
            value={selectedPackId}
            onChange={(e) => setSelectedPackId(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg mb-4 focus:outline-none focus:border-[#2563EB]"
          >
            {allPacks.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.difficulty} · {p.questions.length} Qs{p.isCustom ? ' · Community' : ''})
              </option>
            ))}
          </select>

          <button
            onClick={() => {
              const pack = allPacks.find((p) => p.id === selectedPackId) ?? allPacks[0];
              if (pack) onPlayPackToCreateDuel(pack);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
          >
            <Swords className="w-4 h-4" />
            Play &amp; Generate Duel Link
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-xl font-bold text-slate-900 mb-2">
            Join Duel or Live Room by Code
          </h2>
          <p className="text-sm text-slate-600 mb-5">
            Enter an async duel code (<span className="font-mono-tabular font-semibold">WC-7K9M</span>) or a live WebSocket room code (<span className="font-mono-tabular font-semibold">LIVE-XXXX</span>).
          </p>

          <form onSubmit={handleJoinSubmit} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="WC-7K9M or LIVE-XXXX"
              className="flex-1 px-3.5 py-2.5 text-sm font-mono-tabular uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              Join Match
            </button>
          </form>
          {joinError && <p className="text-xs text-[#DC2626] mt-3">{joinError}</p>}
        </div>
      </div>

      {/* Open Challenges Lobby */}
      <div className="mb-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Open Friend Challenges
          </h2>
          <span className="text-xs font-mono-tabular text-slate-500">
            {openDuels.length} awaiting opponent
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {openDuels.map((duel) => {
            const isOwn = duel.creator.playerId === currentPlayer.id;
            return (
              <div
                key={duel.code}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-500 mb-2">
                    <span>
                      {duel.difficulty} · {duel.discipline.toUpperCase()}
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {duel.code}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900 mb-3">
                    {duel.packTitle}
                  </h3>
                  <div className="flex items-center gap-3">
                    <AvatarBadge avatarId={duel.creator.avatarId} size="md" alt={duel.creator.displayName} />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {duel.creator.displayName} {isOwn ? '(You)' : ''}
                      </p>
                      <p className="text-xs font-mono-tabular text-slate-600">
                        Benchmark: {duel.creator.score} pts · {duel.creator.correctCount}/{duel.creator.totalCount} solved · {duel.creator.timeSeconds}s
                      </p>
                    </div>
                  </div>
                  {duel.creator.note && (
                    <p className="text-xs text-slate-600 italic mt-3">
                      &ldquo;{duel.creator.note}&rdquo;
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 pt-3 border-t border-slate-200">
                  <button
                    onClick={() => onStartDuelChallenge(duel)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isOwn ? 'Practice Pack' : 'Beat This Score'}
                  </button>
                  <button
                    onClick={() => handleCopyInvite(duel.code)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    {copiedCode === duel.code ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#059669]" />
                        Link Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Invite Link
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Completed Duels */}
      {completedDuels.length > 0 && (
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 mb-4">
            Completed Head-to-Head Results
          </h2>
          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200">
            {completedDuels.map((duel) => {
              const winnerName =
                duel.winnerId === 'tie'
                  ? 'Draw'
                  : duel.winnerId === duel.creator.playerId
                    ? duel.creator.displayName
                    : duel.challenger?.displayName;
              return (
                <div
                  key={duel.code}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-xs font-mono-tabular text-slate-500 mb-1">
                      {duel.code} · {duel.packTitle}
                    </p>
                    <p className="text-sm font-semibold text-slate-900">
                      {duel.creator.displayName} ({duel.creator.score} pts) vs{' '}
                      {duel.challenger?.displayName} ({duel.challenger?.score} pts)
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#059669] whitespace-nowrap">
                    Winner: {winnerName}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
