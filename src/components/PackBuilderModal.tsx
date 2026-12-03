import { Check, Grid3X3, ListOrdered, Plus, Shuffle, Sparkles, Table2, Trash2, Type, X } from 'lucide-react';
import { useState } from 'react';
import {
  AnagramPuzzleData,
  ChallengePack,
  DeductionGridData,
  Difficulty,
  Discipline,
  MatrixShapeCell,
  PuzzleMechanicType,
  SequencePuzzleData,
  VisualMatrixData,
} from '../types.ts';
import { MatrixCellSvg } from './VisualMatrixTile.tsx';

interface DraftQuestion {
  mechanic: PuzzleMechanicType;
  prompt: string;
  discipline: 'riddles' | 'iq' | 'english';
  options: [string, string, string, string];
  correctIndex: number;
  hint: string;
  explanation: string;
  visualMatrix?: VisualMatrixData;
  anagram?: AnagramPuzzleData;
  anagramDecoys?: string;
  sequencePuzzle?: SequencePuzzleData;
  sequenceFixedText?: string;
  sequenceAnswerText?: string;
  sequenceDecoyText?: string;
  deductionGrid?: DeductionGridData;
  deductionRowsText?: string;
  deductionColsText?: string;
  deductionCluesText?: string;
}

interface PackBuilderModalProps {
  initialPack?: ChallengePack | null;
  onClose: () => void;
  onPublishPack: (draft: {
    title: string;
    subtitle: string;
    discipline: Discipline;
    difficulty: Difficulty;
    remixedFromTitle?: string;
    questions: {
      mechanic: PuzzleMechanicType;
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
  }) => Promise<{ pack?: ChallengePack; error?: string }>;
  onGenerateAiPack: (input: {
    topic: string;
    discipline: Discipline;
    difficulty: Difficulty;
  }) => Promise<{ pack?: ChallengePack; error?: string }>;
}

const DEFAULT_CELL = (): MatrixShapeCell => ({
  shape: 'circle',
  fill: 'outline',
  rotation: 0,
  count: 1,
  dotCenter: false,
});

function createDefaultMatrix(): VisualMatrixData {
  return {
    grid: [
      { shape: 'circle', fill: 'outline', rotation: 0, count: 1 },
      { shape: 'triangle', fill: 'outline', rotation: 0, count: 1 },
      { shape: 'square', fill: 'outline', rotation: 0, count: 1 },
      { shape: 'triangle', fill: 'striped', rotation: 0, count: 1 },
      { shape: 'square', fill: 'striped', rotation: 0, count: 1 },
      { shape: 'circle', fill: 'striped', rotation: 0, count: 1 },
      { shape: 'square', fill: 'solid', rotation: 0, count: 1 },
      { shape: 'circle', fill: 'solid', rotation: 0, count: 1 },
      null,
    ],
    optionVisuals: [
      { shape: 'triangle', fill: 'solid', rotation: 0, count: 1 },
      { shape: 'square', fill: 'solid', rotation: 0, count: 1 },
      { shape: 'triangle', fill: 'outline', rotation: 0, count: 1 },
      { shape: 'diamond', fill: 'solid', rotation: 0, count: 1 },
    ],
  };
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildScrambledRack(targetWord: string, decoyText = ''): string[] {
  const cleanTarget = targetWord.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 12);
  const cleanDecoys = decoyText.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
  const letters = [...cleanTarget.split(''), ...cleanDecoys.split('')];
  return shuffleArray(letters);
}

function buildSequenceData(fixedText: string, answerText: string, decoyText: string): SequencePuzzleData {
  const fixedItems = fixedText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6);
  const correctSequence = answerText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);
  const decoys = decoyText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);
  const tilePool = shuffleArray([...correctSequence, ...decoys]).slice(0, 8);
  return { fixedItems, tilePool, correctSequence };
}

