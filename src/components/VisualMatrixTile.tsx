import { useId } from 'react';
import { MatrixShapeCell, VisualMatrixData } from '../types.ts';

interface SingleCellSvgProps {
  cell: MatrixShapeCell;
  size?: number;
}

export function MatrixCellSvg({ cell, size = 76 }: SingleCellSvgProps) {
  const rawId = useId();
  const patternId = `stripe-${rawId.replace(/:/g, '')}`;

  const fillVal =
    cell.fill === 'solid'
      ? '#1E293B'
      : cell.fill === 'striped'
        ? `url(#${patternId})`
        : 'none';

  const offsets =
    cell.count === 1
      ? [{ x: 50, y: 50, s: 1 }]
      : cell.count === 2
        ? [
            { x: 34, y: 50, s: 0.62 },
            { x: 66, y: 50, s: 0.62 },
          ]
        : [
            { x: 50, y: 31, s: 0.52 },
            { x: 33, y: 66, s: 0.52 },
            { x: 67, y: 66, s: 0.52 },
          ];

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className="mx-auto block">
      <defs>
        <pattern
          id={patternId}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="8" height="8" fill="#FFFFFF" />
          <line x1="0" y1="0" x2="0" y2="8" stroke="#2563EB" strokeWidth="3.5" />
        </pattern>
      </defs>

      {offsets.map((pos, idx) => (
        <g
          key={idx}
          transform={`translate(${pos.x}, ${pos.y}) rotate(${cell.rotation}) scale(${pos.s})`}
        >
          {cell.shape === 'circle' && (
            <circle
              cx="0"
              cy="0"
              r="24"
              fill={fillVal}
              stroke="#1E293B"
              strokeWidth="4"
            />
          )}
          {cell.shape === 'square' && (
            <rect
              x="-21"
              y="-21"
              width="42"
              height="42"
              rx="3"
              fill={fillVal}
              stroke="#1E293B"
              strokeWidth="4"
            />
          )}
          {cell.shape === 'triangle' && (
            <polygon
              points="0,-24 23,19 -23,19"
              fill={fillVal}
              stroke="#1E293B"
              strokeWidth="4"
              strokeLinejoin="round"
            />
          )}
          {cell.shape === 'diamond' && (
            <polygon
              points="0,-25 22,0 0,25 -22,0"
              fill={fillVal}
              stroke="#1E293B"
              strokeWidth="4"
              strokeLinejoin="round"
            />
          )}
          {cell.shape === 'hexagon' && (
            <polygon
              points="0,-24 21,-12 21,12 0,24 -21,12 -21,-12"
              fill={fillVal}
              stroke="#1E293B"
              strokeWidth="4"
              strokeLinejoin="round"
            />
          )}
          {cell.dotCenter && (
            <circle
              cx="0"
              cy="0"
              r="5.5"
              fill={cell.fill === 'solid' ? '#FFFFFF' : '#2563EB'}
            />
          )}
        </g>
      ))}
    </svg>
  );
}

interface VisualMatrixGridProps {
  matrix: VisualMatrixData;
}

export function VisualMatrixGrid({ matrix }: VisualMatrixGridProps) {
  return (
    <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 sm:p-5 max-w-sm mx-auto">
      <div className="grid grid-cols-3 gap-2.5">
        {matrix.grid.map((cell, idx) => (
          <div
            key={idx}
            className={`aspect-square rounded-lg border flex items-center justify-center ${
              cell === null
                ? 'border-dashed border-[#2563EB] bg-[#2563EB]/5'
                : 'border-slate-200 bg-white'
            }`}
          >
            {cell ? (
              <MatrixCellSvg cell={cell} size={74} />
            ) : (
              <span className="font-mono-tabular text-lg font-semibold text-[#2563EB]">?</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
