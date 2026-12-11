
export type CommercialAnalyticsItem = {
  id: string;
  contactId: string;
  title: string;
  dueAt: string;
  priority: "low" | "medium" | "high";
  status: "pending" | "completed" | "cancelled";

  contact: {
    name: string;
  };

  responsible: {
    id: string;
    name: string;
    role: string;
    active: boolean;
  } | null;
};

export type CommercialPeriod =
  | "all"
  | "today"
  | "week"
  | "month";

const limaFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Lima",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function commercialDateKey(value: string | number | Date) {
  const parts = limaFormatter.formatToParts(new Date(value));

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

export function getResponsibleKey(item: CommercialAnalyticsItem) {
  return item.responsible
    ? `responsible:${item.responsible.id}`
    : "unassigned";
}

export function getResponsibleName(item: CommercialAnalyticsItem) {
  return item.responsible?.name || "Sin responsable comercial";
}

export function filterCommercialItems(
  items: CommercialAnalyticsItem[],
  period: CommercialPeriod,
  responsibleId: string,
  now: number
) {
  const today = commercialDateKey(now);

  const weekStart = new Date(`${today}T00:00:00-05:00`);

  const weekday = new Date(
    `${today}T00:00:00Z`
  ).getUTCDay();

  const daysFromMonday = (weekday + 6) % 7;

  weekStart.setTime(
    weekStart.getTime() - daysFromMonday * 86400000
  );

  const weekEnd = new Date(
    weekStart.getTime() + 7 * 86400000
  );

  return items.filter((item) => {
    if (
      responsibleId !== "all" &&
      getResponsibleKey(item) !== responsibleId
    ) {
      return false;
    }

    const due = new Date(item.dueAt).getTime();

    if (period === "today") {
      return commercialDateKey(due) === today;
    }

    if (period === "week") {
      return (
        due >= weekStart.getTime() &&
        due < weekEnd.getTime()
      );
    }

    if (period === "month") {
      return (
        commercialDateKey(due).slice(0, 7) ===
        today.slice(0, 7)
      );
    }

    return true;
  });
}

export function calculateCommercialMetrics(
  items: CommercialAnalyticsItem[],
  now: number
) {
  const completed = items.filter(
    (item) => item.status === "completed"
  ).length;

  const cancelled = items.filter(
    (item) => item.status === "cancelled"
  ).length;

  const pendingItems = items.filter(
    (item) => item.status === "pending"
  );

  const overdueItems = pendingItems.filter(
    (item) => new Date(item.dueAt).getTime() < now
  );

  const pendingOnTime =
    pendingItems.length - overdueItems.length;

  const highPriorityOverdue = overdueItems.filter(
    (item) => item.priority === "high"
  ).length;

  const customersAtRisk = new Set(
    overdueItems.map((item) => item.contactId)
  ).size;

  const eligibleTotal = items.length - cancelled;

  const completionRate =
    eligibleTotal > 0
      ? Math.round((completed / eligibleTotal) * 1000) / 10
      : null;

  return {
    total: items.length,
    completed,
    cancelled,
    pending: pendingItems.length,
    pendingOnTime,
    overdue: overdueItems.length,
    highPriorityOverdue,
    customersAtRisk,
    completionRate,
  };
}

export function getCommercialResponsibleStats(
  items: CommercialAnalyticsItem[],
  now: number
) {
  const groups = new Map<
    string,
    CommercialAnalyticsItem[]
  >();

  for (const item of items) {
    const key = getResponsibleKey(item);
    const group = groups.get(key) || [];

    group.push(item);
    groups.set(key, group);
  }

  return Array.from(groups.entries())
    .map(([id, group]) => ({
      id,
      name: getResponsibleName(group[0]),
      role: group[0].responsible?.role || "",
      active: group[0].responsible?.active ?? null,
      ...calculateCommercialMetrics(group, now),
    }))
    .sort(
      (a, b) =>
        b.overdue - a.overdue ||
        b.total - a.total ||
        a.name.localeCompare(b.name, "es")
    );
}

export function getCriticalCommercialItems(
  items: CommercialAnalyticsItem[],
  now: number
) {
  const priorityOrder = {
    high: 0,
    medium: 1,
    low: 2,
  };

  return items
    .filter(
      (item) =>
        item.status === "pending" &&
        new Date(item.dueAt).getTime() < now
    )
    .sort(
      (a, b) =>
        priorityOrder[a.priority] -
          priorityOrder[b.priority] ||
        new Date(a.dueAt).getTime() -
          new Date(b.dueAt).getTime()
    );
}
