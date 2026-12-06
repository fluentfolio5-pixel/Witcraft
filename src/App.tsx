import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Flame,
  GitFork,
  HelpCircle,
  Menu,
  MessageSquare,
  Play,
  Plus,
  Search,
  Share2,
  Sparkles,
  Swords,
  ThumbsUp,
  Timer,
  Trash2,
  Trophy,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AvatarBadge } from './components/AvatarBadge.tsx';
import { BlitzSurvivalRunner } from './components/BlitzSurvivalRunner.tsx';
import { DuelsView } from './components/DuelsView.tsx';
import { LeaderboardView } from './components/LeaderboardView.tsx';
import { LiveDuelRoomView } from './components/LiveDuelRoomView.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { PackBuilderModal } from './components/PackBuilderModal.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { QuizRunner } from './components/QuizRunner.tsx';
import { ShareResultModal } from './components/ShareResultModal.tsx';
import { SquadsView } from './components/SquadsView.tsx';
import { WitCraftLogo } from './components/WitCraftLogo.tsx';
import {
  buildAdaptiveDrillPack,
  DAILY_ARCHIVE_RIDDLES,
  DAILY_EDITIONS,
  ENGLISH_LEXICON_PACK,
  getAllAvailablePacks,
  getPackById,
  getWeakestDiscipline,
  IQ_VISUAL_MATRIX_PACK,
} from './data/challenges.ts';
import {
  AnagramPuzzleData,
  ArenaGameMode,
  AvatarId,
  BootstrapPayload,
  ChallengePack,
  DailyEdition,
  DeductionGridData,
  Difficulty,
  Discipline,
  FriendDuel,
  LiveDuelRoom,
  PackSocialStats,
  PlayerProfile,
  PuzzleMechanicType,
  SequencePuzzleData,
  Squad,
  SquadWar,
  SubmittedAnswerRecord,
  VisualMatrixData,
  WeeklyTournament,
} from './types.ts';
import { apiUrl } from './utils/api.ts';
import { ShareCardPayload } from './utils/shareCard.ts';
import { soundEngine } from './utils/sound.ts';
import {
  fireStreakSaverNotification,
  getDailyResetCountdown,
  getTodayLocalIso,
  loadStreakAlertSettings,
  requestStreakNotificationPermission,
  saveStreakAlertSettings,
} from './utils/streakAlerts.ts';

type NavTab = 'daily' | 'arena' | 'duels' | 'squads' | 'leaderboard' | 'profile';

const PLAYER_STORAGE_KEY = 'witcraft_player_id_v1';
const OFFLINE_BOOTSTRAP_KEY = 'witcraft_offline_bootstrap_v1';
const OFFLINE_ATTEMPTS_KEY = 'witcraft_offline_attempts_v1';

