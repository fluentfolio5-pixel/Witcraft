import {
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Lock,
  Play,
  Radio,
  RotateCcw,
  Timer,
  Trophy,
  Unlock,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { wsUrl } from '../utils/api.ts';
import {
  ChallengePack,
  LiveDuelRoom,
  PartyReactionEvent,
  PartyReactionKey,
  PlayerProfile,
} from '../types.ts';
import { buildShareEmojiGrid } from '../utils/shareCard.ts';
import { soundEngine } from '../utils/sound.ts';
import { AvatarBadge } from './AvatarBadge.tsx';
import { TactilePuzzleWidget } from './TactilePuzzleWidget.tsx';
import { MatrixCellSvg, VisualMatrixGrid } from './VisualMatrixTile.tsx';

const REACTION_OPTIONS: { key: PartyReactionKey; emoji: string; label: string }[] = [
  { key: 'clap', emoji: '👏', label: 'Clap' },
  { key: 'fire', emoji: '🔥', label: 'Sharp' },
  { key: 'brain', emoji: '🧠', label: 'Big Brain' },
  { key: 'gg', emoji: '🤝', label: 'GG' },
];

interface LiveDuelRoomViewProps {
  roomCode: string;
  pack: ChallengePack;
  currentPlayer: PlayerProfile;
  sessionToken?: string;
  initialSpectate?: boolean;
  onExit: () => void;
  onSyncProfile: () => void;
}

export function LiveDuelRoomView({
  roomCode,
  pack,
  currentPlayer,
  sessionToken = '',
  initialSpectate = false,
  onExit,
  onSyncProfile,
}: LiveDuelRoomViewProps) {
  const [room, setRoom] = useState<LiveDuelRoom | null>(null);
  const [wsError, setWsError] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedSpectate, setCopiedSpectate] = useState(false);

  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [localScore, setLocalScore] = useState(0);
  const [localCorrect, setLocalCorrect] = useState(0);
  const [localGrid, setLocalGrid] = useState<boolean[]>([]);
  const [reactions, setReactions] = useState<PartyReactionEvent[]>([]);
  const [questionSecondsLeft, setQuestionSecondsLeft] = useState<number | null>(null);
  const lastRoundRef = useRef<number>(1);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!sessionToken) return;
    let active = true;
    let reconnectTimer: number | undefined;

    const connect = () => {
      if (!active) return;
      const tokenParam = `&token=${encodeURIComponent(sessionToken)}`;
      const socketUrl = wsUrl(
        `/ws/duels?room=${encodeURIComponent(roomCode)}&playerId=${encodeURIComponent(currentPlayer.id)}&spectate=${initialSpectate ? '1' : '0'}${tokenParam}`,
      );
      const ws = new WebSocket(socketUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type: string;
            room?: LiveDuelRoom;
            message?: string;
            event?: PartyReactionEvent;
          };
          if (msg.type === 'room:state' && msg.room) {
            if (msg.room.roundNumber !== lastRoundRef.current) {
              lastRoundRef.current = msg.room.roundNumber;
              setQuestionIndex(0);
              setSelectedOption(null);
              setRevealed(false);
              setLocalScore(0);
              setLocalCorrect(0);
              setLocalGrid([]);
              setQuestionSecondsLeft(null);
            }
            setRoom(msg.room);
            setWsError('');
            if (msg.room.status === 'finished') {
              onSyncProfile();
            }
          } else if (msg.type === 'room:reaction' && msg.event) {
            const incoming = msg.event;
            setReactions((prev) => [incoming, ...prev].slice(0, 5));
          } else if (msg.type === 'room:error') {
            setWsError(msg.message || 'Live room error');
          }
        } catch {
          // Ignore invalid messages
        }
      };

      ws.onclose = () => {
        if (active) {
          reconnectTimer = window.setTimeout(connect, 1800);
        }
      };
    };

    connect();
    return () => {
      active = false;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [currentPlayer.id, initialSpectate, onSyncProfile, roomCode, sessionToken]);

  // Prune reactions older than 5.5s
  useEffect(() => {
    if (reactions.length === 0) return;
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - 5500;
      setReactions((prev) => prev.filter((r) => r.createdAt > cutoff));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [reactions.length]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}/?live=${roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopySpectate = async () => {
    const url = `${window.location.origin}/?live=${roomCode}&spectate=1`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSpectate(true);
      setTimeout(() => setCopiedSpectate(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const selfParticipant = room?.participants.find((p) => p.playerId === currentPlayer.id);
  const connectedSpectators = (room?.spectators ?? []).filter((s) => s.connected);
  const isSpectator = Boolean(!selfParticipant && room?.spectators?.some((s) => s.playerId === currentPlayer.id));
  const isHost = Boolean(room && room.hostPlayerId === currentPlayer.id);
  const timerLimit = room?.questionTimerSeconds ?? 0;
  const currentQuestion = pack.questions[questionIndex];

  const handleSelectOption = useCallback((idx: number) => {
    if (!room || room.status !== 'active' || revealed || !currentQuestion || selfParticipant?.finished) return;
    setSelectedOption(idx);
    setRevealed(true);

    const isCorrect = idx === currentQuestion.correctIndex;
    if (isCorrect) {
      soundEngine.playCorrect();
    } else {
      soundEngine.playWrong();
    }

    const nextScore = localScore + (isCorrect ? currentQuestion.points : 0);
    const nextCorrect = localCorrect + (isCorrect ? 1 : 0);
    const nextGrid = [...localGrid, isCorrect];
    const isLast = questionIndex + 1 >= pack.questions.length;

    setLocalScore(nextScore);
    setLocalCorrect(nextCorrect);
    setLocalGrid(nextGrid);

    sendWs({
      type: 'room:progress',
      currentIndex: isLast ? pack.questions.length : questionIndex + 1,
      score: nextScore,
      correctCount: nextCorrect,
      resultsGrid: nextGrid,
      finished: isLast,
      answer: {
        questionId: currentQuestion.id,
        chosenIndex: idx,
      },
    });

    if (isLast) {
      soundEngine.playVictory();
    }
  }, [currentQuestion, localCorrect, localGrid, localScore, pack.questions.length, questionIndex, revealed, room, selfParticipant?.finished, sendWs]);

  const handleSubmitTactile = useCallback((isCorrect: boolean, chosenLabel = '') => {
    if (!room || room.status !== 'active' || revealed || !currentQuestion || selfParticipant?.finished) return;
    setSelectedOption(isCorrect ? currentQuestion.correctIndex : -1);
    setRevealed(true);

    if (isCorrect) {
      soundEngine.playCorrect();
    } else {
      soundEngine.playWrong();
    }

    const nextScore = localScore + (isCorrect ? currentQuestion.points : 0);
    const nextCorrect = localCorrect + (isCorrect ? 1 : 0);
    const nextGrid = [...localGrid, isCorrect];
    const isLast = questionIndex + 1 >= pack.questions.length;

    setLocalScore(nextScore);
    setLocalCorrect(nextCorrect);
    setLocalGrid(nextGrid);

    sendWs({
      type: 'room:progress',
      currentIndex: isLast ? pack.questions.length : questionIndex + 1,
      score: nextScore,
      correctCount: nextCorrect,
      resultsGrid: nextGrid,
      finished: isLast,
      answer: {
        questionId: currentQuestion.id,
        chosenLabel,
      },
    });

    if (isLast) {
      soundEngine.playVictory();
    }
  }, [currentQuestion, localCorrect, localGrid, localScore, pack.questions.length, questionIndex, revealed, room, selfParticipant?.finished, sendWs]);

  // Per-question host countdown timer when timerLimit > 0
  useEffect(() => {
    if (!room || room.status !== 'active' || isSpectator || selfParticipant?.finished || timerLimit <= 0 || revealed) {
      setQuestionSecondsLeft(null);
      return;
    }
    setQuestionSecondsLeft(timerLimit);
    const id = window.setInterval(() => {
      setQuestionSecondsLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isSpectator, questionIndex, revealed, room?.status, selfParticipant?.finished, timerLimit]);

  useEffect(() => {
    if (questionSecondsLeft === 0 && !revealed && room?.status === 'active' && !isSpectator && !selfParticipant?.finished && currentQuestion) {
      if (currentQuestion.mechanic && currentQuestion.mechanic !== 'choice') {
        handleSubmitTactile(false);
      } else {
        handleSelectOption(-1);
      }
    }
  }, [currentQuestion, handleSelectOption, handleSubmitTactile, isSpectator, questionSecondsLeft, revealed, room?.status, selfParticipant?.finished]);

  const handleSendReaction = (reaction: PartyReactionKey) => {
    soundEngine.playTick();
    sendWs({ type: 'room:reaction', reaction });
  };

  const handleAdvance = () => {
    if (!revealed || questionIndex + 1 >= pack.questions.length) return;
    soundEngine.playTick();
    setQuestionIndex((p) => p + 1);
    setSelectedOption(null);
    setRevealed(false);
  };

  if (wsError) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <p className="font-display text-2xl font-bold text-slate-900 mb-2">Live Duel Unavailable</p>
          <p className="text-sm text-slate-600 mb-6">{wsError}</p>
          <button
            onClick={onExit}
            className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
          >
            Back to Duels
          </button>
        </div>
      </section>
    );
  }

  if (!room) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-12 text-center">
        <p className="font-display text-2xl font-bold text-slate-900 mb-2">
          Connecting to Live Arena {roomCode}...
        </p>
        <p className="text-sm text-slate-500">Synchronizing WebSocket room state</p>
      </section>
    );
  }

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center justify-between gap-4 mb-6">
        <button
          onClick={onExit}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Leave Live Room
        </button>

        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-tabular">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#059669]">
            <Radio className="w-3.5 h-3.5" />
            LIVE · {room.roomCode}
          </span>
          {isSpectator && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#2563EB]">
              <Eye className="w-3.5 h-3.5" />
              Spectating
            </span>
          )}
          <button
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50"
          >
            {copiedInvite ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedInvite ? 'Invite Copied' : 'Copy Room Link'}
          </button>
          <button
            onClick={handleCopySpectate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50"
          >
            {copiedSpectate ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Eye className="w-3.5 h-3.5" />}
            {copiedSpectate ? 'Watch Link Copied' : 'Spectate Link'}
          </button>
        </div>
      </div>

      {/* Live Multi-Player Progress Board */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <p className="text-xs text-slate-500">
              {pack.title} · {room.mode === 'party' ? 'Party Lobby' : room.isRanked ? 'Ranked 1v1 Elo' : '1v1 Live Duel'} · Round {room.roundNumber}
            </p>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Live Standings ({room.participants.length}/{room.maxPlayers} players
              {connectedSpectators.length > 0 ? ` · ${connectedSpectators.length} watching` : ''})
            </h2>
          </div>
          <span className="font-mono-tabular text-xs font-semibold text-slate-600">
            Status: {room.status.toUpperCase()}
          </span>
        </div>

        <div className="space-y-3">
          {[...room.participants]
            .sort((a, b) => {
              if (b.score !== a.score) return b.score - a.score;
              return (a.finishTimeMs ?? 999999) - (b.finishTimeMs ?? 999999);
            })
            .map((p, rankIdx) => {
              const pct = Math.round((p.currentIndex / pack.questions.length) * 100);
              const isWinner = room.status === 'finished' && room.winnerId === p.playerId;
              return (
                <div
                  key={p.playerId}
                  className={`p-3 rounded-xl border ${
                    isWinner ? 'border-[#059669] bg-[#ECFDF5]/60' : 'border-slate-200 bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono-tabular text-xs font-bold text-slate-500 w-5">
                        #{rankIdx + 1}
                      </span>
                      <AvatarBadge avatarId={p.avatarId} size="sm" alt={p.displayName} />
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {p.displayName} {p.playerId === currentPlayer.id ? '(You)' : ''}
                      </span>
                      <span className="text-xs text-slate-500">
                        {p.isBot ? `Sparring · ${p.botTier ?? 'tactician'} · ` : ''}
                        {!p.connected
                          ? 'Disconnected'
                          : room.status === 'waiting'
                            ? p.ready
                              ? 'Ready'
                              : 'Waiting'
                            : p.finished
                              ? 'Finished'
                              : `Q ${Math.min(pack.questions.length, p.currentIndex + 1)}/${pack.questions.length}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono-tabular text-xs shrink-0">
                      <span>{buildShareEmojiGrid(p.resultsGrid)}</span>
                      <span className="font-semibold text-[#2563EB]">{p.score} pts</span>
                      {p.isBot && isHost && room.status === 'waiting' && (
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'room:remove_bot', botPlayerId: p.playerId })}
                          className="p-1 rounded text-slate-400 hover:text-[#DC2626] hover:bg-white transition-colors"
                          aria-label={`Remove ${p.displayName}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB] transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Host Round Controls + Live Reactions Strip */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 mb-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
              <Timer className="w-3.5 h-3.5 text-[#2563EB]" />
              Question Timer:
            </span>
            {isHost && room.status === 'waiting' ? (
              <div className="inline-flex items-center gap-1">
                {([0, 15, 30] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => sendWs({ type: 'room:host_controls', questionTimerSeconds: sec })}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono-tabular font-semibold border transition-colors ${
                      timerLimit === sec
                        ? 'border-[#2563EB] bg-[#2563EB] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {sec === 0 ? 'Unlimited' : `${sec}s`}
                  </button>
                ))}
              </div>
            ) : (
              <span className="font-mono-tabular font-semibold text-slate-900">
                {timerLimit === 0 ? 'Unlimited' : `${timerLimit}s per question`}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {isHost ? (
              <button
                type="button"
                onClick={() => sendWs({ type: 'room:host_controls', roomLocked: !room.roomLocked })}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md border font-semibold transition-colors ${
                  room.roomLocked
                    ? 'border-amber-400 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {room.roomLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                {room.roomLocked ? 'Room Locked (Spectators Only)' : 'Open Player Seats'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                {room.roomLocked ? <Lock className="w-3.5 h-3.5 text-amber-600" /> : <Unlock className="w-3.5 h-3.5 text-[#059669]" />}
                {room.roomLocked ? 'Seats Locked' : 'Open Seats'}
              </span>
            )}
          </div>
        </div>

        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 mr-1">Cheer:</span>
            {REACTION_OPTIONS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSendReaction(item.key)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-slate-800 hover:border-[#2563EB] hover:bg-white transition-colors"
              >
                <span aria-hidden="true">{item.emoji}</span>
                {item.label}
              </button>
            ))}
          </div>

          {reactions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {reactions.slice(0, 3).map((ev) => {
                const meta = REACTION_OPTIONS.find((r) => r.key === ev.reaction);
                return (
                  <span
                    key={ev.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-medium"
                  >
                    <span>{meta?.emoji ?? '👏'}</span>
                    <span>@{ev.handle}</span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Spectator Roster Strip */}
      {connectedSpectators.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Eye className="w-4 h-4 text-[#2563EB]" />
            <span className="font-semibold text-slate-900">
              Spectator Gallery ({connectedSpectators.length}):
            </span>
            <span>{connectedSpectators.map((s) => `@${s.handle}`).join(', ')}</span>
          </div>
        </div>
      )}

      {/* Phase: Waiting / Countdown */}
      {(room.status === 'waiting' || room.status === 'countdown') && (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          {room.status === 'countdown' ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-slate-500">All Players Ready</p>
              <p className="font-mono-tabular text-6xl font-bold text-[#2563EB]">
                {room.countdownValue}
              </p>
              <p className="text-sm text-slate-600">Match starting simultaneously...</p>
              {!isSpectator && selfParticipant?.ready && (
                <button
                  type="button"
                  onClick={() => sendWs({ type: 'room:ready', ready: false })}
                  className="mt-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Cancel Ready
                </button>
              )}
            </div>
          ) : isSpectator ? (
            <div className="max-w-lg mx-auto space-y-5">
              <Eye className="w-8 h-8 text-[#2563EB] mx-auto" />
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Watching Lobby as Spectator
              </h1>
              <p className="text-sm text-slate-600">
                You are tuned into room <span className="font-mono-tabular font-semibold text-slate-900">{room.roomCode}</span>. Watch the race live when players lock Ready, or claim an open player seat below.
              </p>
              {room.roomLocked ? (
                <p className="text-xs font-semibold text-amber-700">
                  The room host has locked player seats — you can watch and send cheers from the Spectator Gallery.
                </p>
              ) : (
                room.participants.length < room.maxPlayers && (
                  <button
                    onClick={() => sendWs({ type: 'room:join_seat' })}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
                  >
                    Take Open Player Seat ({room.participants.length}/{room.maxPlayers})
                  </button>
                )
              )}
            </div>
          ) : (
            <div className="max-w-lg mx-auto space-y-5">
              <Users className="w-8 h-8 text-[#2563EB] mx-auto" />
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Waiting for Challengers
              </h1>
              <p className="text-sm text-slate-600">
                Share room code <span className="font-mono-tabular font-semibold text-slate-900">{room.roomCode}</span> or copy the room/spectate links above. Once two players click Ready, the countdown begins automatically.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  onClick={() => sendWs({ type: 'room:ready', ready: !selfParticipant?.ready })}
                  className={`px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                    selfParticipant?.ready
                      ? 'border border-slate-300 bg-slate-100 text-slate-800'
                      : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                  }`}
                >
                  {selfParticipant?.ready ? 'Cancel Ready' : 'I Am Ready'}
                </button>

                {room.hostPlayerId === currentPlayer.id && (
                  <button
                    onClick={() => sendWs({ type: 'room:start' })}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
                  >
                    <Play className="w-4 h-4" />
                    Start Immediately
                  </button>
                )}

                {room.participants.length > 1 && (
                  <button
                    onClick={() => sendWs({ type: 'room:switch_to_spectator' })}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
                  >
                    <Eye className="w-4 h-4" />
                    Watch as Spectator
                  </button>
                )}
              </div>

              {isHost && room.participants.length < room.maxPlayers && (
                <div className="pt-5 mt-5 border-t border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Bot className="w-4 h-4 text-[#2563EB]" />
                    <span>No opponent handy? Add a live sparring bot</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {(
                      [
                        { tier: 'standard', label: 'Standard Bot (~65%)' },
                        { tier: 'tactician', label: 'Tactician Bot (~80%)' },
                        { tier: 'grandmaster', label: 'Grandmaster Bot (~92%)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.tier}
                        type="button"
                        onClick={() => sendWs({ type: 'room:add_bot', tier: opt.tier })}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-[#F8FAFC] text-xs font-semibold text-slate-800 hover:border-[#2563EB] hover:bg-white transition-colors"
                      >
                        + {opt.label}
                      </button>
                    ))}
                  </div>
                  {room.isRanked && (
                    <p className="text-[11px] text-slate-500">
                      Adding a bot switches this room to unranked practice so Ranked Elo stays fair.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Spectator Live Broadcast View while match is active */}
      {room.status === 'active' && isSpectator && (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <Eye className="w-8 h-8 text-[#2563EB] mx-auto mb-3" />
          <h2 className="font-display text-2xl font-bold text-slate-900 mb-2">
            Live Match in Progress
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            {room.participants.filter((x) => !x.finished).length} of {room.participants.length} challengers are actively solving <span className="font-semibold text-slate-900">{pack.title}</span>. Question standings update in real time above, and the full answer breakdown unlocks as soon as the round concludes.
          </p>
        </div>
      )}

      {/* Phase: Active Question */}
      {room.status === 'active' && currentQuestion && !isSpectator && !selfParticipant?.finished && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
            <span>
              Question {questionIndex + 1} of {pack.questions.length} · {currentQuestion.discipline.toUpperCase()}
            </span>
            <div className="flex items-center gap-3 font-mono-tabular font-semibold">
              {questionSecondsLeft !== null && (
                <span className={questionSecondsLeft <= 5 ? 'text-[#DC2626]' : 'text-[#2563EB]'}>
                  {questionSecondsLeft}s left
                </span>
              )}
              <span className="text-slate-800">{currentQuestion.points} pts</span>
            </div>
          </div>

          <h2 className="font-display text-2xl font-bold text-slate-900 mb-6 text-balance">
            {currentQuestion.prompt}
          </h2>

          {currentQuestion.visualMatrix && (
            <div className="mb-6">
              <VisualMatrixGrid matrix={currentQuestion.visualMatrix} />
            </div>
          )}

          {currentQuestion.mechanic && currentQuestion.mechanic !== 'choice' ? (
            <TactilePuzzleWidget
              key={currentQuestion.id}
              question={currentQuestion}
              revealed={revealed}
              onSubmitAnswer={(isCorrect, chosenLabel) => handleSubmitTactile(isCorrect, chosenLabel)}
            />
          ) : (
            <div
              className={
                currentQuestion.visualMatrix
                  ? 'grid grid-cols-2 sm:grid-cols-4 gap-3'
                  : 'grid grid-cols-1 gap-3'
              }
            >
              {currentQuestion.options.map((opt, idx) => {
                const isSelected = selectedOption === idx;
                const isRight = idx === currentQuestion.correctIndex;
                let stateClasses = 'border-slate-200 bg-white hover:border-[#2563EB] hover:bg-slate-50';
                if (revealed) {
                  if (isRight) stateClasses = 'border-[#059669] bg-[#ECFDF5]';
                  else if (isSelected) stateClasses = 'border-[#DC2626] bg-[#FEF2F2]';
                  else stateClasses = 'border-slate-200 bg-slate-50 opacity-60';
                }
                const visualOption = currentQuestion.visualMatrix?.optionVisuals[idx];

                return (
                  <button
                    key={idx}
                    onClick={() => handleSelectOption(idx)}
                    disabled={revealed}
                    className={`text-left p-4 rounded-xl border transition-colors ${stateClasses}`}
                  >
                    {visualOption ? (
                      <div className="flex flex-col items-center gap-2">
                        <MatrixCellSvg cell={visualOption} size={70} />
                        <span className="font-mono-tabular text-xs font-semibold">{opt}</span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-medium text-slate-900">{opt}</span>
                        {revealed && isRight && <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />}
                        {revealed && isSelected && !isRight && <XCircle className="w-4 h-4 text-[#DC2626] shrink-0" />}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {revealed && questionIndex + 1 < pack.questions.length && (
            <div className="mt-6 pt-4 border-t border-slate-200 flex justify-end">
              <button
                onClick={handleAdvance}
                className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
              >
                Next Question
              </button>
            </div>
          )}
        </div>
      )}

      {/* Waiting on opponent to finish */}
      {room.status === 'active' && selfParticipant?.finished && (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <p className="font-display text-2xl font-bold text-slate-900 mb-2">
            You Finished — {localScore} pts
          </p>
          <p className="text-sm text-slate-600">
            Waiting for your opponent to complete the remaining questions...
          </p>
        </div>
      )}

      {/* Phase: Finished */}
      {room.status === 'finished' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center">
          <Trophy className="w-10 h-10 text-amber-600 mx-auto mb-3" />
          <h2 className="font-display text-3xl font-bold text-slate-900 mb-2">
            {room.winnerId === currentPlayer.id
              ? `${room.mode === 'party' ? 'Party' : 'Live Duel'} Victory (+150 Bonus)`
              : room.winnerId === 'tie'
                ? 'Dead-Heat Tie'
                : `${room.mode === 'party' ? 'Party Round' : 'Live Duel'} Complete`}
          </h2>
          <p className="text-sm text-slate-600 mb-6">
            {room.isRanked && room.eloDeltaByPlayer && room.eloDeltaByPlayer[currentPlayer.id] !== undefined
              ? `Ranked Elo Update: ${room.eloDeltaByPlayer[currentPlayer.id] >= 0 ? '+' : ''}${room.eloDeltaByPlayer[currentPlayer.id]} Elo (${currentPlayer.eloRating} Elo total).`
              : room.mode === 'party' && room.participants.length >= 3
                ? 'Top 3 podium finishers earn the Party Podium badge and bonus points.'
                : 'Final standings have been synced to all participants’ profiles and the global leaderboard.'}
          </p>

          {/* Podium Top 3 */}
          {room.participants.length >= 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6 text-left max-w-2xl mx-auto">
              {[...room.participants]
                .sort((a, b) =>
                  b.score !== a.score ? b.score - a.score : (a.finishTimeMs ?? 999999) - (b.finishTimeMs ?? 999999),
                )
                .slice(0, 3)
                .map((finisher, idx) => {
                  const eloDelta = room.eloDeltaByPlayer?.[finisher.playerId];
                  return (
                    <div
                      key={finisher.playerId}
                      className={`p-3.5 rounded-xl border ${
                        idx === 0 ? 'border-amber-400 bg-amber-50/60' : 'border-slate-200 bg-[#F8FAFC]'
                      }`}
                    >
                      <p className="font-mono-tabular text-xs font-bold text-slate-500 mb-1">
                        {idx === 0 ? '1st Place' : idx === 1 ? '2nd Place' : '3rd Place'}
                      </p>
                      <p className="text-sm font-semibold text-slate-900 truncate">{finisher.displayName}</p>
                      <p className="font-mono-tabular text-xs font-semibold text-[#2563EB] mt-1">
                        {finisher.score} pts · {finisher.correctCount}/{pack.questions.length}
                      </p>
                      {eloDelta !== undefined && (
                        <p
                          className={`font-mono-tabular text-xs font-semibold mt-1 ${
                            eloDelta >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'
                          }`}
                        >
                          {eloDelta >= 0 ? `+${eloDelta}` : eloDelta} Elo
                        </p>
                      )}
                    </div>
                  );
                })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isSpectator && (
              <button
                onClick={() => sendWs({ type: 'room:rematch_vote' })}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  room.rematchVotes.includes(currentPlayer.id)
                    ? 'bg-slate-900 text-white'
                    : 'bg-[#059669] text-white hover:bg-emerald-700'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                {(() => {
                  const humanDenom = Math.max(
                    1,
                    Math.min(2, room.participants.filter((x) => x.connected && !x.isBot).length),
                  );
                  return `Vote Rematch (${room.rematchVotes.length}/${humanDenom})`;
                })()}
              </button>
            )}
            <button
              onClick={onExit}
              className="px-5 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50"
            >
              Return to Duel Lobby
            </button>
          </div>

          {/* Post-Match Question-by-Question Room Breakdown */}
          <div className="mt-8 pt-6 border-t border-slate-200 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="font-display text-xl font-bold text-slate-900">
                Post-Match Question Breakdown
              </h3>
              <span className="text-xs text-slate-500">
                Per-question room accuracy across {room.participants.length} player{room.participants.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="divide-y divide-slate-200">
              {pack.questions.map((q, qIdx) => {
                const solvers = room.participants.filter((p) => p.resultsGrid[qIdx] === true);
                const solvePct =
                  room.participants.length > 0
                    ? Math.round((solvers.length / room.participants.length) * 100)
                    : 0;
                const selfOutcome = selfParticipant?.resultsGrid[qIdx];

                return (
                  <div key={q.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900 flex-1">
                        {qIdx + 1}. {q.prompt}
                      </p>
                      <div className="flex items-center gap-3 font-mono-tabular text-xs shrink-0">
                        <span className="text-slate-600">
                          {solvers.length}/{room.participants.length} solved ({solvePct}%)
                        </span>
                        {selfOutcome !== undefined && (
                          <span className={`font-semibold ${selfOutcome ? 'text-[#059669]' : 'text-[#DC2626]'}`}>
                            {selfOutcome ? 'You Solved' : 'You Missed'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#059669] transition-all"
                        style={{ width: `${solvePct}%` }}
                      />
                    </div>

                    <p className="text-xs text-slate-600">
                      Answer: <span className="font-semibold text-slate-900">{q.options[q.correctIndex]}</span>
                      {' — '}
                      {q.explanation}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      {room.participants.map((p) => {
                        const hit = p.resultsGrid[qIdx];
                        return (
                          <span
                            key={p.playerId}
                            className={`inline-flex items-center gap-1 font-medium ${
                              hit === true
                                ? 'text-[#059669]'
                                : hit === false
                                  ? 'text-[#DC2626]'
                                  : 'text-slate-400'
                            }`}
                          >
                            {hit === true ? '✓' : hit === false ? '×' : '·'} @{p.handle}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
