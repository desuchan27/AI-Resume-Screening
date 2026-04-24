"use client";

import { useState } from "react";
import { Calculator, X } from "lucide-react";

export function SawMcdmFormulaModalButton() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
      >
        <Calculator className="h-4 w-4" />
        View SAW/MCDM Formula
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  SAW / MCDM Scoring Formula
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Full calculation flow used for applicant ranking.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-md p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close formula modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 px-5 py-4 text-sm text-slate-700">
              <p>
                1) Raw AI score for applicant i on qualification j:
                <br />
                <span className="font-mono text-slate-900">x_ij</span>
              </p>

              <p>
                2) Normalize each qualification (benefit criterion):
                <br />
                <span className="font-mono text-slate-900">r_ij = x_ij / max_i(x_ij)</span>
              </p>

              <p>
                3) Convert qualification weight to decimal:
                <br />
                <span className="font-mono text-slate-900">w_j = weight_j / 100</span>
              </p>

              <p>
                4) Weighted score per qualification:
                <br />
                <span className="font-mono text-slate-900">v_ij = w_j * r_ij</span>
              </p>

              <p>
                5) Total preference value for applicant i:
                <br />
                <span className="font-mono text-slate-900">V_i = sum_j(v_ij)</span>
              </p>

              <p>
                6) Final displayed score:
                <br />
                <span className="font-mono text-slate-900">Final Score (%) = V_i * 100</span>
              </p>

              <p>
                7) Decision labels:
                <br />
                <span className="font-mono text-slate-900">Qualified: score &gt;= passing score</span>
                <br />
                <span className="font-mono text-slate-900">
                  Waitlisted: score &gt;= (passing score - 15) and &lt; passing score
                </span>
                <br />
                <span className="font-mono text-slate-900">Unqualified: score &lt; (passing score - 15)</span>
              </p>
            </div>

            <div className="border-t border-slate-200 px-5 py-4">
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
