import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  HelpCircle,
  RotateCcw,
  Share2,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ChallengePack, FriendDuel, PlayerProfile, SubmittedAnswerRecord } from '../types.ts';
import { apiUrl } from '../utils/api.ts';
import { buildShareEmojiGrid, ShareCardPayload } from '../utils/shareCard.ts';
import { soundEngine } from '../utils/sound.ts';
import { AvatarBadge } from './AvatarBadge.tsx';
import { ShareResultModal } from './ShareResultModal.tsx';
import { TactilePuzzleWidget } from './TactilePuzzleWidget.tsx';
import { MatrixCellSvg, VisualMatrixGrid } from './VisualMatrixTile.tsx';

interface QuizRunnerProps {
  pack: ChallengePack;
  player: PlayerProfile;
  sessionToken?: string;
  activeDuel?: FriendDuel | null;
  onExit: () => void;
  onToggleBookmark: (questionId: string) => Promise<void>;
  onCompleteAttempt: (result: {
    packId: string;
    packTitle: string;
    discipline: ChallengePack['discipline'];
    mode?: 'standard' | 'blitz' | 'survival';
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
  }) => Promise<void>;
  onCreateDuelFromResult: (result: {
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
  }) => Promise<FriendDuel | null>;
  onSubmitDuelResult?: (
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
  ) => Promise<FriendDuel | null>;
}

