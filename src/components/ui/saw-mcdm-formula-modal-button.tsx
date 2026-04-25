"use client";

import { useState } from "react";
import { Calculator, X } from "lucide-react";

type QualificationRow = {
  name: string;
  weight: number;
  rawScore: number | null;
};

type ScoringBand = {
  minScore: number;
  maxScore: number;
  label: string;
  description?: string;
};

type Props = {
  qualifications?: QualificationRow[];
  scoringBands?: ScoringBand[];
  overallScore?: number | null;
  passingScore?: number;
};

const BAND_COLORS = [
  { bg: "bg-red-100", text: "text-red-700", bar: "bg-red-500", border: "border-red-200" },
  { bg: "bg-orange-100", text: "text-orange-700", bar: "bg-orange-500", border: "border-orange-200" },
  { bg: "bg-amber-100", text: "text-amber-700", bar: "bg-amber-500", border: "border-amber-200" },
  { bg: "bg-lime-100", text: "text-lime-700", bar: "bg-lime-600", border: "border-lime-200" },
  { bg: "bg-green-100", text: "text-green-700", bar: "bg-green-500", border: "border-green-200" },
  { bg: "bg-emerald-100", text: "text-emerald-700", bar: "bg-emerald-600", border: "border-emerald-200" },
];

function getBandColor(index: number) {
  return BAND_COLORS[Math.min(Math.max(index, 0), BAND_COLORS.length - 1)];
}

function findBandIndex(score: number, sortedBands: ScoringBand[]): number {
  for (let i = 0; i < sortedBands.length; i++) {
    if (score >= sortedBands[i].minScore && score <= sortedBands[i].maxScore) return i;
  }
  return -1;
}