function getOrCreateLocalPlayerId(): string {
  try {
    const existing = localStorage.getItem(PLAYER_STORAGE_KEY);
    if (existing && existing.length >= 4) return existing;
    const created = `player-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    localStorage.setItem(PLAYER_STORAGE_KEY, created);
    return created;
  } catch {
    return `player-${Date.now().toString(36)}`;
  }
}

interface ImageWithFallbackProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel: string;
}

function ImageWithFallback({ src, alt, className = '', fallbackLabel }: ImageWithFallbackProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center p-6 text-center ${className}`}
      >
        <span className="font-display text-xl font-bold text-slate-800">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export default function App() {
  const [playerId, setPlayerId] = useState<string>(() => getOrCreateLocalPlayerId());
  const [sessionToken, setSessionToken] = useState<string>('');
  const sessionTokenRef = useRef<string>('');
  const [activeTab, setActiveTab] = useState<NavTab>('daily');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const authHeaders = useCallback((json = true): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (json) headers['Content-Type'] = 'application/json';
    if (sessionTokenRef.current) {
      headers.Authorization = `Bearer ${sessionTokenRef.current}`;
    }
    return headers;
  }, []);

  const [currentPlayer, setCurrentPlayer] = useState<PlayerProfile | null>(null);
  const [leaderboard, setLeaderboard] = useState<PlayerProfile[]>([]);
  const [duels, setDuels] = useState<FriendDuel[]>([]);
  const [customPacks, setCustomPacks] = useState<ChallengePack[]>([]);
  const [aiDailyEditions, setAiDailyEditions] = useState<DailyEdition[]>([]);
  const [packStats, setPackStats] = useState<Record<string, PackSocialStats>>({});
  const [tournament, setTournament] = useState<WeeklyTournament | null>(null);
  const [squads, setSquads] = useState<Squad[]>([]);
  const [squadWars, setSquadWars] = useState<SquadWar[]>([]);
  const [dailySolveRate, setDailySolveRate] = useState(68);
  const [dailyAvgSeconds, setDailyAvgSeconds] = useState(34);

  // Active quiz, live rooms, blitz/survival & modals state
  const [activePack, setActivePack] = useState<ChallengePack | null>(null);
  const [activeDuel, setActiveDuel] = useState<FriendDuel | null>(null);
  const [activeArenaMode, setActiveArenaMode] = useState<'blitz' | 'survival' | null>(null);
  const [activeLiveRoom, setActiveLiveRoom] = useState<{ code: string; pack: ChallengePack; spectate?: boolean } | null>(null);
  const [autoCreateDuelAfterPack, setAutoCreateDuelAfterPack] = useState(false);
  const [inspectedPlayer, setInspectedPlayer] = useState<PlayerProfile | null>(null);
  const [packBuilderOpen, setPackBuilderOpen] = useState(false);
  const [remixSourcePack, setRemixSourcePack] = useState<ChallengePack | null>(null);

  // Daily Edition Switcher & Inline Riddle State
  const [selectedDailyIndex, setSelectedDailyIndex] = useState(0);
  const [dailyInput, setDailyInput] = useState('');
  const [dailyHintsUsed, setDailyHintsUsed] = useState(0);
  const [dailyShowOptions, setDailyShowOptions] = useState(false);
  const [dailySolvedState, setDailySolvedState] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [dailyElapsed, setDailyElapsed] = useState(0);
  const [dailyScoreAwarded, setDailyScoreAwarded] = useState(0);
  const [dailyShareModalOpen, setDailyShareModalOpen] = useState(false);
  const [generatingAiDaily, setGeneratingAiDaily] = useState(false);
  const [aiDailyError, setAiDailyError] = useState('');
  const [dailyArchiveQuery, setDailyArchiveQuery] = useState('');
  const [dailyArchiveStatus, setDailyArchiveStatus] = useState<'all' | 'unsolved' | 'solved'>('all');

  // Arena filter, sort, search & comments
  const [arenaFilter, setArenaFilter] = useState<'all' | 'custom' | Discipline>('all');
  const [arenaSort, setArenaSort] = useState<'featured' | 'top_rated' | 'most_played'>('featured');
  const [arenaSearch, setArenaSearch] = useState('');
  const [arenaStatusFilter, setArenaStatusFilter] = useState<'all' | 'unplayed' | 'completed'>('all');
  const [activeCommentPackId, setActiveCommentPackId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [confirmDeletePackId, setConfirmDeletePackId] = useState<string | null>(null);
  const [deletingPackId, setDeletingPackId] = useState<string | null>(null);
  const [openingLivePackId, setOpeningLivePackId] = useState<string | null>(null);
  const [arenaLiveError, setArenaLiveError] = useState('');
  const [queuedOfflineAttempts, setQueuedOfflineAttempts] = useState<Record<string, unknown>[]>(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_ATTEMPTS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, unknown>[]) : [];
    } catch {
      return [];
    }
  });
  const [streakCountdown, setStreakCountdown] = useState(() => getDailyResetCountdown());
  const [streakAlertActive, setStreakAlertActive] = useState(() => loadStreakAlertSettings().enabled);
  const handledDeepLinkRef = useRef(false);
  const prevDailyEditionIdRef = useRef<string | null>(null);

  const allDailyEditions = useMemo(
    () => [...aiDailyEditions, ...DAILY_EDITIONS],
    [aiDailyEditions],
  );
  const selectedDailyEdition = allDailyEditions[selectedDailyIndex] ?? allDailyEditions[0];
  const allPacks = useMemo(() => getAllAvailablePacks(customPacks), [customPacks]);

  const applyBootstrapPayload = useCallback((data: BootstrapPayload) => {
    if (data.sessionToken) {
      sessionTokenRef.current = data.sessionToken;
      setSessionToken(data.sessionToken);
    }
    if (data.currentPlayer?.id && data.currentPlayer.id !== playerId) {
      try {
        localStorage.setItem(PLAYER_STORAGE_KEY, data.currentPlayer.id);
      } catch {
        // ignore storage errors
      }
      setPlayerId(data.currentPlayer.id);
    }
    setCurrentPlayer(data.currentPlayer);
    setLeaderboard(data.leaderboard);
    setDuels(data.duels);
    setCustomPacks(data.customPacks ?? []);
    setAiDailyEditions(data.aiDailyEditions ?? []);
    setPackStats(data.packStats ?? {});
    setTournament(data.tournament ?? null);
    setSquads(data.squads ?? []);
    setSquadWars(data.squadWars ?? []);
    setDailySolveRate(data.dailySolveRate);
    setDailyAvgSeconds(data.dailyAvgSeconds);
  }, [playerId]);

  const fetchBootstrap = useCallback(async () => {
    try {
      setErrorMsg(null);
      const res = await fetch(apiUrl(`/api/bootstrap?playerId=${encodeURIComponent(playerId)}`), {
        headers: authHeaders(false),
      });
      if (!res.ok) throw new Error('Unable to load WitCraft data.');
      const data = (await res.json()) as BootstrapPayload;
      applyBootstrapPayload(data);
      try {
        const cacheCopy: BootstrapPayload = { ...data, sessionToken: undefined };
        localStorage.setItem(OFFLINE_BOOTSTRAP_KEY, JSON.stringify(cacheCopy));
      } catch {
        // ignore storage quota errors
      }
    } catch (err) {
      try {
        const cachedRaw = localStorage.getItem(OFFLINE_BOOTSTRAP_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw) as BootstrapPayload;
          applyBootstrapPayload(cached);
          setErrorMsg(null);
          return;
        }
      } catch {
        // ignore cache parse errors
      }
      setErrorMsg(err instanceof Error ? err.message : 'Connection failed.');
    } finally {
      setLoading(false);
    }
  }, [applyBootstrapPayload, authHeaders, playerId]);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  // Flush queued offline attempts when online with a valid session + check Streak-Saver local notifications
  useEffect(() => {
    const flushOfflineQueue = async () => {
      if (!navigator.onLine || !sessionTokenRef.current) return;
      try {
        const raw = localStorage.getItem(OFFLINE_ATTEMPTS_KEY);
        const queued = raw ? (JSON.parse(raw) as Record<string, unknown>[]) : [];
        if (queued.length === 0) return;

        const remaining: Record<string, unknown>[] = [];
        let syncedCount = 0;
        for (const payload of queued) {
          try {
            const nextPayload = { ...payload, playerId };
            const res = await fetch(apiUrl('/api/attempts'), {
              method: 'POST',
              headers: authHeaders(true),
              body: JSON.stringify(nextPayload),
            });
            if (res.ok) {
              syncedCount += 1;
            } else if (res.status >= 500 || res.status === 429) {
              remaining.push(payload);
            }
          } catch {
            remaining.push(payload);
          }
        }
        localStorage.setItem(OFFLINE_ATTEMPTS_KEY, JSON.stringify(remaining));
        setQueuedOfflineAttempts(remaining);
        if (syncedCount > 0) {
          fetchBootstrap();
        }
      } catch {
        // ignore
      }
    };

    const handleOnline = () => {
      if (!sessionTokenRef.current) {
        fetchBootstrap();
      } else {
        flushOfflineQueue();
      }
    };

    flushOfflineQueue();
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [authHeaders, fetchBootstrap, playerId, sessionToken]);

  useEffect(() => {
    const checkStreakAlerts = () => {
      const cd = getDailyResetCountdown();
      setStreakCountdown(cd);
      const settings = loadStreakAlertSettings();
      setStreakAlertActive(settings.enabled);
      if (!settings.enabled || !currentPlayer) return;

      const todayDailyId = DAILY_EDITIONS[0].id;
      const isSolvedToday = currentPlayer.solvedDailyIds.includes(todayDailyId);
      const nowHour = new Date().getHours();
      const todayIso = getTodayLocalIso();
      if (
        !isSolvedToday &&
        currentPlayer.currentStreak > 0 &&
        nowHour >= settings.reminderHour &&
        settings.lastNotifiedDate !== todayIso
      ) {
        const sent = fireStreakSaverNotification(
          `Protect your ${currentPlayer.currentStreak}-day WitCraft streak`,
          `Daily Riddle #${DAILY_EDITIONS[0].dailyNumber} resets in ${cd.hours}h ${cd.minutes}m.`,
        );
        if (sent) {
          saveStreakAlertSettings({ ...settings, lastNotifiedDate: todayIso });
        }
      }
    };

    checkStreakAlerts();
    const id = window.setInterval(checkStreakAlerts, 60000);
    return () => window.clearInterval(id);
  }, [currentPlayer]);

  // Sync solved state when switching daily editions without wiping dailyScoreAwarded on profile updates
  useEffect(() => {
    if (!currentPlayer) return;
    const isSolved = currentPlayer.solvedDailyIds.includes(selectedDailyEdition.id);
    if (prevDailyEditionIdRef.current !== selectedDailyEdition.id) {
      prevDailyEditionIdRef.current = selectedDailyEdition.id;
      setDailySolvedState(isSolved ? 'correct' : 'idle');
      setDailyInput('');
      setDailyHintsUsed(0);
      setDailyShowOptions(false);
      setDailyElapsed(0);
      setDailyScoreAwarded(0);
    } else if (isSolved) {
      setDailySolvedState('correct');
    }
  }, [currentPlayer, selectedDailyEdition.id]);

    // Deep links: ?duel=CODE, ?live=LIVE-XXXX, ?squad=SQD-XXXX, ?sync=handle:token, ?ref=handle
  useEffect(() => {
    if (loading || handledDeepLinkRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const duelCode = params.get('duel');
    const liveCode = params.get('live');
    const spectateParam = params.get('spectate') === '1';
    const squadCode = params.get('squad');
    const syncParam = params.get('sync');
    const refParam = params.get('ref');

    if (refParam && currentPlayer && !currentPlayer.referredByHandle) {
      if (refParam.toLowerCase() !== currentPlayer.handle.toLowerCase()) {
        fetch(apiUrl('/api/referrals/claim'), {
          method: 'POST',
          headers: authHeaders(true),
          body: JSON.stringify({ playerId: currentPlayer.id, referrerHandle: refParam }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { player?: PlayerProfile } | null) => {
            if (data?.player) setCurrentPlayer(data.player);
          })
          .catch(() => {});
      }
    }

    if (!duelCode && !liveCode && !squadCode && !syncParam) return;
    handledDeepLinkRef.current = true;

    if (syncParam && syncParam.includes(':')) {
      const colonIdx = syncParam.indexOf(':');
      const syncHandle = syncParam.slice(0, colonIdx);
      const syncToken = syncParam.slice(colonIdx + 1);
      fetch(apiUrl('/api/auth/sync-token'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handle: syncHandle, token: syncToken }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { player?: PlayerProfile; sessionToken?: string } | null) => {
          if (data?.player) {
            if (data.sessionToken) {
              sessionTokenRef.current = data.sessionToken;
              setSessionToken(data.sessionToken);
            }
            try {
              localStorage.setItem(PLAYER_STORAGE_KEY, data.player.id);
            } catch {
              // ignore storage error
            }
            setPlayerId(data.player.id);
            setActiveTab('profile');
            window.history.replaceState({}, '', window.location.pathname);
          }
        })
        .catch(() => {});
      return;
    }

    if (squadCode && currentPlayer) {
      fetch(apiUrl('/api/squads/join'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId: currentPlayer.id, code: squadCode }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { player?: PlayerProfile; squads?: Squad[]; leaderboard?: PlayerProfile[] } | null) => {
          if (data?.player) setCurrentPlayer(data.player);
          if (data?.squads) setSquads(data.squads);
          if (data?.leaderboard) setLeaderboard(data.leaderboard);
          setActiveTab('squads');
          window.history.replaceState({}, '', window.location.pathname);
        })
        .catch(() => {});
      return;
    }

    if (liveCode) {
      fetch(apiUrl(`/api/live-duels/${encodeURIComponent(liveCode)}`))
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { room?: LiveDuelRoom } | null) => {
          if (data?.room) {
            const pack = getPackById(data.room.packId, customPacks, aiDailyEditions) ?? allPacks[0];
            if (pack) {
              setActiveLiveRoom({ code: data.room.roomCode, pack, spectate: spectateParam });
            }
          }
        })
        .catch(() => {});
      return;
    }

    if (duelCode) {
      fetch(apiUrl(`/api/challenges/${encodeURIComponent(duelCode)}`))
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { duel?: FriendDuel } | null) => {
          if (data?.duel) {
            const pack = getPackById(data.duel.packId, customPacks, aiDailyEditions);
            if (pack) {
              setActiveDuel(data.duel);
              setActivePack(pack);
            }
          }
        })
        .catch(() => {});
    }
  }, [aiDailyEditions, allPacks, currentPlayer, customPacks, loading]);

  // Daily riddle timer while unsolved
  useEffect(() => {
    if (activeTab !== 'daily' || dailySolvedState !== 'idle' || activePack || activeArenaMode || activeLiveRoom) return;
    const id = window.setInterval(() => {
      setDailyElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeArenaMode, activeLiveRoom, activePack, activeTab, dailySolvedState]);

  const handleCompleteAttempt = async (result: {
    packId: string;
    packTitle: string;
    discipline: ChallengePack['discipline'];
    mode?: ArenaGameMode;
    score: number;
    correctCount: number;
    totalCount: number;
    timeSeconds: number;
    hintsUsed: number;
    maxCombo: number;
    resultsGrid: boolean[];
    dailyId?: string;
    missedQuestionIds?: string[];
    solvedQuestionIds?: string[];
    answers?: SubmittedAnswerRecord[];
  }) => {
    const payload = {
      playerId,
      ...result,
    };
    try {
      const res = await fetch(apiUrl('/api/attempts'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentPlayer(data.player);
        setLeaderboard(data.leaderboard);
        if (data.packStats) setPackStats(data.packStats);
        if (data.tournament) setTournament(data.tournament);
        if (data.squads) setSquads(data.squads);
        if (data.squadWars) setSquadWars(data.squadWars);
        setDailySolveRate(data.dailySolveRate);
        setDailyAvgSeconds(data.dailyAvgSeconds);
        return;
      }
    } catch {
      // Offline fallback: queue attempt locally and update optimistic score/daily solved
      setQueuedOfflineAttempts((prev) => {
        const next = [...prev, payload];
        try {
          localStorage.setItem(OFFLINE_ATTEMPTS_KEY, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
      if (currentPlayer) {
        setCurrentPlayer({
          ...currentPlayer,
          totalPoints: currentPlayer.totalPoints + result.score,
          gamesPlayed: currentPlayer.gamesPlayed + 1,
          solvedDailyIds:
            result.dailyId && !currentPlayer.solvedDailyIds.includes(result.dailyId)
              ? [...currentPlayer.solvedDailyIds, result.dailyId]
              : currentPlayer.solvedDailyIds,
        });
      }
    }
  };

  const handleCreateDuelFromResult = async (result: {
    packId: string;
    packTitle: string;
    discipline: ChallengePack['discipline'];
    difficulty: ChallengePack['difficulty'];
    score: number;
    correctCount: number;
    totalCount: number;
    timeSeconds: number;
    resultsGrid: boolean[];
    note?: string;
    answers?: SubmittedAnswerRecord[];
  }): Promise<FriendDuel | null> => {
    const res = await fetch(apiUrl('/api/challenges'), {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        playerId,
        ...result,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { duel: FriendDuel };
    setDuels((prev) => [data.duel, ...prev]);
    return data.duel;
  };

  const handleSubmitDuelResult = async (
    code: string,
    result: {
      score: number;
      correctCount: number;
      totalCount: number;
      timeSeconds: number;
      resultsGrid: boolean[];
      note?: string;
      answers?: SubmittedAnswerRecord[];
    },
  ): Promise<FriendDuel | null> => {
    const res = await fetch(apiUrl(`/api/challenges/${encodeURIComponent(code)}/accept`), {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        playerId,
        ...result,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    setCurrentPlayer(data.player);
    setLeaderboard(data.leaderboard);
    setDuels(data.duels);
    return data.duel as FriendDuel;
  };

  const handleSaveProfile = async (updates: {
    displayName: string;
    handle: string;
    bio: string;
    avatarId: AvatarId;
    favoriteDiscipline: Discipline;
  }): Promise<{ error?: string }> => {
    try {
      const res = await fetch(apiUrl('/api/profile'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          playerId,
          ...updates,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { error: data.error || 'Could not save profile changes.' };
      }
      setCurrentPlayer(data.player);
      setLeaderboard(data.leaderboard);
      return {};
    } catch {
      return { error: 'Network error saving profile.' };
    }
  };

  const handleEquipTitle = async (title: string | null): Promise<{ error?: string }> => {
    try {
      const res = await fetch(apiUrl('/api/profile/equip-title'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId, title }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { error: data.error || 'Unable to update equipped title.' };
      }
      setCurrentPlayer(data.player);
      if (Array.isArray(data.leaderboard)) {
        setLeaderboard(data.leaderboard);
      }
      setInspectedPlayer((prev) => (prev && prev.id === data.player.id ? data.player : prev));
      return {};
    } catch {
      return { error: 'Network error updating equipped title.' };
    }
  };

  const handleToggleFriend = async (targetId: string) => {
    const res = await fetch(apiUrl('/api/friends/toggle'), {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ playerId, targetId }),
    });
    if (res.ok) {
      const data = await res.json();
      setCurrentPlayer(data.player);
    }
  };

  const handleToggleBookmark = async (questionId: string) => {
    const res = await fetch(apiUrl('/api/bookmarks/toggle'), {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ playerId, questionId }),
    });
    if (res.ok) {
      const data = await res.json();
      setCurrentPlayer(data.player);
    }
  };

  const handlePublishCustomPack = async (draft: {
    title: string;
    subtitle: string;
    discipline: Discipline;
    difficulty: Difficulty;
    remixedFromTitle?: string;
    questions: {
      mechanic?: PuzzleMechanicType;
      prompt: string;
      discipline: 'riddles' | 'iq' | 'english';
      options: [string, string, string, string];
      correctIndex: number;
      hint: string;
      explanation: string;
      visualMatrix?: VisualMatrixData;
      anagram?: AnagramPuzzleData;
      sequencePuzzle?: SequencePuzzleData;
      deductionGrid?: DeductionGridData;
    }[];
  }): Promise<{ pack?: ChallengePack; error?: string }> => {
    try {
      const res = await fetch(apiUrl('/api/packs'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          playerId,
          ...draft,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { error: data.error || 'Could not publish challenge pack.' };
      }
      setCustomPacks(data.customPacks);
      if (data.packStats) setPackStats(data.packStats);
      setCurrentPlayer(data.player);
      return { pack: data.pack as ChallengePack };
    } catch {
      return { error: 'Network error publishing challenge pack.' };
    }
  };

  const handleUpvotePack = async (packId: string) => {
    soundEngine.playTick();
    const res = await fetch(apiUrl(`/api/packs/${encodeURIComponent(packId)}/upvote`), {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ playerId }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.packStats) setPackStats(data.packStats);
    }
  };

  const handleAddPackComment = async (packId: string) => {
    if (commentSubmitting || commentText.trim().length < 2) return;
    setCommentSubmitting(true);
    try {
      const res = await fetch(apiUrl(`/api/packs/${encodeURIComponent(packId)}/comments`), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId, text: commentText.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.packStats) setPackStats(data.packStats);
        setCommentText('');
      }
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleDeleteCustomPack = async (packId: string) => {
    if (deletingPackId) return;
    setDeletingPackId(packId);
    try {
      const res = await fetch(apiUrl(`/api/packs/${encodeURIComponent(packId)}`), {
        method: 'DELETE',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId }),
      });
      if (res.ok) {
        const data = await res.json();
        setCustomPacks(data.customPacks ?? []);
        if (data.packStats) setPackStats(data.packStats);
        if (activeCommentPackId === packId) setActiveCommentPackId(null);
      }
    } finally {
      setDeletingPackId(null);
      setConfirmDeletePackId(null);
    }
  };

  const handleUseShield = async (): Promise<{ error?: string }> => {
    try {
      const res = await fetch(apiUrl('/api/streak/use-shield'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId }),
      });
      const data = await res.json();
      if (!res.ok) return { error: data.error || 'Unable to activate Streak Shield.' };
      setCurrentPlayer(data.player);
      if (data.leaderboard) setLeaderboard(data.leaderboard);
      return {};
    } catch {
      return { error: 'Network error activating Streak Shield.' };
    }
  };

  const handleLaunchAdaptiveDrill = () => {
    if (!currentPlayer) return;
    const drillPack = buildAdaptiveDrillPack(currentPlayer, customPacks, aiDailyEditions);
    startPack(drillPack);
  };

  const handleGenerateAiPack = async (input: {
    topic: string;
    discipline: Discipline;
    difficulty: Difficulty;
  }): Promise<{ pack?: ChallengePack; error?: string }> => {
    try {
      const res = await fetch(apiUrl('/api/ai/generate-pack'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId, ...input }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { error: data.error || 'Unable to generate AI challenge pack.' };
      }
      setCustomPacks(data.customPacks);
      if (data.player) setCurrentPlayer(data.player);
      return { pack: data.pack as ChallengePack };
    } catch {
      return { error: 'Network error contacting AI generator.' };
    }
  };

  const handleGenerateAiDailyRiddle = async () => {
    if (generatingAiDaily) return;
    setGeneratingAiDaily(true);
    setAiDailyError('');
    try {
      const res = await fetch(apiUrl('/api/ai/daily-riddle'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId, difficulty: 'Advanced' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiDailyError(data.error || 'Unable to generate AI daily riddle.');
        return;
      }
      setAiDailyEditions(data.aiDailyEditions ?? []);
      if (data.player) setCurrentPlayer(data.player);
      setSelectedDailyIndex(0);
    } catch {
      setAiDailyError('Network error generating AI daily riddle.');
    } finally {
      setGeneratingAiDaily(false);
    }
  };

  const handleSetPasskey = async (
    handle: string,
    passkey: string,
  ): Promise<{ syncToken?: string; error?: string }> => {
    try {
      const res = await fetch(apiUrl('/api/auth/set-passkey'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId, handle, passkey }),
      });
      const data = await res.json();
      if (!res.ok) return { error: data.error || 'Failed to save passkey.' };
      if (data.sessionToken) {
        sessionTokenRef.current = data.sessionToken;
        setSessionToken(data.sessionToken);
      }
      setCurrentPlayer(data.player);
      setLeaderboard(data.leaderboard);
      return { syncToken: data.syncToken };
    } catch {
      return { error: 'Network error enabling cross-device passkey.' };
    }
  };

  const handleSignIn = async (handle: string, passkey: string): Promise<{ error?: string }> => {
    try {
      const res = await fetch(apiUrl('/api/auth/signin'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handle, passkey }),
      });
      const data = await res.json();
      if (!res.ok) return { error: data.error || 'Sign-in failed.' };
      if (data.sessionToken) {
        sessionTokenRef.current = data.sessionToken;
        setSessionToken(data.sessionToken);
      }
      try {
        localStorage.setItem(PLAYER_STORAGE_KEY, data.player.id);
      } catch {
        // ignore storage error
      }
      setPlayerId(data.player.id);
      setInspectedPlayer(null);
      return {};
    } catch {
      return { error: 'Network error signing in.' };
    }
  };

  const handleCreateLiveRoom = async (
    pack: ChallengePack,
    mode: 'duel' | 'party' = 'duel',
    isRanked = false,
  ): Promise<string | null> => {
    try {
      const res = await fetch(apiUrl('/api/live-duels'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId, packId: pack.id, packTitle: pack.title, mode, isRanked }),
      });
      const data = await res.json();
      if (!res.ok) {
        return data.error || 'Could not open live duel room.';
      }
      const room = data.room as LiveDuelRoom;
      setActiveLiveRoom({ code: room.roomCode, pack });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return null;
    } catch {
      return 'Network error opening live duel room.';
    }
  };

  const handleMatchedLiveRoom = (roomCode: string, packId: string) => {
    const pack = getPackById(packId, customPacks, aiDailyEditions) ?? allPacks[0];
    if (!pack) return;
    setActiveLiveRoom({ code: roomCode, pack });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleJoinLiveRoom = async (roomCode: string, spectate = false): Promise<string | null> => {
    try {
      const res = await fetch(apiUrl(`/api/live-duels/${encodeURIComponent(roomCode)}`));
      const data = await res.json();
      if (!res.ok) return data.error || 'Live duel room not found.';
      const room = data.room as LiveDuelRoom;
      const pack = getPackById(room.packId, customPacks, aiDailyEditions) ?? allPacks[0];
      if (!pack) return 'Challenge pack unavailable.';
      setActiveLiveRoom({ code: room.roomCode, pack, spectate });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return null;
    } catch {
      return 'Network error joining live duel room.';
    }
  };

  const handleLookupDuelCode = async (code: string): Promise<FriendDuel | null> => {
    const res = await fetch(apiUrl(`/api/challenges/${encodeURIComponent(code)}`));
    if (!res.ok) return null;
    const data = (await res.json()) as { duel: FriendDuel };
    return data.duel;
  };

  const handleCreateSquad = async (input: {
    name: string;
    motto: string;
    discipline: Discipline;
  }): Promise<string | null> => {
    try {
      const res = await fetch(apiUrl('/api/squads'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId, ...input }),
      });
      const data = await res.json();
      if (!res.ok) return data.error || 'Could not create squad.';
      if (data.player) setCurrentPlayer(data.player);
      if (data.squads) setSquads(data.squads);
      if (data.leaderboard) setLeaderboard(data.leaderboard);
      return null;
    } catch {
      return 'Network error creating squad.';
    }
  };

  const handleJoinSquad = async (code: string): Promise<string | null> => {
    try {
      const res = await fetch(apiUrl('/api/squads/join'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId, code }),
      });
      const data = await res.json();
      if (!res.ok) return data.error || 'Could not join squad.';
      if (data.player) setCurrentPlayer(data.player);
      if (data.squads) setSquads(data.squads);
      if (data.leaderboard) setLeaderboard(data.leaderboard);
      return null;
    } catch {
      return 'Network error joining squad.';
    }
  };

  const handleLeaveSquad = async () => {
    try {
      const res = await fetch(apiUrl('/api/squads/leave'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.player) setCurrentPlayer(data.player);
      if (data.squads) setSquads(data.squads);
      if (data.leaderboard) setLeaderboard(data.leaderboard);
    } catch {
      // ignore network error
    }
  };

  const handlePostSquadMessage = async (squadId: string, text: string): Promise<string | null> => {
    try {
      const res = await fetch(apiUrl(`/api/squads/${encodeURIComponent(squadId)}/messages`), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId, text }),
      });
      const data = await res.json();
      if (!res.ok) return data.error || 'Could not post message.';
      if (data.squads) setSquads(data.squads);
      return null;
    } catch {
      return 'Network error posting squad note.';
    }
  };

  const handleDeclareSquadWar = async (
    targetSquadId: string,
    pack: ChallengePack,
  ): Promise<string | null> => {
    try {
      const res = await fetch(apiUrl('/api/squad-wars'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          playerId,
          targetSquadId,
          packId: pack.id,
          packTitle: pack.title,
        }),
      });
      const data = await res.json();
      if (!res.ok) return data.error || 'Could not declare Squad War.';
      if (data.squadWars) setSquadWars(data.squadWars);
      if (data.squads) setSquads(data.squads);
      return null;
    } catch {
      return 'Network error declaring Squad War.';
    }
  };

  const handleTogglePinSquadMessage = async (
    squadId: string,
    msgId: string,
  ): Promise<string | null> => {
    try {
      const res = await fetch(
        apiUrl(`/api/squads/${encodeURIComponent(squadId)}/messages/${encodeURIComponent(msgId)}/pin`),
        {
          method: 'POST',
          headers: authHeaders(true),
          body: JSON.stringify({ playerId }),
        },
      );
      const data = await res.json();
      if (!res.ok) return data.error || 'Could not pin strategy note.';
      if (data.squads) setSquads(data.squads);
      return null;
    } catch {
      return 'Network error updating pinned note.';
    }
  };

  const handleResolveSquadWar = async (warId: string): Promise<string | null> => {
    try {
      const res = await fetch(apiUrl(`/api/squad-wars/${encodeURIComponent(warId)}/resolve`), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ playerId }),
      });
      const data = await res.json();
      if (!res.ok) return data.error || 'Could not finalize Squad War.';
      if (data.squadWars) setSquadWars(data.squadWars);
      if (data.squads) setSquads(data.squads);
      if (data.player) setCurrentPlayer(data.player);
      if (data.leaderboard) setLeaderboard(data.leaderboard);
      return null;
    } catch {
      return 'Network error finalizing Squad War.';
    }
  };

  const submitDailyAnswer = async (isCorrect: boolean, answerDetail?: Partial<SubmittedAnswerRecord>) => {
    if (dailySolvedState === 'correct') return;
    const q = selectedDailyEdition.question;
    if (isCorrect) {
      soundEngine.playVictory();
      setDailySolvedState('correct');
      const speedBonus = Math.max(0, 45 - dailyElapsed);
      const earned = Math.max(60, q.points - dailyHintsUsed * 20 + speedBonus);
      setDailyScoreAwarded(earned);
      await handleCompleteAttempt({
        packId: selectedDailyEdition.packId,
        packTitle: `Daily Riddle #${selectedDailyEdition.dailyNumber}`,
        discipline: 'riddles',
        score: earned,
        correctCount: 1,
        totalCount: 1,
        timeSeconds: Math.max(1, dailyElapsed),
        hintsUsed: dailyHintsUsed,
        maxCombo: 1,
        resultsGrid: [true],
        dailyId: q.id,
        answers: [
          {
            questionId: q.id,
            ...answerDetail,
          },
        ],
      });
    } else {
      soundEngine.playWrong();
      setDailySolvedState('wrong');
    }
  };

  const handleDailyTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = dailyInput.trim().toLowerCase();
    if (!cleaned) return;
    const q = selectedDailyEdition.question;
    const accepted = q.acceptedAnswers ?? [];
    const primaryOption = q.options[q.correctIndex].toLowerCase();
    const isCorrect =
      accepted.some((ans) => cleaned === ans || cleaned.includes(ans)) ||
      cleaned === primaryOption;
    submitDailyAnswer(isCorrect, { chosenText: dailyInput.trim() });
  };

  const bestPackScores = useMemo(() => {
    const scores = new Map<string, number>();
    if (!currentPlayer) return scores;
    for (const att of currentPlayer.recentAttempts) {
      const prev = scores.get(att.packId);
      if (prev === undefined || att.score > prev) {
        scores.set(att.packId, att.score);
      }
    }
    return scores;
  }, [currentPlayer]);

  const filteredPacks = useMemo(() => {
    let base =
      arenaFilter === 'all'
        ? allPacks
        : arenaFilter === 'custom'
          ? allPacks.filter((p) => p.isCustom)
          : allPacks.filter((p) => p.discipline === arenaFilter);

    if (arenaStatusFilter === 'completed') {
      base = base.filter((p) => bestPackScores.has(p.id));
    } else if (arenaStatusFilter === 'unplayed') {
      base = base.filter((p) => !bestPackScores.has(p.id));
    }

    const q = arenaSearch.trim().toLowerCase();
    if (q) {
      base = base.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.subtitle.toLowerCase().includes(q) ||
          p.discipline.toLowerCase().includes(q) ||
          p.difficulty.toLowerCase().includes(q) ||
          (p.authorHandle && p.authorHandle.toLowerCase().includes(q)),
      );
    }

    if (arenaSort === 'top_rated') {
      return [...base].sort(
        (a, b) =>
          (packStats[b.id]?.upvoterIds.length ?? 0) - (packStats[a.id]?.upvoterIds.length ?? 0),
      );
    }
    if (arenaSort === 'most_played') {
      return [...base].sort(
        (a, b) => (packStats[b.id]?.playCount ?? 0) - (packStats[a.id]?.playCount ?? 0),
      );
    }
    return base;
  }, [allPacks, arenaFilter, arenaSearch, arenaSort, arenaStatusFilter, bestPackScores, packStats]);

  const currentRank = useMemo(() => {
    if (!currentPlayer) return 1;
    const idx = leaderboard.findIndex((p) => p.id === currentPlayer.id);
    return idx >= 0 ? idx + 1 : 1;
  }, [currentPlayer, leaderboard]);

  const startPack = (pack: ChallengePack, duel: FriendDuel | null = null, autoDuel = false) => {
    soundEngine.playTick();
    setActiveDuel(duel);
    setAutoCreateDuelAfterPack(autoDuel);
    setActivePack(pack);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F9FA]">
        <div className="text-center">
          <WitCraftLogo size={48} className="mx-auto mb-3" />
          <p className="font-display text-2xl font-bold text-slate-900 mb-2">WitCraft</p>
          <p className="text-sm text-slate-500">Loading daily challenges...</p>
        </div>
      </div>
    );
  }

  if (errorMsg || !currentPlayer) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F9FA] p-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full text-center">
          <p className="font-display text-xl font-bold text-slate-900 mb-2">Connection Issue</p>
          <p className="text-sm text-slate-600 mb-4">{errorMsg || 'Unable to load player session.'}</p>
          <button
            onClick={fetchBootstrap}
            className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const dailySharePayload: ShareCardPayload = {
    title: `Daily Riddle #${selectedDailyEdition.dailyNumber}`,
    subtitle: `${selectedDailyEdition.dateLabel} Edition`,
    handle: currentPlayer.handle,
    score: dailyScoreAwarded || selectedDailyEdition.question.points,
    correctCount: 1,
    totalCount: 1,
    timeSeconds: Math.max(1, dailyElapsed || 18),
    streak: Math.max(1, currentPlayer.currentStreak),
    resultsGrid: [true],
    referralHandle: currentPlayer.handle,
  };

  const activeDailyQ = selectedDailyEdition.question;

  const clearActiveModes = () => {
    setActivePack(null);
    setActiveDuel(null);
    setActiveArenaMode(null);
    setActiveLiveRoom(null);
    setInspectedPlayer(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-[#111827]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            onClick={() => {
              clearActiveModes();
              setActiveTab('daily');
            }}
            className="inline-flex items-center gap-2.5 group whitespace-nowrap shrink-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 rounded-lg"
          >
            <WitCraftLogo
              size={34}
              className="transition-transform duration-150 group-hover:scale-[1.03]"
            />
            <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              WitCraft
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                { id: 'daily', label: 'Daily' },
                { id: 'arena', label: 'Arena' },
                { id: 'duels', label: 'Duels' },
                { id: 'squads', label: 'Squads' },
                { id: 'leaderboard', label: 'Leaderboard' },
              ] as { id: NavTab; label: string }[]
            ).map((item) => {
              const isActive =
                !activePack && !activeArenaMode && !activeLiveRoom && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    clearActiveModes();
                    setActiveTab(item.id);
                  }}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-[#2563EB] text-slate-900 font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:inline-flex">
              <PWAInstallButton compact />
            </div>
            <button
              onClick={() => {
                clearActiveModes();
                setActiveTab('profile');
              }}
              className="hidden sm:inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <span>@{currentPlayer.handle}</span>
              <span className="font-mono-tabular text-slate-300">
                {currentPlayer.totalPoints.toLocaleString()} pts
              </span>
            </button>

            <button
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden p-2.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {(
              [
                { id: 'daily', label: 'Daily Riddle' },
                { id: 'arena', label: 'Quiz Arena' },
                { id: 'duels', label: 'Friend Duels' },
                { id: 'squads', label: 'Study Squads' },
                { id: 'leaderboard', label: 'Leaderboard' },
                { id: 'profile', label: `Profile (@${currentPlayer.handle})` },
              ] as { id: NavTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  clearActiveModes();
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  activeTab === item.id && !activePack && !activeArenaMode && !activeLiveRoom
                    ? 'bg-slate-100 text-slate-900 font-semibold'
                    : 'text-slate-600'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="pt-2 px-3">
              <PWAInstallButton compact />
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {activeLiveRoom ? (
          <LiveDuelRoomView
            key={activeLiveRoom.code}
            roomCode={activeLiveRoom.code}
            pack={activeLiveRoom.pack}
            currentPlayer={currentPlayer}
            sessionToken={sessionToken}
            initialSpectate={activeLiveRoom.spectate}
            onExit={() => setActiveLiveRoom(null)}
            onSyncProfile={fetchBootstrap}
          />
        ) : activeArenaMode ? (
          <BlitzSurvivalRunner
            key={activeArenaMode}
            mode={activeArenaMode}
            customPacks={customPacks}
            player={currentPlayer}
            onExit={() => setActiveArenaMode(null)}
            onCompleteAttempt={handleCompleteAttempt}
          />
        ) : activePack ? (
          <QuizRunner
            key={`${activePack.id}-${activeDuel?.code ?? 'solo'}`}
            pack={activePack}
            player={currentPlayer}
            sessionToken={sessionToken}
            activeDuel={activeDuel}
            onExit={() => {
              setActivePack(null);
              setActiveDuel(null);
              if (autoCreateDuelAfterPack) {
                setAutoCreateDuelAfterPack(false);
                setActiveTab('duels');
              }
            }}
            onToggleBookmark={handleToggleBookmark}
            onCompleteAttempt={handleCompleteAttempt}
            onCreateDuelFromResult={handleCreateDuelFromResult}
            onSubmitDuelResult={handleSubmitDuelResult}
          />
        ) : activeTab === 'daily' ? (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-12">
            {/* Editorial 2-Column Hero Split */}
            <section className="space-y-4">
              {/* Edition Switcher Strip + AI Bonus Riddle Generator */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
                  {allDailyEditions.map((ed, idx) => {
                    const solved = currentPlayer.solvedDailyIds.includes(ed.id);
                    const isSelected = idx === selectedDailyIndex;
                    return (
                      <button
                        key={ed.id}
                        onClick={() => setSelectedDailyIndex(idx)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span className="font-mono-tabular">#{ed.dailyNumber}</span>
                        {ed.isAiGenerated ? (
                          <span className="text-[#2563EB]">AI</span>
                        ) : idx === aiDailyEditions.length ? (
                          <span>Today</span>
                        ) : null}
                        {solved && <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono-tabular text-slate-500">
                    {currentPlayer.solvedDailyIds.length}/{allDailyEditions.length} editions solved
                  </span>
                  <button
                    type="button"
                    onClick={handleGenerateAiDailyRiddle}
                    disabled={generatingAiDaily}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                    {generatingAiDaily ? 'Generating...' : 'AI Bonus Riddle'}
                  </button>
                </div>
              </div>

              {aiDailyError && (
                <div className="px-4 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#DC2626]">
                  {aiDailyError}
                </div>
              )}

              {currentPlayer.currentStreak > 0 &&
                !currentPlayer.solvedDailyIds.includes(DAILY_EDITIONS[0].id) && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs text-amber-950">
                      <Bell className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>
                        <span className="font-semibold">
                          Streak-Saver Alert: {currentPlayer.currentStreak}-day streak
                        </span>{' '}
                        resets in{' '}
                        <span className="font-mono-tabular font-semibold">
                          {streakCountdown.hours}h {streakCountdown.minutes}m
                        </span>
                        . Solve Daily #{DAILY_EDITIONS[0].dailyNumber} below to lock today&rsquo;s flame.
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!streakAlertActive && (
                        <button
                          type="button"
                          onClick={async () => {
                            await requestStreakNotificationPermission();
                            const cur = loadStreakAlertSettings();
                            saveStreakAlertSettings({ ...cur, enabled: true });
                            setStreakAlertActive(true);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-semibold hover:bg-amber-800 whitespace-nowrap"
                        >
                          Enable Evening Alert
                        </button>
                      )}
                      {currentPlayer.streakShields > 0 && (
                        <button
                          type="button"
                          onClick={() => handleUseShield()}
                          className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-amber-950 text-xs font-semibold hover:bg-amber-100 whitespace-nowrap"
                        >
                          Use Shield ({currentPlayer.streakShields})
                        </button>
                      )}
                    </div>
                  </div>
                )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Left Column: Selected Daily Riddle */}
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 mb-3">
                      <span>
                        {selectedDailyEdition.dateLabel} · {activeDailyQ.context}
                      </span>
                      <span className="font-mono-tabular font-medium text-slate-700">
                        {activeDailyQ.points} pts · {dailyElapsed}s
                      </span>
                    </div>

                    <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 leading-tight text-balance mb-5">
                      {activeDailyQ.prompt}
                    </h1>

                    {dailyHintsUsed > 0 && activeDailyQ.hints && (
                      <div className="space-y-2 mb-5">
                        {activeDailyQ.hints.slice(0, dailyHintsUsed).map((h, i) => (
                          <div
                            key={i}
                            className="px-4 py-2.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-sm text-amber-950"
                          >
                            <span className="font-semibold">Hint {i + 1}:</span> {h}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {dailySolvedState === 'correct' ? (
                    <div className="pt-5 border-t border-slate-200 space-y-4">
                      <div className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-[#059669] mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-[#059669]">
                            Solved — Answer: {activeDailyQ.options[activeDailyQ.correctIndex]} (+
                            {dailyScoreAwarded || activeDailyQ.points} pts)
                          </p>
                          <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                            {activeDailyQ.explanation}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          onClick={() => setDailyShareModalOpen(true)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          Share Today&rsquo;s Solve
                        </button>
                        <button
                          onClick={() => startPack(DAILY_ARCHIVE_RIDDLES)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
                        >
                          Play 5-Riddle Vault
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-4 border-t border-slate-200 space-y-4">
                      {dailySolvedState === 'wrong' && (
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#DC2626]">
                          <XCircle className="w-4 h-4 shrink-0" />
                          Not quite — try another answer or reveal a hint below.
                        </div>
                      )}

                      {!dailyShowOptions ? (
                        <form onSubmit={handleDailyTypedSubmit} className="flex flex-col sm:flex-row gap-3">
                          <input
                            type="text"
                            value={dailyInput}
                            onChange={(e) => {
                              setDailyInput(e.target.value);
                              if (dailySolvedState === 'wrong') setDailySolvedState('idle');
                            }}
                            placeholder="Type your answer..."
                            className="flex-1 px-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                          />
                          <button
                            type="submit"
                            className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                          >
                            Submit Answer
                          </button>
                        </form>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {activeDailyQ.options.map((opt, idx) => (
                            <button
                              key={opt}
                              onClick={() => submitDailyAnswer(idx === activeDailyQ.correctIndex, { chosenIndex: idx })}
                              className="text-left px-4 py-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:border-[#2563EB] hover:bg-white text-sm font-medium text-slate-900 transition-colors"
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-4">
                          {dailyHintsUsed < (activeDailyQ.hints?.length ?? 0) && (
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playTick();
                                setDailyHintsUsed((p) => p + 1);
                              }}
                              className="inline-flex items-center gap-1.5 font-semibold text-amber-700 hover:text-amber-900"
                            >
                              <HelpCircle className="w-3.5 h-3.5" />
                              Hint {dailyHintsUsed + 1} (-20 pts)
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDailyShowOptions((p) => !p)}
                            className="font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2"
                          >
                            {dailyShowOptions ? 'Type answer instead' : 'Show 4 multiple choices'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Column: Editorial Hero Visual */}
                <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-slate-200 min-h-[280px]">
                  <ImageWithFallback
                    src="/src/assets/images/hero_brain_arena_1796036851746.jpg"
                    alt="Editorial drafting desk with logic polyhedra, brass puzzle ring, and riddle cards"
                    fallbackLabel="WitCraft Daily Edition"
                    className="w-full h-full lg:h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent p-5 text-white">
                    <p className="text-xs font-medium text-slate-200 mb-1">
                      Edition #{selectedDailyEdition.dailyNumber} Community Benchmark
                    </p>
                    <p className="font-mono-tabular text-lg font-semibold">
                      {dailySolveRate}% solved today · Avg {dailyAvgSeconds}s
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Full-Width 4-Column Personal Telemetry Strip */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
              <button onClick={() => setActiveTab('profile')} className="text-left group">
                <p className="text-xs text-slate-500 mb-1">Daily Streak</p>
                <p className="font-mono-tabular text-2xl font-bold text-slate-900 group-hover:text-[#2563EB] transition-colors">
                  {currentPlayer.currentStreak} days
                </p>
              </button>
              <button onClick={() => startPack(IQ_VISUAL_MATRIX_PACK)} className="text-left group">
                <p className="text-xs text-slate-500 mb-1">WitCraft IQ Index</p>
                <p className="font-mono-tabular text-2xl font-bold text-slate-900 group-hover:text-[#2563EB] transition-colors">
                  {currentPlayer.iqIndex}
                </p>
              </button>
              <button onClick={() => startPack(ENGLISH_LEXICON_PACK)} className="text-left group">
                <p className="text-xs text-slate-500 mb-1">English Accuracy</p>
                <p className="font-mono-tabular text-2xl font-bold text-slate-900 group-hover:text-[#2563EB] transition-colors">
                  {currentPlayer.englishAccuracy}%
                </p>
              </button>
              <button onClick={() => setActiveTab('duels')} className="text-left group">
                <p className="text-xs text-slate-500 mb-1">Friend Duel Record</p>
                <p className="font-mono-tabular text-2xl font-bold text-slate-900 group-hover:text-[#2563EB] transition-colors">
                  {currentPlayer.duelsWon}W – {Math.max(0, currentPlayer.duelsPlayed - currentPlayer.duelsWon)}L
                </p>
              </button>
            </section>

            {/* Three Core Disciplines Showcase */}
            <section>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
                <div>
                  <p className="text-xs font-medium text-slate-500 mb-1">Featured Disciplines</p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                    Choose Your Mental Arena
                  </h2>
                </div>
                <button
                  onClick={() => setActiveTab('arena')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
                >
                  Browse all {allPacks.length} packs
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                  {
                    pack: DAILY_ARCHIVE_RIDDLES,
                    img: '/src/assets/images/category_riddles_1796036852527.jpg',
                    alt: 'Mechanical brass puzzle box and riddle card',
                    kicker: 'Riddles · 5 Puzzles · 4 min',
                  },
                  {
                    pack: IQ_VISUAL_MATRIX_PACK,
                    img: '/src/assets/images/category_iq_1796036853081.jpg',
                    alt: 'Interlocking cobalt and slate geometric logic blocks',
                    kicker: 'Visual IQ · 5 Matrices · 5 min',
                  },
                  {
                    pack: ENGLISH_LEXICON_PACK,
                    img: '/src/assets/images/category_english_1796036853314.jpg',
                    alt: 'Open linen dictionary with vocabulary cards and fountain pen',
                    kicker: 'English · 5 Questions · 4 min',
                  },
                ].map((card) => (
                  <article
                    key={card.pack.id}
                    className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-[4/3] bg-slate-100 overflow-hidden border-b border-slate-200">
                        <ImageWithFallback
                          src={card.img}
                          alt={card.alt}
                          fallbackLabel={card.pack.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-5">
                        <p className="text-xs text-slate-500 mb-1.5">{card.kicker}</p>
                        <h3 className="font-display text-xl font-bold text-slate-900 mb-2">
                          {card.pack.title}
                        </h3>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          {card.pack.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-3">
                      <button
                        onClick={() => startPack(card.pack)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Start Challenge
                      </button>
                      <span className="font-mono-tabular text-xs font-medium text-slate-500">
                        Up to {card.pack.basePoints} pts
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* Compact Live Leaderboard + Open Duels Preview */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h2 className="font-display text-xl font-bold text-slate-900">Top Challengers</h2>
                  <button
                    onClick={() => setActiveTab('leaderboard')}
                    className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                  >
                    Full Leaderboard
                  </button>
                </div>
                <div className="divide-y divide-slate-200">
                  {leaderboard.slice(0, 5).map((p, idx) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setInspectedPlayer(p);
                        setActiveTab('profile');
                      }}
                      className="w-full py-3 flex items-center justify-between gap-3 hover:bg-slate-50 px-2 -mx-2 rounded-lg transition-colors text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono-tabular text-xs font-semibold text-slate-500 w-5">
                          #{idx + 1}
                        </span>
                        <AvatarBadge avatarId={p.avatarId} size="sm" alt={p.displayName} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {p.displayName} {p.id === currentPlayer.id ? '(You)' : ''}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            @{p.handle} · IQ {p.iqIndex} · {p.currentStreak}d streak
                          </p>
                        </div>
                      </div>
                      <span className="font-mono-tabular text-sm font-semibold text-[#2563EB] shrink-0">
                        {p.totalPoints.toLocaleString()} pts
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <h2 className="font-display text-xl font-bold text-slate-900">
                      Open Friend Duels
                    </h2>
                    <button
                      onClick={() => setActiveTab('duels')}
                      className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                    >
                      Duel Lobby
                    </button>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {duels
                      .filter((d) => d.status === 'open')
                      .slice(0, 3)
                      .map((duel) => {
                        const isOwn = duel.creator.playerId === currentPlayer.id;
                        return (
                          <div
                            key={duel.code}
                            className="py-3 first:pt-0 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {duel.packTitle}
                              </p>
                              <p className="text-xs text-slate-500 font-mono-tabular">
                                @{duel.creator.handle} · {duel.creator.score} pts ({duel.creator.timeSeconds}s)
                              </p>
                            </div>
                            <button
                              onClick={() => {
                                const pack = getPackById(duel.packId, customPacks, aiDailyEditions);
                                if (pack) startPack(pack, isOwn ? null : duel);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                            >
                              <Swords className="w-3.5 h-3.5" />
                              {isOwn ? 'Practice' : 'Accept'}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </div>
                <button
                  onClick={() => setActiveTab('duels')}
                  className="mt-4 w-full py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
                >
                  Create or Enter Duel Code
                </button>
              </div>
            </section>

            {/* Searchable Daily Riddle Archive Vault */}
            <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Daily Riddle Archive Vault
                  </h2>
                  <p className="text-xs text-slate-500">
                    Jump back into past editions or generated bonus riddles to finish every unsolved puzzle.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={dailyArchiveQuery}
                      onChange={(e) => setDailyArchiveQuery(e.target.value)}
                      placeholder="Search #number or keyword..."
                      aria-label="Search daily riddle archive"
                      className="pl-8 pr-7 py-1.5 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB] w-52"
                    />
                    {dailyArchiveQuery && (
                      <button
                        type="button"
                        onClick={() => setDailyArchiveQuery('')}
                        aria-label="Clear daily archive search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 text-xs">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'unsolved', label: 'Unsolved' },
                        { id: 'solved', label: 'Solved' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setDailyArchiveStatus(st.id)}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                          dailyArchiveStatus === st.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {(() => {
                const q = dailyArchiveQuery.trim().toLowerCase();
                const matches = allDailyEditions
                  .map((ed, idx) => ({ ed, idx, solved: currentPlayer.solvedDailyIds.includes(ed.id) }))
                  .filter(({ ed, solved }) => {
                    if (dailyArchiveStatus === 'solved' && !solved) return false;
                    if (dailyArchiveStatus === 'unsolved' && solved) return false;
                    if (!q) return true;
                    return (
                      `#${ed.dailyNumber}`.includes(q) ||
                      ed.dateLabel.toLowerCase().includes(q) ||
                      ed.question.prompt.toLowerCase().includes(q) ||
                      (ed.question.context ?? '').toLowerCase().includes(q)
                    );
                  });

                if (matches.length === 0) {
                  return (
                    <div className="py-6 text-center text-xs text-slate-500 border-t border-slate-100">
                      No daily editions match your archive filter.
                    </div>
                  );
                }

                return (
                  <div className="divide-y divide-slate-200 border-t border-slate-200">
                    {matches.map(({ ed, idx, solved }) => {
                      const isCurrent = idx === selectedDailyIndex;
                      return (
                        <button
                          key={ed.id}
                          type="button"
                          onClick={() => {
                            setSelectedDailyIndex(idx);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className={`w-full py-3 px-2 -mx-2 rounded-lg flex items-center justify-between gap-4 text-left transition-colors hover:bg-slate-50 ${
                            isCurrent ? 'bg-[#2563EB]/5' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-mono-tabular text-slate-500">
                              Edition #{ed.dailyNumber} · {ed.dateLabel}
                              {ed.isAiGenerated ? ' · Bonus AI' : ''}
                              {isCurrent ? ' · Viewing' : ''}
                            </p>
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {ed.question.prompt}
                            </p>
                          </div>
                          <span
                            className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                              solved ? 'text-[#059669]' : 'text-[#2563EB]'
                            }`}
                          >
                            {solved ? 'Solved' : 'Play'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
            </section>
          </div>
        ) : activeTab === 'arena' ? (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">
                  Curated, AI &amp; Community Brain Packs ({allPacks.length} total)
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900">
                  Challenge Arena
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: 'All Packs' },
                      { id: 'riddles', label: 'Riddles' },
                      { id: 'iq', label: 'IQ & Logic' },
                      { id: 'english', label: 'English' },
                      { id: 'mixed', label: 'Championship' },
                      { id: 'custom', label: `Community (${customPacks.length})` },
                    ] as { id: 'all' | 'custom' | Discipline; label: string }[]
                  ).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setArenaFilter(f.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        arenaFilter === f.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <select
                  value={arenaSort}
                  onChange={(e) => setArenaSort(e.target.value as 'featured' | 'top_rated' | 'most_played')}
                  aria-label="Sort packs"
                  className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="top_rated">Sort: Top Rated</option>
                  <option value="most_played">Sort: Most Played</option>
                </select>

                <button
                  onClick={() => {
                    setRemixSourcePack(null);
                    setPackBuilderOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create / AI Pack
                </button>
              </div>
            </div>

            {/* Search & Completion Status Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={arenaSearch}
                  onChange={(e) => setArenaSearch(e.target.value)}
                  placeholder="Search packs by title, topic, or @author..."
                  aria-label="Search arena packs"
                  className="w-full pl-9 pr-8 py-1.5 text-sm bg-[#F8FAFC] border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
                {arenaSearch && (
                  <button
                    type="button"
                    onClick={() => setArenaSearch('')}
                    aria-label="Clear arena pack search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg text-xs">
                  {(
                    [
                      { id: 'all', label: 'All Statuses' },
                      { id: 'unplayed', label: 'Unplayed' },
                      { id: 'completed', label: `Completed (${bestPackScores.size})` },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setArenaStatusFilter(st.id)}
                      className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                        arenaStatusFilter === st.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
                <span className="font-mono-tabular text-xs text-slate-500">
                  {filteredPacks.length} shown
                </span>
              </div>
            </div>

            {/* Weekly Tournament & Adaptive Practice Strip */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {tournament && (
                <div className="bg-slate-900 text-white rounded-2xl p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-300 mb-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                        <Trophy className="w-4 h-4" />
                        {tournament.weekLabel}
                      </span>
                      <span className="font-mono-tabular">{tournament.endDateLabel}</span>
                    </div>
                    <h2 className="font-display text-2xl font-bold mb-1.5">{tournament.title}</h2>
                    <p className="text-sm text-slate-300 leading-relaxed mb-5">
                      {tournament.subtitle}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={() => {
                        const pack = getPackById(tournament.packId, customPacks, aiDailyEditions);
                        if (pack) startPack(pack);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Play Bracket Pack
                    </button>
                    <button
                      onClick={() => setActiveTab('leaderboard')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-700 text-slate-200 text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      View Bracket ({tournament.entries.length})
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#059669]">
                      <Zap className="w-4 h-4" />
                      Personalized Adaptive Deck
                    </span>
                    <span className="font-mono-tabular">
                      {currentPlayer.missedQuestionIds.length} missed · {currentPlayer.savedQuestionIds.length} saved
                    </span>
                  </div>
                  {(() => {
                    const weakest = getWeakestDiscipline(currentPlayer);
                    const discLabel =
                      weakest.discipline === 'iq'
                        ? 'IQ & Logic'
                        : weakest.discipline === 'english'
                          ? 'English'
                          : 'Riddles';
                    return (
                      <>
                        <h2 className="font-display text-2xl font-bold text-slate-900 mb-1.5">
                          Targeted {discLabel} Mastery Drill
                        </h2>
                        <p className="text-sm text-slate-600 leading-relaxed mb-5">
                          Auto-built from questions you missed, bookmarked traps, and your lowest-scoring discipline (currently {weakest.accuracyPct}% accuracy).
                        </p>
                      </>
                    );
                  })()}
                </div>
                <button
                  onClick={handleLaunchAdaptiveDrill}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap w-fit"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Launch Adaptive Drill
                </button>
              </div>
            </div>

            {/* Speed & Survival Ladder Modes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1.5">
                      <Timer className="w-4 h-4" />
                      60s Timed Blitz
                    </span>
                    <span className="font-mono-tabular text-xs text-slate-500">
                      Best: {currentPlayer.blitzBestScore} pts
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 mb-1.5">
                    60-Second Rapid Sprint
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed mb-5">
                    Race a strict 60-second clock across shuffled riddles, visual IQ matrices, and English lexicon traps. Consecutive answers build up to a 2.5× combo multiplier.
                  </p>
                </div>
                <button
                  onClick={() => {
                    soundEngine.playTick();
                    setActiveArenaMode('blitz');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap w-fit"
                >
                  <Timer className="w-3.5 h-3.5" />
                  Start 60s Blitz
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-amber-700 inline-flex items-center gap-1.5">
                      <Flame className="w-4 h-4" />
                      Survival Ladder
                    </span>
                    <span className="font-mono-tabular text-xs text-slate-500">
                      Best: {currentPlayer.survivalBestScore} pts ({currentPlayer.survivalBestStreak} solved)
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 mb-1.5">
                    3-Lives Shot-Clock Ladder
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed mb-5">
                    15 seconds per question, 3 lives total. Climb as far as you can through escalating challenges—miss 3 questions or let the shot clock expire and the run ends.
                  </p>
                </div>
                <button
                  onClick={() => {
                    soundEngine.playTick();
                    setActiveArenaMode('survival');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap w-fit"
                >
                  <Flame className="w-3.5 h-3.5" />
                  Enter Survival Ladder
                </button>
              </div>
            </div>

            {arenaLiveError && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-medium text-[#DC2626]">
                <span>{arenaLiveError}</span>
                <button
                  type="button"
                  onClick={() => setArenaLiveError('')}
                  className="font-semibold hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {filteredPacks.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
                <p className="font-display text-xl font-bold text-slate-900 mb-2">
                  {arenaSearch.trim() || arenaStatusFilter !== 'all' || arenaFilter !== 'all'
                    ? 'No packs match your current filters'
                    : 'No community packs published yet'}
                </p>
                <p className="text-sm text-slate-600 mb-5">
                  {arenaSearch.trim() || arenaStatusFilter !== 'all' || arenaFilter !== 'all'
                    ? 'Clear your search or status filter to browse every challenge pack in the Arena.'
                    : 'Create your own riddle, IQ, or English quiz pack and challenge your friends with a shareable duel link.'}
                </p>
                {arenaSearch.trim() || arenaStatusFilter !== 'all' || arenaFilter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setArenaFilter('all');
                      setArenaStatusFilter('all');
                      setArenaSearch('');
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50"
                  >
                    Reset Arena Filters
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setRemixSourcePack(null);
                      setPackBuilderOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
                  >
                    <Plus className="w-4 h-4" />
                    Create First Community Pack
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredPacks.map((pack) => {
                  const stats = packStats[pack.id] ?? { upvoterIds: [], playCount: 0, comments: [] };
                  const hasUpvoted = stats.upvoterIds.includes(currentPlayer.id);
                  const commentsOpen = activeCommentPackId === pack.id;
                  const bestScore = bestPackScores.get(pack.id);

                  return (
                    <article
                      key={pack.id}
                      className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between"
                    >
                      <div>
                        <p className="text-xs text-slate-500 mb-2">
                          {pack.discipline.toUpperCase()} · {pack.difficulty} · {pack.questions.length} Qs ·{' '}
                          {pack.estimatedMinutes} min
                          {pack.questions.some((q) => q.mechanic && q.mechanic !== 'choice') ? ' · Interactive Tiles' : ''}
                          {pack.authorHandle ? ` · by @${pack.authorHandle}` : ''}
                        </p>
                        {bestScore !== undefined && (
                          <p className="text-xs font-mono-tabular font-semibold text-[#059669] mb-1">
                            Completed · Best {bestScore.toLocaleString()} pts
                          </p>
                        )}
                        {pack.remixedFromTitle && (
                          <p className="text-[11px] font-medium text-[#2563EB] mb-1">
                            Remixed from {pack.remixedFromTitle}
                          </p>
                        )}
                        <h2 className="font-display text-xl font-bold text-slate-900 mb-2">
                          {pack.title}
                        </h2>
                        <p className="text-sm text-slate-600 leading-relaxed mb-5">{pack.subtitle}</p>
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleUpvotePack(pack.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-mono-tabular font-semibold transition-colors ${
                                hasUpvoted
                                  ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                              {stats.upvoterIds.length}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveCommentPackId(commentsOpen ? null : pack.id);
                                setCommentText('');
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-mono-tabular font-semibold transition-colors ${
                                commentsOpen
                                  ? 'border-slate-900 bg-slate-900 text-white'
                                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              {stats.comments.length}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRemixSourcePack(pack);
                                setPackBuilderOpen(true);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold transition-colors"
                              title="Remix & customize this pack"
                            >
                              <GitFork className="w-3.5 h-3.5" />
                              Remix
                            </button>
                            {pack.isCustom && pack.authorHandle === currentPlayer.handle && (
                              confirmDeletePackId === pack.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={deletingPackId === pack.id}
                                    onClick={() => handleDeleteCustomPack(pack.id)}
                                    className="px-2 py-1 rounded-md bg-[#DC2626] text-white text-[11px] font-semibold hover:bg-red-700 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    {deletingPackId === pack.id ? 'Deleting...' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeletePackId(null)}
                                    className="px-2 py-1 rounded-md border border-slate-200 text-slate-600 text-[11px] font-semibold hover:bg-slate-50"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePackId(pack.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-slate-500 hover:text-[#DC2626] hover:border-red-200 transition-colors"
                                  title="Delete your custom pack"
                                  aria-label={`Delete ${pack.title}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}
                          </div>
                          <span className="font-mono-tabular">{stats.playCount} plays</span>
                        </div>

                        {commentsOpen && (
                          <div className="pt-3 border-t border-slate-200 space-y-2.5">
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                handleAddPackComment(pack.id);
                              }}
                              className="flex gap-2"
                            >
                              <input
                                type="text"
                                value={commentText}
                                onChange={(e) => setCommentText(e.target.value)}
                                placeholder="Add a tip or review..."
                                maxLength={240}
                                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#2563EB]"
                              />
                              <button
                                type="submit"
                                disabled={commentSubmitting || commentText.trim().length < 2}
                                className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                              >
                                Post
                              </button>
                            </form>
                            {stats.comments.length === 0 ? (
                              <p className="text-xs text-slate-500">No comments yet — share your take.</p>
                            ) : (
                              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                                {stats.comments.map((c) => (
                                  <div key={c.id} className="text-xs bg-slate-50 rounded-lg p-2 border border-slate-200">
                                    <p className="font-semibold text-slate-900">@{c.handle}</p>
                                    <p className="text-slate-600 mt-0.5 leading-snug">{c.text}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => startPack(pack)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                            >
                              <Play className="w-3.5 h-3.5" />
                              Play Round
                            </button>
                            <button
                              type="button"
                              disabled={openingLivePackId === pack.id}
                              onClick={async () => {
                                if (openingLivePackId) return;
                                setArenaLiveError('');
                                setOpeningLivePackId(pack.id);
                                try {
                                  const err = await handleCreateLiveRoom(pack, 'duel', false);
                                  if (err) setArenaLiveError(err);
                                } finally {
                                  setOpeningLivePackId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
                              title="Open a live WebSocket 1v1 lobby for this pack"
                            >
                              <Swords className="w-3.5 h-3.5" />
                              {openingLivePackId === pack.id ? 'Opening...' : 'Live 1v1'}
                            </button>
                          </div>
                          <span className="font-mono-tabular text-xs font-medium text-slate-500 whitespace-nowrap">
                            Up to {pack.basePoints} pts
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : activeTab === 'duels' ? (
          <DuelsView
            duels={duels}
            allPacks={allPacks}
            currentPlayer={currentPlayer}
            sessionToken={sessionToken}
            onStartDuelChallenge={(duel) => {
              const pack = getPackById(duel.packId, customPacks, aiDailyEditions);
              if (pack) startPack(pack, duel);
            }}
            onPlayPackToCreateDuel={(pack) => startPack(pack, null, false)}
            onCreateLiveRoom={handleCreateLiveRoom}
            onJoinLiveRoom={handleJoinLiveRoom}
            onMatchedLiveRoom={handleMatchedLiveRoom}
            onOpenPackBuilder={() => {
              setRemixSourcePack(null);
              setPackBuilderOpen(true);
            }}
            onLookupCode={handleLookupDuelCode}
          />
        ) : activeTab === 'squads' ? (
          <SquadsView
            squads={squads}
            squadWars={squadWars}
            allPacks={allPacks}
            players={leaderboard}
            currentPlayer={currentPlayer}
            onCreateSquad={handleCreateSquad}
            onJoinSquad={handleJoinSquad}
            onLeaveSquad={handleLeaveSquad}
            onPostSquadMessage={handlePostSquadMessage}
            onTogglePinMessage={handleTogglePinSquadMessage}
            onDeclareWar={handleDeclareSquadWar}
            onResolveWar={handleResolveSquadWar}
            onPlayWarPack={(packId) => {
              const pack = getPackById(packId, customPacks, aiDailyEditions);
              if (pack) startPack(pack);
            }}
            onSelectPlayer={(p) => {
              setInspectedPlayer(p);
              setActiveTab('profile');
            }}
          />
        ) : activeTab === 'leaderboard' ? (
          <LeaderboardView
            players={leaderboard}
            currentPlayer={currentPlayer}
            tournament={
              tournament ?? {
                id: 'tournament-w48',
                title: 'Autumn Logic & Lexicon Open',
                subtitle: 'Weekly 5-question Grand Championship bracket.',
                packId: 'pack-mixed-blitz',
                weekLabel: 'Week 48',
                endDateLabel: 'Ends Tonight',
                prizeBadgeId: 'weekly-champion',
                entries: [],
              }
            }
            onSelectPlayer={(p) => {
              setInspectedPlayer(p);
              setActiveTab('profile');
            }}
            onToggleFriend={handleToggleFriend}
            onPlayTournament={(packId) => {
              const pack = getPackById(packId, customPacks, aiDailyEditions);
              if (pack) startPack(pack);
            }}
          />
        ) : (
          <ProfileView
            player={inspectedPlayer || currentPlayer}
            viewer={currentPlayer}
            customPacks={customPacks}
            aiDailyEditions={aiDailyEditions}
            isOwnProfile={!inspectedPlayer || inspectedPlayer.id === currentPlayer.id}
            globalRank={
              inspectedPlayer
                ? leaderboard.findIndex((p) => p.id === inspectedPlayer.id) + 1 || 1
                : currentRank
            }
            onBack={
              inspectedPlayer && inspectedPlayer.id !== currentPlayer.id
                ? () => {
                    setInspectedPlayer(null);
                    setActiveTab('leaderboard');
                  }
                : undefined
            }
            onToggleFriend={handleToggleFriend}
            onToggleBookmark={handleToggleBookmark}
            onSaveProfile={handleSaveProfile}
            onEquipTitle={handleEquipTitle}
            onSetPasskey={handleSetPasskey}
            onSignIn={handleSignIn}
            onUseShield={handleUseShield}
            onLaunchAdaptiveDrill={handleLaunchAdaptiveDrill}
            onPlayPack={(pack) => startPack(pack)}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>WitCraft · Daily Riddles, IQ Matrices &amp; English Mastery</span>
          <div className="flex items-center gap-6">
            <button
              onClick={() => {
                clearActiveModes();
                setActiveTab('daily');
              }}
              className="hover:text-slate-900"
            >
              Daily Edition
            </button>
            <button
              onClick={() => {
                clearActiveModes();
                setActiveTab('duels');
              }}
              className="hover:text-slate-900"
            >
              Friend Duels
            </button>
            <button
              onClick={() => {
                clearActiveModes();
                setActiveTab('leaderboard');
              }}
              className="hover:text-slate-900"
            >
              Rankings
            </button>
          </div>
        </div>
      </footer>

      {dailyShareModalOpen && (
        <ShareResultModal
          payload={dailySharePayload}
          onClose={() => setDailyShareModalOpen(false)}
        />
      )}

      {packBuilderOpen && (
        <PackBuilderModal
          initialPack={remixSourcePack}
          onClose={() => {
            setPackBuilderOpen(false);
            setRemixSourcePack(null);
          }}
          onPublishPack={handlePublishCustomPack}
          onGenerateAiPack={handleGenerateAiPack}
        />
      )}

      <OfflineIndicator queuedCount={queuedOfflineAttempts.length} />
    </div>
  );
}
