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
  {
    bg: "bg-orange-100",
    text: "text-orange-700",
    bar: "bg-orange-500",
    border: "border-orange-200",
  },
  { bg: "bg-amber-100", text: "text-amber-700", bar: "bg-amber-500", border: "border-amber-200" },
  { bg: "bg-lime-100", text: "text-lime-700", bar: "bg-lime-600", border: "border-lime-200" },
  { bg: "bg-green-100", text: "text-green-700", bar: "bg-green-500", border: "border-green-200" },
  {
    bg: "bg-emerald-100",
    text: "text-emerald-700",
    bar: "bg-emerald-600",
    border: "border-emerald-200",
  },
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
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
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
            className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-shrink-0 items-start justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">SAW / MCDM Score Breakdown</h3>
                <p className="mt-0.5 text-sm text-slate-500">Live calculation for this applicant</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
              {sortedBands.length > 0 && (
                <section>
                  <p className="mb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    BARS Scoring Bands
                  </p>
                  <div className="flex overflow-hidden rounded-lg border border-slate-200">
                    {sortedBands.map((band, i) => {
                      const c = getBandColor(i);
                      return (
                        <div
                          key={i}
                          className={`flex-1 px-2 py-2 ${c.bg} border-r border-white/60 text-center last:border-r-0`}
                        >
                          <div
                            className={`text-[11px] font-semibold ${c.text} truncate leading-tight`}
                          >
                            {band.label}
                          </div>
                          <div className={`mt-0.5 text-[10px] ${c.text} opacity-75`}>
                            {band.minScore}–{band.maxScore}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {hasLiveData && (
                <section>
                  <p className="mb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Qualification Breakdown
                  </p>
                  <div className="overflow-hidden rounded-lg border border-slate-200 text-sm">
                    <div className="grid grid-cols-[1fr_72px_120px_52px_76px] gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                      <div>Qualification</div>
                      <div className="text-center">Score</div>
                      <div className="text-center">BARS Band</div>
                      <div className="text-center">Wt.</div>
                      <div className="text-right">Contrib.</div>
                    </div>

                    {rows.map((row, i) => (
                      <div
                        key={i}
                        className="grid grid-cols-[1fr_72px_120px_52px_76px] items-center gap-2 border-b border-slate-100 px-3 py-3 last:border-b-0"
                      >
                        <div className="text-xs leading-snug font-medium text-slate-800">
                          {row.name}
                        </div>

                        {/* Score + mini bar */}
                        <div className="text-center">
                          <div className="font-mono text-xs font-semibold text-slate-700">
                            {row.score.toFixed(1)}
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${row.color?.bar ?? "bg-slate-400"}`}
                              style={{ width: `${Math.max(2, row.score)}%` }}
                            />
                          </div>
                        </div>

                        <div className="text-center">
                          {row.band && row.color ? (
                            <span
                              className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${row.color.bg} ${row.color.text} ${row.color.border}`}
                            >
                              {row.band.label}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>

                        <div className="text-center text-xs text-slate-600">{row.weight}%</div>
                        <div className="text-right font-mono text-xs font-semibold text-slate-800">
                          {row.contribution.toFixed(2)}
                        </div>
                      </div>
                    ))}

                    <div className="grid grid-cols-[1fr_72px_120px_52px_76px] items-center gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2.5">
                      <div className="col-span-3 text-xs font-bold text-slate-700">
                        Base total{" "}
                        <span className="font-normal text-slate-400">(before normalization)</span>
                      </div>
                      <div className="text-center text-xs font-bold text-slate-700">
                        {totalWeight}%
                      </div>
                      <div className="text-right font-mono text-xs font-bold text-slate-900">
                        {totalContribution.toFixed(2)}
                      </div>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-slate-400">
                    Contribution = (score ÷ 100) × weight. Final grade normalizes against the
                    highest raw score per qualification across all applicants in the batch.
                  </p>
                </section>
              )}

              {/* Final score + threshold bar */}
              {overallScore !== null && (
                <section>
                  <p className="mb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Final Score & Threshold
                  </p>
                  <div className="space-y-4 rounded-lg border border-slate-200 px-4 py-4">
                    <div>
                      <div className="mb-2 flex justify-between text-xs text-slate-600">
                        <span>SAW Score (normalized)</span>
                        <span className="text-sm font-bold text-slate-900">
                          {overallScore.toFixed(2)} / 100
                        </span>
                      </div>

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
                        <div
                          className="absolute top-0 bottom-0 w-0.5 rounded-full bg-slate-600"
                          style={{ left: `${passingScore}%` }}
                        >
                          <span className="absolute -top-5 left-1 text-[10px] font-semibold whitespace-nowrap text-slate-600">
                            ≥{passingScore} Qualified
                          </span>
                        </div>
                        <div
                          className="absolute top-0 bottom-0 w-0.5 rounded-full bg-slate-400"
                          style={{ left: `${passingMin}%` }}
                        >
                          <span className="absolute -bottom-5 left-1 text-[10px] whitespace-nowrap text-slate-400">
                            ≥{passingMin} Waitlisted
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 flex items-center justify-between pt-1">
                      <span className="text-xs text-slate-600">Decision</span>
                      {statusLabel && (
                        <span
                          className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusColor}`}
                        >
                          {statusLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </section>
              )}

              <section>
                <p className="mb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Formula Reference
                </p>
                <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-xs text-slate-700">
                  <div>x_ij = raw AI score (0–100)</div>
                  <div>
                    r_ij = x_ij / max_i(x_ij){" "}
                    <span className="ml-2 font-sans text-slate-400">normalize</span>
                  </div>
                  <div>
                    w_j = weight_j / 100{" "}
                    <span className="ml-2 font-sans text-slate-400">decimal weight</span>
                  </div>
                  <div>
                    v_ij = w_j × r_ij{" "}
                    <span className="ml-2 font-sans text-slate-400">weighted score</span>
                  </div>
                  <div>
                    V_i = Σ v_ij{" "}
                    <span className="ml-2 font-sans text-slate-400">total SAW value</span>
                  </div>
                  <div>Final = V_i × 100</div>
                </div>
              </section>
            </div>

            <div className="flex-shrink-0 border-t border-slate-200 px-5 py-3">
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
