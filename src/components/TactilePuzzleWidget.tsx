import { Check, RotateCcw, Shuffle, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { QuizQuestion } from '../types.ts';

interface TactilePuzzleWidgetProps {
  question: QuizQuestion;
  revealed: boolean;
  onSubmitAnswer: (isCorrect: boolean, chosenLabel: string) => void;
}

type CellState = 'empty' | 'match' | 'elim';

export function TactilePuzzleWidget({
  question,
  revealed,
  onSubmitAnswer,
}: TactilePuzzleWidgetProps) {
  const mechanic = question.mechanic ?? 'choice';

  // --- Anagram State ---
  const [rackOrder, setRackOrder] = useState<number[]>([]);
  const [anagramSlots, setAnagramSlots] = useState<number[]>([]); // indices into scrambledLetters

  // --- Sequence State ---
  const [seqSlots, setSeqSlots] = useState<number[]>([]); // indices into tilePool

  // --- Deduction Grid State ---
  const [toolMode, setToolMode] = useState<'match' | 'elim'>('match');
  const [gridState, setGridState] = useState<Record<string, CellState>>({});

  useEffect(() => {
    const lettersLen = question.anagram?.scrambledLetters.length ?? 0;
    setRackOrder(Array.from({ length: lettersLen }, (_, i) => i));
    setAnagramSlots([]);
    setSeqSlots([]);
    setGridState({});
    setToolMode('match');
  }, [question.id, question.anagram?.scrambledLetters.length]);

  const handleAnagramSubmit = useCallback(() => {
    if (!question.anagram || revealed) return;
    const assembled = anagramSlots
      .map((idx) => question.anagram!.scrambledLetters[idx] ?? '')
      .join('')
      .toUpperCase();
    if (assembled.length !== question.anagram.targetWord.length) return;
    const isCorrect = assembled === question.anagram.targetWord.toUpperCase();
    onSubmitAnswer(isCorrect, assembled);
  }, [anagramSlots, onSubmitAnswer, question.anagram, revealed]);

  // Keyboard support for Anagram tiles
  useEffect(() => {
    if (mechanic !== 'anagram' || !question.anagram || revealed) return;
    const letters = question.anagram.scrambledLetters;
    const targetLen = question.anagram.targetWord.length;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        setAnagramSlots((prev) => prev.slice(0, -1));
        return;
      }
      if (e.key === 'Enter' && anagramSlots.length === targetLen) {
        e.preventDefault();
        handleAnagramSubmit();
        return;
      }
      const ch = e.key.toUpperCase();
      if (/^[A-Z]$/.test(ch) && anagramSlots.length < targetLen) {
        const availableRackIdx = rackOrder.find(
          (origIdx) => !anagramSlots.includes(origIdx) && letters[origIdx].toUpperCase() === ch,
        );
        if (availableRackIdx !== undefined) {
          setAnagramSlots((prev) => [...prev, availableRackIdx]);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anagramSlots, handleAnagramSubmit, mechanic, question.anagram, rackOrder, revealed]);

  if (mechanic === 'anagram' && question.anagram) {
    const { scrambledLetters, targetWord } = question.anagram;
    const targetLen = targetWord.length;
    const assembled = anagramSlots.map((idx) => scrambledLetters[idx]).join('').toUpperCase();
    const isCorrect = assembled === targetWord.toUpperCase();

    const shuffleRack = () => {
      if (revealed) return;
      setRackOrder((prev) => {
        const copy = [...prev];
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      });
    };

    return (
      <div className="space-y-5">
        {/* Target Word Slots */}
        <div className="p-5 rounded-xl bg-[#F8FAFC] border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
            <span>Tap letter tiles or type on your keyboard</span>
            <span className="font-mono-tabular font-medium">
              {anagramSlots.length}/{targetLen} letters
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 min-h-14">
            {Array.from({ length: targetLen }, (_, slotIdx) => {
              const letterIdx = anagramSlots[slotIdx];
              const char = letterIdx !== undefined ? scrambledLetters[letterIdx] : '';
              let slotStyle = 'border-dashed border-slate-300 bg-white text-slate-400';
              if (char) {
                if (revealed) {
                  slotStyle = isCorrect
                    ? 'border-[#059669] bg-[#ECFDF5] text-emerald-900'
                    : 'border-[#DC2626] bg-[#FEF2F2] text-red-900';
                } else {
                  slotStyle =
                    'border-[#2563EB] bg-white text-slate-900 shadow-xs hover:bg-slate-50 cursor-pointer';
                }
              }

              return (
                <button
                  key={slotIdx}
                  type="button"
                  disabled={!char || revealed}
                  onClick={() => {
                    if (!char || revealed) return;
                    setAnagramSlots((prev) => prev.filter((_, i) => i !== slotIdx));
                  }}
                  className={`w-11 h-12 sm:w-12 sm:h-13 rounded-xl border-2 font-mono-tabular text-xl font-bold flex items-center justify-center transition-all ${slotStyle}`}
                  aria-label={char ? `Remove letter ${char}` : `Empty slot ${slotIdx + 1}`}
                >
                  {char || '·'}
                </button>
              );
            })}
          </div>

          {revealed && !isCorrect && (
            <p className="text-center text-xs font-semibold text-[#059669] mt-3">
              Target word: <span className="font-mono-tabular tracking-wider">{targetWord}</span>
            </p>
          )}
        </div>

        {/* Scrambled Letter Rack */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {rackOrder.map((origIdx) => {
            const used = anagramSlots.includes(origIdx);
            const letter = scrambledLetters[origIdx];
            return (
              <button
                key={origIdx}
                type="button"
                disabled={used || revealed}
                onClick={() => {
                  if (used || revealed || anagramSlots.length >= targetLen) return;
                  setAnagramSlots((prev) => [...prev, origIdx]);
                }}
                className={`w-11 h-12 sm:w-12 sm:h-13 rounded-xl border-2 font-mono-tabular text-lg font-bold flex items-center justify-center transition-all ${
                  used
                    ? 'border-dashed border-slate-200 bg-slate-50 text-transparent'
                    : 'border-slate-300 bg-white text-slate-900 shadow-xs hover:border-[#2563EB] hover:-translate-y-0.5 active:translate-y-0'
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>

        {/* Action Row */}
        {!revealed && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAnagramSlots([])}
                disabled={anagramSlots.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear
              </button>
              <button
                type="button"
                onClick={shuffleRack}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Shuffle
              </button>
            </div>

            <button
              type="button"
              onClick={handleAnagramSubmit}
              disabled={anagramSlots.length !== targetLen}
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              Submit Word
            </button>
          </div>
        )}
      </div>
    );
  }

  if (mechanic === 'sequence' && question.sequencePuzzle) {
    const { fixedItems, tilePool, correctSequence } = question.sequencePuzzle;
    const needed = correctSequence.length;
    const placedValues = seqSlots.map((idx) => tilePool[idx]);
    const isCorrect =
      placedValues.length === needed &&
      placedValues.every((val, i) => val === correctSequence[i]);

    const handleSequenceSubmit = () => {
      if (revealed || seqSlots.length !== needed) return;
      onSubmitAnswer(isCorrect, placedValues.join(' → '));
    };

    return (
      <div className="space-y-5">
        {/* Ordered Sequence Strip */}
        <div className="p-5 rounded-xl bg-[#F8FAFC] border border-slate-200">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
            <span>Tap tiles below to fill the missing slots in exact order</span>
            <span className="font-mono-tabular font-medium">
              {seqSlots.length}/{needed} slotted
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {fixedItems.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <div className="px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 font-mono-tabular text-base font-bold text-slate-800">
                  {item}
                </div>
                <span className="text-slate-400 font-mono-tabular text-sm" aria-hidden="true">
                  →
                </span>
              </div>
            ))}

            {Array.from({ length: needed }, (_, slotIdx) => {
              const poolIdx = seqSlots[slotIdx];
              const val = poolIdx !== undefined ? tilePool[poolIdx] : '';
              const slotMatches = val === correctSequence[slotIdx];

              let slotStyle = 'border-dashed border-[#2563EB]/60 bg-white text-[#2563EB]';
              if (val) {
                if (revealed) {
                  slotStyle = slotMatches
                    ? 'border-[#059669] bg-[#ECFDF5] text-emerald-900'
                    : 'border-[#DC2626] bg-[#FEF2F2] text-red-900';
                } else {
                  slotStyle =
                    'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-blue-100 cursor-pointer';
                }
              }

              return (
                <div key={slotIdx} className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!val || revealed}
                    onClick={() => {
                      if (!val || revealed) return;
                      setSeqSlots((prev) => prev.filter((_, i) => i !== slotIdx));
                    }}
                    className={`min-w-14 px-3.5 py-2.5 rounded-lg border-2 font-mono-tabular text-base font-bold transition-all ${slotStyle}`}
                  >
                    {val || '?'}
                  </button>
                  {slotIdx + 1 < needed && (
                    <span className="text-slate-400 font-mono-tabular text-sm" aria-hidden="true">
                      →
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {revealed && !isCorrect && (
            <p className="text-xs font-semibold text-[#059669] mt-3">
              Correct sequence: <span className="font-mono-tabular">{correctSequence.join(' → ')}</span>
            </p>
          )}
        </div>

        {/* Selectable Number / Token Pool */}
        <div className="flex flex-wrap items-center gap-2.5">
          {tilePool.map((tile, poolIdx) => {
            const used = seqSlots.includes(poolIdx);
            return (
              <button
                key={poolIdx}
                type="button"
                disabled={used || revealed}
                onClick={() => {
                  if (used || revealed || seqSlots.length >= needed) return;
                  setSeqSlots((prev) => [...prev, poolIdx]);
                }}
                className={`px-4 py-2.5 rounded-xl border-2 font-mono-tabular text-base font-bold transition-all ${
                  used
                    ? 'border-dashed border-slate-200 bg-slate-50 text-slate-300'
                    : 'border-slate-300 bg-white text-slate-900 shadow-xs hover:border-[#2563EB] hover:-translate-y-0.5'
                }`}
              >
                {tile}
              </button>
            );
          })}
        </div>

        {!revealed && (
          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => setSeqSlots([])}
              disabled={seqSlots.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Slots
            </button>
            <button
              type="button"
              onClick={handleSequenceSubmit}
              disabled={seqSlots.length !== needed}
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-40 transition-colors"
            >
              Lock Sequence
            </button>
          </div>
        )}
      </div>
    );
  }

  if (mechanic === 'deduction' && question.deductionGrid) {
    const { rows, cols, clues, solution } = question.deductionGrid;

    const cellKey = (r: string, c: string) => `${r}::${c}`;

    const handleCellClick = (row: string, col: string) => {
      if (revealed) return;
      const key = cellKey(row, col);
      setGridState((prev) => {
        const next = { ...prev };
        const cur = next[key] ?? 'empty';
        if (toolMode === 'elim') {
          next[key] = cur === 'elim' ? 'empty' : 'elim';
        } else {
          if (cur === 'match') {
            next[key] = 'empty';
          } else {
            // Clear any existing match in this row so each row has at most one primary match
            for (const c of cols) {
              if (next[cellKey(row, c)] === 'match') {
                next[cellKey(row, c)] = 'empty';
              }
            }
            next[key] = 'match';
          }
        }
        return next;
      });
    };

    const rowMapping: Record<string, string> = {};
    for (const r of rows) {
      const matchedCol = cols.find((c) => gridState[cellKey(r, c)] === 'match');
      if (matchedCol) rowMapping[r] = matchedCol;
    }

    const allRowsMatched = rows.every((r) => Boolean(rowMapping[r]));
    const uniqueCols = new Set(Object.values(rowMapping)).size === rows.length;
    const readyToVerify = allRowsMatched && uniqueCols;

    const handleVerifyGrid = () => {
      if (!readyToVerify || revealed) return;
      const isCorrect = rows.every((r) => rowMapping[r] === solution[r]);
      const summary = rows.map((r) => `${r}: ${rowMapping[r]}`).join(' · ');
      onSubmitAnswer(isCorrect, summary);
    };

    return (
      <div className="space-y-5">
        {/* Clues Panel */}
        <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-1.5">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
            Deduction Clues
          </p>
          {clues.map((clue, idx) => (
            <p key={idx} className="text-sm text-slate-800 leading-relaxed">
              {clue}
            </p>
          ))}
        </div>

        {/* Mode Selector */}
        {!revealed && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setToolMode('match')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  toolMode === 'match'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                Confirm Match (✓)
              </button>
              <button
                type="button"
                onClick={() => setToolMode('elim')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  toolMode === 'elim'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <X className="w-3.5 h-3.5" />
                Eliminate (×)
              </button>
            </div>

            <button
              type="button"
              onClick={() => setGridState({})}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Grid
            </button>
          </div>
        )}

        {/* 2D Deduction Matrix */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200">
                <th className="py-3 px-4 text-xs font-semibold text-slate-500">Entity</th>
                {cols.map((col) => (
                  <th
                    key={col}
                    className="py-3 px-4 text-xs font-semibold text-slate-700 text-center border-l border-slate-200"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row) => (
                <tr key={row}>
                  <td className="py-3 px-4 text-sm font-semibold text-slate-900 whitespace-nowrap">
                    {row}
                  </td>
                  {cols.map((col) => {
                    const state = gridState[cellKey(row, col)] ?? 'empty';
                    const isTrueAnswer = solution[row] === col;

                    let cellBg = 'bg-white hover:bg-slate-50';
                    if (revealed) {
                      if (isTrueAnswer) {
                        cellBg = 'bg-[#ECFDF5]';
                      } else if (state === 'match' && !isTrueAnswer) {
                        cellBg = 'bg-[#FEF2F2]';
                      } else {
                        cellBg = 'bg-slate-50';
                      }
                    } else if (state === 'match') {
                      cellBg = 'bg-[#EFF6FF]';
                    } else if (state === 'elim') {
                      cellBg = 'bg-slate-50';
                    }

                    return (
                      <td key={col} className={`border-l border-slate-200 p-1.5 text-center ${cellBg}`}>
                        <button
                          type="button"
                          disabled={revealed}
                          onClick={() => handleCellClick(row, col)}
                          aria-label={`${row} ${col}`}
                          className="w-full h-11 rounded-lg flex items-center justify-center transition-colors"
                        >
                          {revealed && isTrueAnswer ? (
                            <Check className="w-5 h-5 text-[#059669]" />
                          ) : state === 'match' ? (
                            <Check
                              className={`w-5 h-5 ${
                                revealed && !isTrueAnswer ? 'text-[#DC2626]' : 'text-[#2563EB]'
                              }`}
                            />
                          ) : state === 'elim' ? (
                            <X className="w-4 h-4 text-slate-400" />
                          ) : (
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-200" />
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!revealed && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500">
              {allRowsMatched && !uniqueCols
                ? 'Each row must match a unique column.'
                : 'Mark one ✓ match per row and column to verify.'}
            </p>
            <button
              type="button"
              onClick={handleVerifyGrid}
              disabled={!readyToVerify}
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              Verify Grid
            </button>
          </div>
        )}
      </div>
    );
  }

  return null;
}
