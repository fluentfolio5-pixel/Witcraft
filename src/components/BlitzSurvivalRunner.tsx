import {
  ArrowLeft,
  CheckCircle2,
  Flame,
  Heart,
  RotateCcw,
  Share2,
  Timer,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildShuffledArenaPool } from '../data/challenges.ts';
import { ChallengePack, PlayerProfile, SubmittedAnswerRecord } from '../types.ts';
import { buildShareEmojiGrid, ShareCardPayload } from '../utils/shareCard.ts';
import { soundEngine } from '../utils/sound.ts';
import { ShareResultModal } from './ShareResultModal.tsx';
import { MatrixCellSvg, VisualMatrixGrid } from './VisualMatrixTile.tsx';

interface BlitzSurvivalRunnerProps {
  mode: 'blitz' | 'survival';
  customPacks: ChallengePack[];
  player: PlayerProfile;
  onExit: () => void;
  onCompleteAttempt: (result: {
    packId: string;
    packTitle: string;
    discipline: 'mixed';
    mode: 'blitz' | 'survival';
    score: number;
    correctCount: number;
    totalCount: number;
    timeSeconds: number;
    hintsUsed: number;
    maxCombo: number;
    resultsGrid: boolean[];
    missedQuestionIds?: string[];
    solvedQuestionIds?: string[];
    answers?: SubmittedAnswerRecord[];
  }) => Promise<void>;
}

