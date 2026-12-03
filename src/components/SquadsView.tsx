import { Check, Copy, LogOut, MessageSquare, Pin, Play, Plus, Shield, Swords, Trophy, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getDivisionForElo } from '../data/challenges.ts';
import { ChallengePack, Discipline, PlayerProfile, Squad, SquadWar } from '../types.ts';
import { AvatarBadge } from './AvatarBadge.tsx';

interface SquadsViewProps {
  squads: Squad[];
  squadWars: SquadWar[];
  allPacks: ChallengePack[];
  players: PlayerProfile[];
  currentPlayer: PlayerProfile;
  onCreateSquad: (input: { name: string; motto: string; discipline: Discipline }) => Promise<string | null>;
  onJoinSquad: (code: string) => Promise<string | null>;
  onLeaveSquad: () => Promise<void>;
  onPostSquadMessage: (squadId: string, text: string) => Promise<string | null>;
  onTogglePinMessage?: (squadId: string, msgId: string) => Promise<string | null>;
  onDeclareWar: (targetSquadId: string, pack: ChallengePack) => Promise<string | null>;
  onResolveWar: (warId: string) => Promise<string | null>;
  onPlayWarPack: (packId: string) => void;
  onSelectPlayer: (player: PlayerProfile) => void;
}

export function SquadsView({
  squads,
  squadWars,
  allPacks,
  players,
  currentPlayer,
  onCreateSquad,
  onJoinSquad,
  onLeaveSquad,
  onPostSquadMessage,
  onTogglePinMessage,
  onDeclareWar,
  onResolveWar,
  onPlayWarPack,
  onSelectPlayer,
}: SquadsViewProps) {
  const [name, setName] = useState('');
  const [motto, setMotto] = useState('');
  const [discipline, setDiscipline] = useState<Discipline>('mixed');
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [joining, setJoining] = useState(false);

  const [wallText, setWallText] = useState('');
  const [wallError, setWallError] = useState('');
  const [posting, setPosting] = useState(false);
  const [feedFilter, setFeedFilter] = useState<'all' | 'notes' | 'system'>('all');
  const [pinningId, setPinningId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const mySquad = squads.find((s) => s.id === currentPlayer.squadId || s.memberIds.includes(currentPlayer.id));
  const isSquadCaptain = Boolean(mySquad && mySquad.captainId === currentPlayer.id);
  const rivalSquads = squads.filter((s) => !mySquad || s.id !== mySquad.id);

  const [warTargetSquadId, setWarTargetSquadId] = useState<string>(() => rivalSquads[0]?.id ?? '');
  const [warPackId, setWarPackId] = useState<string>(() => allPacks[0]?.id ?? 'pack-mixed-blitz');
  const [warError, setWarError] = useState('');
  const [warMessage, setWarMessage] = useState('');
  const [declaringWar, setDeclaringWar] = useState(false);
  const [resolvingWarId, setResolvingWarId] = useState<string | null>(null);

  useEffect(() => {
    if (rivalSquads.length > 0 && !rivalSquads.some((s) => s.id === warTargetSquadId)) {
      setWarTargetSquadId(rivalSquads[0].id);
    }
  }, [rivalSquads, warTargetSquadId]);

  useEffect(() => {
    if (allPacks.length > 0 && !allPacks.some((p) => p.id === warPackId)) {
      setWarPackId(allPacks[0].id);
    }
  }, [allPacks, warPackId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (name.trim().length < 2) {
      setCreateError('Squad name must be at least 2 characters.');
      return;
    }
    setCreating(true);
    try {
      const err = await onCreateSquad({ name: name.trim(), motto: motto.trim(), discipline });
      if (err) setCreateError(err);
      else {
        setName('');
        setMotto('');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (codeToJoin: string) => {
    setJoinError('');
    if (!codeToJoin.trim()) return;
    setJoining(true);
    try {
      const err = await onJoinSquad(codeToJoin.trim());
      if (err) setJoinError(err);
      else setJoinCode('');
    } finally {
      setJoining(false);
    }
  };

  const handlePostMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mySquad || posting) return;
    setWallError('');
    if (wallText.trim().length < 2) {
      setWallError('Write at least 2 characters.');
      return;
    }
    setPosting(true);
    try {
      const err = await onPostSquadMessage(mySquad.id, wallText.trim());
      if (err) setWallError(err);
      else setWallText('');
    } finally {
      setPosting(false);
    }
  };

  const handleDeclareWarSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mySquad || declaringWar) return;
    setWarError('');
    setWarMessage('');
    const pack = allPacks.find((p) => p.id === warPackId) ?? allPacks[0];
    if (!warTargetSquadId || !pack) {
      setWarError('Choose a rival squad and challenge pack.');
      return;
    }
    setDeclaringWar(true);
    try {
      const err = await onDeclareWar(warTargetSquadId, pack);
      if (err) {
        setWarError(err);
      } else {
        const target = rivalSquads.find((s) => s.id === warTargetSquadId);
        setWarMessage(`48-hour war declared against ${target?.name ?? 'rival squad'} on ${pack.title}.`);
      }
    } finally {
      setDeclaringWar(false);
    }
  };

  const handleResolve = async (warId: string) => {
    if (resolvingWarId) return;
    setWarError('');
    setWarMessage('');
    setResolvingWarId(warId);
    try {
      const err = await onResolveWar(warId);
      if (err) {
        setWarError(err);
      } else {
        setWarMessage('War finalized — +500 weekly points and War Champion badges awarded.');
      }
    } finally {
      setResolvingWarId(null);
    }
  };

  const handleCopyInvite = async () => {
    if (!mySquad) return;
    const url = `${window.location.origin}/?squad=${encodeURIComponent(mySquad.code)}&ref=${encodeURIComponent(currentPlayer.handle)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const mySquadMembers = mySquad
    ? mySquad.memberIds
        .map((id) => players.find((p) => p.id === id))
        .filter((p): p is PlayerProfile => Boolean(p))
        .sort((a, b) => b.totalPoints - a.totalPoints)
    : [];

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            4–10 Player Study Clubs · Combined Weekly Gauntlet Standings
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900">
            Rival Squads &amp; Study Clubs
          </h1>
        </div>
        <span className="text-xs font-mono-tabular text-slate-500">
          {squads.length} active squad{squads.length === 1 ? '' : 's'} competing this week
        </span>
      </div>

      {mySquad ? (
        <div className="space-y-6">
          {/* Active Squad Overview */}
          <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <p className="text-xs text-amber-300 font-semibold mb-1.5">
                {mySquad.code} · {mySquad.discipline.toUpperCase()} Focus · {mySquad.memberIds.length}/10 Members
              </p>
              <h2 className="font-display text-3xl font-bold mb-2">{mySquad.name}</h2>
              <p className="text-sm text-slate-300 max-w-2xl leading-relaxed mb-4">{mySquad.motto}</p>
              <div className="flex flex-wrap items-center gap-6 text-xs font-mono-tabular text-slate-300">
                <span>
                  Weekly Points: <strong className="text-white">{mySquad.weeklyPoints.toLocaleString()}</strong>
                </span>
                <span>
                  Duel Victories: <strong className="text-white">{mySquad.totalWins}</strong>
                </span>
                <span>
                  Rank:{' '}
                  <strong className="text-white">
                    #{Math.max(1, squads.findIndex((s) => s.id === mySquad.id) + 1)}
                  </strong>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Invite Link Copied' : `Share Code ${mySquad.code}`}
              </button>
              {confirmLeave ? (
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    disabled={leaving}
                    onClick={async () => {
                      setLeaving(true);
                      try {
                        await onLeaveSquad();
                        setConfirmLeave(false);
                      } finally {
                        setLeaving(false);
                      }
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-60 whitespace-nowrap"
                  >
                    {leaving ? 'Leaving...' : 'Confirm Leave'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmLeave(false)}
                    className="px-3.5 py-2 rounded-lg border border-slate-700 text-slate-200 text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmLeave(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 text-slate-200 text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Leave Squad
                </button>
              )}
            </div>
          </div>

          {/* 2-Column Split: Squad Roster + Strategy Wall */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h3 className="font-display text-xl font-bold text-slate-900">Squad Roster</h3>
                <span className="font-mono-tabular text-xs text-slate-500">
                  {mySquadMembers.length}/10 Challengers
                </span>
              </div>
              <div className="divide-y divide-slate-200">
                {mySquadMembers.map((member) => {
                  const isCaptain = member.id === mySquad.captainId;
                  const div = getDivisionForElo(member.eloRating);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => onSelectPlayer(member)}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 px-2 -mx-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarBadge avatarId={member.avatarId} size="sm" alt={member.displayName} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {member.displayName} {member.id === currentPlayer.id ? '(You)' : ''}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            @{member.handle} · {div.tier} ({member.eloRating} Elo){isCaptain ? ' · Captain' : ''}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono-tabular text-sm font-semibold text-[#2563EB] shrink-0">
                        {member.totalPoints.toLocaleString()} pts
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#2563EB]" />
                    Strategy Bulletin &amp; Activity Feed
                  </h3>
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 text-xs">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'notes', label: 'Notes' },
                        { id: 'system', label: 'War Log' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFeedFilter(tab.id)}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                          feedFilter === tab.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const pinnedMsg = mySquad.messages.find((m) => m.pinned);
                  if (!pinnedMsg) return null;
                  return (
                    <div className="p-3.5 rounded-xl border border-amber-300 bg-amber-50/70 mb-3">
                      <div className="flex items-center justify-between gap-2 text-xs mb-1">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
                          <Pin className="w-3.5 h-3.5" />
                          Pinned Strategy Directive · @{pinnedMsg.handle}
                        </span>
                        {isSquadCaptain && onTogglePinMessage && (
                          <button
                            type="button"
                            disabled={pinningId === pinnedMsg.id}
                            onClick={async () => {
                              setWallError('');
                              setPinningId(pinnedMsg.id);
                              try {
                                const err = await onTogglePinMessage(mySquad.id, pinnedMsg.id);
                                if (err) setWallError(err);
                              } finally {
                                setPinningId(null);
                              }
                            }}
                            className="text-xs font-semibold text-amber-900 hover:underline whitespace-nowrap"
                          >
                            Unpin
                          </button>
                        )}
                      </div>
                      <p className="text-sm text-slate-900 leading-relaxed">{pinnedMsg.text}</p>
                    </div>
                  );
                })()}

                <form onSubmit={handlePostMessage} className="flex gap-2 mb-4">
                  <input
                    type="text"
                    value={wallText}
                    onChange={(e) => setWallText(e.target.value)}
                    placeholder="Share a gauntlet callout, tip, or live room code..."
                    maxLength={240}
                    className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="submit"
                    disabled={posting}
                    className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] disabled:opacity-60 whitespace-nowrap"
                  >
                    {posting ? 'Posting...' : 'Post'}
                  </button>
                </form>
                {wallError && <p className="text-xs text-[#DC2626] mb-3">{wallError}</p>}

                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {(() => {
                    const visibleMessages = mySquad.messages.filter((m) => {
                      if (m.pinned) return false;
                      if (feedFilter === 'system') return m.kind === 'system';
                      if (feedFilter === 'notes') return m.kind !== 'system';
                      return true;
                    });
                    if (visibleMessages.length === 0) {
                      return (
                        <p className="text-xs text-slate-500 py-6 text-center">
                          No {feedFilter === 'system' ? 'war or club logs' : 'strategy notes'} posted yet.
                        </p>
                      );
                    }
                    return visibleMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-3 rounded-xl border ${
                          msg.kind === 'system'
                            ? 'border-slate-200 bg-slate-50/70'
                            : 'border-slate-200 bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs mb-1">
                          <span className="font-semibold text-slate-900 truncate">
                            {msg.displayName} (@{msg.handle}) ·{' '}
                            <span className="font-medium text-slate-500">
                              {msg.kind === 'system' ? 'Club Log' : 'Strategy Note'}
                            </span>
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            {isSquadCaptain && onTogglePinMessage && (
                              <button
                                type="button"
                                disabled={pinningId === msg.id}
                                onClick={async () => {
                                  setWallError('');
                                  setPinningId(msg.id);
                                  try {
                                    const err = await onTogglePinMessage(mySquad.id, msg.id);
                                    if (err) setWallError(err);
                                  } finally {
                                    setPinningId(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-[#2563EB]"
                                title="Pin to top of Squad Bulletin"
                              >
                                <Pin className="w-3 h-3" />
                                Pin
                              </button>
                            )}
                            <span className="font-mono-tabular text-slate-400">
                              {msg.createdAt.slice(0, 10)}
                            </span>
                          </div>
                        </div>
                        <p className="text-sm text-slate-700 leading-relaxed">{msg.text}</p>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Create a Squad */}
          <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#2563EB]">
              <Shield className="w-4 h-4" />
              Found a Study Club
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900">Create a New Squad</h2>
            <p className="text-sm text-slate-600">
              Start a 4–10 player team. Every point you and your teammates earn in Daily Riddles, Blitz, Survival, and Duels automatically adds to your Squad’s weekly score.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Squad Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Oxford Lateral Guild"
                maxLength={42}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Primary Discipline</label>
                <select
                  value={discipline}
                  onChange={(e) => setDiscipline(e.target.value as Discipline)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="mixed">All-Round Championship</option>
                  <option value="riddles">Lateral Riddles</option>
                  <option value="iq">Visual IQ Matrices</option>
                  <option value="english">English Mastery</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Club Motto (Optional)</label>
                <input
                  type="text"
                  value={motto}
                  onChange={(e) => setMotto(e.target.value)}
                  placeholder="Sharp minds, zero hints."
                  maxLength={120}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            {createError && <p className="text-xs font-semibold text-[#DC2626]">{createError}</p>}

            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors"
            >
              <Plus className="w-4 h-4" />
              {creating ? 'Creating Squad...' : 'Create Squad & Get Code'}
            </button>
          </form>

          {/* Join by Code */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#059669] mb-2">
                <Users className="w-4 h-4" />
                Join via Invite Code
              </div>
              <h2 className="font-display text-2xl font-bold text-slate-900 mb-2">
                Enter a Squad Invite Code
              </h2>
              <p className="text-sm text-slate-600 mb-5">
                Got an invite code like <span className="font-mono-tabular font-semibold">SQD-EDIN</span> from a friend? Enter it below or pick an open club from the standings table.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleJoin(joinCode);
                }}
                className="flex flex-col sm:flex-row gap-3"
              >
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="SQD-EDIN"
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono-tabular uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
                <button
                  type="submit"
                  disabled={joining}
                  className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {joining ? 'Joining...' : 'Join Squad'}
                </button>
              </form>
              {joinError && <p className="text-xs font-semibold text-[#DC2626] mt-3">{joinError}</p>}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500">
              Joining or founding a squad unlocks the <strong className="text-slate-800">Squad Contender</strong> achievement badge.
            </div>
          </div>
        </div>
      )}

      {/* Squad vs. Squad Weekly Wars */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-semibold text-[#2563EB] flex items-center gap-1.5 mb-1">
              <Swords className="w-3.5 h-3.5" />
              48-Hour Head-to-Head Squad Gauntlets
            </p>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Squad vs. Squad Weekly Wars
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Every member run on the war’s target pack automatically tallies into your club’s war score. Winning awards +500 weekly points and the War Champion badge.
            </p>
          </div>
          <span className="font-mono-tabular text-xs text-slate-500 shrink-0">
            {squadWars.filter((w) => w.status === 'active').length} active war
            {squadWars.filter((w) => w.status === 'active').length === 1 ? '' : 's'}
          </span>
        </div>

        {mySquad && rivalSquads.length > 0 && (
          <form
            onSubmit={handleDeclareWarSubmit}
            className="p-4 rounded-xl border border-slate-200 bg-[#F8FAFC] grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Rival Squad to Challenge
              </label>
              <select
                value={warTargetSquadId}
                onChange={(e) => setWarTargetSquadId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#2563EB]"
              >
                {rivalSquads.map((sq) => (
                  <option key={sq.id} value={sq.id}>
                    {sq.name} ({sq.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Shared War Pack
              </label>
              <select
                value={warPackId}
                onChange={(e) => setWarPackId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#2563EB]"
              >
                {allPacks.map((pack) => (
                  <option key={pack.id} value={pack.id}>
                    {pack.title} ({pack.discipline.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={declaringWar}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Swords className="w-4 h-4" />
                {declaringWar ? 'Declaring...' : 'Declare 48h War'}
              </button>
            </div>
          </form>
        )}

        {warError && <p className="text-xs font-semibold text-[#DC2626]">{warError}</p>}
        {warMessage && <p className="text-xs font-semibold text-[#059669]">{warMessage}</p>}

        {squadWars.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-slate-200 text-center text-sm text-slate-500">
            No Squad Wars declared yet. Challenge a rival club above to start a 48-hour gauntlet.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {squadWars.map((war) => {
              const totalCombined = Math.max(1, war.challengerTotal + war.defenderTotal);
              const challengerPct = Math.round((war.challengerTotal / totalCombined) * 100);
              const mySide =
                mySquad?.id === war.challengerSquadId
                  ? 'challenger'
                  : mySquad?.id === war.defenderSquadId
                    ? 'defender'
                    : null;
              const canResolve =
                war.status === 'active' &&
                mySide !== null &&
                war.challengerRuns.length > 0 &&
                war.defenderRuns.length > 0;
              const winnerName =
                war.winnerSquadId === 'tie'
                  ? 'Tie Match (+200 pts each)'
                  : war.winnerSquadId === war.challengerSquadId
                    ? `${war.challengerSquadName} Won (+500 pts)`
                    : war.winnerSquadId === war.defenderSquadId
                      ? `${war.defenderSquadName} Won (+500 pts)`
                      : '';

              return (
                <div
                  key={war.id}
                  className="p-5 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono-tabular font-semibold text-slate-900">
                        {war.code} · {war.packTitle}
                      </span>
                      <span
                        className={`font-semibold ${
                          war.status === 'active' ? 'text-[#2563EB]' : 'text-[#059669]'
                        }`}
                      >
                        {war.status === 'active' ? 'Active 48h War' : 'Finalized'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {war.challengerSquadName}
                        </p>
                        <p className="text-xs font-mono-tabular text-slate-500">
                          {war.challengerSquadCode} · {war.challengerRuns.length} run
                          {war.challengerRuns.length === 1 ? '' : 's'}
                        </p>
                      </div>
                      <div className="text-center font-mono-tabular text-lg font-bold text-slate-900">
                        <span className="text-[#2563EB]">{war.challengerTotal.toLocaleString()}</span>
                        <span className="text-slate-400 mx-1.5 text-sm">vs</span>
                        <span className="text-[#059669]">{war.defenderTotal.toLocaleString()}</span>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {war.defenderSquadName}
                        </p>
                        <p className="text-xs font-mono-tabular text-slate-500">
                          {war.defenderSquadCode} · {war.defenderRuns.length} run
                          {war.defenderRuns.length === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    <div className="w-full h-2 rounded-sm bg-slate-100 overflow-hidden flex">
                      <div
                        className="h-full bg-[#2563EB] transition-all"
                        style={{
                          width: `${
                            war.challengerTotal === 0 && war.defenderTotal === 0 ? 50 : challengerPct
                          }%`,
                        }}
                      />
                      <div className="h-full bg-[#059669] flex-1" />
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                      <div className="space-y-1">
                        {war.challengerRuns.slice(0, 3).map((r) => (
                          <p key={r.playerId} className="text-slate-600 font-mono-tabular truncate">
                            @{r.handle}: <strong className="text-slate-900">{r.score}</strong> ({r.timeSeconds}s)
                          </p>
                        ))}
                        {war.challengerRuns.length === 0 && (
                          <p className="text-slate-400">No runs logged yet</p>
                        )}
                      </div>
                      <div className="space-y-1 text-right">
                        {war.defenderRuns.slice(0, 3).map((r) => (
                          <p key={r.playerId} className="text-slate-600 font-mono-tabular truncate">
                            @{r.handle}: <strong className="text-slate-900">{r.score}</strong> ({r.timeSeconds}s)
                          </p>
                        ))}
                        {war.defenderRuns.length === 0 && (
                          <p className="text-slate-400">No runs logged yet</p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    {war.status === 'active' ? (
                      <>
                        {mySide ? (
                          <button
                            type="button"
                            onClick={() => onPlayWarPack(war.packId)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Play War Pack
                          </button>
                        ) : (
                          <span className="text-xs text-slate-500">
                            Join either club to contribute runs
                          </span>
                        )}
                        {canResolve && (
                          <button
                            type="button"
                            onClick={() => handleResolve(war.id)}
                            disabled={resolvingWarId === war.id}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] disabled:opacity-60 transition-colors"
                          >
                            <Trophy className="w-3.5 h-3.5" />
                            {resolvingWarId === war.id ? 'Finalizing...' : 'Finalize & Claim +500'}
                          </button>
                        )}
                        {mySide && !canResolve && (
                          <span className="text-xs text-slate-400">
                            Waiting for both squads to log 1+ run
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-xs font-semibold text-[#059669] flex items-center gap-1.5">
                        <Trophy className="w-3.5 h-3.5" />
                        {winnerName}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Global Squad Standings */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Weekly Squad Gauntlet Standings
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Combined weekly points earned by all squad members across every arena mode.
            </p>
          </div>
          <Trophy className="w-5 h-5 text-amber-600 shrink-0" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-slate-500">
                <th className="py-3.5 px-5 w-16">Rank</th>
                <th className="py-3.5 px-4">Squad</th>
                <th className="py-3.5 px-4">Focus</th>
                <th className="py-3.5 px-4 text-right">Members</th>
                <th className="py-3.5 px-4 text-right">Duel Wins</th>
                <th className="py-3.5 px-4 text-right">Weekly Points</th>
                <th className="py-3.5 px-5 text-right w-40">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {squads.map((sq, idx) => {
                const isMember = sq.memberIds.includes(currentPlayer.id);
                const isFull = sq.memberIds.length >= 10;
                return (
                  <tr key={sq.id} className={isMember ? 'bg-[#2563EB]/5' : 'hover:bg-slate-50'}>
                    <td className="py-3.5 px-5 font-mono-tabular font-semibold text-slate-900">
                      #{idx + 1}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900">
                        {sq.name} {isMember ? '(Your Squad)' : ''}
                      </p>
                      <p className="text-xs text-slate-500 truncate max-w-md">
                        {sq.code} · {sq.motto}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-700 uppercase">
                      {sq.discipline}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-800">
                      {sq.memberIds.length}/10
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-800">
                      {sq.totalWins}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-[#2563EB]">
                      {sq.weeklyPoints.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        {mySquad && !isMember && (
                          <button
                            type="button"
                            disabled={declaringWar}
                            onClick={async () => {
                              setWarError('');
                              setWarMessage('');
                              setWarTargetSquadId(sq.id);
                              const defaultPack = allPacks.find((p) => p.id === warPackId) ?? allPacks[0];
                              if (!defaultPack) return;
                              setDeclaringWar(true);
                              try {
                                const err = await onDeclareWar(sq.id, defaultPack);
                                if (err) setWarError(err);
                                else setWarMessage(`48-hour war declared against ${sq.name} on ${defaultPack.title}.`);
                              } finally {
                                setDeclaringWar(false);
                              }
                            }}
                            className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:border-[#2563EB] hover:text-[#2563EB] disabled:opacity-60 whitespace-nowrap"
                          >
                            Challenge
                          </button>
                        )}
                        {!isMember && !isFull && (
                          <button
                            type="button"
                            onClick={() => handleJoin(sq.code)}
                            className="px-3 py-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-[#2563EB] hover:border-[#2563EB] whitespace-nowrap"
                          >
                            Join
                          </button>
                        )}
                        {isMember && (
                          <span className="text-xs font-semibold text-[#059669]">Joined</span>
                        )}
                        {!isMember && isFull && (
                          <span className="text-xs text-slate-400">Full</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