function buildDeductionData(
  rowsText: string,
  colsText: string,
  cluesText: string,
  prevSolution: Record<string, string> = {},
): DeductionGridData {
  const rows = Array.from(
    new Set(
      rowsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ).slice(0, 4);
  const cols = Array.from(
    new Set(
      colsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ).slice(0, 4);
  const clues = cluesText
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6);

  const solution: Record<string, string> = {};
  const usedCols = new Set<string>();
  rows.forEach((r, idx) => {
    const prev = prevSolution[r];
    if (prev && cols.includes(prev) && !usedCols.has(prev)) {
      solution[r] = prev;
      usedCols.add(prev);
    } else if (cols[idx] && !usedCols.has(cols[idx])) {
      solution[r] = cols[idx];
      usedCols.add(cols[idx]);
    } else {
      const avail = cols.find((c) => !usedCols.has(c));
      if (avail) {
        solution[r] = avail;
        usedCols.add(avail);
      }
    }
  });

  return { rows, cols, clues, solution };
}

function emptyQuestion(): DraftQuestion {
  return {
    mechanic: 'choice',
    prompt: '',
    discipline: 'riddles',
    options: ['', '', '', ''],
    correctIndex: 0,
    hint: '',
    explanation: '',
  };
}

export function PackBuilderModal({
  initialPack,
  onClose,
  onPublishPack,
  onGenerateAiPack,
}: PackBuilderModalProps) {
  const [builderMode, setBuilderMode] = useState<'manual' | 'ai'>('manual');

  // Manual, Visual Matrix & Tactile Puzzle state (pre-populated when remixing)
  const [title, setTitle] = useState(initialPack ? `Remix: ${initialPack.title}`.slice(0, 60) : '');
  const [subtitle, setSubtitle] = useState(
    initialPack ? `Remixed from ${initialPack.title}. ${initialPack.subtitle}`.slice(0, 140) : '',
  );
  const [discipline, setDiscipline] = useState<Discipline>(initialPack?.discipline ?? 'riddles');
  const [difficulty, setDifficulty] = useState<Difficulty>(initialPack?.difficulty ?? 'Advanced');
  const [questions, setQuestions] = useState<DraftQuestion[]>(() => {
    if (initialPack && initialPack.questions.length >= 2) {
      return initialPack.questions.map((q) => {
        const opts: [string, string, string, string] = [
          q.options[0] ?? '',
          q.options[1] ?? '',
          q.options[2] ?? '',
          q.options[3] ?? '',
        ];
        const mech: PuzzleMechanicType =
          q.mechanic === 'anagram' || q.mechanic === 'sequence' || q.mechanic === 'deduction'
            ? q.mechanic
            : 'choice';
        const seqPoolRemainder =
          q.sequencePuzzle?.tilePool.filter((t) => !q.sequencePuzzle?.correctSequence.includes(t)) ?? [];
        return {
          mechanic: mech,
          prompt: q.prompt,
          discipline: q.discipline,
          options: opts,
          correctIndex: q.correctIndex,
          hint: q.hints?.[0] ?? '',
          explanation: q.explanation,
          visualMatrix: q.visualMatrix,
          anagram: q.anagram,
          anagramDecoys: '',
          sequencePuzzle: q.sequencePuzzle,
          sequenceFixedText: q.sequencePuzzle?.fixedItems.join(', ') ?? '',
          sequenceAnswerText: q.sequencePuzzle?.correctSequence.join(', ') ?? '',
          sequenceDecoyText: seqPoolRemainder.join(', '),
          deductionGrid: q.deductionGrid,
          deductionRowsText: q.deductionGrid?.rows.join(', ') ?? '',
          deductionColsText: q.deductionGrid?.cols.join(', ') ?? '',
          deductionCluesText: q.deductionGrid?.clues.join('\n') ?? '',
        };
      });
    }
    return [emptyQuestion(), emptyQuestion()];
  });
  const [editingCell, setEditingCell] = useState<{
    qIdx: number;
    target: 'grid' | 'option';
    idx: number;
  } | null>(null);

  // AI Pack Generator state
  const [aiTopic, setAiTopic] = useState('');
  const [aiDiscipline, setAiDiscipline] = useState<Discipline>('mixed');
  const [aiDifficulty, setAiDifficulty] = useState<Difficulty>('Advanced');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const updateQuestion = (index: number, patch: Partial<DraftQuestion>) => {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  };

  const updateOption = (qIndex: number, optIndex: number, value: string) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const nextOpts = [...q.options] as [string, string, string, string];
        nextOpts[optIndex] = value;
        return { ...q, options: nextOpts };
      }),
    );
  };

  const setQuestionType = (
    qIdx: number,
    mode: 'choice' | 'matrix' | 'anagram' | 'sequence' | 'deduction',
  ) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        if (mode === 'matrix') {
          return {
            ...q,
            mechanic: 'choice',
            discipline: 'iq',
            prompt: q.prompt || 'Identify the missing 9th geometric tile in the 3×3 matrix.',
            options: ['Tile A', 'Tile B', 'Tile C', 'Tile D'],
            visualMatrix: q.visualMatrix ?? createDefaultMatrix(),
            anagram: undefined,
            sequencePuzzle: undefined,
            deductionGrid: undefined,
          };
        }
        if (mode === 'anagram') {
          const targetWord = q.anagram?.targetWord ?? 'CIPHER';
          const decoys = q.anagramDecoys ?? '';
          return {
            ...q,
            mechanic: 'anagram',
            discipline: 'english',
            prompt:
              q.prompt ||
              'Unscramble the tiles to reveal the hidden word from the clue.',
            visualMatrix: undefined,
            sequencePuzzle: undefined,
            deductionGrid: undefined,
            anagram: {
              targetWord,
              scrambledLetters: buildScrambledRack(targetWord, decoys),
            },
          };
        }
        if (mode === 'sequence') {
          const fixedText = q.sequenceFixedText || '2, 6, 12, 20';
          const answerText = q.sequenceAnswerText || '30, 42';
          const decoyText = q.sequenceDecoyText || '28, 40';
          return {
            ...q,
            mechanic: 'sequence',
            discipline: 'iq',
            prompt: q.prompt || 'Complete the mathematical progression in exact order.',
            visualMatrix: undefined,
            anagram: undefined,
            deductionGrid: undefined,
            sequenceFixedText: fixedText,
            sequenceAnswerText: answerText,
            sequenceDecoyText: decoyText,
            sequencePuzzle: buildSequenceData(fixedText, answerText, decoyText),
          };
        }
        if (mode === 'deduction') {
          const rowsText = q.deductionRowsText || 'Aria, Devon, Kiran';
          const colsText = q.deductionColsText || 'Ruby Key, Sapphire Key, Emerald Key';
          const cluesText =
            q.deductionCluesText ||
            '1. Aria does not hold the Ruby Key.\n2. Devon holds the Emerald Key.\n3. The Sapphire Key belongs to Aria.';
          const defaultSol =
            q.deductionGrid?.solution ?? {
              Aria: 'Sapphire Key',
              Devon: 'Emerald Key',
              Kiran: 'Ruby Key',
            };
          return {
            ...q,
            mechanic: 'deduction',
            discipline: 'iq',
            prompt: q.prompt || 'Match each person to their exact item using the logic clues.',
            visualMatrix: undefined,
            anagram: undefined,
            sequencePuzzle: undefined,
            deductionRowsText: rowsText,
            deductionColsText: colsText,
            deductionCluesText: cluesText,
            deductionGrid: buildDeductionData(rowsText, colsText, cluesText, defaultSol),
          };
        }
        return {
          ...q,
          mechanic: 'choice',
          visualMatrix: undefined,
          anagram: undefined,
          sequencePuzzle: undefined,
          deductionGrid: undefined,
        };
      }),
    );
    setEditingCell(null);
  };

  const updateMatrixCell = (
    qIdx: number,
    target: 'grid' | 'option',
    cellIdx: number,
    patch: Partial<MatrixShapeCell>,
  ) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx || !q.visualMatrix) return q;
        if (target === 'grid') {
          const nextGrid = [...q.visualMatrix.grid];
          const base = nextGrid[cellIdx] ?? DEFAULT_CELL();
          nextGrid[cellIdx] = { ...base, ...patch };
          return { ...q, visualMatrix: { ...q.visualMatrix, grid: nextGrid } };
        } else {
          const nextOpts = [...q.visualMatrix.optionVisuals];
          const base = nextOpts[cellIdx] ?? DEFAULT_CELL();
          nextOpts[cellIdx] = { ...base, ...patch };
          return { ...q, visualMatrix: { ...q.visualMatrix, optionVisuals: nextOpts } };
        }
      }),
    );
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Please enter a pack title.');
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.prompt.trim()) {
        setError(`Question ${i + 1} needs a prompt.`);
        return;
      }
      if (q.mechanic === 'anagram') {
        const cleanWord = (q.anagram?.targetWord ?? '').toUpperCase().replace(/[^A-Z]/g, '');
        if (cleanWord.length < 3) {
          setError(`Question ${i + 1}: enter a 3–12 letter target word for the anagram.`);
          return;
        }
      } else if (q.mechanic === 'sequence') {
        const seq = q.sequencePuzzle;
        if (!seq || seq.fixedItems.length < 1 || seq.correctSequence.length < 1) {
          setError(
            `Question ${i + 1}: add comma-separated starting items and missing solution steps.`,
          );
          return;
        }
      } else if (q.mechanic === 'deduction') {
        const dg = q.deductionGrid;
        if (!dg || dg.rows.length < 2 || dg.rows.length !== dg.cols.length || dg.clues.length < 1) {
          setError(
            `Question ${i + 1}: configure 2–4 rows, the exact same number of columns, and at least 1 clue.`,
          );
          return;
        }
        const mappedCols = dg.rows.map((r) => dg.solution[r]).filter(Boolean);
        if (mappedCols.length !== dg.rows.length || new Set(mappedCols).size !== dg.rows.length) {
          setError(
            `Question ${i + 1}: assign a unique column match for every row in the solution grid.`,
          );
          return;
        }
      } else {
        const validOpts = q.options.filter((o) => o.trim().length > 0);
        if (validOpts.length < 2) {
          setError(`Question ${i + 1} needs at least 2 answer options.`);
          return;
        }
        if (!q.options[q.correctIndex]?.trim()) {
          setError(`Question ${i + 1}: select a non-empty option as the correct answer.`);
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const result = await onPublishPack({
        title: title.trim(),
        subtitle: subtitle.trim(),
        discipline,
        difficulty,
        remixedFromTitle: initialPack?.title,
        questions: questions.map((q) => ({
          mechanic: q.mechanic,
          prompt: q.prompt,
          discipline: q.discipline,
          options: q.options,
          correctIndex: q.correctIndex,
          hint: q.hint,
          explanation: q.explanation,
          visualMatrix: q.visualMatrix,
          anagram: q.anagram,
          sequencePuzzle: q.sequencePuzzle,
          deductionGrid: q.deductionGrid,
        })),
      });
      if (result.pack) {
        onClose();
      } else {
        setError(result.error || 'Could not save pack. Check your entries and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!aiTopic.trim()) {
      setError('Enter a topic or theme to generate.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await onGenerateAiPack({
        topic: aiTopic.trim(),
        discipline: aiDiscipline,
        difficulty: aiDifficulty,
      });
      if (result.error) {
        setError(result.error);
      } else if (result.pack) {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pack-builder-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 mb-1">
              Arena &amp; Visual Matrix Studio
            </p>
            <h2 id="pack-builder-title" className="font-display text-2xl font-bold text-slate-900">
              Create Challenge Pack
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            aria-label="Close pack builder"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-6 pt-4 border-b border-slate-200 flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              setBuilderMode('manual');
              setError('');
            }}
            className={`pb-3 text-xs font-semibold border-b-2 transition-colors ${
              builderMode === 'manual'
                ? 'border-[#2563EB] text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Manual, Matrix &amp; Tactile Studio
          </button>
          <button
            type="button"
            onClick={() => {
              setBuilderMode('ai');
              setError('');
            }}
            className={`inline-flex items-center gap-1.5 pb-3 text-xs font-semibold border-b-2 transition-colors ${
              builderMode === 'ai'
                ? 'border-[#2563EB] text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
            AI Topic Generator
          </button>
        </div>

        {builderMode === 'ai' ? (
          <form onSubmit={handleAiSubmit} className="overflow-y-auto p-6 space-y-5">
            <p className="text-sm text-slate-600">
              Describe any subject—historical ciphers, astrophysics logic, or Victorian vocabulary—and generate a ready-to-play 4-question WitCraft pack.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Topic or Theme
              </label>
              <input
                type="text"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                maxLength={100}
                placeholder="e.g. Sherlock Holmes lateral deductions & idioms"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Discipline Focus
                </label>
                <select
                  value={aiDiscipline}
                  onChange={(e) => setAiDiscipline(e.target.value as Discipline)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="mixed">Mixed (Riddles + IQ + English)</option>
                  <option value="riddles">Lateral Riddles</option>
                  <option value="iq">Deductive Logic &amp; IQ</option>
                  <option value="english">English Mastery</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Difficulty
                </label>
                <select
                  value={aiDifficulty}
                  onChange={(e) => setAiDifficulty(e.target.value as Difficulty)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="Standard">Standard</option>
                  <option value="Advanced">Advanced</option>
                  <option value="Genius">Genius</option>
                </select>
              </div>
            </div>

            {error && <p className="text-xs font-medium text-[#DC2626]">{error}</p>}

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                {submitting ? 'Generating Pack...' : 'Generate & Publish'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleManualSubmit} className="overflow-y-auto p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pack Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={60}
                  placeholder="e.g. Visual Pattern & Cryptic Sprint"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Short Description
                </label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  maxLength={140}
                  placeholder="Brief summary of the puzzle theme or rules..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Discipline
                </label>
                <select
                  value={discipline}
                  onChange={(e) => setDiscipline(e.target.value as Discipline)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="riddles">Riddles</option>
                  <option value="iq">IQ &amp; Logic</option>
                  <option value="english">English</option>
                  <option value="mixed">Mixed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="Standard">Standard</option>
                  <option value="Advanced">Advanced</option>
                  <option value="Genius">Genius</option>
                </select>
              </div>
            </div>

            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Questions ({questions.length}/10)
                </h3>
                {questions.length < 10 && (
                  <button
                    type="button"
                    onClick={() => setQuestions((prev) => [...prev, emptyQuestion()])}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Question
                  </button>
                )}
              </div>

              {questions.map((q, qIdx) => {
                const activeCellObj =
                  editingCell && editingCell.qIdx === qIdx && q.visualMatrix
                    ? editingCell.target === 'grid'
                      ? q.visualMatrix.grid[editingCell.idx]
                      : q.visualMatrix.optionVisuals[editingCell.idx]
                    : null;

                return (
                  <div
                    key={qIdx}
                    className="p-4 rounded-xl border border-slate-200 bg-[#F8FAFC] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-tabular text-xs font-semibold text-slate-700">
                        Question {qIdx + 1}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'choice', label: 'Choice', icon: Type },
                            { id: 'matrix', label: '3×3 Matrix', icon: Grid3X3 },
                            { id: 'anagram', label: 'Anagram', icon: Shuffle },
                            { id: 'sequence', label: 'Sequence', icon: ListOrdered },
                            { id: 'deduction', label: 'Deduction', icon: Table2 },
                          ] as const
                        ).map((mode) => {
                          const Icon = mode.icon;
                          const active =
                            (mode.id === 'matrix' && Boolean(q.visualMatrix)) ||
                            (mode.id === 'anagram' && q.mechanic === 'anagram') ||
                            (mode.id === 'sequence' && q.mechanic === 'sequence') ||
                            (mode.id === 'deduction' && q.mechanic === 'deduction') ||
                            (mode.id === 'choice' && q.mechanic === 'choice' && !q.visualMatrix);
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => setQuestionType(qIdx, mode.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                                active
                                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                              {mode.label}
                            </button>
                          );
                        })}
                        {questions.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qIdx))}
                            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#DC2626] ml-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      type="text"
                      value={q.prompt}
                      onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
                      placeholder="Enter riddle, word clue, or puzzle prompt..."
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                    />

                    {/* Interactive Visual Matrix Designer */}
                    {q.visualMatrix && (
                      <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-4">
                        <p className="text-xs text-slate-600">
                          Click any of the 8 known matrix tiles or 4 option tiles below to customize its shape, fill, rotation, count, and center dot.
                        </p>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                          <div>
                            <p className="text-xs font-semibold text-slate-700 mb-2">3×3 Puzzle Grid</p>
                            <div className="grid grid-cols-3 gap-2 max-w-[230px]">
                              {q.visualMatrix.grid.map((cell, cIdx) => {
                                const isMissing = cIdx === 8;
                                const isSelected =
                                  editingCell?.qIdx === qIdx &&
                                  editingCell.target === 'grid' &&
                                  editingCell.idx === cIdx;
                                return (
                                  <button
                                    key={cIdx}
                                    type="button"
                                    disabled={isMissing}
                                    onClick={() =>
                                      setEditingCell({ qIdx, target: 'grid', idx: cIdx })
                                    }
                                    className={`aspect-square rounded-lg border flex items-center justify-center ${
                                      isMissing
                                        ? 'border-dashed border-[#2563EB] bg-[#2563EB]/5 cursor-default'
                                        : isSelected
                                          ? 'border-[#2563EB] ring-2 ring-[#2563EB]/25 bg-white'
                                          : 'border-slate-200 bg-white hover:border-slate-400'
                                    }`}
                                  >
                                    {cell ? (
                                      <MatrixCellSvg cell={cell} size={52} />
                                    ) : (
                                      <span className="font-mono-tabular text-sm font-bold text-[#2563EB]">
                                        ?
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div>
                            <p className="text-xs font-semibold text-slate-700 mb-2">
                              4 Answer Tiles (Mark Correct)
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              {q.visualMatrix.optionVisuals.map((cell, oIdx) => {
                                const isSelected =
                                  editingCell?.qIdx === qIdx &&
                                  editingCell.target === 'option' &&
                                  editingCell.idx === oIdx;
                                return (
                                  <div
                                    key={oIdx}
                                    className={`p-2 rounded-lg border flex flex-col items-center gap-1.5 ${
                                      isSelected
                                        ? 'border-[#2563EB] ring-2 ring-[#2563EB]/25 bg-white'
                                        : 'border-slate-200 bg-white'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingCell({ qIdx, target: 'option', idx: oIdx })
                                      }
                                      className="w-full flex justify-center"
                                    >
                                      <MatrixCellSvg cell={cell} size={48} />
                                    </button>
                                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                                      <input
                                        type="radio"
                                        name={`correct-${qIdx}`}
                                        checked={q.correctIndex === oIdx}
                                        onChange={() => updateQuestion(qIdx, { correctIndex: oIdx })}
                                        className="accent-[#2563EB]"
                                      />
                                      Tile {String.fromCharCode(65 + oIdx)}
                                    </label>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Tile Property Controls */}
                        {editingCell && editingCell.qIdx === qIdx && activeCellObj && (
                          <div className="pt-3 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Shape
                              </label>
                              <select
                                value={activeCellObj.shape}
                                onChange={(e) =>
                                  updateMatrixCell(qIdx, editingCell.target, editingCell.idx, {
                                    shape: e.target.value as MatrixShapeCell['shape'],
                                  })
                                }
                                className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                              >
                                <option value="circle">Circle</option>
                                <option value="triangle">Triangle</option>
                                <option value="square">Square</option>
                                <option value="diamond">Diamond</option>
                                <option value="hexagon">Hexagon</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Fill
                              </label>
                              <select
                                value={activeCellObj.fill}
                                onChange={(e) =>
                                  updateMatrixCell(qIdx, editingCell.target, editingCell.idx, {
                                    fill: e.target.value as MatrixShapeCell['fill'],
                                  })
                                }
                                className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                              >
                                <option value="outline">Outline</option>
                                <option value="striped">Striped</option>
                                <option value="solid">Solid</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Count
                              </label>
                              <select
                                value={activeCellObj.count}
                                onChange={(e) =>
                                  updateMatrixCell(qIdx, editingCell.target, editingCell.idx, {
                                    count: Number(e.target.value),
                                  })
                                }
                                className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                              >
                                <option value={1}>1</option>
                                <option value={2}>2</option>
                                <option value={3}>3</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Rotation
                              </label>
                              <select
                                value={activeCellObj.rotation}
                                onChange={(e) =>
                                  updateMatrixCell(qIdx, editingCell.target, editingCell.idx, {
                                    rotation: Number(e.target.value),
                                  })
                                }
                                className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                              >
                                {[0, 30, 45, 60, 90, 135, 180, 270].map((deg) => (
                                  <option key={deg} value={deg}>
                                    {deg}°
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="flex items-end">
                              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 pb-1.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(activeCellObj.dotCenter)}
                                  onChange={(e) =>
                                    updateMatrixCell(qIdx, editingCell.target, editingCell.idx, {
                                      dotCenter: e.target.checked,
                                    })
                                  }
                                  className="accent-[#2563EB]"
                                />
                                Center Dot
                              </label>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Interactive Word Anagram Designer */}
                    {q.mechanic === 'anagram' && q.anagram && (
                      <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Target Word (3–12 letters)
                            </label>
                            <input
                              type="text"
                              value={q.anagram.targetWord}
                              onChange={(e) => {
                                const word = e.target.value
                                  .toUpperCase()
                                  .replace(/[^A-Z]/g, '')
                                  .slice(0, 12);
                                updateQuestion(qIdx, {
                                  anagram: {
                                    targetWord: word,
                                    scrambledLetters: buildScrambledRack(word, q.anagramDecoys),
                                  },
                                });
                              }}
                              placeholder="CIPHER"
                              className="w-full px-3 py-1.5 text-sm font-mono-tabular uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Optional Decoy Letters (0–3)
                            </label>
                            <input
                              type="text"
                              value={q.anagramDecoys ?? ''}
                              onChange={(e) => {
                                const decoys = e.target.value
                                  .toUpperCase()
                                  .replace(/[^A-Z]/g, '')
                                  .slice(0, 3);
                                updateQuestion(qIdx, {
                                  anagramDecoys: decoys,
                                  anagram: {
                                    targetWord: q.anagram?.targetWord ?? '',
                                    scrambledLetters: buildScrambledRack(
                                      q.anagram?.targetWord ?? '',
                                      decoys,
                                    ),
                                  },
                                });
                              }}
                              placeholder="XZ"
                              className="w-full px-3 py-1.5 text-sm font-mono-tabular uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-slate-500 mr-1">Rack preview:</span>
                            {q.anagram.scrambledLetters.map((ch, idx) => (
                              <span
                                key={idx}
                                className="w-8 h-9 rounded-md border border-slate-300 bg-[#F8FAFC] flex items-center justify-center font-mono-tabular text-sm font-bold text-slate-900"
                              >
                                {ch}
                              </span>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(qIdx, {
                                anagram: {
                                  targetWord: q.anagram!.targetWord,
                                  scrambledLetters: buildScrambledRack(
                                    q.anagram!.targetWord,
                                    q.anagramDecoys,
                                  ),
                                },
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Shuffle className="w-3 h-3" />
                            Reshuffle Rack
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Interactive Sequence Builder Designer */}
                    {q.mechanic === 'sequence' && q.sequencePuzzle && (
                      <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Starting Pattern (comma-sep)
                            </label>
                            <input
                              type="text"
                              value={q.sequenceFixedText ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateQuestion(qIdx, {
                                  sequenceFixedText: val,
                                  sequencePuzzle: buildSequenceData(
                                    val,
                                    q.sequenceAnswerText ?? '',
                                    q.sequenceDecoyText ?? '',
                                  ),
                                });
                              }}
                              placeholder="2, 6, 12, 20"
                              className="w-full px-3 py-1.5 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Missing Solution Steps
                            </label>
                            <input
                              type="text"
                              value={q.sequenceAnswerText ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateQuestion(qIdx, {
                                  sequenceAnswerText: val,
                                  sequencePuzzle: buildSequenceData(
                                    q.sequenceFixedText ?? '',
                                    val,
                                    q.sequenceDecoyText ?? '',
                                  ),
                                });
                              }}
                              placeholder="30, 42"
                              className="w-full px-3 py-1.5 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Decoy Tiles (optional)
                            </label>
                            <input
                              type="text"
                              value={q.sequenceDecoyText ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateQuestion(qIdx, {
                                  sequenceDecoyText: val,
                                  sequencePuzzle: buildSequenceData(
                                    q.sequenceFixedText ?? '',
                                    q.sequenceAnswerText ?? '',
                                    val,
                                  ),
                                });
                              }}
                              placeholder="28, 40"
                              className="w-full px-3 py-1.5 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="text-xs font-mono-tabular text-slate-600">
                            Strip:{' '}
                            <strong className="text-slate-900">
                              {q.sequencePuzzle.fixedItems.join(' → ')} → [
                              {q.sequencePuzzle.correctSequence.join(' → ')}]
                            </strong>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(qIdx, {
                                sequencePuzzle: buildSequenceData(
                                  q.sequenceFixedText ?? '',
                                  q.sequenceAnswerText ?? '',
                                  q.sequenceDecoyText ?? '',
                                ),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Shuffle className="w-3 h-3" />
                            Reshuffle Pool ({q.sequencePuzzle.tilePool.length} tiles)
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Interactive Logic Deduction Grid Designer */}
                    {q.mechanic === 'deduction' && q.deductionGrid && (
                      <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Row Entities (2–4 comma-sep)
                            </label>
                            <input
                              type="text"
                              value={q.deductionRowsText ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateQuestion(qIdx, {
                                  deductionRowsText: val,
                                  deductionGrid: buildDeductionData(
                                    val,
                                    q.deductionColsText ?? '',
                                    q.deductionCluesText ?? '',
                                    q.deductionGrid?.solution,
                                  ),
                                });
                              }}
                              placeholder="Aria, Devon, Kiran"
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Column Matches (same count)
                            </label>
                            <input
                              type="text"
                              value={q.deductionColsText ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateQuestion(qIdx, {
                                  deductionColsText: val,
                                  deductionGrid: buildDeductionData(
                                    q.deductionRowsText ?? '',
                                    val,
                                    q.deductionCluesText ?? '',
                                    q.deductionGrid?.solution,
                                  ),
                                });
                              }}
                              placeholder="Ruby Key, Sapphire Key, Emerald Key"
                              className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Clues (one per line)
                          </label>
                          <textarea
                            rows={3}
                            value={q.deductionCluesText ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateQuestion(qIdx, {
                                deductionCluesText: val,
                                deductionGrid: buildDeductionData(
                                  q.deductionRowsText ?? '',
                                  q.deductionColsText ?? '',
                                  val,
                                  q.deductionGrid?.solution,
                                ),
                              });
                            }}
                            placeholder={'1. Aria does not hold the Ruby Key.\n2. Devon holds the Emerald Key.'}
                            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>

                        {q.deductionGrid.rows.length !== q.deductionGrid.cols.length && (
                          <p className="text-xs font-medium text-[#DC2626]">
                            Row count ({q.deductionGrid.rows.length}) must match column count ({q.deductionGrid.cols.length}) before publishing.
                          </p>
                        )}

                        {q.deductionGrid.rows.length >= 2 && q.deductionGrid.cols.length >= 2 && (
                          <div>
                            <p className="text-xs font-semibold text-slate-700 mb-1.5">
                              Click the target solution match (✓) for each row:
                            </p>
                            <div className="overflow-x-auto border border-slate-200 rounded-lg">
                              <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                  <tr className="bg-[#F8FAFC] border-b border-slate-200">
                                    <th className="py-2 px-3 font-semibold text-slate-500">Entity</th>
                                    {q.deductionGrid.cols.map((col) => (
                                      <th
                                        key={col}
                                        className="py-2 px-3 font-semibold text-slate-700 text-center border-l border-slate-200"
                                      >
                                        {col}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200">
                                  {q.deductionGrid.rows.map((row) => (
                                    <tr key={row}>
                                      <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                                        {row}
                                      </td>
                                      {q.deductionGrid!.cols.map((col) => {
                                        const selected = q.deductionGrid!.solution[row] === col;
                                        return (
                                          <td
                                            key={col}
                                            className={`border-l border-slate-200 p-1 text-center ${
                                              selected ? 'bg-[#ECFDF5]' : 'bg-white'
                                            }`}
                                          >
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const nextSol = { ...q.deductionGrid!.solution };
                                                for (const otherRow of q.deductionGrid!.rows) {
                                                  if (otherRow !== row && nextSol[otherRow] === col) {
                                                    delete nextSol[otherRow];
                                                  }
                                                }
                                                nextSol[row] = col;
                                                updateQuestion(qIdx, {
                                                  deductionGrid: {
                                                    ...q.deductionGrid!,
                                                    solution: nextSol,
                                                  },
                                                });
                                              }}
                                              className="w-full h-8 rounded flex items-center justify-center hover:bg-slate-50"
                                              aria-label={`Match ${row} to ${col}`}
                                            >
                                              {selected ? (
                                                <Check className="w-4 h-4 text-[#059669]" />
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
                          </div>
                        )}
                      </div>
                    )}

                    {/* Standard 4 text options (hidden when using Visual Matrix or Tactile tiles) */}
                    {!q.visualMatrix && q.mechanic === 'choice' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {q.options.map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`correct-${qIdx}`}
                              checked={q.correctIndex === optIdx}
                              onChange={() => updateQuestion(qIdx, { correctIndex: optIdx })}
                              aria-label={`Mark option ${optIdx + 1} as correct`}
                              className="accent-[#2563EB] w-4 h-4 shrink-0"
                            />
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => updateOption(qIdx, optIdx, e.target.value)}
                              placeholder={`Option ${optIdx + 1}${optIdx >= 2 ? ' (optional)' : ''}`}
                              className="flex-1 px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={q.hint}
                        onChange={(e) => updateQuestion(qIdx, { hint: e.target.value })}
                        placeholder="Optional hint..."
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                      />
                      <input
                        type="text"
                        value={q.explanation}
                        onChange={(e) => updateQuestion(qIdx, { explanation: e.target.value })}
                        placeholder="Explanation shown after answering..."
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {error && <p className="text-xs font-medium text-[#DC2626]">{error}</p>}

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {submitting ? 'Publishing...' : 'Publish to Arena'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
