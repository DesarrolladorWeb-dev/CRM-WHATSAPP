
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  UserPlus,
  Settings,
  Pencil,
  X,
} from "lucide-react";

type Responsible = {
  id: string;
  name: string;
  role: string;
  active: boolean;
};

type Props = {
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  currentResponsible?: Responsible | null;
};

const fieldClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";

const buttonClass =
  "rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800";

export default function ResponsibleSelector({
  value,
  onChange,
  disabled = false,
  currentResponsible,
}: Props) {
  const [items, setItems] = useState<Responsible[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [showManager, setShowManager] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(
    null
  );

  const [name, setName] = useState("");
  const [role, setRole] = useState("Administrador");

  const busy = disabled || saving || loading;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/commercial-responsibles?includeInactive=true",
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "No se pudieron cargar los responsables"
        );
      }

      setItems(result.data);
      setCanManage(result.canManage === true);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Error al cargar responsables"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openNew() {
    setEditingId(null);
    setName("");
    setRole("Administrador");
    setError("");
    setNotice("");
    setShowEditor(true);
  }

  function openEdit(item: Responsible) {
    setEditingId(item.id);
    setName(item.name);
    setRole(item.role);
    setError("");
    setNotice("");
    setShowEditor(true);
  }

  async function saveResponsible() {
    if (!canManage || busy) return;

    setError("");
    setNotice("");

    if (name.trim().length < 3) {
      setError("Ingresa un nombre válido");
      return;
    }

    if (role.trim().length < 2) {
      setError("Ingresa un cargo válido");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        editingId
          ? `/api/commercial-responsibles/${editingId}`
          : "/api/commercial-responsibles",
        {
          method: editingId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: name.trim(),
            role: role.trim(),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success || !result.data) {
        throw new Error(
          result.error || "No se pudo guardar el responsable"
        );
      }

      const saved: Responsible = result.data;

      setItems((previous) =>
        [
          ...previous.filter((item) => item.id !== saved.id),
          saved,
        ].sort((a, b) => a.name.localeCompare(b.name))
      );

      if (!editingId && saved.active) {
        onChange(saved.id);
      }

      setNotice(
        editingId
          ? "Responsable actualizado correctamente"
          : "Responsable registrado correctamente"
      );

      setShowEditor(false);
      setEditingId(null);
      setName("");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el responsable"
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: Responsible) {
    if (!canManage || busy) return;

    const confirmed = window.confirm(
      item.active
        ? `¿Desactivar a ${item.name}?`
        : `¿Reactivar a ${item.name}?`
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/commercial-responsibles/${item.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            active: !item.active,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success || !result.data) {
        throw new Error(
          result.error || "No se pudo actualizar el estado"
        );
      }

      const updated: Responsible = result.data;

      setItems((previous) =>
        previous.map((person) =>
          person.id === updated.id ? updated : person
        )
      );

      if (!updated.active && value === updated.id) {
        onChange(
          currentResponsible?.id === updated.id
            ? updated.id
            : ""
        );
      }

      setNotice(
        updated.active
          ? "Responsable reactivado correctamente"
          : "Responsable desactivado correctamente"
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el estado"
      );
    } finally {
      setSaving(false);
    }
  }

  const activeItems = items.filter((item) => item.active);

  const selectedInactive =
    items.find(
      (item) => item.id === value && !item.active
    ) ??
    (
      currentResponsible?.id === value &&
      !activeItems.some((item) => item.id === value)
        ? currentResponsible
        : null
    );

  return (
    <div className="space-y-3">
      <label className="block space-y-1 text-sm">
        <span>Responsable comercial</span>

        <select
          value={value}
          disabled={busy}
          onChange={(event) => onChange(event.target.value)}
          className={fieldClass}
        >
          <option value="">
            {loading
              ? "Cargando responsables..."
              : "Seleccionar responsable"}
          </option>

          {selectedInactive && (
            <option value={selectedInactive.id}>
              {selectedInactive.name} — Inactivo o no disponible
            </option>
          )}

          {activeItems.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} — {item.role}
            </option>
          ))}
        </select>
      </label>

      {!loading && activeItems.length === 0 && (
        <p className="text-xs text-slate-500">
          No hay responsables comerciales activos registrados.
        </p>
      )}

      {canManage && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={openNew}
            className={`${buttonClass} flex items-center gap-2 text-blue-600 dark:text-blue-400`}
          >
            <UserPlus size={16} />
            Agregar responsable
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => setShowManager(!showManager)}
            className={`${buttonClass} flex items-center gap-2`}
          >
            <Settings size={16} />
            Gestionar responsables
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      {notice && (
        <p role="status" className="text-sm text-emerald-600">
          {notice}
        </p>
      )}

      {showEditor && canManage && (
        <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              {editingId
                ? "Editar responsable"
                : "Registrar responsable comercial"}
            </h3>

            <button
              type="button"
              disabled={busy}
              aria-label="Cerrar editor"
              onClick={() => setShowEditor(false)}
            >
              <X size={18} />
            </button>
          </div>

          <label className="block space-y-1 text-sm">
            <span>Nombre completo</span>

            <input
              value={name}
              maxLength={100}
              disabled={busy}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ej. Juan Carlos"
              className={fieldClass}
            />
          </label>

          <label className="block space-y-1 text-sm">
            <span>Cargo comercial</span>

            <input
              value={role}
              maxLength={80}
              disabled={busy}
              onChange={(event) => setRole(event.target.value)}
              placeholder="Ej. Gerente"
              className={fieldClass}
            />
          </label>

          <p className="text-xs text-slate-500">
            Este registro no crea una cuenta de acceso al CRM.
          </p>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setShowEditor(false)}
              className={buttonClass}
            >
              Cancelar
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void saveResponsible()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Guardar responsable"}
            </button>
          </div>
        </div>
      )}

      {showManager && canManage && (
        <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              Directorio de responsables ({items.length})
            </h3>

            <button
              type="button"
              disabled={busy}
              aria-label="Cerrar directorio"
              onClick={() => setShowManager(false)}
            >
              <X size={18} />
            </button>
          </div>

          {items.length === 0 && (
            <p className="text-sm text-slate-500">
              Todavía no hay responsables registrados.
            </p>
          )}

          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700"
            >
              <div>
                <p className="text-sm font-medium">
                  {item.name}
                </p>

                <p className="text-xs text-slate-500">
                  {item.role}
                </p>

                <span
                  className={`text-xs ${
                    item.active
                      ? "text-emerald-600"
                      : "text-slate-500"
                  }`}
                >
                  {item.active ? "Activo" : "Inactivo"}
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openEdit(item)}
                  className={`${buttonClass} flex items-center gap-1`}
                >
                  <Pencil size={14} />
                  Editar
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void toggleActive(item)}
                  className={buttonClass}
                >
                  {item.active ? "Desactivar" : "Reactivar"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