export function BlitzSurvivalRunner({
  mode,
  customPacks,
  player,
  onExit,
  onCompleteAttempt,
}: BlitzSurvivalRunnerProps) {
  const [pool, setPool] = useState(() => buildShuffledArenaPool(customPacks));
  const [phase, setPhase] = useState<'PLAYING' | 'GAME_OVER'>('PLAYING');
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [lives, setLives] = useState(mode === 'survival' ? 3 : 99);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [resultsGrid, setResultsGrid] = useState<boolean[]>([]);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [answersLog, setAnswersLog] = useState<SubmittedAnswerRecord[]>([]);
  const [feedback, setFeedback] = useState<{ chosen: number; correct: boolean } | null>(null);
  const [timeLeft, setTimeLeft] = useState(mode === 'blitz' ? 60 : 15);
  const [totalElapsed, setTotalElapsed] = useState(0);
  const [showShareModal, setShowShareModal] = useState(false);

  const currentQuestion = pool[index % pool.length];

  const finishRun = useCallback(
    async (
      finalScore: number,
      finalCorrect: number,
      finalAnswered: number,
      finalGrid: boolean[],
      finalMaxCombo: number,
      finalElapsed: number,
      finalMissed: string[],
      finalSolved: string[],
      finalAnswers: SubmittedAnswerRecord[],
    ) => {
      setPhase('GAME_OVER');
      soundEngine.playVictory();
      await onCompleteAttempt({
        packId: mode === 'blitz' ? 'mode-timed-blitz' : 'mode-survival-ladder',
        packTitle: mode === 'blitz' ? '60s Timed Blitz' : 'Survival Ladder',
        discipline: 'mixed',
        mode,
        score: finalScore,
        correctCount: finalCorrect,
        totalCount: Math.max(1, finalAnswered),
        timeSeconds: Math.max(1, finalElapsed),
        hintsUsed: 0,
        maxCombo: finalMaxCombo,
        resultsGrid: finalGrid,
        missedQuestionIds: finalMissed,
        solvedQuestionIds: finalSolved,
        answers: finalAnswers,
      });
    },
    [mode, onCompleteAttempt],
  );

  // Pure countdown ticker
  useEffect(() => {
    if (phase !== 'PLAYING' || feedback) return;
    const id = window.setInterval(() => {
      setTotalElapsed((e) => e + 1);
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [feedback, phase]);

  // Handle timer expiry outside state updaters
  useEffect(() => {
    if (phase !== 'PLAYING' || timeLeft > 0) return;
    if (mode === 'blitz') {
      finishRun(score, correctCount, answeredCount, resultsGrid, maxCombo, totalElapsed, missedIds, solvedIds, answersLog);
      return;
    }
    if (!feedback) {
      soundEngine.playWrong();
      const nextLives = lives - 1;
      const nextGrid = [...resultsGrid, false];
      const nextAnswered = answeredCount + 1;
      const nextMissed = [...missedIds, currentQuestion.id];
      const nextAnswers = [...answersLog, { questionId: currentQuestion.id, chosenIndex: -1 }];
      setLives(nextLives);
      setCombo(0);
      setResultsGrid(nextGrid);
      setAnsweredCount(nextAnswered);
      setMissedIds(nextMissed);
      setAnswersLog(nextAnswers);
      if (nextLives <= 0) {
        finishRun(score, correctCount, nextAnswered, nextGrid, maxCombo, totalElapsed, nextMissed, solvedIds, nextAnswers);
      } else {
        setIndex((i) => i + 1);
        setTimeLeft(15);
      }
    }
  }, [answersLog, answeredCount, correctCount, currentQuestion.id, feedback, finishRun, lives, maxCombo, missedIds, mode, phase, resultsGrid, score, solvedIds, timeLeft, totalElapsed]);

  const handleAnswer = (optIdx: number) => {
    if (phase !== 'PLAYING' || feedback) return;
    const isCorrect = optIdx === currentQuestion.correctIndex;
    setFeedback({ chosen: optIdx, correct: isCorrect });

    const nextCombo = isCorrect ? combo + 1 : 0;
    const nextMaxCombo = Math.max(maxCombo, nextCombo);
    const mult = 1 + Math.min(1.5, Math.floor(nextCombo / 2) * 0.25);
    const pts = isCorrect ? Math.round(currentQuestion.points * mult) : 0;

    const nextScore = score + pts;
    const nextCorrect = correctCount + (isCorrect ? 1 : 0);
    const nextAnswered = answeredCount + 1;
    const nextGrid = [...resultsGrid, isCorrect];
    const nextLives = mode === 'survival' && !isCorrect ? lives - 1 : lives;
    const nextMissed = isCorrect ? missedIds : [...missedIds, currentQuestion.id];
    const nextSolved = isCorrect ? [...solvedIds, currentQuestion.id] : solvedIds;
    const nextAnswers = [...answersLog, { questionId: currentQuestion.id, chosenIndex: optIdx }];

    if (isCorrect) soundEngine.playCorrect();
    else soundEngine.playWrong();

    setScore(nextScore);
    setCorrectCount(nextCorrect);
    setAnsweredCount(nextAnswered);
    setCombo(nextCombo);
    setMaxCombo(nextMaxCombo);
    setResultsGrid(nextGrid);
    setLives(nextLives);
    setMissedIds(nextMissed);
    setSolvedIds(nextSolved);
    setAnswersLog(nextAnswers);

    window.setTimeout(() => {
      setFeedback(null);
      if (mode === 'survival' && nextLives <= 0) {
        finishRun(nextScore, nextCorrect, nextAnswered, nextGrid, nextMaxCombo, totalElapsed, nextMissed, nextSolved, nextAnswers);
        return;
      }
      setIndex((i) => i + 1);
      if (mode === 'survival') {
        setTimeLeft(15);
      }
    }, 650);
  };

  const handleRestart = () => {
    setPool(buildShuffledArenaPool(customPacks));
    setPhase('PLAYING');
    setIndex(0);
    setScore(0);
    setCorrectCount(0);
    setAnsweredCount(0);
    setLives(mode === 'survival' ? 3 : 99);
    setCombo(0);
    setMaxCombo(0);
    setResultsGrid([]);
    setMissedIds([]);
    setSolvedIds([]);
    setAnswersLog([]);
    setFeedback(null);
    setTimeLeft(mode === 'blitz' ? 60 : 15);
    setTotalElapsed(0);
  };

  const sharePayload: ShareCardPayload = useMemo(
    () => ({
      title: mode === 'blitz' ? '60s Timed Blitz' : 'Survival Ladder',
      subtitle: `${correctCount} solved · Peak ${maxCombo}× Streak`,
      handle: player.handle,
      score,
      correctCount,
      totalCount: Math.max(1, answeredCount),
      timeSeconds: Math.max(1, totalElapsed),
      streak: player.currentStreak,
      resultsGrid: resultsGrid.slice(0, 12),
      referralHandle: player.handle,
    }),
    [answeredCount, correctCount, maxCombo, mode, player.currentStreak, player.handle, resultsGrid, score, totalElapsed],
  );

  if (phase === 'GAME_OVER') {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <button
          onClick={onExit}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Arena
        </button>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <p className="text-xs font-medium text-slate-500 mb-1">
            {mode === 'blitz' ? '60-Second Blitz Complete' : 'Survival Ladder Ended'}
          </p>
          <h1 className="font-display text-3xl font-bold text-slate-900 mb-6">
            Final Score: <span className="font-mono-tabular text-[#2563EB]">{score} pts</span>
          </h1>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-y border-slate-200 mb-6">
            <div>
              <p className="text-xs text-slate-500 mb-1">Solved</p>
              <p className="font-mono-tabular text-xl font-semibold text-slate-900">
                {correctCount}/{answeredCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Peak Combo</p>
              <p className="font-mono-tabular text-xl font-semibold text-slate-900">
                {maxCombo}×
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Personal Best</p>
              <p className="font-mono-tabular text-xl font-semibold text-slate-900">
                {mode === 'blitz'
                  ? Math.max(score, player.blitzBestScore)
                  : Math.max(score, player.survivalBestScore)}{' '}
                pts
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Run Grid</p>
              <p className="text-sm tracking-wider">{buildShareEmojiGrid(resultsGrid.slice(0, 10))}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setShowShareModal(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
            >
              <Share2 className="w-4 h-4" />
              Share Run
            </button>
            <button
              onClick={handleRestart}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50"
            >
              <RotateCcw className="w-4 h-4" />
              Run Again
            </button>
          </div>
        </div>

        {showShareModal && (
          <ShareResultModal payload={sharePayload} onClose={() => setShowShareModal(false)} />
        )}
      </section>
    );
  }

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <button
          onClick={onExit}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Quit Run
        </button>

        <div className="flex items-center gap-5 font-mono-tabular text-sm">
          <span
            className={`inline-flex items-center gap-1.5 font-semibold ${
              timeLeft <= 5 ? 'text-[#DC2626]' : 'text-slate-900'
            }`}
          >
            <Timer className="w-4 h-4" />
            {timeLeft}s
          </span>

          {mode === 'survival' && (
            <span className="inline-flex items-center gap-1 text-[#DC2626] font-semibold">
              <Heart className="w-4 h-4 fill-current" />
              {lives} {lives === 1 ? 'life' : 'lives'}
            </span>
          )}

          <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
            <Flame className="w-4 h-4" />
            {combo}×
          </span>

          <span className="font-semibold text-[#2563EB]">{score} pts</span>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <p className="text-xs text-slate-500 mb-2">
          {mode === 'blitz' ? '60s Timed Blitz' : 'Survival Ladder'} · Question #{answeredCount + 1} ·{' '}
          {currentQuestion.discipline.toUpperCase()}
        </p>

        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mb-6 text-balance">
          {currentQuestion.prompt}
        </h1>

        {currentQuestion.visualMatrix && (
          <div className="mb-6">
            <VisualMatrixGrid matrix={currentQuestion.visualMatrix} />
          </div>
        )}

        <div
          className={
            currentQuestion.visualMatrix
              ? 'grid grid-cols-2 sm:grid-cols-4 gap-3'
              : 'grid grid-cols-1 gap-3'
          }
        >
          {currentQuestion.options.map((opt, idx) => {
            const isChosen = feedback?.chosen === idx;
            const isRight = idx === currentQuestion.correctIndex;
            let cls = 'border-slate-200 bg-white hover:border-[#2563EB] hover:bg-slate-50';
            if (feedback) {
              if (isRight) cls = 'border-[#059669] bg-[#ECFDF5]';
              else if (isChosen) cls = 'border-[#DC2626] bg-[#FEF2F2]';
              else cls = 'border-slate-200 bg-slate-50 opacity-55';
            }
            const visualOption = currentQuestion.visualMatrix?.optionVisuals[idx];

            return (
              <button
                key={idx}
                onClick={() => handleAnswer(idx)}
                disabled={Boolean(feedback)}
                className={`text-left p-4 rounded-xl border transition-colors ${cls}`}
              >
                {visualOption ? (
                  <div className="flex flex-col items-center gap-2">
                    <MatrixCellSvg cell={visualOption} size={70} />
                    <span className="font-mono-tabular text-xs font-semibold">{opt}</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-900">{opt}</span>
                    {feedback && isRight && <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />}
                    {feedback && isChosen && !isRight && <XCircle className="w-4 h-4 text-[#DC2626] shrink-0" />}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