export function SawMcdmFormulaModalButton({
  qualifications = [],
  scoringBands = [],
  overallScore = null,
  passingScore = 75,
}: Props) {
  const [isOpen, setIsOpen] = useState(false);

  const sortedBands = [...scoringBands].sort((a, b) => a.minScore - b.minScore);

  const rows = qualifications.map((q) => {
    const score = q.rawScore ?? 0;
    const bandIdx = findBandIndex(score, sortedBands);
    const band = bandIdx >= 0 ? sortedBands[bandIdx] : null;
    const color = bandIdx >= 0 ? getBandColor(bandIdx) : null;
    const contribution = (q.weight / 100) * (score / 100) * 100;
    return { ...q, score, bandIdx, band, color, contribution };
  });

  const totalWeight = rows.reduce((s, r) => s + r.weight, 0);
  const totalContribution = rows.reduce((s, r) => s + r.contribution, 0);

  const passingMin = passingScore - 15;
  const statusLabel =
    overallScore === null
      ? null
      : overallScore >= passingScore
        ? "Qualified"
        : overallScore >= passingMin
          ? "Waitlisted"
          : "Unqualified";

  const statusColor =
    statusLabel === "Qualified"
      ? "text-green-700 bg-green-50 border-green-300"
      : statusLabel === "Waitlisted"
        ? "text-amber-700 bg-amber-50 border-amber-300"
        : "text-red-700 bg-red-50 border-red-300";

  const hasLiveData = rows.length > 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
      >
        <Calculator className="h-4 w-4" />
        View SAW / MCDM Breakdown
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 flex-shrink-0">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">SAW / MCDM Score Breakdown</h3>
                <p className="mt-0.5 text-sm text-slate-500">Live calculation for this applicant</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 transition-colors"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable body */}
            <div className="overflow-y-auto flex-1 px-5 py-5 space-y-6">

              {/* BARS band reference */}
              {sortedBands.length > 0 && (
                <section>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    BARS Scoring Bands
                  </p>
                  <div className="flex rounded-lg overflow-hidden border border-slate-200">
                    {sortedBands.map((band, i) => {
                      const c = getBandColor(i);
                      return (
                        <div
                          key={i}
                          className={`flex-1 px-2 py-2 ${c.bg} border-r border-white/60 last:border-r-0 text-center`}
                        >
                          <div className={`text-[11px] font-semibold ${c.text} leading-tight truncate`}>
                            {band.label}
                          </div>
                          <div className={`text-[10px] mt-0.5 ${c.text} opacity-75`}>
                            {band.minScore}–{band.maxScore}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Per-qualification breakdown */}
              {hasLiveData && (
                <section>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Qualification Breakdown
                  </p>
                  <div className="border border-slate-200 rounded-lg overflow-hidden text-sm">
                    {/* Header */}
                    <div className="grid grid-cols-[1fr_72px_120px_52px_76px] bg-slate-50 border-b border-slate-200 px-3 py-2 gap-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                      <div>Qualification</div>
                      <div className="text-center">Score</div>
                      <div className="text-center">BARS Band</div>
                      <div className="text-center">Wt.</div>
                      <div className="text-right">Contrib.</div>
                    </div>

                    {rows.map((row, i) => (
                      <div
                        key={i}
                        className="grid grid-cols-[1fr_72px_120px_52px_76px] px-3 py-3 gap-2 border-b border-slate-100 last:border-b-0 items-center"
                      >
                        <div className="text-xs font-medium text-slate-800 leading-snug">{row.name}</div>

                        {/* Score + mini bar */}
                        <div className="text-center">
                          <div className="text-xs font-mono font-semibold text-slate-700">{row.score.toFixed(1)}</div>
                          <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${row.color?.bar ?? "bg-slate-400"}`}
                              style={{ width: `${Math.max(2, row.score)}%` }}
                            />
                          </div>
                        </div>

                        {/* BARS band badge */}
                        <div className="text-center">
                          {row.band && row.color ? (
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium border ${row.color.bg} ${row.color.text} ${row.color.border}`}
                            >
                              {row.band.label}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>

                        <div className="text-center text-xs text-slate-600">{row.weight}%</div>
                        <div className="text-right text-xs font-mono font-semibold text-slate-800">
                          {row.contribution.toFixed(2)}
                        </div>
                      </div>
                    ))}

                    {/* Total row */}
                    <div className="grid grid-cols-[1fr_72px_120px_52px_76px] px-3 py-2.5 gap-2 bg-slate-50 border-t border-slate-200 items-center">
                      <div className="text-xs font-bold text-slate-700 col-span-3">
                        Base total <span className="font-normal text-slate-400">(before normalization)</span>
                      </div>
                      <div className="text-center text-xs font-bold text-slate-700">{totalWeight}%</div>
                      <div className="text-right text-xs font-bold font-mono text-slate-900">
                        {totalContribution.toFixed(2)}
                      </div>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-400 leading-snug">
                    Contribution = (score ÷ 100) × weight. Final grade normalizes against the highest raw
                    score per qualification across all applicants in the batch.
                  </p>
                </section>
              )}

              {/* Final score + threshold bar */}
              {overallScore !== null && (
                <section>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Final Score & Threshold
                  </p>
                  <div className="rounded-lg border border-slate-200 px-4 py-4 space-y-4">
                    <div>
                      <div className="flex justify-between text-xs text-slate-600 mb-2">
                        <span>SAW Score (normalized)</span>
                        <span className="font-bold text-slate-900 text-sm">{overallScore.toFixed(2)} / 100</span>
                      </div>

                      {/* Score bar with threshold markers */}
                      <div className="relative h-4 rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all ${
                            overallScore >= passingScore
                              ? "bg-green-500"
                              : overallScore >= passingMin
                                ? "bg-amber-500"
                                : "bg-red-500"
                          }`}
                          style={{ width: `${overallScore}%` }}
                        />
                        {/* Qualified threshold */}
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-slate-600 rounded-full"
                          style={{ left: `${passingScore}%` }}
                        >
                          <span className="absolute -top-5 left-1 text-[10px] font-semibold text-slate-600 whitespace-nowrap">
                            ≥{passingScore} Qualified
                          </span>
                        </div>
                        {/* Waitlisted threshold */}
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-slate-400 rounded-full"
                          style={{ left: `${passingMin}%` }}
                        >
                          <span className="absolute -bottom-5 left-1 text-[10px] text-slate-400 whitespace-nowrap">
                            ≥{passingMin} Waitlisted
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 flex items-center justify-between pt-1">
                      <span className="text-xs text-slate-600">Decision</span>
                      {statusLabel && (
                        <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${statusColor}`}>
                          {statusLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* Formula reference */}
              <section>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Formula Reference
                </p>
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 space-y-1 text-xs font-mono text-slate-700">
                  <div>x_ij  = raw AI score (0–100)</div>
                  <div>r_ij  = x_ij / max_i(x_ij) <span className="text-slate-400 font-sans ml-2">normalize</span></div>
                  <div>w_j   = weight_j / 100       <span className="text-slate-400 font-sans ml-2">decimal weight</span></div>
                  <div>v_ij  = w_j × r_ij           <span className="text-slate-400 font-sans ml-2">weighted score</span></div>
                  <div>V_i   = Σ v_ij               <span className="text-slate-400 font-sans ml-2">total SAW value</span></div>
                  <div>Final = V_i × 100</div>
                </div>
              </section>
            </div>

            {/* Footer */}
            <div className="border-t border-slate-200 px-5 py-3 flex-shrink-0">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