export function QuizRunner({
  pack,
  player,
  sessionToken,
  activeDuel,
  onExit,
  onToggleBookmark,
  onCompleteAttempt,
  onCreateDuelFromResult,
  onSubmitDuelResult,
}: QuizRunnerProps) {
  const [phase, setPhase] = useState<'PLAYING' | 'ROUND_SUMMARY'>('PLAYING');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [hintsShown, setHintsShown] = useState(0);
  const [totalHintsUsed, setTotalHintsUsed] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [resultsGrid, setResultsGrid] = useState<boolean[]>([]);
  const [answersLog, setAnswersLog] = useState<
    { qIndex: number; chosen: number; chosenLabel?: string; correct: boolean }[]
  >([]);
  const [earnedPoints, setEarnedPoints] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [muted, setMuted] = useState(soundEngine.muted);
  const [submitting, setSubmitting] = useState(false);
  const [completedDuel, setCompletedDuel] = useState<FriendDuel | null>(null);
  const [createdDuel, setCreatedDuel] = useState<FriendDuel | null>(null);
  const [creatingDuel, setCreatingDuel] = useState(false);
  const [duelNote, setDuelNote] = useState('');
  const [showShareModal, setShowShareModal] = useState(false);
  const [aiTips, setAiTips] = useState<Record<number, string>>({});
  const [loadingTipIdx, setLoadingTipIdx] = useState<number | null>(null);

  const handleRequestAiTip = async (qIdx: number, prompt: string, chosenAnswer: string, correctAnswer: string) => {
    if (aiTips[qIdx] || loadingTipIdx === qIdx) return;
    setLoadingTipIdx(qIdx);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
      const res = await fetch(apiUrl('/api/ai/explain'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt, chosenAnswer, correctAnswer }),
      });
      const data = await res.json();
      setAiTips((prev) => ({
        ...prev,
        [qIdx]: data.coachingTip || data.error || 'Unable to fetch coaching tip.',
      }));
    } catch {
      setAiTips((prev) => ({ ...prev, [qIdx]: 'Network error fetching coaching tip.' }));
    } finally {
      setLoadingTipIdx(null);
    }
  };

  const currentQuestion = pack.questions[questionIndex];
  const totalQuestions = pack.questions.length;
  const comboMultiplier = combo >= 3 ? 1.5 : combo === 2 ? 1.25 : 1;

  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const toggleMute = () => {
    const next = !muted;
    soundEngine.muted = next;
    setMuted(next);
  };

  const handleSelectOption = useCallback(
    (optionIdx: number) => {
      if (revealed || phase !== 'PLAYING') return;
      setSelectedOption(optionIdx);
      setRevealed(true);

      const isCorrect = optionIdx === currentQuestion.correctIndex;
      if (isCorrect) {
        soundEngine.playCorrect();
      } else {
        soundEngine.playWrong();
      }

      const nextCombo = isCorrect ? combo + 1 : 0;
      const mult = nextCombo >= 3 ? 1.5 : nextCombo === 2 ? 1.25 : 1;
      setCombo(nextCombo);
      if (nextCombo > maxCombo) setMaxCombo(nextCombo);

      const hintPenalty = hintsShown * 15;
      const questionScore = isCorrect
        ? Math.round(Math.max(20, currentQuestion.points - hintPenalty) * mult)
        : 0;

      setEarnedPoints((prev) => prev + questionScore);
      setResultsGrid((prev) => [...prev, isCorrect]);
      setAnswersLog((prev) => [...prev, { qIndex: questionIndex, chosen: optionIdx, correct: isCorrect }]);
    },
    [combo, currentQuestion, hintsShown, maxCombo, phase, questionIndex, revealed],
  );

  const handleSubmitTactile = useCallback(
    (isCorrect: boolean, chosenLabel: string) => {
      if (revealed || phase !== 'PLAYING') return;
      setSelectedOption(isCorrect ? currentQuestion.correctIndex : -1);
      setRevealed(true);

      if (isCorrect) {
        soundEngine.playCorrect();
      } else {
        soundEngine.playWrong();
      }

      const nextCombo = isCorrect ? combo + 1 : 0;
      const mult = nextCombo >= 3 ? 1.5 : nextCombo === 2 ? 1.25 : 1;
      setCombo(nextCombo);
      if (nextCombo > maxCombo) setMaxCombo(nextCombo);

      const hintPenalty = hintsShown * 15;
      const questionScore = isCorrect
        ? Math.round(Math.max(20, currentQuestion.points - hintPenalty) * mult)
        : 0;

      setEarnedPoints((prev) => prev + questionScore);
      setResultsGrid((prev) => [...prev, isCorrect]);
      setAnswersLog((prev) => [
        ...prev,
        {
          qIndex: questionIndex,
          chosen: isCorrect ? currentQuestion.correctIndex : -1,
          chosenLabel,
          correct: isCorrect,
        },
      ]);
    },
    [combo, currentQuestion, hintsShown, maxCombo, phase, questionIndex, revealed],
  );

  const handleNext = useCallback(async () => {
    if (!revealed) return;
    soundEngine.playTick();

    if (questionIndex + 1 < totalQuestions) {
      setQuestionIndex((prev) => prev + 1);
      setSelectedOption(null);
      setRevealed(false);
      setHintsShown(0);
      return;
    }

    setPhase('ROUND_SUMMARY');
    soundEngine.playVictory();
    setSubmitting(true);

    const correctCount = resultsGrid.filter(Boolean).length;
    const speedBonus = correctCount > 0 ? Math.max(0, Math.round((totalQuestions * 25 - elapsedSeconds) * 0.8)) : 0;
    const finalScore = earnedPoints + speedBonus;
    setEarnedPoints(finalScore);

    try {
      const missedIds = answersLog
        .filter((a) => !a.correct)
        .map((a) => pack.questions[a.qIndex]?.id)
        .filter((id): id is string => Boolean(id));
      const solvedIds = answersLog
        .filter((a) => a.correct)
        .map((a) => pack.questions[a.qIndex]?.id)
        .filter((id): id is string => Boolean(id));
      const submittedAnswers: SubmittedAnswerRecord[] = answersLog
        .map((a) => {
          const q = pack.questions[a.qIndex];
          if (!q) return null;
          return {
            questionId: q.id,
            chosenIndex: a.chosen,
            chosenLabel: a.chosenLabel,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      await onCompleteAttempt({
        packId: pack.id,
        packTitle: pack.title,
        discipline: pack.discipline,
        mode: 'standard',
        score: finalScore,
        correctCount,
        totalCount: totalQuestions,
        timeSeconds: Math.max(1, elapsedSeconds),
        hintsUsed: totalHintsUsed,
        maxCombo,
        resultsGrid,
        dailyId: pack.isDaily ? pack.questions[0]?.id : undefined,
        missedQuestionIds: missedIds,
        solvedQuestionIds: solvedIds,
        answers: submittedAnswers,
      });

      if (activeDuel && onSubmitDuelResult) {
        const duelOutcome = await onSubmitDuelResult(activeDuel.code, {
          score: finalScore,
          correctCount,
          totalCount: totalQuestions,
          timeSeconds: Math.max(1, elapsedSeconds),
          resultsGrid,
          answers: submittedAnswers,
        });
        if (duelOutcome) {
          setCompletedDuel(duelOutcome);
        }
      }
    } finally {
      setSubmitting(false);
    }
  }, [
    activeDuel,
    answersLog,
    earnedPoints,
    elapsedSeconds,
    maxCombo,
    onCompleteAttempt,
    onSubmitDuelResult,
    pack,
    questionIndex,
    resultsGrid,
    revealed,
    totalHintsUsed,
    totalQuestions,
  ]);

  useEffect(() => {
    const isChoiceMechanic = !currentQuestion.mechanic || currentQuestion.mechanic === 'choice';
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase !== 'PLAYING') return;
      if (isChoiceMechanic && ['1', '2', '3', '4'].includes(e.key) && !revealed) {
        const idx = Number(e.key) - 1;
        if (idx < currentQuestion.options.length) {
          handleSelectOption(idx);
        }
      } else if (e.key === 'Enter' && revealed) {
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentQuestion.mechanic, currentQuestion.options.length, handleNext, handleSelectOption, phase, revealed]);

  const handleRestart = () => {
    setPhase('PLAYING');
    setQuestionIndex(0);
    setSelectedOption(null);
    setRevealed(false);
    setHintsShown(0);
    setTotalHintsUsed(0);
    setElapsedSeconds(0);
    setResultsGrid([]);
    setAnswersLog([]);
    setEarnedPoints(0);
    setCombo(0);
    setMaxCombo(0);
    setCompletedDuel(null);
    setCreatedDuel(null);
    setDuelNote('');
  };

  const handleRevealHint = () => {
    if (!currentQuestion.hints || hintsShown >= currentQuestion.hints.length || revealed) return;
    soundEngine.playTick();
    setHintsShown((prev) => prev + 1);
    setTotalHintsUsed((prev) => prev + 1);
  };

  const handleCreateDuel = async () => {
    if (creatingDuel || createdDuel) return;
    setCreatingDuel(true);
    try {
      const submittedAnswers: SubmittedAnswerRecord[] = answersLog
        .map((a) => {
          const q = pack.questions[a.qIndex];
          if (!q) return null;
          return {
            questionId: q.id,
            chosenIndex: a.chosen,
            chosenLabel: a.chosenLabel,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      const duel = await onCreateDuelFromResult({
        packId: pack.id,
        packTitle: pack.title,
        discipline: pack.discipline,
        difficulty: pack.difficulty,
        score: earnedPoints,
        correctCount: resultsGrid.filter(Boolean).length,
        totalCount: totalQuestions,
        timeSeconds: Math.max(1, elapsedSeconds),
        resultsGrid,
        note: duelNote.trim() || undefined,
        answers: submittedAnswers,
      });
      if (duel) {
        setCreatedDuel(duel);
        setShowShareModal(true);
      }
    } finally {
      setCreatingDuel(false);
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  if (phase === 'ROUND_SUMMARY') {
    const correctCount = resultsGrid.filter(Boolean).length;
    const accuracy = Math.round((correctCount / totalQuestions) * 100);
    const sharePayload: ShareCardPayload = {
      title: pack.title,
      subtitle: activeDuel ? `Friend Duel ${activeDuel.code}` : `${pack.difficulty} Challenge`,
      handle: player.handle,
      score: earnedPoints,
      correctCount,
      totalCount: totalQuestions,
      timeSeconds: Math.max(1, elapsedSeconds),
      streak: player.currentStreak,
      resultsGrid,
      duelCode: createdDuel?.code || completedDuel?.code,
      referralHandle: player.handle,
    };

    return (
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <button
          onClick={onExit}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Arena
        </button>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">
                Round Complete · {pack.difficulty} · {pack.discipline.toUpperCase()}
              </p>
              <h1 className="font-display text-3xl font-bold text-slate-900 text-balance">
                {pack.title}
              </h1>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs font-medium text-slate-500">Total Points Earned</p>
              <p className="font-mono-tabular text-3xl font-bold text-[#2563EB]">
                +{earnedPoints} pts
              </p>
            </div>
          </div>

          {/* 4-column performance strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-6 border-b border-slate-200">
            <div>
              <p className="text-xs text-slate-500 mb-1">Accuracy</p>
              <p className="font-mono-tabular text-xl font-semibold text-slate-900">
                {correctCount}/{totalQuestions} ({accuracy}%)
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Time Elapsed</p>
              <p className="font-mono-tabular text-xl font-semibold text-slate-900">
                {formatTime(elapsedSeconds)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Peak Combo</p>
              <p className="font-mono-tabular text-xl font-semibold text-slate-900">
                {maxCombo}× Streak
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Pattern Grid</p>
              <p className="text-lg tracking-wider" aria-label={buildShareEmojiGrid(resultsGrid)}>
                {buildShareEmojiGrid(resultsGrid)}
              </p>
            </div>
          </div>

          {/* Head-to-Head Duel Result */}
          {completedDuel && completedDuel.challenger && (
            <div className="my-6 bg-[#F8FAFC] border border-slate-200 rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Head-to-Head Duel Outcome · {completedDuel.code}
                </h2>
                <span className="text-sm font-semibold text-[#059669]">
                  {completedDuel.winnerId === player.id
                    ? 'Victory (+120 Duel Bonus)'
                    : completedDuel.winnerId === 'tie'
                      ? 'Exact Tie'
                      : `${completedDuel.creator.displayName} Wins`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[completedDuel.creator, completedDuel.challenger].map((participant) => {
                  const isWinner = completedDuel.winnerId === participant.playerId;
                  return (
                    <div
                      key={participant.playerId}
                      className={`p-4 rounded-xl border bg-white ${
                        isWinner ? 'border-[#059669]' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <AvatarBadge avatarId={participant.avatarId} size="md" alt={participant.displayName} />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {participant.displayName}
                            </p>
                            <p className="text-xs text-slate-500 truncate">@{participant.handle}</p>
                          </div>
                        </div>
                        {isWinner && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669]">
                            <CheckCircle2 className="w-4 h-4" />
                            Winner
                          </span>
                        )}
                      </div>
                      {participant.note && (
                        <p className="text-xs text-slate-600 italic mt-2">&ldquo;{participant.note}&rdquo;</p>
                      )}
                      <div className="flex items-center gap-4 text-xs font-mono-tabular text-slate-700 mt-3">
                        <span className="font-semibold text-slate-900">{participant.score} pts</span>
                        <span>{participant.correctCount}/{participant.totalCount} solved</span>
                        <span>{participant.timeSeconds}s</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Friend Duel Note + Actions */}
          <div className="py-6 border-b border-slate-200 space-y-4">
            {!activeDuel && !createdDuel && (
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={duelNote}
                  onChange={(e) => setDuelNote(e.target.value)}
                  maxLength={120}
                  placeholder="Optional challenge note for your friend (e.g. Beat my 54s run!)..."
                  className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => setShowShareModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
              >
                <Share2 className="w-4 h-4" />
                Share Scorecard
              </button>

              {!activeDuel && (
                <button
                  onClick={handleCreateDuel}
                  disabled={creatingDuel}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <Swords className="w-4 h-4" />
                  {createdDuel
                    ? `Duel Ready: ${createdDuel.code}`
                    : creatingDuel
                      ? 'Creating Duel...'
                      : 'Challenge a Friend'}
                </button>
              )}

              <button
                onClick={handleRestart}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
            </div>
          </div>

          {/* Question-by-question answer key with Bookmark control */}
          <div className="pt-6">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">
              Answer Review &amp; Explanations
            </h3>
            <div className="divide-y divide-slate-200">
              {pack.questions.map((q, idx) => {
                const entry = answersLog.find((a) => a.qIndex === idx);
                const isCorrect = entry?.correct ?? false;
                const isSaved = player.savedQuestionIds.includes(q.id);
                return (
                  <div key={q.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-4 mb-1.5">
                      <p className="text-sm font-semibold text-slate-900">
                        {idx + 1}. {q.prompt}
                      </p>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          onClick={() => onToggleBookmark(q.id)}
                          className={`inline-flex items-center gap-1 text-xs font-medium transition-colors ${
                            isSaved ? 'text-[#2563EB]' : 'text-slate-400 hover:text-slate-700'
                          }`}
                          title={isSaved ? 'Remove from Saved Vault' : 'Save to Study Vault'}
                        >
                          <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                          {isSaved ? 'Saved' : 'Save'}
                        </button>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            isCorrect ? 'text-[#059669]' : 'text-[#DC2626]'
                          }`}
                        >
                          {isCorrect ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Correct
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5" />
                              Missed
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 mb-1">
                      Answer: <span className="font-semibold text-slate-900">{q.options[q.correctIndex]}</span>
                      {entry && !isCorrect && (
                        <>
                          {' · '}Your pick:{' '}
                          <span className="text-[#DC2626]">
                            {entry.chosenLabel || (entry.chosen >= 0 ? q.options[entry.chosen] : 'No selection')}
                          </span>
                        </>
                      )}
                    </p>
                    <p className="text-sm text-slate-600 leading-relaxed">{q.explanation}</p>
                    <div className="mt-2.5">
                      {aiTips[idx] ? (
                        <div className="px-3.5 py-2.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-slate-800 leading-relaxed">
                          <span className="font-semibold text-[#1D4ED8] inline-flex items-center gap-1 mr-1.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            AI Coach Tip:
                          </span>
                          {aiTips[idx]}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            handleRequestAiTip(
                              idx,
                              q.prompt,
                              entry?.chosenLabel ||
                                (entry && entry.chosen >= 0 ? q.options[entry.chosen] : 'No selection'),
                              q.options[q.correctIndex],
                            )
                          }
                          disabled={loadingTipIdx === idx}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] disabled:opacity-60 transition-colors"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {loadingTipIdx === idx ? 'Generating AI coaching tip...' : 'AI Coach Tip'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {submitting && (
            <p className="text-xs text-slate-500 mt-4">Syncing scorecard to global leaderboard...</p>
          )}
        </div>

        {showShareModal && (
          <ShareResultModal
            payload={sharePayload}
            onClose={() => setShowShareModal(false)}
            onCreateDuel={!activeDuel && !createdDuel ? handleCreateDuel : undefined}
            creatingDuel={creatingDuel}
          />
        )}
      </section>
    );
  }

  const isBookmarked = player.savedQuestionIds.includes(currentQuestion.id);

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      {/* Top HUD */}
      <div className="flex items-center justify-between gap-4 mb-6">
        <button
          onClick={onExit}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Exit Round
        </button>

        <div className="flex items-center gap-4 font-mono-tabular text-sm text-slate-700">
          <span>
            Q {questionIndex + 1}/{totalQuestions}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatTime(elapsedSeconds)}</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-[#2563EB]">{earnedPoints} pts</span>
          {combo >= 2 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-xs font-semibold text-amber-700">
                {comboMultiplier}× Combo
              </span>
            </>
          )}
          <button
            onClick={toggleMute}
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 transition-colors"
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Duel Banner when competing against a friend */}
      {activeDuel && (
        <div className="mb-5 px-4 py-3 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AvatarBadge avatarId={activeDuel.creator.avatarId} size="sm" alt={activeDuel.creator.displayName} />
            <div className="text-sm text-slate-700">
              Friend Duel <span className="font-mono-tabular font-semibold">{activeDuel.code}</span> vs{' '}
              <span className="font-semibold text-slate-900">{activeDuel.creator.displayName}</span>
              {activeDuel.creator.note && (
                <p className="text-xs text-slate-500 italic">&ldquo;{activeDuel.creator.note}&rdquo;</p>
              )}
            </div>
          </div>
          <span className="font-mono-tabular text-xs font-medium text-slate-600">
            Target to beat: {activeDuel.creator.score} pts ({activeDuel.creator.timeSeconds}s)
          </span>
        </div>
      )}

      {/* Progress Bar */}
      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mb-6">
        <div
          className="h-full bg-[#2563EB] transition-transform duration-200 origin-left"
          style={{ transform: `scaleX(${(questionIndex + (revealed ? 1 : 0)) / totalQuestions})` }}
        />
      </div>

      {/* Active Question Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 mb-3">
          <span>
            {pack.title} · {currentQuestion.context || currentQuestion.discipline.toUpperCase()}
          </span>
          <div className="flex items-center gap-4">
            <button
              onClick={() => onToggleBookmark(currentQuestion.id)}
              className={`inline-flex items-center gap-1 font-medium transition-colors ${
                isBookmarked ? 'text-[#2563EB]' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
              {isBookmarked ? 'Saved' : 'Save'}
            </button>
            <span className="font-mono-tabular font-medium text-slate-700">
              Worth {Math.round(currentQuestion.points * comboMultiplier)} pts
            </span>
          </div>
        </div>

        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-snug text-balance mb-6">
          {currentQuestion.prompt}
        </h1>

        {currentQuestion.visualMatrix && (
          <div className="mb-6">
            <VisualMatrixGrid matrix={currentQuestion.visualMatrix} />
          </div>
        )}

        {currentQuestion.hints && currentQuestion.hints.length > 0 && (
          <div className="mb-6">
            {hintsShown > 0 && (
              <div className="space-y-2 mb-3">
                {currentQuestion.hints.slice(0, hintsShown).map((hint, hIdx) => (
                  <div
                    key={hIdx}
                    className="px-4 py-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-sm text-amber-950"
                  >
                    <span className="font-semibold">Hint {hIdx + 1}:</span> {hint}
                  </div>
                ))}
              </div>
            )}
            {!revealed && hintsShown < currentQuestion.hints.length && (
              <button
                onClick={handleRevealHint}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 hover:text-amber-900 transition-colors"
              >
                <HelpCircle className="w-4 h-4" />
                Reveal Hint {hintsShown + 1} (-15 pts)
              </button>
            )}
          </div>
        )}

        {currentQuestion.mechanic && currentQuestion.mechanic !== 'choice' ? (
          <TactilePuzzleWidget
            key={currentQuestion.id}
            question={currentQuestion}
            revealed={revealed}
            onSubmitAnswer={handleSubmitTactile}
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
                if (isRight) {
                  stateClasses = 'border-[#059669] bg-[#ECFDF5] text-emerald-950';
                } else if (isSelected && !isRight) {
                  stateClasses = 'border-[#DC2626] bg-[#FEF2F2] text-red-950';
                } else {
                  stateClasses = 'border-slate-200 bg-slate-50 opacity-60';
                }
              }

              const visualOption = currentQuestion.visualMatrix?.optionVisuals[idx];

              return (
                <button
                  key={idx}
                  onClick={() => handleSelectOption(idx)}
                  disabled={revealed}
                  className={`text-left p-4 rounded-xl border transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[#2563EB] ${stateClasses}`}
                >
                  {visualOption ? (
                    <div className="flex flex-col items-center gap-2">
                      <MatrixCellSvg cell={visualOption} size={74} />
                      <span className="font-mono-tabular text-xs font-semibold text-slate-700">
                        {idx + 1}. {opt}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="font-mono-tabular w-7 h-7 rounded-md border border-slate-300 bg-white flex items-center justify-center text-xs font-semibold text-slate-700 shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-sm sm:text-base font-medium text-slate-900">
                          {opt}
                        </span>
                      </div>
                      {revealed && isRight && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                          Correct
                        </span>
                      )}
                      {revealed && isSelected && !isRight && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] shrink-0">
                          <XCircle className="w-4 h-4" />
                          Incorrect
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {revealed && (
          <div className="mt-6 pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-sm text-slate-700 leading-relaxed max-w-2xl">
              <span className="font-semibold text-slate-900">Insight: </span>
              {currentQuestion.explanation}
            </div>
            <button
              onClick={handleNext}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
            >
              {questionIndex + 1 < totalQuestions ? 'Next Question' : 'View Results'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
