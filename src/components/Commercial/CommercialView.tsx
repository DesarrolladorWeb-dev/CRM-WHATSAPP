
"use client";
import { CommercialDashboard } from "./CommercialDashboard";
import ResponsibleSelector from "./ResponsibleSelector";
import { useCallback, useEffect, useState } from "react";
import {
  FollowUpCalendar,
  limaDateKey,
} from "./FollowUpCalendar";
import {
  BriefcaseBusiness,
  CalendarDays,
  CalendarClock,
  AlertCircle,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  Pencil,
  MessageCircle,
  X,
} from "lucide-react";

type Priority = "low" | "medium" | "high";
type Status = "pending" | "completed" | "cancelled";

type ContactOption = {
  id: string;
  name: string;
  phone?: string | null;
  handle?: string | null;
};

type UserOption = {
  id: string;
  name: string;
  role?: string;
};
type CommercialResponsible = {
  id: string;
  name: string;
  role: string;
  active: boolean;
};

type FollowUp = {
  id: string;
  contactId: string;
  title: string;
  description: string;
  dueAt: string;
  priority: Priority;
  status: Status;
  contact: ContactOption;
  assignedTo: UserOption | null;
  responsible: CommercialResponsible | null;
};


type Props = {
  contacts: ContactOption[];
  onSelectConversationByContactId: (id: string) => void;
  conversationContactIds: string[];
  initialContactId?: string;
};

type Filter =
  | "all"
  | "overdue"
  | "today"
  | "upcoming"
  | "completed"
  | "cancelled";

const priorities: Record<Priority, string> = {
  low: "Baja",
  medium: "Media",
  high: "Alta",
};

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "overdue", label: "Vencidos" },
  { id: "today", label: "Hoy" },
  { id: "upcoming", label: "Próximos" },
  { id: "completed", label: "Completados" },
  { id: "cancelled", label: "Cancelados" },
];


const emptyForm = {
  contactId: "",
  title: "",
  description: "",
  dueAt: "",
  priority: "medium" as Priority,
  assignedToId: "",
  responsibleId: "",
};


const dateFormatter = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  dateStyle: "medium",
  timeStyle: "short",
});

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Lima",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function classify(item: FollowUp, now: number): Filter {
  if (item.status === "completed") return "completed";
  if (item.status === "cancelled") return "cancelled";

  const due = new Date(item.dueAt);

  if (due.getTime() < now) return "overdue";

  if (
    dayFormatter.format(due) ===
    dayFormatter.format(new Date(now))
  ) {
    return "today";
  }

  return "upcoming";
}

function toLimaInput(value: string) {
  return new Date(
    new Date(value).getTime() - 5 * 60 * 60 * 1000
  ).toISOString().slice(0, 16);
}

const fieldClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";

const buttonClass =
  "rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800";

