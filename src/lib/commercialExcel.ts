import {
  type CommercialAnalyticsItem,
  type CommercialPeriod,
  calculateCommercialMetrics,
  getCommercialResponsibleStats,
  getCriticalCommercialItems,
  getResponsibleName,
} from "./commercialAnalytics";

const COLORS = {
  navy: "123047",
  blue: "2563EB",
  green: "059669",
  red: "DC2626",
  purple: "7C3AED",
  orange: "EA580C",
  amber: "D97706",
  gray: "94A3B8",
  white: "FFFFFF",
  light: "F1F5F9",
  text: "334155",
};

const periodLabels = {
  all: "Todo el historial",
  today: "Hoy",
  week: "Esta semana",
  month: "Este mes",
};

const priorityLabels = {
  high: "Alta",
  medium: "Media",
  low: "Baja",
};

const formatter = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  dateStyle: "short",
  timeStyle: "short",
});

function createChart(
  draw: (ctx: CanvasRenderingContext2D) => void
) {
  const canvas = document.createElement("canvas");

  canvas.width = 1000;
  canvas.height = 560;

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("No se pudo generar el gráfico");
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  draw(ctx);

  return canvas.toDataURL("image/png");
}

export async function exportCommercialExcel(
  items: CommercialAnalyticsItem[],
  now: number,
  period: CommercialPeriod,
  responsibleLabel: string
) {
  const ExcelJS = await import("exceljs");

  const workbook = new ExcelJS.Workbook();

  workbook.creator = "XIO CRM";
  workbook.created = new Date();

  const metrics = calculateCommercialMetrics(items, now);

  const responsibleStats =
    getCommercialResponsibleStats(items, now);

  const criticalItems =
    getCriticalCommercialItems(items, now);

  const summary = workbook.addWorksheet(
    "Resumen ejecutivo",
    { views: [{ showGridLines: false }] }
  );

  summary.columns = Array.from(
    { length: 12 },
    () => ({ width: 13 })
  );

  function band(
    range: string,
    value: string,
    background = COLORS.navy,
    fontSize = 14
  ) {
    summary.mergeCells(range);

    const cell = summary.getCell(range.split(":")[0]);

    cell.value = value;
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF" + background },
    };

    cell.font = {
      name: "Calibri",
      bold: true,
      size: fontSize,
      color: { argb: "FFFFFFFF" },
    };

    cell.alignment = {
      vertical: "middle",
      horizontal: "center",
      wrapText: true,
    };
  }

  band(
    "A1:L2",
    "XIO CRM | INTELIGENCIA COMERCIAL",
    COLORS.navy,
    22
  );

  band(
    "A3:L3",
    "REPORTE EJECUTIVO DE RENDIMIENTO",
    COLORS.blue,
    14
  );

  summary.mergeCells("A5:L5");
  summary.getCell("A5").value =
    `Periodo: ${periodLabels[period]} | Responsable: ${responsibleLabel}`;

  summary.getCell("A5").alignment = {
    wrapText: true,
    vertical: "middle",
  };

  summary.getRow(5).height = 32;

  summary.mergeCells("A6:L6");
  summary.getCell("A6").value =
    `Generado: ${formatter.format(new Date())} - Lima, Perú`;

  function kpi(
    labelRange: string,
    valueRange: string,
    label: string,
    value: string | number,
    color: string
  ) {
    band(labelRange, label, color, 12);

    summary.mergeCells(valueRange);

    const cell = summary.getCell(
      valueRange.split(":")[0]
    );

    cell.value = value;

    cell.font = {
      name: "Calibri",
      bold: true,
      size: 28,
      color: { argb: "FF" + color },
    };

    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF1F5F9" },
    };

    cell.alignment = {
      horizontal: "center",
      vertical: "middle",
    };
  }

  kpi(
    "A8:D8", "A9:D11",
    "TOTAL DE ACTIVIDADES",
    metrics.total, COLORS.blue
  );

  kpi(
    "E8:H8", "E9:H11",
    "COMPLETADAS",
    metrics.completed, COLORS.green
  );

  kpi(
    "I8:L8", "I9:L11",
    "VENCIDAS",
    metrics.overdue, COLORS.red
  );

  kpi(
    "A13:D13", "A14:D16",
    "TASA DE FINALIZACIÓN",
    metrics.completionRate === null
      ? "N/D"
      : `${metrics.completionRate}%`,
    COLORS.purple
  );

  kpi(
    "E13:H13", "E14:H16",
    "PENDIENTES A TIEMPO",
    metrics.pendingOnTime, COLORS.amber
  );

  kpi(
    "I13:L13", "I14:L16",
    "CLIENTES AFECTADOS",
    metrics.customersAtRisk, COLORS.orange
  );

  summary.getRow(8).height = 25;
  summary.getRow(13).height = 25;

  band(
    "A18:L19",
    metrics.overdue > 0
      ? `ALERTA: ${metrics.overdue} actividades vencidas | ${metrics.highPriorityOverdue} de prioridad alta`
      : "SIN ACTIVIDADES VENCIDAS",
    metrics.overdue > 0
      ? COLORS.red
      : COLORS.green
  );

  // GRÁFICO CIRCULAR

  const distribution = [
    {
      name: "Completadas",
      value: metrics.completed,
      color: "#10B981",
    },
    {
      name: "Pendientes a tiempo",
      value: metrics.pendingOnTime,
      color: "#3B82F6",
    },
    {
      name: "Vencidas",
      value: metrics.overdue,
      color: "#EF4444",
    },
    {
      name: "Canceladas",
      value: metrics.cancelled,
      color: "#94A3B8",
    },
  ];

  const pieImage = createChart((ctx) => {
    ctx.fillStyle = "#123047";
    ctx.font = "bold 30px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
      "Distribución de actividades",
      500, 48
    );

    let angle = -Math.PI / 2;

    for (const item of distribution) {
      if (!item.value || !metrics.total) continue;

      const end =
        angle +
        (item.value / metrics.total) *
          Math.PI * 2;

      ctx.beginPath();
      ctx.arc(500, 250, 145, angle, end);
      ctx.arc(500, 250, 85, end, angle, true);
      ctx.closePath();

      ctx.fillStyle = item.color;
      ctx.fill();

      angle = end;
    }

    ctx.fillStyle = "#123047";
    ctx.font = "bold 50px Arial";
    ctx.fillText(String(metrics.total), 500, 255);

    ctx.font = "22px Arial";
    ctx.fillText("Actividades", 500, 290);

    ctx.textAlign = "left";

    distribution.forEach((item, index) => {
      const x = index % 2 === 0 ? 75 : 530;
      const y = 450 + Math.floor(index / 2) * 50;

      ctx.fillStyle = item.color;
      ctx.fillRect(x, y - 20, 24, 24);

      ctx.fillStyle = "#334155";
      ctx.font = "22px Arial";

      ctx.fillText(
        `${item.name}: ${item.value}`,
        x + 35, y
      );
    });
  });

  // GRÁFICO DE RESPONSABLES

  const barImage = createChart((ctx) => {
    const groups = responsibleStats.slice(0, 8);

    ctx.fillStyle = "#123047";
    ctx.font = "bold 30px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
      "Actividades por responsable",
      500, 45
    );

    const max = Math.max(
      1,
      ...groups.map((item) =>
        Math.max(item.completed, item.overdue)
      )
    );

    const rowHeight = 48;

    groups.forEach((item, index) => {
      const y = 85 + index * rowHeight;

      ctx.textAlign = "left";
      ctx.font = "20px Arial";
      ctx.fillStyle = "#334155";

      const name =
        item.name.length > 23
          ? item.name.slice(0, 21) + "..."
          : item.name;

      ctx.fillText(name, 20, y + 20);

      const completedWidth =
        (item.completed / max) * 570;

      const overdueWidth =
        (item.overdue / max) * 570;

      ctx.fillStyle = "#10B981";
      ctx.fillRect(
        300, y, completedWidth, 16
      );

      ctx.fillStyle = "#EF4444";
      ctx.fillRect(
        300, y + 19, overdueWidth, 16
      );

      ctx.font = "16px Arial";
      ctx.fillStyle = "#334155";

      ctx.fillText(
        String(item.completed),
        310 + completedWidth, y + 13
      );

      ctx.fillText(
        String(item.overdue),
        310 + overdueWidth, y + 32
      );
    });

    ctx.fillStyle = "#10B981";
    ctx.fillRect(270, 500, 22, 22);

    ctx.fillStyle = "#334155";
    ctx.font = "22px Arial";
    ctx.fillText("Completadas", 305, 519);

    ctx.fillStyle = "#EF4444";
    ctx.fillRect(550, 500, 22, 22);

    ctx.fillStyle = "#334155";
    ctx.fillText("Vencidas", 585, 519);
  });

  const pieId = workbook.addImage({
    base64: pieImage,
    extension: "png",
  });

  const barId = workbook.addImage({
    base64: barImage,
    extension: "png",
  });

  summary.addImage(pieId, "A21:F36");
  summary.addImage(barId, "G21:L36");

  summary.mergeCells("A38:L39");

  summary.getCell("A38").value =
    "Fuente: Gestión Comercial de XIO CRM. La tasa de finalización excluye cancelaciones y no representa conversión de ventas ni cumplimiento puntual.";

  summary.getCell("A38").alignment = {
    wrapText: true,
    vertical: "middle",
  };

  // TABLAS DETALLADAS

  function createTable(
    name: string,
    title: string,
    headers: string[],
    widths: number[],
    rows: (string | number | null)[][]
  ) {
    const sheet = workbook.addWorksheet(name, {
      views: [
        {
          state: "frozen",
          ySplit: 3,
          showGridLines: false,
        },
      ],
    });

    sheet.columns = widths.map((width) => ({
      width,
    }));

    sheet.mergeCells(1, 1, 1, headers.length);

    const titleCell = sheet.getCell("A1");

    titleCell.value = title;

    titleCell.font = {
      name: "Calibri",
      size: 18,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };

    titleCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF123047" },
    };

    titleCell.alignment = {
      vertical: "middle",
      horizontal: "center",
    };

    sheet.getRow(1).height = 36;

    const headerRow = sheet.getRow(3);

    headerRow.values = headers;
    headerRow.height = 30;

    headerRow.eachCell((cell) => {
      cell.font = {
        bold: true,
        color: { argb: "FFFFFFFF" },
      };

      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF2563EB" },
      };

      cell.alignment = {
        horizontal: "center",
        vertical: "middle",
        wrapText: true,
      };
    });

    rows.forEach((values, index) => {
      const row = sheet.addRow(values);

      row.height = 32;

      row.eachCell(
        { includeEmpty: true },
        (cell) => {
          cell.font = {
            name: "Calibri",
            size: 11,
            color: { argb: "FF334155" },
          };

          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: {
              argb:
                index % 2 === 0
                  ? "FFF1F5F9"
                  : "FFFFFFFF",
            },
          };

          cell.alignment = {
            vertical: "middle",
            wrapText: true,
          };

          const value = String(cell.value);

          const statusColors:
            Record<string, string> = {
              Vencido: "DC2626",
              Completado: "059669",
              Pendiente: "2563EB",
              Cancelado: "64748B",
              Alta: "DC2626",
              Media: "D97706",
              Baja: "059669",
            };

          if (statusColors[value]) {
            cell.font = {
              bold: true,
              color: {
                argb: "FF" + statusColors[value],
              },
            };
          }
        }
      );
    });

    sheet.autoFilter = {
      from: { row: 3, column: 1 },
      to: {
        row: Math.max(3, rows.length + 3),
        column: headers.length,
      },
    };

    return sheet;
  }

  const responsibleSheet = createTable(
    "Responsables",
    "RENDIMIENTO POR RESPONSABLE COMERCIAL",
    [
      "Responsable",
      "Cargo",
      "Total",
      "Completadas",
      "Pendientes a tiempo",
      "Vencidas",
      "Canceladas",
      "Finalización",
    ],
    [34, 24, 12, 17, 22, 15, 15, 18],
    responsibleStats.map((item) => [
      item.name,
      item.role,
      item.total,
      item.completed,
      item.pendingOnTime,
      item.overdue,
      item.cancelled,
      item.completionRate === null
        ? null
        : item.completionRate / 100,
    ])
  );

  responsibleSheet.getColumn(8).numFmt = "0.0%";

  function detailRow(item: CommercialAnalyticsItem) {
    const status =
      item.status === "completed"
        ? "Completado"
        : item.status === "cancelled"
          ? "Cancelado"
          : new Date(item.dueAt).getTime() < now
            ? "Vencido"
            : "Pendiente";

    return [
      item.title,
      item.contact.name,
      getResponsibleName(item),
      formatter.format(new Date(item.dueAt)),
      priorityLabels[item.priority],
      status,
    ];
  }

  const detailHeaders = [
    "Actividad",
    "Cliente",
    "Responsable comercial",
    "Fecha programada (Lima)",
    "Prioridad",
    "Estado",
  ];

  const detailWidths = [48, 30, 34, 28, 16, 18];

  createTable(
    "Seguimientos",
    "DETALLE DE SEGUIMIENTOS COMERCIALES",
    detailHeaders,
    detailWidths,
    items.map(detailRow)
  );

  createTable(
    "Alertas comerciales",
    "ACTIVIDADES QUE REQUIEREN ATENCIÓN",
    detailHeaders,
    detailWidths,
    criticalItems.map(detailRow)
  );

  // DESCARGA DEL ARCHIVO

  const buffer = await workbook.xlsx.writeBuffer();

  const bytes = new Uint8Array(buffer.byteLength);
  bytes.set(new Uint8Array(buffer));

  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download =
    `XIO-CRM-Reporte-Comercial-${period}.xlsx`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(
    () => URL.revokeObjectURL(url),
    1000
  );
}