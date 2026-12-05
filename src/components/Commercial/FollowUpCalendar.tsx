
"use client";

import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
} from "lucide-react";

type Category =
  | "all"
  | "overdue"
  | "today"
  | "upcoming"
  | "completed"
  | "cancelled";

type CalendarItem = {
  id: string;
  title: string;
  dueAt: string;
  category: Category;
};

type Props = {
  items: CalendarItem[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
};

const colors: Record<Category, string> = {
  all: "bg-slate-500",
  overdue: "bg-red-500",
  today: "bg-amber-500",
  upcoming: "bg-blue-500",
  completed: "bg-emerald-500",
  cancelled: "bg-slate-400",
};

const legends = [
  { id: "overdue", label: "Vencidos" },
  { id: "today", label: "Para hoy" },
  { id: "upcoming", label: "Próximos" },
  { id: "completed", label: "Completados" },
  { id: "cancelled", label: "Cancelados" },
] as const;

const weekdays = [
  "Lun", "Mar", "Mié", "Jue",
  "Vie", "Sáb", "Dom",
];

export function limaDateKey(value: string | Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value || "";

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function dateKey(
  year: number,
  month: number,
  day: number
) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function FollowUpCalendar({
  items,
  selectedDate,
  onSelectDate,
}: Props) {
  const today = limaDateKey(new Date());

  const [monthDate, setMonthDate] = useState(() => {
    const [year, month] = (selectedDate || today)
      .split("-")
      .map(Number);

    return new Date(Date.UTC(year, month - 1, 1));
  });

  const year = monthDate.getUTCFullYear();
  const month = monthDate.getUTCMonth();

  const firstDay =
    (new Date(Date.UTC(year, month, 1))
      .getUTCDay() + 6) % 7;

  const daysInMonth = new Date(
    Date.UTC(year, month + 1, 0)
  ).getUTCDate();

  const totalCells =
    Math.ceil((firstDay + daysInMonth) / 7) * 7;

  const monthLabel = new Intl.DateTimeFormat(
    "es-PE",
    {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }
  ).format(monthDate);

  const groupedItems = new Map<string, CalendarItem[]>();

  for (const item of items) {
    const key = limaDateKey(item.dueAt);
    const group = groupedItems.get(key) || [];

    group.push(item);
    groupedItems.set(key, group);
  }

  function moveMonth(direction: number) {
    setMonthDate(
      new Date(Date.UTC(year, month + direction, 1))
    );

    onSelectDate("");
  }

  function goToday() {
    const [y, m] = today.split("-").map(Number);

    setMonthDate(
      new Date(Date.UTC(y, m - 1, 1))
    );

    onSelectDate(today);
  }

  const navigationClass =
    "rounded-lg border border-slate-200 p-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarDays
            size={20}
            className="text-blue-600"
          />

          <h3 className="font-semibold capitalize">
            {monthLabel}
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => moveMonth(-1)}
            aria-label="Mes anterior"
            className={navigationClass}
          >
            <ChevronLeft size={18} />
          </button>

          <button
            type="button"
            onClick={goToday}
            className={`${navigationClass} px-3 text-sm`}
          >
            Hoy
          </button>

          <button
            type="button"
            onClick={() => moveMonth(1)}
            aria-label="Mes siguiente"
            className={navigationClass}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 md:gap-2">
        {weekdays.map((day) => (
          <div
            key={day}
            className="py-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400"
          >
            {day}
          </div>
        ))}

        {Array.from({ length: totalCells }, (_, index) => {
          const day = index - firstDay + 1;

          if (day < 1 || day > daysInMonth) {
            return (
              <div
                key={`empty-${index}`}
                className="min-h-[64px] rounded-lg bg-slate-50 dark:bg-slate-950"
              />
            );
          }

          const key = dateKey(year, month, day);
          const activities = groupedItems.get(key) || [];

          const isToday = key === today;
          const isSelected = key === selectedDate;

          const categories = Array.from(
            new Set(
              activities.map((item) => item.category)
            )
          );

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDate(key)}
              aria-pressed={isSelected}
              aria-label={`${key}: ${activities.length} actividades`}
              className={`min-w-0 min-h-[64px] rounded-lg border p-1 text-left transition-colors md:min-h-[100px] md:p-2 ${
                isSelected
                  ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500 dark:bg-blue-950/40"
                  : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                    isToday
                      ? "bg-blue-600 text-white"
                      : "text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {day}
                </span>

                {activities.length > 0 && (
                  <span className="text-[10px] font-semibold text-slate-500">
                    {activities.length}
                  </span>
                )}
              </div>

              <div className="mt-2 flex flex-wrap gap-1">
                {categories.map((category) => (
                  <span
                    key={category}
                    className={`h-2 w-2 rounded-full ${colors[category]}`}
                  />
                ))}
              </div>

              <div className="mt-2 hidden space-y-1 lg:block">
                {activities.slice(0, 2).map((item) => (
                  <div
                    key={item.id}
                    title={item.title}
                    className="flex min-w-0 items-center gap-1"
                  >
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${colors[item.category]}`}
                    />

                    <span className="truncate text-[10px]">
                      {item.title}
                    </span>
                  </div>
                ))}

                {activities.length > 2 && (
                  <p className="text-[10px] text-slate-500">
                    +{activities.length - 2} más
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3">
        {legends.map((legend) => (
          <div
            key={legend.id}
            className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
          >
            <span
              className={`h-2.5 w-2.5 rounded-full ${colors[legend.id]}`}
            />

            {legend.label}
          </div>
        ))}
      </div>

      <div className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
        {selectedDate
          ? `Actividades del ${selectedDate.split("-").reverse().join("/")}`
          : "Selecciona un día para consultar sus actividades."}
      </div>
    </div>
  );
}
