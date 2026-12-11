
"use client";

import { useMemo, useState } from "react";
import { exportCommercialExcel } from "@/lib/commercialExcel";
import {
  BarChart3,
  ClipboardList,
  CheckCircle2,
  AlertCircle,
  Clock,
  Target,
  Users,
  Download,
  AlertTriangle,
} from "lucide-react";

import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";

import {
  type CommercialAnalyticsItem,
  type CommercialPeriod,
  calculateCommercialMetrics,
  filterCommercialItems,
  getCommercialResponsibleStats,
  getCriticalCommercialItems,
  getResponsibleName,
} from "@/lib/commercialAnalytics";

type Props = {
  items: CommercialAnalyticsItem[];
  now: number;
};

const panelClass =
  "min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900";

const selectClass =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";

const dateFormatter = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  dateStyle: "short",
  timeStyle: "short",
});

const priorityLabels = {
  high: "Alta",
  medium: "Media",
  low: "Baja",
};

const statusLabels = {
  pending: "Pendiente",
  completed: "Completado",
  cancelled: "Cancelado",
};

function csvCell(value: string | number) {
  let text = String(value);

  // Evita interpretar datos como fórmulas en Excel.
  if (/^[\s]*[=+\-@]|^[\t\r\n]/.test(text)) {
    text = "'" + text;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

export function CommercialDashboard({
  items,
  now,
}: Props) {
  const [period, setPeriod] =
    useState<CommercialPeriod>("all");

  const [responsibleId, setResponsibleId] =
    useState("all");
    const [exportingExcel, setExportingExcel] =
  useState(false);

const [exportError, setExportError] =
  useState("");

  const responsibleOptions = useMemo(
    () => getCommercialResponsibleStats(items, now),
    [items, now]
  );

  const filteredItems = useMemo(
    () =>
      filterCommercialItems(
        items,
        period,
        responsibleId,
        now
      ),
    [items, period, responsibleId, now]
  );

  const metrics = useMemo(
    () => calculateCommercialMetrics(filteredItems, now),
    [filteredItems, now]
  );

  const responsibleStats = useMemo(
    () =>
      getCommercialResponsibleStats(filteredItems, now),
    [filteredItems, now]
  );

  const criticalItems = useMemo(
    () => getCriticalCommercialItems(filteredItems, now),
    [filteredItems, now]
  );

  const chartData = [
    {
      name: "Completados",
      value: metrics.completed,
      color: "#10b981",
    },
    {
      name: "Pendientes a tiempo",
      value: metrics.pendingOnTime,
      color: "#3b82f6",
    },
    {
      name: "Vencidos",
      value: metrics.overdue,
      color: "#ef4444",
    },
    {
      name: "Cancelados",
      value: metrics.cancelled,
      color: "#94a3b8",
    },
  ];

  const cards = [
    {
      label: "Total de actividades",
      value: metrics.total,
      icon: ClipboardList,
      color: "text-blue-600 dark:text-blue-400",
      bg: "bg-blue-50 dark:bg-blue-950",
      detail: "Seguimientos del periodo",
    },
    {
      label: "Completadas",
      value: metrics.completed,
      icon: CheckCircle2,
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-50 dark:bg-emerald-950",
      detail: "Actividades finalizadas",
    },
    {
      label: "Vencidas",
      value: metrics.overdue,
      icon: AlertCircle,
      color: "text-red-600 dark:text-red-400",
      bg: "bg-red-50 dark:bg-red-950",
      detail: `${metrics.highPriorityOverdue} de prioridad alta`,
    },
    {
      label: "Tasa de finalización",
      value:
        metrics.completionRate === null
          ? "—"
          : `${metrics.completionRate}%`,
      icon: Target,
      color: "text-violet-600 dark:text-violet-400",
      bg: "bg-violet-50 dark:bg-violet-950",
      detail: "Excluye actividades canceladas",
    },
    {
      label: "Pendientes a tiempo",
      value: metrics.pendingOnTime,
      icon: Clock,
      color: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-50 dark:bg-amber-950",
      detail: "Actividades aún dentro del plazo",
    },
    {
      label: "Clientes con vencimientos",
      value: metrics.customersAtRisk,
      icon: Users,
      color: "text-orange-600 dark:text-orange-400",
      bg: "bg-orange-50 dark:bg-orange-950",
      detail: "Contactos únicos con tareas vencidas",
    },
  ];
async function exportExcel() {
  if (exportingExcel) return;

  setExportingExcel(true);
  setExportError("");

  try {
    const responsibleLabel =
      responsibleId === "all"
        ? "Todos"
        : responsibleOptions.find(
            (item) => item.id === responsibleId
          )?.name || "Responsable seleccionado";

    await exportCommercialExcel(
      filteredItems,
      now,
      period,
      responsibleLabel
    );
  } catch (error) {
    console.error(
      "Error al exportar reporte comercial:",
      error
    );

    setExportError(
      "No se pudo generar el reporte Excel. Intenta nuevamente."
    );
  } finally {
    setExportingExcel(false);
  }
}
  function exportCsv() {
    const headers = [
      "Actividad",
      "Cliente",
      "Responsable comercial",
      "Fecha programada (Lima)",
      "Prioridad",
      "Estado",
    ];

    const rows = filteredItems.map((item) => [
      item.title,
      item.contact.name,
      getResponsibleName(item),
      dateFormatter.format(new Date(item.dueAt)),
      priorityLabels[item.priority],
      item.status === "pending" &&
      new Date(item.dueAt).getTime() < now
        ? "Vencido"
        : statusLabels[item.status],
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map(csvCell).join(";"))
      .join("\r\n");

    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `reporte-comercial-${period}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );
  }

  return (
    <div className="space-y-5">
      {/* Encabezado gerencial */}
      <div className={panelClass}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-600 p-3 text-white">
              <BarChart3 size={25} />
            </div>

            <div>
              <h2 className="text-xl font-bold">
                Inteligencia Comercial
              </h2>

              <p className="text-sm text-slate-500 dark:text-slate-400">
                Indicadores para la supervisión gerencial
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
  <div className="flex flex-wrap gap-2">
    <button
      type="button"
      onClick={exportCsv}
      disabled={filteredItems.length === 0}
      className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
    >
      <Download size={17} />
      CSV
    </button>

    <button
      type="button"
      onClick={() => void exportExcel()}
      disabled={
        filteredItems.length === 0 ||
        exportingExcel
      }
      className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
    >
      <Download size={17} />

      {exportingExcel
        ? "Generando reporte..."
        : "Exportar Excel"}
    </button>
  </div>

  {exportError && (
    <p
      role="alert"
      className="text-xs text-red-600"
    >
      {exportError}
    </p>
  )}
</div>
        </div>

        {/* Filtros */}
        <div className="mt-5 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Periodo programado

            <select
              value={period}
              onChange={(event) =>
                setPeriod(
                  event.target.value as CommercialPeriod
                )
              }
              className={selectClass}
            >
              <option value="all">Todo el historial</option>
              <option value="today">Hoy</option>
              <option value="week">Esta semana</option>
              <option value="month">Este mes</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-medium">
            Responsable comercial

            <select
              value={responsibleId}
              onChange={(event) =>
                setResponsibleId(event.target.value)
              }
              className={selectClass}
            >
              <option value="all">Todos</option>

              {responsibleOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.active === false
                    ? " (Inactivo)"
                    : ""}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => {
              setPeriod("all");
              setResponsibleId("all");
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700"
          >
            Limpiar filtros
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          {filteredItems.length} actividades encontradas.
          Fechas según la zona horaria de Lima.
        </p>
      </div>

      {/* Indicadores */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.label}
              className={panelClass}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </span>

                <div
                  className={`rounded-lg p-2.5 ${card.bg} ${card.color}`}
                >
                  <Icon size={21} />
                </div>
              </div>

              <div
                className={`mt-3 text-3xl font-bold ${card.color}`}
              >
                {card.value}
              </div>

              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {card.detail}
              </p>
            </div>
          );
        })}
      </div>

      {filteredItems.length === 0 ? (
        <div className={`${panelClass} py-12 text-center`}>
          <BarChart3
            size={40}
            className="mx-auto mb-3 text-slate-400"
          />

          <h3 className="font-semibold">
            No hay actividades para este periodo
          </h3>

          <p className="mt-1 text-sm text-slate-500">
            Cambia los filtros para consultar otros registros.
          </p>
        </div>
      ) : (
        <>
          {/* Alerta gerencial */}
          {metrics.overdue > 0 && (
            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              <AlertTriangle
                size={22}
                className="shrink-0"
              />

              <div>
                <h3 className="font-semibold">
                  Atención comercial requerida
                </h3>

                <p className="mt-1 text-sm">
                  Existen {metrics.overdue} seguimientos
                  vencidos que afectan a{" "}
                  {metrics.customersAtRisk} clientes.
                  De ellos,{" "}
                  {metrics.highPriorityOverdue} tienen
                  prioridad alta.
                </p>
              </div>
            </div>
          )}

          {/* Gráficos */}
          <div className="grid gap-4 xl:grid-cols-2">
            <div className={panelClass}>
              <h3 className="mb-4 font-bold">
                Distribución de actividades
              </h3>

              <div className="h-64 w-full">
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                >
                  <PieChart>
                    <Pie
                      data={chartData.filter(
                        (item) => item.value > 0
                      )}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={90}
                      paddingAngle={3}
                    >
                      {chartData
                        .filter((item) => item.value > 0)
                        .map((item) => (
                          <Cell
                            key={item.name}
                            fill={item.color}
                          />
                        ))}
                    </Pie>

                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        border: "1px solid #334155",
                        borderRadius: 10,
                        color: "#f8fafc",
                      }}
                      itemStyle={{ color: "#f8fafc" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {chartData.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center gap-2 text-xs"
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{
                        backgroundColor: item.color,
                      }}
                    />

                    <span>{item.name}</span>

                    <strong className="ml-auto">
                      {item.value}
                    </strong>
                  </div>
                ))}
              </div>
            </div>

            <div className={panelClass}>
              <h3 className="mb-4 font-bold">
                Actividades por responsable
              </h3>

              <div className="h-72 w-full">
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                >
                  <BarChart
                    data={responsibleStats.slice(0, 8)}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#94a3b8"
                      strokeOpacity={0.25}
                    />

                    <XAxis
                      dataKey="name"
                      fontSize={10}
                      tick={{ fill: "#94a3b8" }}
                    />

                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "#94a3b8" }}
                    />

                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        border: "1px solid #334155",
                        borderRadius: 10,
                        color: "#f8fafc",
                      }}
                      itemStyle={{ color: "#f8fafc" }}
                    />

                    <Bar
                      dataKey="completed"
                      name="Completadas"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />

                    <Bar
                      dataKey="overdue"
                      name="Vencidas"
                      fill="#ef4444"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <p className="text-xs text-slate-500">
                Hasta 8 responsables, ordenados por
                cantidad de vencimientos.
              </p>
            </div>
          </div>

          {/* Tabla gerencial */}
          <div className={panelClass}>
            <h3 className="font-bold">
              Rendimiento por responsable comercial
            </h3>

            <p className="mb-4 mt-1 text-xs text-slate-500">
              Supervisión de actividades y compromisos
              comerciales.
            </p>

            <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-700">
                  <tr>
                    <th className="p-3">Responsable</th>
                    <th className="p-3">Total</th>
                    <th className="p-3">Completadas</th>
                    <th className="p-3">Pendientes</th>
                    <th className="p-3">Vencidas</th>
                    <th className="p-3">Canceladas</th>
                    <th className="p-3">Finalización</th>
                  </tr>
                </thead>

                <tbody>
                  {responsibleStats.map((item) => (
                    <tr
                      key={item.id}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="p-3">
                        <div className="font-semibold">
                          {item.name}
                        </div>

                        <div className="text-xs text-slate-500">
                          {item.role}
                          {item.active === false
                            ? " · Inactivo"
                            : ""}
                        </div>
                      </td>

                      <td className="p-3">
                        {item.total}
                      </td>

                      <td className="p-3 font-semibold text-emerald-600 dark:text-emerald-400">
                        {item.completed}
                      </td>

                      <td className="p-3">
                        {item.pendingOnTime}
                      </td>

                      <td className="p-3 font-semibold text-red-600 dark:text-red-400">
                        {item.overdue}
                      </td>

                      <td className="p-3">
                        {item.cancelled}
                      </td>

                      <td className="p-3">
                        {item.completionRate === null ? (
                          "—"
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                              <div
                                className="h-full rounded-full bg-blue-600"
                                style={{
                                  width: `${item.completionRate}%`,
                                }}
                              />
                            </div>

                            <span className="font-semibold">
                              {item.completionRate}%
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Actividades críticas */}
          <div className={panelClass}>
            <div className="mb-4 flex items-center gap-2">
              <AlertCircle
                size={20}
                className="text-red-500"
              />

              <h3 className="font-bold">
                Seguimientos que requieren atención
              </h3>
            </div>

            {criticalItems.length === 0 ? (
              <p className="py-6 text-center text-sm text-emerald-600 dark:text-emerald-400">
                No existen actividades vencidas con
                los filtros seleccionados.
              </p>
            ) : (
              <div className="space-y-3">
                {criticalItems.slice(0, 10).map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700"
                  >
                    <div className="min-w-0">
                      <p className="break-words font-semibold">
                        {item.title}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        {item.contact.name} ·{" "}
                        {getResponsibleName(item)}
                      </p>

                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                        Venció:{" "}
                        {dateFormatter.format(
                          new Date(item.dueAt)
                        )}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        item.priority === "high"
                          ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      Prioridad{" "}
                      {priorityLabels[item.priority]}
                    </span>
                  </div>
                ))}

                <p className="text-xs text-slate-500">
                  Mostrando{" "}
                  {Math.min(criticalItems.length, 10)} de{" "}
                  {criticalItems.length} actividades vencidas.
                </p>
              </div>
            )}
          </div>
        </>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Fuente: registros de Gestión Comercial.
        La tasa de finalización excluye cancelaciones
        y no representa una tasa de conversión de ventas
        ni de cumplimiento puntual.
      </p>
    </div>
  );
}
