import {
  ArrowLeft,
  Award,
  Bell,
  Bookmark,
  Calendar,
  Check,
  Copy,
  Download,
  Edit3,
  KeyRound,
  Play,
  RotateCcw,
  Search,
  Share2,
  Shield,
  Smartphone,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  BADGE_CATALOG,
  buildSavedVaultPack,
  getDivisionForElo,
  getPackById,
  getQuestionById,
  getWeakestDiscipline,
  SEASON_1_TROPHIES,
  STREAK_TITLE_CATALOG,
} from '../data/challenges.ts';
import { AvatarId, ChallengePack, DailyEdition, Discipline, PlayerProfile } from '../types.ts';
import { buildShareEmojiGrid, downloadProfilePosterPng } from '../utils/shareCard.ts';
import {
  fireStreakSaverNotification,
  getDailyResetCountdown,
  getNotificationSupportStatus,
  loadStreakAlertSettings,
  requestStreakNotificationPermission,
  saveStreakAlertSettings,
  StreakAlertSettings,
} from '../utils/streakAlerts.ts';
import { AVATAR_LABELS, AvatarBadge } from './AvatarBadge.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface ProfileViewProps {
  player: PlayerProfile;
  viewer: PlayerProfile;
  customPacks: ChallengePack[];
  aiDailyEditions: DailyEdition[];
  isOwnProfile: boolean;
  globalRank: number;
  onBack?: () => void;
  onToggleFriend?: (targetId: string) => Promise<void>;
  onToggleBookmark?: (questionId: string) => Promise<void>;
  onSaveProfile?: (updates: {
    displayName: string;
    handle: string;
    bio: string;
    avatarId: AvatarId;
    favoriteDiscipline: Discipline;
  }) => Promise<{ error?: string } | void>;
  onEquipTitle?: (title: string | null) => Promise<{ error?: string }>;
  onSetPasskey?: (handle: string, passkey: string) => Promise<{ syncToken?: string; error?: string }>;
  onSignIn?: (handle: string, passkey: string) => Promise<{ error?: string }>;
  onUseShield?: () => Promise<{ error?: string }>;
  onLaunchAdaptiveDrill?: () => void;
  onPlayPack?: (pack: ChallengePack) => void;
}

const AVATAR_OPTIONS: AvatarId[] = ['scholar', 'fox', 'compass', 'prism', 'knight', 'cipher'];

