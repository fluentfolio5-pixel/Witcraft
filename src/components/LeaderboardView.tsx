import { Calendar, Play, Search, Trophy, UserCheck, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getDivisionForElo } from '../data/challenges.ts';
import { PlayerProfile, WeeklyTournament } from '../types.ts';
import { AvatarBadge } from './AvatarBadge.tsx';

interface LeaderboardViewProps {
  players: PlayerProfile[];
  currentPlayer: PlayerProfile;
  tournament: WeeklyTournament;
  onSelectPlayer: (player: PlayerProfile) => void;
  onToggleFriend: (targetId: string) => Promise<void>;
  onPlayTournament: (packId: string) => void;
}

type SortKey = 'points' | 'elo' | 'survival' | 'blitz' | 'iq' | 'streak';

export function LeaderboardView({
  players,
  currentPlayer,
  tournament,
  onSelectPlayer,
  onToggleFriend,
  onPlayTournament,
}: LeaderboardViewProps) {
  const [viewMode, setViewMode] = useState<'global' | 'tournament'>('global');
  const [sortBy, setSortBy] = useState<SortKey>('points');
  const [scope, setScope] = useState<'all' | 'rivals'>('all');
  const [search, setSearch] = useState('');

  const sortedPlayers = useMemo(() => {
    const query = search.trim().toLowerCase();
    let list = players;

    if (scope === 'rivals') {
      list = list.filter(
        (p) => p.id === currentPlayer.id || currentPlayer.friendIds.includes(p.id),
      );
    }

    if (query) {
      list = list.filter(
        (p) =>
          p.displayName.toLowerCase().includes(query) ||
          p.handle.toLowerCase().includes(query),
      );
    }

    return [...list].sort((a, b) => {
      if (sortBy === 'elo') return b.eloRating - a.eloRating;
      if (sortBy === 'survival') return b.survivalBestScore - a.survivalBestScore;
      if (sortBy === 'blitz') return b.blitzBestScore - a.blitzBestScore;
      if (sortBy === 'iq') return b.iqIndex - a.iqIndex;
      if (sortBy === 'streak') return b.currentStreak - a.currentStreak;
      return b.totalPoints - a.totalPoints;
    });
  }, [currentPlayer.friendIds, currentPlayer.id, players, scope, search, sortBy]);

  const currentRank =
    [...players]
      .sort((a, b) => b.totalPoints - a.totalPoints)
      .findIndex((p) => p.id === currentPlayer.id) + 1;

  const currentDivision = getDivisionForElo(currentPlayer.eloRating);

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            Global, Survival, Blitz &amp; Weekly Bracket Rankings
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900">
            WitCraft Leaderboard
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              onClick={() => setViewMode('global')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'global' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Global Rankings
            </button>
            <button
              onClick={() => setViewMode('tournament')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'tournament' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 text-amber-600" />
              Weekly Tournament
            </button>
          </div>
          <div className="text-sm text-slate-600 font-mono-tabular">
            Global rank: <span className="font-semibold text-slate-900">#{currentRank || 1}</span>/{players.length}
          </div>
        </div>
      </div>

      {viewMode === 'tournament' ? (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 mb-2">
                <Calendar className="w-3.5 h-3.5" />
                {tournament.weekLabel} · {tournament.endDateLabel}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mb-2">
                {tournament.title}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">{tournament.subtitle}</p>
            </div>
            <button
              onClick={() => onPlayTournament(tournament.packId)}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4" />
              Enter Weekly Bracket
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-slate-500">
                    <th className="py-3.5 px-5 w-16">Rank</th>
                    <th className="py-3.5 px-4">Contender</th>
                    <th className="py-3.5 px-4 text-right">Best Score</th>
                    <th className="py-3.5 px-4 text-right">Fastest Time</th>
                    <th className="py-3.5 px-5 text-right">Attempts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {tournament.entries.map((entry, idx) => {
                    const isSelf = entry.playerId === currentPlayer.id;
                    const linkedProfile = players.find((p) => p.id === entry.playerId);
                    return (
                      <tr
                        key={entry.playerId}
                        onClick={() => linkedProfile && onSelectPlayer(linkedProfile)}
                        className={`cursor-pointer hover:bg-slate-50 ${isSelf ? 'bg-[#2563EB]/5' : ''}`}
                      >
                        <td className="py-3.5 px-5 font-mono-tabular font-semibold text-slate-900">
                          <span className="inline-flex items-center gap-1.5">
                            {idx === 0 && <Trophy className="w-4 h-4 text-amber-600" />}
                            #{idx + 1}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <AvatarBadge avatarId={entry.avatarId} size="sm" alt={entry.displayName} />
                            <div>
                              <p className="font-semibold text-slate-900">
                                {entry.displayName} {isSelf ? '(You)' : ''}
                              </p>
                              <p className="text-xs text-slate-500">@{entry.handle}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-[#2563EB]">
                          {entry.bestScore} pts
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-800">
                          {entry.bestTimeSeconds}s
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono-tabular text-slate-600">
                          {entry.attempts}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>
      {/* Season 1 Division Ladder Summary */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <p className="text-xs font-medium text-slate-500 mb-1">
            Season 1 Ranked Ladder · Bronze → Silver → Gold → Platinum → Diamond → Grandmaster
          </p>
          <p className="font-display text-xl font-bold text-slate-900">
            {currentDivision.tier} Division ·{' '}
            <span className="font-mono-tabular text-[#2563EB]">{currentPlayer.eloRating} Elo</span>
          </p>
          <p className="text-xs text-slate-600 mt-1">
            {currentDivision.nextTier && currentDivision.nextThreshold
              ? `${Math.max(0, currentDivision.nextThreshold - currentPlayer.eloRating)} Elo needed for promotion to ${currentDivision.nextTier} · Ranked Record: ${currentPlayer.rankedWins}W – ${Math.max(0, currentPlayer.rankedMatchesPlayed - currentPlayer.rankedWins)}L`
              : `Top seasonal tier reached · Ranked Record: ${currentPlayer.rankedWins}W – ${Math.max(0, currentPlayer.rankedMatchesPlayed - currentPlayer.rankedWins)}L`}
          </p>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center text-xs shrink-0">
          {[
            { name: 'Bronze', min: '<1150' },
            { name: 'Silver', min: '1150+' },
            { name: 'Gold', min: '1300+' },
            { name: 'Platinum', min: '1450+' },
            { name: 'Diamond', min: '1600+' },
            { name: 'Grandmaster', min: '1800+' },
          ].map((div) => {
            const active = currentDivision.tier === div.name;
            return (
              <div
                key={div.name}
                className={`px-2.5 py-2 rounded-lg border ${
                  active ? 'border-[#2563EB] bg-blue-50/70 text-[#2563EB]' : 'border-slate-200 bg-[#F8FAFC] text-slate-600'
                }`}
              >
                <p className="font-semibold truncate">{div.name}</p>
                <p className="font-mono-tabular text-[11px]">{div.min}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Scope, Sort & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                scope === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Players
            </button>
            <button
              onClick={() => setScope('rivals')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                scope === 'rivals' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Friends &amp; Rivals ({currentPlayer.friendIds.length})
            </button>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
            {[
              { id: 'points', label: 'Total Points' },
              { id: 'elo', label: 'Elo & Division' },
              { id: 'survival', label: 'Survival Ladder' },
              { id: 'blitz', label: '60s Blitz' },
              { id: 'iq', label: 'IQ Index' },
              { id: 'streak', label: 'Streak' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSortBy(tab.id as SortKey)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  sortBy === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by handle or name..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      {/* Rankings Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-slate-500">
                <th className="py-3.5 px-5 w-16">Rank</th>
                <th className="py-3.5 px-4">Challenger</th>
                <th className="py-3.5 px-4 text-right">Division · Elo</th>
                <th className="py-3.5 px-4 text-right">Points</th>
                <th className="py-3.5 px-4 text-right">Survival Best</th>
                <th className="py-3.5 px-4 text-right">60s Blitz</th>
                <th className="py-3.5 px-4 text-right">IQ Index</th>
                <th className="py-3.5 px-4 text-right">Streak</th>
                <th className="py-3.5 px-5 text-right w-28">Rival</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {sortedPlayers.map((player, index) => {
                const isSelf = player.id === currentPlayer.id;
                const isFriend = currentPlayer.friendIds.includes(player.id);
                const divInfo = getDivisionForElo(player.eloRating);
                return (
                  <tr
                    key={player.id}
                    onClick={() => onSelectPlayer(player)}
                    className={`cursor-pointer transition-colors hover:bg-slate-50 ${
                      isSelf ? 'bg-[#2563EB]/5' : ''
                    }`}
                  >
                    <td className="py-3.5 px-5 font-mono-tabular font-semibold text-slate-900">
                      <span className="inline-flex items-center gap-1.5">
                        {index === 0 && <Trophy className="w-4 h-4 text-amber-600" />}
                        #{index + 1}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <AvatarBadge avatarId={player.avatarId} size="sm" alt={player.displayName} />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {player.displayName} {isSelf ? '(You)' : ''}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            @{player.handle}
                            {player.equippedTitle ? ` · ${player.equippedTitle}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-800 whitespace-nowrap">
                      {divInfo.tier} · <span className="font-semibold text-slate-900">{player.eloRating}</span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-[#2563EB]">
                      {player.totalPoints.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-800 whitespace-nowrap">
                      {player.survivalBestScore.toLocaleString()} ({player.survivalBestStreak} solved)
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-800">
                      {player.blitzBestScore.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-800">
                      {player.iqIndex}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-800">
                      {player.currentStreak}d
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {!isSelf && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFriend(player.id);
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap ${
                            isFriend
                              ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                              : 'border-slate-200 bg-white text-[#2563EB] hover:border-[#2563EB]'
                          }`}
                        >
                          {isFriend ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5" />
                              Rival
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5" />
                              Follow
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {sortedPlayers.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-sm text-slate-500">
                    No players match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </section>
  );
}