export function CommercialView({
  contacts,
  onSelectConversationByContactId,
  conversationContactIds,
  initialContactId,
}: Props) {
  const [items, setItems] = useState<FollowUp[]>([]);
  const [assignees, setAssignees] = useState<UserOption[]>([]);
const [currentUserId, setCurrentUserId] = useState("");
const [canAssignOthers, setCanAssignOthers] = useState(false);
const [assigneeError, setAssigneeError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [contactSearch, setContactSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [page, setPage] = useState(1);
const [pageSize, setPageSize] = useState(10);
  const [viewMode, setViewMode] = useState<
  "agenda" | "calendar" | "dashboard"
>("agenda");

const [selectedDate, setSelectedDate] =
  useState(() => limaDateKey(new Date()));
  const [now, setNow] = useState(Date.now);
  const [showForm, setShowForm] = useState(
    Boolean(initialContactId)
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    ...emptyForm,
    contactId: initialContactId || "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    setError("");

    try {
      const response = await fetch(
        "/api/commercial-follow-ups",
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "No se pudieron cargar los seguimientos"
        );
      }

      setItems(result.data);
      setNow(Date.now());
    } catch (err) {
      setLoadFailed(true);
      setError(
        err instanceof Error
          ? err.message
          : "Error al cargar los seguimientos"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();

    const timer = window.setInterval(
      () => setNow(Date.now()),
      30000
    );

    return () => window.clearInterval(timer);
  }, [load]);
useEffect(() => {
  let active = true;

  async function loadAssignees() {
    try {
      const response = await fetch(
        "/api/commercial-follow-ups/assignees",
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error("No se pudieron cargar los responsables");
      }

      if (!active) return;

      setAssignees(result.data);
      setCurrentUserId(result.currentUserId);
      setCanAssignOthers(result.canAssignOthers);
      setAssigneeError("");
    } catch {
      if (active) {
        setAssigneeError(
          "No se pudieron cargar los responsables. La asignación manual no está disponible."
        );
      }
    }
  }

  void loadAssignees();

  return () => {
    active = false;
  };
}, []);
  const stats = [
    {
      id: "overdue" as Filter,
      label: "Vencidos",
      icon: AlertCircle,
      color: "text-red-600 dark:text-red-400",
    },
    {
      id: "today" as Filter,
      label: "Para hoy",
      icon: CalendarClock,
      color: "text-amber-600 dark:text-amber-400",
    },
    {
      id: "upcoming" as Filter,
      label: "Próximos",
      icon: CalendarDays,
      color: "text-blue-600 dark:text-blue-400",
    },
    {
      id: "completed" as Filter,
      label: "Completados",
      icon: CheckCircle2,
      color: "text-emerald-600 dark:text-emerald-400",
    },
  ];
const contactQuery = contactSearch.trim().toLowerCase();
const phoneQuery = contactQuery.replace(/\D/g, "");

const filteredContacts = contacts.filter((contact) => {
  const matchesName = contact.name
    .toLowerCase()
    .includes(contactQuery);

  const matchesPhone =
    phoneQuery.length > 0 &&
    [contact.phone, contact.handle].some((value) =>
      (value || "").replace(/\D/g, "").includes(phoneQuery)
    );

  return matchesName || matchesPhone;
});

const selectableContacts = contacts.filter(
  (contact) =>
    contact.id === form.contactId ||
    filteredContacts.some(
      (filtered) => filtered.id === contact.id
    )
);
  const visibleItems = items.filter((item) => {
    const query = search.trim().toLowerCase();


const matchesSearch = [
  item.title,
  item.description,
  item.contact.name,
  item.assignedTo?.name || "",
  item.responsible?.name || "",
  item.responsible?.role || "",
].some((value) =>
  value.toLowerCase().includes(query)
);


    return (
      matchesSearch &&
      (filter === "all" || classify(item, now) === filter) &&
      (priorityFilter === "all" ||
        item.priority === priorityFilter)
    );
  });
const displayedItems =
  viewMode === "calendar"
    ? visibleItems.filter(
        (item) =>
          selectedDate !== "" &&
          limaDateKey(item.dueAt) === selectedDate
      )
    : visibleItems;
    const totalPages = Math.max(
  1,
  Math.ceil(displayedItems.length / pageSize)
);

const currentPage = Math.min(page, totalPages);

const startIndex = (currentPage - 1) * pageSize;

const paginatedItems = displayedItems.slice(
  startIndex,
  startIndex + pageSize
);

useEffect(() => {
  setPage(1);
}, [
  search,
  filter,
  priorityFilter,
  viewMode,
  selectedDate,
  pageSize,
]);
  function openNew() {
    setViewMode("agenda");
    setContactSearch("");
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
    setNotice("");
    setShowForm(true);
  }



function openEdit(item: FollowUp) {
  setEditingId(item.id);

  setForm({
    contactId: item.contactId,
    title: item.title,
    description: item.description,
    dueAt: toLimaInput(item.dueAt),
    priority: item.priority,
    assignedToId: item.assignedTo?.id || "",
    responsibleId: item.responsible?.id || "",
  });

  setError("");
  setNotice("");
  setShowForm(true);
}



async function save(event: React.FormEvent) {
  event.preventDefault();

  if (saving) return;

  if (!editingId && !form.responsibleId) {
    setError("Selecciona un responsable comercial");
    return;
  }

  if (
    editingId &&
    items.find((item) => item.id === editingId)?.responsible &&
    !form.responsibleId
  ) {
    setError("Selecciona un responsable comercial");
    return;
  }

  setSaving(true);
  setError("");
  setNotice("");

  try {


const payload = {
  title: form.title.trim(),
  description: form.description.trim(),
  dueAt: new Date(
    `${form.dueAt}:00-05:00`
  ).toISOString(),
  priority: form.priority,

  ...(form.responsibleId
    ? { responsibleId: form.responsibleId }
    : {}),

  ...(!editingId
    ? { contactId: form.contactId }
    : {}),
};


      const response = await fetch(
        editingId
          ? `/api/commercial-follow-ups/${encodeURIComponent(editingId)}`
          : "/api/commercial-follow-ups",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "No se pudo guardar la actividad"
        );
      }

      setShowForm(false);
      setNotice(
        editingId
          ? "Seguimiento actualizado correctamente"
          : "Seguimiento creado correctamente"
      );

      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Error al guardar"
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(
    id: string,
    status: "completed" | "cancelled"
  ) {

if (saving) return;




    const action =
      status === "completed" ? "completar" : "cancelar";

    if (!window.confirm(`¿Deseas ${action} este seguimiento?`)) {
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/commercial-follow-ups/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "No se pudo actualizar el estado"
        );
      }

      setNotice(
        status === "completed"
          ? "Seguimiento completado"
          : "Seguimiento cancelado"
      );

      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Error al actualizar"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="min-w-0 flex-1 overflow-y-auto bg-slate-50 p-4 text-slate-800 dark:bg-slate-950 dark:text-slate-100 md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-600 p-3 text-white">
              <BriefcaseBusiness size={26} />
            </div>

            <div>
              <h1 className="text-xl font-bold md:text-2xl">
                Gestión Comercial
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Organiza tus oportunidades y seguimientos
              </p>
            </div>
          </div>

          <button
            onClick={openNew}
            disabled={saving}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Plus size={18} />
            Nuevo seguimiento
          </button>
        </div>
{viewMode !== "dashboard" && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <button
                key={stat.id}
                onClick={() => setFilter(stat.id)}
                className={`rounded-xl border bg-white p-4 text-left shadow-sm dark:bg-slate-900 ${
                  filter === stat.id
                    ? "border-blue-500"
                    : "border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </span>
                  <Icon size={20} className={stat.color} />
                </div>

                <div className={`mt-3 text-3xl font-bold ${stat.color}`}>
                  {loading || loadFailed
                    ? "—"
                    : items.filter(
                        (item) => classify(item, now) === stat.id
                      ).length}
                             </div>
            </button>
          );
        })}
      </div>
      )}

      {error && (
          <div role="alert" className="rounded-lg bg-red-100 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            {error}
          </div>
        )}

        {notice && (
          <div role="status" className="rounded-lg bg-emerald-100 p-3 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            {notice}
          </div>
        )}

        {showForm && (
          <form
            onSubmit={save}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold">
                {editingId
                  ? "Editar seguimiento"
                  : "Nuevo seguimiento comercial"}
              </h2>

              <button
                type="button"
                aria-label="Cerrar formulario"
                disabled={saving}
                onClick={() => setShowForm(false)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span>Contacto</span>
                {!editingId && (
  <div className="relative">
    <Search
      size={17}
      className="absolute left-3 top-3 text-slate-400"
    />

    <input
      type="search"
      value={contactSearch}
      disabled={saving}
      onChange={(e) => setContactSearch(e.target.value)}
      placeholder="Buscar por nombre o teléfono..."
      aria-label="Buscar contacto por nombre o teléfono"
      className={`${fieldClass} pl-10`}
    />

    <p className="mt-1 text-xs text-slate-500">
      {filteredContacts.length} contactos encontrados
    </p>
  </div>
)}
                <select
                  required
                  disabled={Boolean(editingId) || saving}
                  value={form.contactId}
                  onChange={(e) =>
                    setForm({ ...form, contactId: e.target.value })
                  }
                  className={fieldClass}
                >
                  <option value="">Seleccionar contacto</option>
                  {selectableContacts.map((contact) => (
  <option key={contact.id} value={contact.id}>
    {contact.name}
    {contact.phone
      ? ` — ${contact.phone}`
      : contact.handle
        ? ` — ${contact.handle}`
        : ""}
  </option>
))}
                </select>
              </label>

              <label className="space-y-1 text-sm">
                <span>Título de la actividad</span>
                <input
                  required
                  maxLength={150}
                  value={form.title}
                  onChange={(e) =>
                    setForm({ ...form, title: e.target.value })
                  }
                  className={fieldClass}
                  placeholder="Ej. Seguimiento de cotización"
                />
              </label>

              <label className="space-y-1 text-sm">
                <span>Fecha y hora (Lima)</span>
                <input
                  type="datetime-local"
                  required
                  value={form.dueAt}
                  onChange={(e) =>
                    setForm({ ...form, dueAt: e.target.value })
                  }
                  className={fieldClass}
                />
              </label>

              <label className="space-y-1 text-sm">
                <span>Prioridad</span>
                <select
                  value={form.priority}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      priority: e.target.value as Priority,
                    })
                  }
                  className={fieldClass}
                >
                  <option value="low">Baja</option>
                  <option value="medium">Media</option>
                  <option value="high">Alta</option>
                </select>
              </label>
            </div>

{assigneeError && (
  <p role="alert" className="text-sm text-amber-600">
    {assigneeError}
  </p>
)}


<ResponsibleSelector
  value={form.responsibleId}
  onChange={(id) =>
    setForm((previous) => ({
      ...previous,
      responsibleId: id,
    }))
  }
  disabled={saving}
  currentResponsible={
    editingId
      ? items.find((item) => item.id === editingId)
          ?.responsible ?? null
      : null
  }
/>


            <label className="block space-y-1 text-sm">
              <span>Descripción</span>
              <textarea
                rows={3}
                maxLength={2000}
                value={form.description}
                onChange={(e) =>
                  setForm({
                    ...form,
                    description: e.target.value,
                  })
                }
                className={fieldClass}
                placeholder="Detalles del seguimiento comercial..."
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowForm(false)}
                className={buttonClass}
              >
                Cancelar
              </button>

              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? "Guardando..." : "Guardar seguimiento"}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex flex-wrap items-center gap-3">
  <h2 className="font-bold">
  {viewMode === "dashboard"
    ? "Rendimiento comercial"
    : viewMode === "agenda"
      ? "Agenda comercial"
      : "Calendario comercial"}
</h2>

  <div className="flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
    <button
      type="button"
      aria-pressed={viewMode === "agenda"}
      onClick={() => setViewMode("agenda")}
      className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
        viewMode === "agenda"
          ? "bg-blue-600 text-white"
          : "text-slate-600 dark:text-slate-300"
      }`}
    >
      Agenda
    </button>

    <button
      type="button"
      aria-pressed={viewMode === "calendar"}
      onClick={() => setViewMode("calendar")}
      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
        viewMode === "calendar"
          ? "bg-blue-600 text-white"
          : "text-slate-600 dark:text-slate-300"
      }`}
    >
      <CalendarDays size={14} />
      Calendario
    </button>
    {canAssignOthers && (
  <button
    type="button"
    aria-pressed={viewMode === "dashboard"}
    disabled={saving}
    onClick={() => {
      setShowForm(false);
      setViewMode("dashboard");
    }}
    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
      viewMode === "dashboard"
        ? "bg-blue-600 text-white"
        : "text-slate-600 dark:text-slate-300"
    }`}
  >
    Rendimiento
  </button>
)}
  </div>
</div>

            <button
              onClick={() => void load()}
              disabled={loading || saving}
              className={buttonClass}
              aria-label="Actualizar seguimientos"
            >
              <RefreshCw
                size={17}
                className={loading ? "animate-spin" : ""}
              />
            </button>
          </div>
{viewMode === "dashboard" ? (
  !canAssignOthers ? (
    <p className="py-10 text-center text-sm text-slate-500">
      No tienes permisos para acceder al rendimiento comercial.
    </p>
  ) : loading ? (
    <p className="py-10 text-center text-sm text-slate-500">
      Cargando indicadores comerciales...
    </p>
  ) : loadFailed ? (
    <p className="py-10 text-center text-sm text-red-500">
      No se pudieron cargar los indicadores.
      Intenta actualizar.
    </p>
  ) : (
    <CommercialDashboard
      items={items}
      now={now}
    />
  )
) : (
  <>
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-0 flex-1">
              <Search
                size={17}
                className="absolute left-3 top-3 text-slate-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar cliente o actividad..."
                className={`${fieldClass} pl-10`}
              />
            </div>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">Todas las prioridades</option>
              <option value="high">Alta</option>
              <option value="medium">Media</option>
              <option value="low">Baja</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            {filters.map((option) => (
              <button
                key={option.id}
                onClick={() => setFilter(option.id)}
                className={`rounded-lg px-3 py-2 text-xs font-medium ${
                  filter === option.id
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
{viewMode === "calendar" &&
  !loading &&
  !loadFailed && (
    <FollowUpCalendar
      items={visibleItems.map((item) => ({
        id: item.id,
        title: item.title,
        dueAt: item.dueAt,
        category: classify(item, now),
      }))}
      selectedDate={selectedDate}
      onSelectDate={setSelectedDate}
    />
  )}
          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Cargando seguimientos...
            </p>
          ) : loadFailed ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No se pudo cargar la agenda. Intenta actualizar.
            </p>
          ) : displayedItems.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <CalendarDays size={36} className="mx-auto mb-3" />
              <p className="font-medium">
  {viewMode === "calendar"
    ? selectedDate
      ? "No hay seguimientos para este día"
      : "Selecciona una fecha del calendario"
    : "No hay seguimientos"}
</p>
              <p className="mt-1 text-sm">
                Crea una actividad o cambia los filtros.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {paginatedItems.map((item) => {
                const category = classify(item, now);

                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                  >
                    <div className="flex flex-wrap justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="break-words font-semibold">
                          {item.title}
                        </h3>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                          {item.contact.name} ·{" "}

{item.responsible?.name ||
  item.assignedTo?.name ||
  "Sin responsable"}

                        </p>
                      </div>

                      <span className={`h-fit rounded-full px-3 py-1 text-xs font-semibold ${
                        item.priority === "high"
                          ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                          : item.priority === "medium"
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}>
                        Prioridad {priorities[item.priority]}
                      </span>
                    </div>

                    {item.description && (
                      <p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-600 dark:text-slate-300">
                        {item.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-medium">
                        {filters.find((f) => f.id === category)?.label}
                      </span>
                      <span className="text-slate-500">
                        · {dateFormatter.format(new Date(item.dueAt))}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        disabled={
                          saving ||
                          !conversationContactIds.includes(item.contactId)
                        }
                        onClick={() =>
                          onSelectConversationByContactId(item.contactId)
                        }
                        className={`${buttonClass} flex items-center gap-1.5`}
                      >
                        <MessageCircle size={15} />
                        Conversación
                      </button>

                      {item.status === "pending" && (
                        <>
                          <button
                            disabled={saving}
                            onClick={() => openEdit(item)}
                            className={`${buttonClass} flex items-center gap-1.5`}
                          >
                            <Pencil size={15} />
                            Editar
                          </button>

                          <button
                            disabled={saving}
                            onClick={() =>
                              void changeStatus(item.id, "completed")
                            }
                            className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                          >
                            <CheckCircle2 size={15} />
                            Completar
                          </button>

                          <button
                            disabled={saving}
                            onClick={() =>
                              void changeStatus(item.id, "cancelled")
                            }
                            className={`${buttonClass} text-red-600 dark:text-red-400`}
                          >
                            Cancelar
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );

              })}
            </div>
          )}

          {!loading &&
            !loadFailed &&
            displayedItems.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4 dark:border-slate-700">

                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Mostrar</span>

                  <select
                    aria-label="Actividades por página"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-2 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>

                  <span>por página</span>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Mostrando {startIndex + 1} -{" "}
                  {Math.min(
                    startIndex + pageSize,
                    displayedItems.length
                  )}{" "}
                  de {displayedItems.length} actividades
                </p>

                <div className="flex flex-wrap items-center gap-1">

                  <button
                    type="button"
                    disabled={currentPage === 1}
                    onClick={() => setPage(1)}
                    className={buttonClass}
                    aria-label="Primera página"
                  >
                    «
                  </button>

                  <button
                    type="button"
                    disabled={currentPage === 1}
                    onClick={() =>
                      setPage(currentPage - 1)
                    }
                    className={buttonClass}
                    aria-label="Página anterior"
                  >
                    ‹
                  </button>

                  <span className="px-2 text-xs font-medium">
                    {currentPage} de {totalPages}
                  </span>

                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() =>
                      setPage(currentPage + 1)
                    }
                    className={buttonClass}
                    aria-label="Página siguiente"
                  >
                    ›
                  </button>

                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() =>
                      setPage(totalPages)
                    }
                    className={buttonClass}
                    aria-label="Última página"
                  >
                    »
                  </button>

                              </div>
                              </div>
            )}
          </>
        )}
        </div>

      </div>
    </section>
  );
}