export function ProfileView({
  player,
  viewer,
  customPacks,
  aiDailyEditions,
  isOwnProfile,
  globalRank,
  onBack,
  onToggleFriend,
  onToggleBookmark,
  onSaveProfile,
  onEquipTitle,
  onSetPasskey,
  onSignIn,
  onUseShield,
  onLaunchAdaptiveDrill,
  onPlayPack,
}: ProfileViewProps) {
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(player.displayName);
  const [handle, setHandle] = useState(player.handle);
  const [bio, setBio] = useState(player.bio);
  const [avatarId, setAvatarId] = useState<AvatarId>(player.avatarId);
  const [favoriteDiscipline, setFavoriteDiscipline] = useState<Discipline>(player.favoriteDiscipline);
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [copiedProfile, setCopiedProfile] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [shieldMessage, setShieldMessage] = useState('');
  const [titleMessage, setTitleMessage] = useState('');
  const [equippingTitle, setEquippingTitle] = useState<string | null>(null);
  const [vaultFilter, setVaultFilter] = useState<'all' | 'riddles' | 'iq' | 'english'>('all');
  const [vaultQuery, setVaultQuery] = useState('');

  // Cross-device account sync state
  const [syncHandle, setSyncHandle] = useState(player.handle);
  const [syncPasskey, setSyncPasskey] = useState('');
  const [syncToken, setSyncToken] = useState('');
  const [syncMessage, setSyncMessage] = useState('');
  const [syncError, setSyncError] = useState('');
  const [loginHandle, setLoginHandle] = useState('');
  const [loginPasskey, setLoginPasskey] = useState('');
  const [copiedSyncLink, setCopiedSyncLink] = useState(false);

  // Streak-Saver Alerts & PWA settings state
  const [alertSettings, setAlertSettings] = useState<StreakAlertSettings>(() => loadStreakAlertSettings());
  const [alertStatusMsg, setAlertStatusMsg] = useState('');
  const resetCountdown = getDailyResetCountdown();

  useEffect(() => {
    setEditing(false);
    setProfileError('');
    setDisplayName(player.displayName);
    setHandle(player.handle);
    setBio(player.bio);
    setAvatarId(player.avatarId);
    setFavoriteDiscipline(player.favoriteDiscipline);
    setSyncHandle(player.handle);
    setVaultFilter('all');
    setVaultQuery('');
  }, [player.id, player.displayName, player.handle, player.bio, player.avatarId, player.favoriteDiscipline]);

  const accuracyPct =
    player.totalAnswered > 0 ? Math.round((player.totalCorrect / player.totalAnswered) * 100) : 0;
  const weakestArea = getWeakestDiscipline(player);

  const isFollowing = viewer.friendIds.includes(player.id);

  const riddlesPct =
    player.disciplineStats.riddlesTotal > 0
      ? Math.round((player.disciplineStats.riddlesCorrect / player.disciplineStats.riddlesTotal) * 100)
      : 0;
  const iqPct =
    player.disciplineStats.iqTotal > 0
      ? Math.round((player.disciplineStats.iqCorrect / player.disciplineStats.iqTotal) * 100)
      : 0;
  const englishPct =
    player.disciplineStats.englishTotal > 0
      ? Math.round((player.disciplineStats.englishCorrect / player.disciplineStats.englishTotal) * 100)
      : 0;

  const handleSave = async () => {
    if (!onSaveProfile) return;
    setSaving(true);
    setProfileError('');
    try {
      const res = await onSaveProfile({
        displayName,
        handle,
        bio,
        avatarId,
        favoriteDiscipline,
      });
      if (res && res.error) {
        setProfileError(res.error);
        return;
      }
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleEnableSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSetPasskey) return;
    setSyncError('');
    setSyncMessage('');
    const res = await onSetPasskey(syncHandle, syncPasskey);
    if (res.error) {
      setSyncError(res.error);
    } else if (res.syncToken) {
      setSyncToken(res.syncToken);
      setSyncMessage('Cross-device passkey enabled. Save your sync link or sign in with your handle + passkey on any device.');
      setSyncPasskey('');
    }
  };

  const handleSwitchAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSignIn) return;
    setSyncError('');
    setSyncMessage('');
    const res = await onSignIn(loginHandle, loginPasskey);
    if (res.error) {
      setSyncError(res.error);
    } else {
      setSyncMessage('Signed in and synced to this device!');
      setLoginPasskey('');
    }
  };

  const handleCopySyncUrl = async () => {
    if (!syncToken) return;
    const url = `${window.location.origin}/?sync=${encodeURIComponent(player.handle)}:${encodeURIComponent(syncToken)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSyncLink(true);
      setTimeout(() => setCopiedSyncLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleShareProfile = async () => {
    const summary = [
      `WitCraft Profile — ${player.displayName} (@${player.handle})`,
      `Global Rank #${globalRank} · ${player.totalPoints.toLocaleString()} pts · IQ Index ${player.iqIndex}`,
      `Streak: ${player.currentStreak}d · Survival Best: ${player.survivalBestScore} · Duels Won: ${player.duelsWon}/${player.duelsPlayed}`,
      window.location.origin,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedProfile(true);
      setTimeout(() => setCopiedProfile(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyReferral = async () => {
    const url = `${window.location.origin}/?ref=${encodeURIComponent(player.handle)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadPoster = () => {
    downloadProfilePosterPng({
      displayName: player.displayName,
      handle: player.handle,
      globalRank,
      totalPoints: player.totalPoints,
      iqIndex: player.iqIndex,
      englishAccuracy: player.englishAccuracy,
      currentStreak: player.currentStreak,
      duelsWon: player.duelsWon,
      duelsPlayed: player.duelsPlayed,
      survivalBestScore: player.survivalBestScore,
      blitzBestScore: player.blitzBestScore,
      badgesCount: player.unlockedBadges.length,
    });
  };

  const handleActivateShield = async () => {
    if (!onUseShield) return;
    setShieldMessage('');
    const res = await onUseShield();
    if (res.error) {
      setShieldMessage(res.error);
    } else {
      setShieldMessage('Streak Shield activated — daily streak protected!');
    }
  };

  const handleToggleTitle = async (title: string) => {
    if (!onEquipTitle) return;
    const isEquipped = player.equippedTitle === title;
    setTitleMessage('');
    setEquippingTitle(title);
    try {
      const res = await onEquipTitle(isEquipped ? null : title);
      if (res.error) {
        setTitleMessage(res.error);
      } else {
        setTitleMessage(isEquipped ? 'Title unequipped.' : `Equipped "${title}" on your profile & leaderboard.`);
      }
    } finally {
      setEquippingTitle(null);
    }
  };

  const unlockedTitleSet = new Set(player.unlockedTitles ?? []);
  const earnedTrophyCount = SEASON_1_TROPHIES.filter((t) => t.checkEarned(player)).length;

  // Build 28-day solve calendar ending Nov 30, 2026 (or today)
  const calendarDays = Array.from({ length: 28 }, (_, i) => {
    const base = new Date('2026-11-30T12:00:00Z');
    const d = new Date(base.getTime() - (27 - i) * 86400000);
    const iso = d.toISOString().slice(0, 10);
    return {
      iso,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      solved: player.solveHistoryDates.includes(iso),
    };
  });

  const savedQuestions = player.savedQuestionIds
    .map((id) => getQuestionById(id, customPacks, aiDailyEditions))
    .filter((q): q is NonNullable<typeof q> => Boolean(q));

  const filteredSavedQuestions = savedQuestions.filter((q) => {
    if (vaultFilter !== 'all' && q.discipline !== vaultFilter) return false;
    const query = vaultQuery.trim().toLowerCase();
    if (!query) return true;
    return (
      q.prompt.toLowerCase().includes(query) ||
      q.explanation.toLowerCase().includes(query) ||
      (q.context ?? '').toLowerCase().includes(query)
    );
  });

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      {onBack && (
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Leaderboard
        </button>
      )}

      {/* Header Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
          <div className="flex items-start gap-5">
            <AvatarBadge avatarId={editing ? avatarId : player.avatarId} size="xl" alt={player.displayName} />
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">
                Rank #{globalRank} · {getDivisionForElo(player.eloRating).tier} Division ({player.eloRating} Elo) · Focus: {player.favoriteDiscipline}
              </p>
              <h1 className="font-display text-3xl font-bold text-slate-900">
                {player.displayName}
              </h1>
              <p className="font-mono-tabular text-sm text-slate-500 mb-2">
                @{player.handle}
                {player.equippedTitle ? ` · ${player.equippedTitle}` : ''}
              </p>
              <p className="text-sm text-slate-600 max-w-xl leading-relaxed">{player.bio}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={handleDownloadPoster}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Profile Poster PNG
            </button>
            <button
              onClick={handleShareProfile}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              {copiedProfile ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Share2 className="w-3.5 h-3.5" />}
              {copiedProfile ? 'Stats Copied' : 'Share Stats'}
            </button>
            {!isOwnProfile && onToggleFriend && (
              <button
                onClick={() => onToggleFriend(player.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  isFollowing
                    ? 'border border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                    : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                }`}
              >
                {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                {isFollowing ? 'Following Rival' : 'Add as Rival'}
              </button>
            )}
            {isOwnProfile && !editing && (
              <button
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Profile
              </button>
            )}
          </div>
        </div>

        {/* Inline Edit Form */}
        {editing && isOwnProfile && (
          <div className="mt-6 pt-6 border-t border-slate-200 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={32}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Handle
                </label>
                <input
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  maxLength={20}
                  className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Bio
              </label>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={140}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Choose Emblem
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                {AVATAR_OPTIONS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setAvatarId(id)}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 transition-colors ${
                      avatarId === id
                        ? 'border-[#2563EB] bg-[#2563EB]/5'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <AvatarBadge avatarId={id} size="md" alt={AVATAR_LABELS[id]} />
                    <span className="text-[11px] font-medium text-slate-700 truncate w-full text-center">
                      {AVATAR_LABELS[id]}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Primary Focus
              </label>
              <div className="flex flex-wrap gap-2">
                {(['riddles', 'iq', 'english', 'mixed'] as Discipline[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setFavoriteDiscipline(d)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      favoriteDiscipline === d
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {d.charAt(0).toUpperCase() + d.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {profileError && (
              <p className="text-xs font-semibold text-[#DC2626]">{profileError}</p>
            )}

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                onClick={() => {
                  setProfileError('');
                  setEditing(false);
                }}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Career Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 mt-8 pt-6 border-t border-slate-200">
          <div>
            <p className="text-xs text-slate-500 mb-1">Total Score</p>
            <p className="font-mono-tabular text-2xl font-bold text-[#2563EB]">
              {player.totalPoints.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1">WitCraft IQ Index</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900">
              {player.iqIndex}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1">Survival / Blitz Best</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900">
              {player.survivalBestScore} / {player.blitzBestScore}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1">Accuracy &amp; Streak</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900">
              {accuracyPct}% · {player.currentStreak}d
            </p>
          </div>
        </div>

        {/* Discipline Mastery Bars */}
        <div className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-5">
          {[
            {
              label: 'Lateral Riddles',
              pct: riddlesPct,
              detail: `${player.disciplineStats.riddlesCorrect}/${player.disciplineStats.riddlesTotal}`,
            },
            {
              label: 'IQ & Visual Logic',
              pct: iqPct,
              detail: `${player.disciplineStats.iqCorrect}/${player.disciplineStats.iqTotal}`,
            },
            {
              label: 'English Mastery',
              pct: englishPct,
              detail: `${player.disciplineStats.englishCorrect}/${player.disciplineStats.englishTotal}`,
            },
          ].map((stat) => (
            <div key={stat.label}>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-700">{stat.label}</span>
                <span className="font-mono-tabular text-slate-500">
                  {stat.pct}% ({stat.detail})
                </span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(4, stat.pct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Daily Streak Calendar, Streak Shields & Adaptive Mastery */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#2563EB]" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                28-Day Streak Calendar
              </h2>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-slate-600">
              Current: {player.currentStreak}d · Best: {player.bestStreak}d
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 mb-4">
            {calendarDays.map((day) => (
              <div
                key={day.iso}
                title={`${day.label}: ${day.solved ? 'Solved' : 'No solve recorded'}`}
                className={`h-9 rounded-lg border flex items-center justify-center font-mono-tabular text-[11px] font-semibold ${
                  day.solved
                    ? 'bg-[#059669] border-[#059669] text-white'
                    : 'bg-[#F8FAFC] border-slate-200 text-slate-400'
                }`}
              >
                {day.iso.slice(8)}
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Shield className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <span className="font-semibold text-slate-900">{player.streakShields} Streak Shield(s)</span>{' '}
                available (earned via 5+ Survival or 600+ Blitz runs)
              </span>
            </div>
            {isOwnProfile && onUseShield && (
              <button
                type="button"
                onClick={handleActivateShield}
                disabled={player.streakShields <= 0}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                Use Shield (+1d)
              </button>
            )}
          </div>
          {shieldMessage && (
            <p className="text-xs font-semibold text-[#059669] mt-2">{shieldMessage}</p>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Zap className="w-4 h-4 text-[#2563EB]" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                Adaptive Practice &amp; Referrals
              </h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Lowest mastery area: <span className="font-semibold text-slate-900">{weakestArea.discipline.toUpperCase()} ({weakestArea.accuracyPct}%)</span> ·{' '}
              <span className="font-mono-tabular font-semibold">{player.missedQuestionIds.length}</span> missed question(s) queued for review.
            </p>
            {isOwnProfile && onLaunchAdaptiveDrill && (
              <button
                type="button"
                onClick={onLaunchAdaptiveDrill}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] mb-5"
              >
                <Zap className="w-3.5 h-3.5" />
                Launch Adaptive Drill
              </button>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-800">
                Friend Referrals ({player.referralCount} joined)
              </span>
              <button
                type="button"
                onClick={handleCopyReferral}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
              >
                {copiedRef ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedRef ? 'Copied!' : 'Copy Invite Link'}
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Share <span className="font-mono-tabular text-slate-700">?ref={player.handle}</span> — both players earn +100 pts when your friend finishes their first round.
            </p>
          </div>
        </div>
      </div>

      {/* Streak Milestone Titles & Season 1 Trophy Case */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-600" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                Streak Milestone Titles
              </h2>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-slate-500">
              Best: {player.bestStreak}d
            </span>
          </div>

          <div className="divide-y divide-slate-200">
            {STREAK_TITLE_CATALOG.map((milestone) => {
              const unlocked =
                unlockedTitleSet.has(milestone.title) || player.bestStreak >= milestone.days;
              const isEquipped = player.equippedTitle === milestone.title;
              const progressDays = Math.min(player.bestStreak, milestone.days);
              return (
                <div
                  key={milestone.days}
                  className={`py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4 ${
                    unlocked ? 'opacity-100' : 'opacity-65'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {milestone.title}
                    </p>
                    <p className="text-xs text-slate-500 font-mono-tabular">
                      {milestone.days}d Milestone · {progressDays}/{milestone.days}d · {milestone.rewardNote}
                    </p>
                  </div>
                  {isOwnProfile && onEquipTitle ? (
                    unlocked ? (
                      <button
                        type="button"
                        disabled={equippingTitle === milestone.title}
                        onClick={() => handleToggleTitle(milestone.title)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isEquipped
                            ? 'border border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] hover:bg-[#2563EB]/15'
                            : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        {isEquipped ? 'Equipped · Unequip' : 'Equip'}
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-slate-400 whitespace-nowrap shrink-0">
                        Locked
                      </span>
                    )
                  ) : (
                    <span
                      className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                        isEquipped
                          ? 'text-[#2563EB]'
                          : unlocked
                            ? 'text-[#059669]'
                            : 'text-slate-400'
                      }`}
                    >
                      {isEquipped ? 'Equipped' : unlocked ? 'Unlocked' : 'Locked'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {titleMessage && (
            <p className="text-xs font-semibold text-[#059669] mt-3">{titleMessage}</p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#2563EB]" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                Season 1 Trophy Case
              </h2>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-slate-600">
              {earnedTrophyCount}/{SEASON_1_TROPHIES.length} Earned
            </span>
          </div>

          <div className="divide-y divide-slate-200">
            {SEASON_1_TROPHIES.map((trophy) => {
              const earned = trophy.checkEarned(player);
              return (
                <div
                  key={trophy.id}
                  className={`py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4 ${
                    earned ? 'opacity-100' : 'opacity-55'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Trophy
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        earned ? 'text-amber-600' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{trophy.title}</p>
                      <p className="text-xs text-slate-600">
                        {trophy.category} · {trophy.requirement}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                      earned ? 'text-[#059669]' : 'text-slate-400'
                    }`}
                  >
                    {earned ? 'Earned' : 'In progress'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Installable PWA & Streak-Saver Alerts */}
      {isOwnProfile && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 mb-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <Smartphone className="w-4 h-4 text-[#2563EB]" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Install WitCraft &amp; Offline Mode
                </h2>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Install WitCraft directly to your home screen or desktop. Daily riddles and built-in packs stay cached locally so you can solve offline and auto-sync points when reconnected.
              </p>
            </div>
            <div>
              <PWAInstallButton showGuideWhenUnavailable />
            </div>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6 border-t lg:border-t-0 lg:border-l border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-600" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Streak-Saver Alerts
                </h2>
              </div>
              <span className="font-mono-tabular text-xs font-medium text-slate-500">
                Reset in {resetCountdown.hours}h {resetCountdown.minutes}m
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Free browser-local reminders alert you before midnight if your daily riddle is still unsolved.
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={alertSettings.reminderHour}
                onChange={(e) => {
                  const next = { ...alertSettings, reminderHour: Number(e.target.value) };
                  setAlertSettings(next);
                  saveStreakAlertSettings(next);
                }}
                aria-label="Daily reminder hour"
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
              >
                <option value={18}>6:00 PM reminder</option>
                <option value={19}>7:00 PM reminder</option>
                <option value={20}>8:00 PM reminder</option>
                <option value={21}>9:00 PM reminder</option>
                <option value={22}>10:00 PM reminder</option>
              </select>

              <button
                type="button"
                onClick={async () => {
                  if (alertSettings.enabled) {
                    const next = { ...alertSettings, enabled: false };
                    setAlertSettings(next);
                    saveStreakAlertSettings(next);
                    setAlertStatusMsg('Daily browser reminders paused.');
                    return;
                  }
                  const perm = await requestStreakNotificationPermission();
                  if (perm === 'granted') {
                    const next = { ...alertSettings, enabled: true };
                    setAlertSettings(next);
                    saveStreakAlertSettings(next);
                    setAlertStatusMsg('Streak-Saver alerts enabled.');
                  } else if (perm === 'unsupported') {
                    const next = { ...alertSettings, enabled: true };
                    setAlertSettings(next);
                    saveStreakAlertSettings(next);
                    setAlertStatusMsg('In-app countdown alerts enabled (browser notifications unsupported here).');
                  } else {
                    setAlertStatusMsg('Notification permission blocked by browser settings; in-app countdown remains active.');
                  }
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  alertSettings.enabled
                    ? 'bg-[#059669] text-white hover:bg-emerald-700'
                    : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                }`}
              >
                {alertSettings.enabled ? 'Alerts Active (Turn Off)' : 'Enable Streak Alerts'}
              </button>

              {getNotificationSupportStatus() === 'granted' && (
                <button
                  type="button"
                  onClick={() => {
                    const ok = fireStreakSaverNotification(
                      'WitCraft Streak-Saver Active',
                      `Your ${player.currentStreak}-day streak is protected. Reset in ${resetCountdown.hours}h ${resetCountdown.minutes}m.`,
                    );
                    setAlertStatusMsg(ok ? 'Test notification sent!' : 'Enable browser notifications to test.');
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Send Test Alert
                </button>
              )}
            </div>
            {alertStatusMsg && <p className="text-xs font-medium text-slate-700">{alertStatusMsg}</p>}
          </div>
        </div>
      )}

      {/* Cross-Device Account Sync */}
      {isOwnProfile && onSetPasskey && onSignIn && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 mb-6">
          <div className="flex items-center gap-2 mb-2">
            <KeyRound className="w-4 h-4 text-[#2563EB]" />
            <h2 className="font-display text-xl font-bold text-slate-900">
              Cross-Device Account Sync
            </h2>
          </div>
          <p className="text-sm text-slate-600 mb-5">
            Claim your unique handle with a passkey to carry your streaks, IQ rating, and custom packs across browsers and devices—or sign in to an existing handle.
          </p>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleEnableSync} className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-3">
              <p className="text-xs font-semibold text-slate-800">
                {player.hasPasskey ? 'Update Sync Passkey' : 'Enable Sync on This Account'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={syncHandle}
                  onChange={(e) => setSyncHandle(e.target.value)}
                  placeholder="Claim @handle"
                  className="px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg"
                />
                <input
                  type="password"
                  value={syncPasskey}
                  onChange={(e) => setSyncPasskey(e.target.value)}
                  placeholder="New passkey (4+ chars)"
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8]"
                >
                  Save Sync Passkey
                </button>
                {syncToken && (
                  <button
                    type="button"
                    onClick={handleCopySyncUrl}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    {copiedSyncLink ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedSyncLink ? 'Sync URL Copied' : 'Copy 1-Click Sync URL'}
                  </button>
                )}
              </div>
            </form>

            <form onSubmit={handleSwitchAccount} className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-3">
              <p className="text-xs font-semibold text-slate-800">Sign In to Another Account</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={loginHandle}
                  onChange={(e) => setLoginHandle(e.target.value)}
                  placeholder="Existing @handle"
                  className="px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg"
                />
                <input
                  type="password"
                  value={loginPasskey}
                  onChange={(e) => setLoginPasskey(e.target.value)}
                  placeholder="Passkey"
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                Sync Account to Device
              </button>
            </form>
          </div>

          {syncMessage && <p className="text-xs font-semibold text-[#059669] mt-3">{syncMessage}</p>}
          {syncError && <p className="text-xs font-semibold text-[#DC2626] mt-3">{syncError}</p>}
        </div>
      )}

      {/* Earned Milestones & Recent History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-xl font-bold text-slate-900 mb-4">
            Milestones &amp; Distinctions
          </h2>
          <div className="divide-y divide-slate-200">
            {BADGE_CATALOG.map((badge) => {
              const unlocked = player.unlockedBadges.includes(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4 ${
                    unlocked ? 'opacity-100' : 'opacity-45'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Award
                      className={`w-5 h-5 mt-0.5 shrink-0 ${
                        unlocked ? 'text-[#2563EB]' : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{badge.title}</p>
                      <p className="text-xs text-slate-600">{badge.description}</p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      unlocked ? 'text-[#059669]' : 'text-slate-400'
                    }`}
                  >
                    {unlocked ? 'Earned' : 'Locked'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="font-display text-xl font-bold text-slate-900 mb-4">
            Recent Challenge Log
          </h2>
          {player.recentAttempts.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              No completed runs recorded yet. Solve a riddle or arena sprint to populate your log.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {player.recentAttempts.slice(0, 6).map((att) => {
                const replayPack = onPlayPack
                  ? getPackById(att.packId, customPacks, aiDailyEditions)
                  : undefined;
                return (
                  <div key={att.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {att.packTitle}
                      </p>
                      <p className="text-xs text-slate-500 font-mono-tabular">
                        {att.correctCount}/{att.totalCount} solved · {att.timeSeconds}s · {buildShareEmojiGrid(att.resultsGrid.slice(0, 10))}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-tabular text-sm font-semibold text-[#2563EB]">
                        +{att.score} pts
                      </span>
                      {replayPack && onPlayPack && (
                        <button
                          type="button"
                          onClick={() => onPlayPack(replayPack)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                          title={`Replay ${att.packTitle}`}
                        >
                          <RotateCcw className="w-3 h-3" />
                          Replay
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Saved Study Vault */}
      {isOwnProfile && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-[#2563EB]" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                Saved Study Vault
              </h2>
              <span className="text-xs font-mono-tabular text-slate-500">
                · {savedQuestions.length} saved
              </span>
            </div>

            {onPlayPack && filteredSavedQuestions.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const deck = buildSavedVaultPack(filteredSavedQuestions, vaultFilter);
                  if (deck) onPlayPack(deck);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                Practice Vault Deck ({Math.min(10, filteredSavedQuestions.length)} Qs)
              </button>
            )}
          </div>

          {savedQuestions.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-4 border-b border-slate-200">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={vaultQuery}
                  onChange={(e) => setVaultQuery(e.target.value)}
                  placeholder="Filter saved questions..."
                  aria-label="Filter saved questions"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg text-xs">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'riddles', label: 'Riddles' },
                    { id: 'iq', label: 'IQ' },
                    { id: 'english', label: 'English' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setVaultFilter(f.id)}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                      vaultFilter === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {savedQuestions.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              Bookmark any tricky riddle, IQ matrix, or grammar question during a quiz to review its explanation or drill it here.
            </p>
          ) : filteredSavedQuestions.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              No saved questions match your current filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredSavedQuestions.map((q) => (
                <div key={q.id} className="py-4 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500 mb-1">
                      {q.discipline.toUpperCase()} · {q.context || 'Saved Puzzle'}
                      {q.mechanic && q.mechanic !== 'choice' ? ` · ${q.mechanic}` : ''}
                    </p>
                    <p className="text-sm font-semibold text-slate-900 mb-1">{q.prompt}</p>
                    <p className="text-xs text-slate-700">
                      <span className="font-semibold text-[#059669]">
                        Answer: {q.options[q.correctIndex]}
                      </span>{' '}
                      · {q.explanation}
                    </p>
                  </div>
                  {onToggleBookmark && (
                    <button
                      onClick={() => onToggleBookmark(q.id)}
                      className="p-2 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-slate-50 transition-colors shrink-0"
                      aria-label="Remove saved question"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
