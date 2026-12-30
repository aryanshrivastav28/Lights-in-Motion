"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import {
  formatRangeDisplayLabel,
  getIstTodayString,
} from "@/lib/data/historical-analytics";

export type AnalyticsPresetId =
  | "all"
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "this_month"
  | "last_month"
  | "custom";

interface AnalyticsDateRangePickerProps {
  preset: AnalyticsPresetId;
  startDate: string;
  endDate: string;
  ordersCount: number;
  sessionsCount: number;
  isLoading?: boolean;
  onChangeRange: (next: {
    preset: AnalyticsPresetId;
    startDate: string;
    endDate: string;
  }) => void;
}

function addDaysIst(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function getPresetBounds(
  preset: Exclude<AnalyticsPresetId, "all" | "custom">,
  today: string
): { startDate: string; endDate: string } {
  const [y, m] = today.split("-").map(Number);
  if (preset === "today") return { startDate: today, endDate: today };
  if (preset === "yesterday") {
    const yest = addDaysIst(today, -1);
    return { startDate: yest, endDate: yest };
  }
  if (preset === "7d") {
    return { startDate: addDaysIst(today, -6), endDate: today };
  }
  if (preset === "30d") {
    return { startDate: addDaysIst(today, -29), endDate: today };
  }
  if (preset === "this_month") {
    return {
      startDate: `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-01`,
      endDate: today,
    };
  }
  // last_month
  const firstOfThis = new Date(Date.UTC(y, m - 1, 1));
  const lastOfPrev = new Date(firstOfThis.getTime() - 24 * 60 * 60 * 1000);
  const py = lastOfPrev.getUTCFullYear();
  const pm = lastOfPrev.getUTCMonth() + 1;
  const pd = lastOfPrev.getUTCDate();
  return {
    startDate: `${String(py).padStart(4, "0")}-${String(pm).padStart(2, "0")}-01`,
    endDate: `${String(py).padStart(4, "0")}-${String(pm).padStart(2, "0")}-${String(pd).padStart(2, "0")}`,
  };
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export const AnalyticsDateRangePicker: React.FC<AnalyticsDateRangePickerProps> = ({
  preset,
  startDate,
  endDate,
  ordersCount,
  sessionsCount,
  isLoading,
  onChangeRange,
}) => {
  const today = useMemo(() => getIstTodayString(), []);
  const [open, setOpen] = useState(false);
  const [draftStart, setDraftStart] = useState<string>(startDate || today);
  const [draftEnd, setDraftEnd] = useState<string>(endDate || today);
  const [selectingEnd, setSelectingEnd] = useState(false);

  const initialCalMonth = (endDate || startDate || today).slice(0, 7);
  const [calYear, calMonthNum] = initialCalMonth.split("-").map(Number);
  const [viewYear, setViewYear] = useState<number>(calYear || 2026);
  const [viewMonth, setViewMonth] = useState<number>((calMonthNum || 12) - 1); // 0-indexed

  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      const targetStart = startDate || getPresetBounds("this_month", today).startDate;
      const targetEnd = endDate || today;
      setDraftStart(targetStart);
      setDraftEnd(targetEnd);
      setSelectingEnd(false);
      const [y, m] = targetEnd.split("-").map(Number);
      if (y && m) {
        setViewYear(y);
        setViewMonth(m - 1);
      }
    }
  }, [open, startDate, endDate, today]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const prefix = `${String(viewYear).padStart(4, "0")}-${String(viewMonth + 1).padStart(2, "0")}`;
    const cells: Array<{ day: number | null; dateStr?: string }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        dateStr: `${prefix}-${String(d).padStart(2, "0")}`,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthHeading = new Date(Date.UTC(viewYear, viewMonth, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleDayClick = (dateStr: string) => {
    if (dateStr > today) return;
    if (!selectingEnd) {
      setDraftStart(dateStr);
      setDraftEnd(dateStr);
      setSelectingEnd(true);
    } else {
      if (dateStr < draftStart) {
        setDraftEnd(draftStart);
        setDraftStart(dateStr);
      } else {
        setDraftEnd(dateStr);
      }
      setSelectingEnd(false);
    }
  };

  const handleQuickPreset = (id: Exclude<AnalyticsPresetId, "custom">) => {
    if (id === "all") {
      onChangeRange({ preset: "all", startDate: "", endDate: "" });
      setOpen(false);
      return;
    }
    const bounds = getPresetBounds(id, today);
    onChangeRange({ preset: id, startDate: bounds.startDate, endDate: bounds.endDate });
    setOpen(false);
  };

  const handleApplyCustom = () => {
    let s = draftStart || today;
    let e = draftEnd || s;
    if (s > e) [s, e] = [e, s];
    onChangeRange({ preset: "custom", startDate: s, endDate: e });
    setOpen(false);
  };

  const buttonLabel =
    preset === "all" || (!startDate && !endDate)
      ? "Every Month (All Time)"
      : formatRangeDisplayLabel(startDate, endDate);

  const presetsList: Array<{ id: Exclude<AnalyticsPresetId, "custom">; label: string }> = [
    { id: "all", label: "Every Month (All)" },
    { id: "this_month", label: "This Month" },
    { id: "last_month", label: "Last Month" },
    { id: "today", label: "Today" },
    { id: "yesterday", label: "Yesterday" },
    { id: "7d", label: "Last 7 Days" },
    { id: "30d", label: "Last 30 Days" },
  ];

  return (
    <div ref={containerRef} className="relative flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 text-xs font-semibold bg-white hover:bg-neutral-50 text-neutral-900 px-3.5 py-2 rounded-xl border border-neutral-300 shadow-2xs transition-colors cursor-pointer"
      >
        <Calendar className="w-3.5 h-3.5 text-neutral-700 shrink-0" />
        <span>{buttonLabel}</span>
        <span className="text-neutral-400">•</span>
        <span className="text-neutral-600 font-medium">
          {sessionsCount.toLocaleString("en-IN")} visitors • {ordersCount} orders
        </span>
        {isLoading && (
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse ml-0.5" />
        )}
      </button>

      {preset !== "all" && (
        <button
          type="button"
          onClick={() => handleQuickPreset("all")}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-600 hover:text-black bg-neutral-100 hover:bg-neutral-200 px-2.5 py-2 rounded-xl border border-neutral-200 transition-colors cursor-pointer"
          title="Reset back to Every Month (All Time)"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Every Month</span>
        </button>
      )}

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-[min(94vw,540px)] bg-white border border-neutral-200 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          <div className="grid grid-cols-1 sm:grid-cols-12">
            {/* Presets Column */}
            <div className="sm:col-span-4 bg-neutral-50 border-b sm:border-b-0 sm:border-r border-neutral-200 p-3 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 px-2 pb-1">
                Quick Ranges
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-1 gap-1">
                {presetsList.map((item) => {
                  const active = preset === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleQuickPreset(item.id)}
                      className={`text-left text-xs px-2.5 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-black text-white font-semibold"
                          : "text-neutral-700 hover:bg-neutral-200/70"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Calendar Column */}
            <div className="sm:col-span-8 p-4 space-y-3">
              {/* Direct From / To Date Inputs */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-neutral-500 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    max={today}
                    value={draftStart}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftStart(val);
                      if (draftEnd && val > draftEnd) setDraftEnd(val);
                    }}
                    className="w-full text-xs font-medium text-black bg-neutral-50 border border-neutral-300 rounded-lg px-2.5 py-1.5 outline-none focus:border-black"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-neutral-500 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    max={today}
                    value={draftEnd}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftEnd(val);
                      if (draftStart && val < draftStart) setDraftStart(val);
                    }}
                    className="w-full text-xs font-medium text-black bg-neutral-50 border border-neutral-300 rounded-lg px-2.5 py-1.5 outline-none focus:border-black"
                  />
                </div>
              </div>

              {/* Month Header */}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1.5 rounded-lg hover:bg-neutral-100 text-neutral-700 cursor-pointer"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-black">{monthHeading}</span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1.5 rounded-lg hover:bg-neutral-100 text-neutral-700 cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAYS.map((wd) => (
                  <span
                    key={wd}
                    className="text-[10px] font-bold text-neutral-400 py-1"
                  >
                    {wd}
                  </span>
                ))}
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map((cell, idx) => {
                  if (!cell.day || !cell.dateStr) {
                    return <div key={`empty-${idx}`} className="h-8" />;
                  }
                  const dStr = cell.dateStr;
                  const isFuture = dStr > today;
                  const isStart = dStr === draftStart;
                  const isEnd = dStr === draftEnd;
                  const inRange =
                    Boolean(draftStart && draftEnd) &&
                    dStr >= draftStart &&
                    dStr <= draftEnd;
                  const isToday = dStr === today;

                  return (
                    <button
                      key={dStr}
                      type="button"
                      disabled={isFuture}
                      onClick={() => handleDayClick(dStr)}
                      className={`h-8 rounded-lg text-xs transition-colors flex items-center justify-center ${
                        isFuture
                          ? "text-neutral-300 cursor-not-allowed"
                          : isStart || isEnd
                            ? "bg-black text-white font-bold shadow-2xs cursor-pointer"
                            : inRange
                              ? "bg-neutral-200/80 text-black font-semibold cursor-pointer"
                              : "text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                      } ${isToday && !isStart && !isEnd ? "ring-1 ring-neutral-400" : ""}`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                <span className="text-[11px] text-neutral-500">
                  {selectingEnd
                    ? "Click end date on calendar"
                    : `${formatRangeDisplayLabel(draftStart || today, draftEnd || draftStart || today)}`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickPreset("all")}
                    className="text-xs font-semibold text-neutral-600 hover:text-black px-2.5 py-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
                  >
                    All Months
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyCustom}
                    className="text-xs font-bold bg-black hover:bg-neutral-800 text-white px-3.5 py-1.5 rounded-lg cursor-pointer"
                  >
                    Apply Dates
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AnalyticsDateRangePicker;
