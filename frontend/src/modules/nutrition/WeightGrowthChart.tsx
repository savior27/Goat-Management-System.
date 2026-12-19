import type { IndividualGrowthReportItem } from '../../types/goats';

const SERIES_COLORS = ['#1B4332', '#D97706', '#0284C7', '#991B1B'];

interface WeightGrowthChartProps {
  items: IndividualGrowthReportItem[];
  title?: string;
}

export function WeightGrowthChart({ items, title }: WeightGrowthChartProps) {
  const validItems = items
    .filter((item) => item.series.length > 0)
    .slice(0, 4);

  if (validItems.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#D4DBD0] bg-[#FAFBF9] p-6 text-center text-xs text-[#64746A]">
        Record weight measurements to visualize growth charts and comparisons.
      </div>
    );
  }

  const allPoints = validItems.flatMap((it) => it.series);
  const allDates = Array.from(new Set(allPoints.map((p) => p.date))).sort();
  const minW = Math.max(
    0,
    Math.floor(Math.min(...allPoints.map((p) => p.weightKg)) - 2)
  );
  const maxW = Math.ceil(Math.max(...allPoints.map((p) => p.weightKg)) + 2);
  const wSpan = Math.max(1, maxW - minW);

  const svgWidth = 680;
  const svgHeight = 250;
  const padLeft = 46;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 36;
  const innerW = svgWidth - padLeft - padRight;
  const innerH = svgHeight - padTop - padBottom;

  const getX = (date: string) => {
    if (allDates.length <= 1) return padLeft + innerW / 2;
    const idx = allDates.indexOf(date);
    return padLeft + (idx / (allDates.length - 1)) * innerW;
  };

  const getY = (kg: number) =>
    padTop + innerH - ((kg - minW) / wSpan) * innerH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) =>
    Math.round((minW + frac * wSpan) * 10) / 10
  );

  return (
    <div className="space-y-3 rounded-xl border border-[#DCE2D7] bg-white p-4">
      {title && (
        <p className="text-xs font-bold uppercase tracking-wider text-[#54625A]">
          {title}
        </p>
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-3 text-xs">
        {validItems.map((item, idx) => (
          <div key={item.goatId} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
            />
            <span className="font-mono font-bold text-[#132A1F]">
              {item.tagNumber}
            </span>
            {item.name && (
              <span className="text-[#54625A]">({item.name})</span>
            )}
          </div>
        ))}
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-60 w-full min-w-[460px]"
          role="img"
          aria-label={title || 'Goat weight growth chart'}
        >
          {/* Horizontal grid lines */}
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke="#ECEFE8"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="#64746A"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* X-axis labels */}
          {allDates.map((d, i) => {
            if (
              allDates.length > 6 &&
              i !== 0 &&
              i !== allDates.length - 1 &&
              i % Math.ceil(allDates.length / 5) !== 0
            ) {
              return null;
            }
            return (
              <text
                key={d}
                x={getX(d)}
                y={svgHeight - 10}
                textAnchor="middle"
                fontSize="10"
                fill="#64746A"
              >
                {d.slice(5)}
              </text>
            );
          })}

          {/* Series lines + points */}
          {validItems.map((item, idx) => {
            const color = SERIES_COLORS[idx % SERIES_COLORS.length];
            const pathD = item.series
              .map(
                (pt, i) =>
                  `${i === 0 ? 'M' : 'L'} ${getX(pt.date).toFixed(1)} ${getY(pt.weightKg).toFixed(1)}`
              )
              .join(' ');

            return (
              <g key={item.goatId}>
                {item.series.length > 1 && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={color}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {item.series.map((pt, ptIdx) => (
                  <circle
                    key={`${item.goatId}-${pt.date}-${ptIdx}`}
                    cx={getX(pt.date)}
                    cy={getY(pt.weightKg)}
                    r="4"
                    fill={color}
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  >
                    <title>
                      {item.tagNumber} • {pt.date}: {pt.weightKg} kg
                    </title>
                  </circle>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
