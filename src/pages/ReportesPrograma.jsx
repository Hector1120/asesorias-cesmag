import React, { useState, useEffect } from "react";
import "../styles/ReportesPrograma.css";

const ReportesPrograma = () => {
  const [docentes, setDocentes] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [docenteSeleccionado, setDocenteSeleccionado] = useState("");
  const [periodos, setPeriodos] = useState([]);
  const [periodoSeleccionado, setPeriodoSeleccionado] = useState("");
  const [generandoReporte, setGenerandoReporte] = useState(false);
  const [exportandoExcel, setExportandoExcel] = useState(false);
  const [cargandoDocentes, setCargandoDocentes] = useState(false);

  // ── Cargar periodos al montar ────────────────────────────────────────────
  useEffect(() => {
    const cargarPeriodos = async () => {
      setCargando(true);
      setError("");
      try {
        const res = await fetch("https://api.academicadvising.online/get-periodos/", {
          method: "GET",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
        });
        if (!res.ok) throw new Error(`Error al cargar periodos: ${res.status}`);
        const data = await res.json();

        if (data && data.length > 0) {
          const ordenados = data.sort((a, b) => b.codigo.localeCompare(a.codigo));
          setPeriodos(ordenados.map((p) => p.codigo));
          const activo = ordenados.find((p) => p.activo);
          setPeriodoSeleccionado(activo ? activo.codigo : ordenados[0].codigo);
        } else {
          const lista = [];
          const anio = new Date().getFullYear();
          for (let y = anio; y >= anio - 3; y--) {
            lista.push(`${y}-01`);
            lista.push(`${y}-02`);
          }
          setPeriodos(lista);
          setPeriodoSeleccionado(lista[0]);
        }
      } catch (err) {
        setError(`No se pudieron cargar los periodos: ${err.message}`);
      } finally {
        setCargando(false);
      }
    };
    cargarPeriodos();
  }, []);

  // ── Cargar docentes cuando cambia el periodo ─────────────────────────────
  useEffect(() => {
    if (!periodoSeleccionado) return;
    const cargar = async () => {
      setCargandoDocentes(true);
      setError("");
      setDocenteSeleccionado("");
      try {
        const res = await fetch(
          `https://api.academicadvising.online/listar-docentes-por-periodo/?periodo=${periodoSeleccionado}`,
          {
            method: "GET",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
          }
        );
        if (!res.ok) throw new Error(`Error al cargar docentes: ${res.status}`);
        const data = await res.json();
        setDocentes(data.docentes || []);
      } catch (err) {
        setError(`No se pudieron cargar los docentes: ${err.message}`);
        setDocentes([]);
      } finally {
        setCargandoDocentes(false);
      }
    };
    cargar();
  }, [periodoSeleccionado]);

  // ── Generar reporte DOCX ─────────────────────────────────────────────────
  const generarReporte = async () => {
    if (!docenteSeleccionado) {
      setError("Por favor seleccione un docente para generar el reporte.");
      return;
    }
    setGenerandoReporte(true);
    setError("");
    try {
      if (docenteSeleccionado === "todos") {
        window.open(
          `https://api.academicadvising.online/generar-reporte-todos-docentes/?periodo=${periodoSeleccionado}`,
          "_blank"
        );
      } else {
        window.open(
          `https://api.academicadvising.online/generar-reporte-asesoria-docente/${docenteSeleccionado}/?periodo=${periodoSeleccionado}`,
          "_blank"
        );
      }
    } catch (err) {
      setError(`No se pudo generar el reporte: ${err.message}`);
    } finally {
      setGenerandoReporte(false);
    }
  };

  // ── Exportar Excel ───────────────────────────────────────────────────────
  const exportarExcel = async () => {
    if (!docenteSeleccionado) {
      setError("Por favor seleccione un docente o 'Todos los docentes' para exportar.");
      return;
    }
    setExportandoExcel(true);
    setError("");
    try {
      const docenteParam =
        docenteSeleccionado === "todos" ? "todos" : docenteSeleccionado;
      const response = await fetch(
        `https://api.academicadvising.online/exportar-historial-asesorias-director/?periodo=${periodoSeleccionado}&docente_id=${docenteParam}`,
        { credentials: "include" }
      );

      if (!response.ok) {
        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const data = await response.json();
          setError(data.error || "No se pudo generar el archivo Excel.");
        } else {
          setError("No se pudo generar el archivo Excel.");
        }
        return;
      }

      const contentType = response.headers.get("content-type") || "";
      const blob = await response.blob();
      const contentDisposition = response.headers.get("content-disposition") || "";
      const filenameMatch = contentDisposition.match(/filename[^;=\n]*=(['"]?)([^'";\n]+)\1/);

      let filename;
      if (filenameMatch) {
        filename = filenameMatch[2];
      } else if (contentType.includes("application/zip") || docenteSeleccionado === "todos") {
        filename = "historial_asesorias_todos.zip";
      } else {
        filename = "historial_asesorias.xlsx";
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(`No se pudo exportar el Excel: ${err.message}`);
    } finally {
      setExportandoExcel(false);
    }
  };

  const esSeleccionTodos = docenteSeleccionado === "todos";
  const haySeleccion = docenteSeleccionado !== "";
  const ocupado = generandoReporte || exportandoExcel;

  return (
    <div className="docente-reportes-programa-container">
      <h2 className="docente-reportes-programa-title">
        Reportes de Asesorías por Docente
      </h2>

      {error && (
        <div className="docente-reportes-programa-error" role="alert">
          <p>{error}</p>
        </div>
      )}

      {/* ── Selects ───────────────────────────────────────────────────────── */}
      <div className="docente-reportes-programa-grid">
        {/* Periodo */}
        <div>
          <label htmlFor="periodo" className="docente-reportes-programa-label">
            Seleccionar Periodo
          </label>
          <select
            id="periodo"
            className="docente-reportes-programa-select"
            value={periodoSeleccionado}
            onChange={(e) => setPeriodoSeleccionado(e.target.value)}
            disabled={cargando || ocupado}
          >
            {periodos.length === 0 ? (
              <option value="">No hay periodos disponibles</option>
            ) : (
              periodos.map((p) => (
                <option key={p} value={p}>
                  {p.split("-")[0]} - Semestre {p.split("-")[1]}
                </option>
              ))
            )}
          </select>
        </div>

        {/* Docente */}
        <div>
          <label htmlFor="docente" className="docente-reportes-programa-label">
            Seleccionar Docente
          </label>
          <select
            id="docente"
            className="docente-reportes-programa-select"
            value={docenteSeleccionado}
            onChange={(e) => setDocenteSeleccionado(e.target.value)}
            disabled={ocupado || cargandoDocentes || !periodoSeleccionado}
          >
            {cargandoDocentes ? (
              <option value="">Cargando docentes…</option>
            ) : docentes.length === 0 ? (
              <option value="">No hay docentes disponibles para este periodo</option>
            ) : (
              <>
                <option value="">Seleccione un docente</option>
                <option value="todos">Todos los docentes</option>
                {docentes.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nombre} - {d.correo} ({d.subtipo})
                  </option>
                ))}
              </>
            )}
          </select>

          {esSeleccionTodos && (
            <p className="docente-reportes-programa-todos-hint">
              Se generará un archivo <strong>.zip</strong> con el reporte de cada
              docente de forma independiente.
            </p>
          )}
        </div>
      </div>

      {/* ── Botones ──────────────────────────────────────────────────────── */}
      <div className="docente-reportes-programa-button-container">
        {/* Botón DOCX */}
        <button
          type="button"
          className={`docente-reportes-programa-button ${
            !haySeleccion || ocupado
              ? "docente-reportes-programa-button-disabled"
              : "docente-reportes-programa-button-enabled"
          }`}
          onClick={generarReporte}
          disabled={!haySeleccion || ocupado}
        >
          {generandoReporte ? (
            <>
              <svg
                className="docente-reportes-programa-spinner"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="docente-reportes-programa-spinner-circle"
                  cx="12" cy="12" r="10"
                  stroke="currentColor" strokeWidth="4"
                />
                <path
                  className="docente-reportes-programa-spinner-path"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              Generando…
            </>
          ) : (
            <>
              <svg className="docente-reportes-programa-btn-icon" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm4 8a.75.75 0 000 1.5h4a.75.75 0 000-1.5H8zm0-3a.75.75 0 000 1.5h4a.75.75 0 000-1.5H8z" clipRule="evenodd" />
              </svg>
              {esSeleccionTodos ? "Generar Reportes DOCX (.zip)" : "Generar Reporte de Asesorías"}
            </>
          )}
        </button>

        {/* Botón Excel */}
        <button
          type="button"
          className={`docente-reportes-programa-button docente-reportes-programa-button-excel ${
            !haySeleccion || ocupado
              ? "docente-reportes-programa-button-disabled"
              : "docente-reportes-programa-button-enabled"
          }`}
          onClick={exportarExcel}
          disabled={!haySeleccion || ocupado}
        >
          {exportandoExcel ? (
            <>
              <svg
                className="docente-reportes-programa-spinner"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="docente-reportes-programa-spinner-circle"
                  cx="12" cy="12" r="10"
                  stroke="currentColor" strokeWidth="4"
                />
                <path
                  className="docente-reportes-programa-spinner-path"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              Exportando…
            </>
          ) : (
            <>
              <svg className="docente-reportes-programa-btn-icon" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
              {esSeleccionTodos ? "Exportar Excel (.zip)" : "Exportar en Excel"}
            </>
          )}
        </button>
      </div>

      {/* ── Información ───────────────────────────────────────────────────── */}
      <div className="docente-reportes-programa-info-container">
        <h3 className="docente-reportes-programa-info-title">
          <svg className="docente-reportes-programa-info-title-icon" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
          </svg>
          Información del Reporte
        </h3>

        <div className="docente-reportes-programa-info-cards">
          {/* Card DOCX */}
          <div className="docente-reportes-programa-info-card docente-reportes-programa-info-card--docx">
            <div className="docente-reportes-programa-info-card-header">
              <div className="docente-reportes-programa-info-card-icon-wrap docente-reportes-programa-info-card-icon-wrap--docx">
                <svg viewBox="0 0 20 20" fill="currentColor" className="docente-reportes-programa-info-card-icon">
                  <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clipRule="evenodd" />
                </svg>
              </div>
              <div>
                <span className="docente-reportes-programa-info-card-title">Reporte DOCX</span>
                <span className="docente-reportes-programa-info-card-badge docente-reportes-programa-info-card-badge--docx">Solo Finalizadas</span>
              </div>
            </div>
            <ul className="docente-reportes-programa-info-list">
              <li>Incluye <strong>únicamente</strong> asesorías con estado <strong>Finalizada</strong></li>
              <li><strong>Formato Normal:</strong> Asesorías que <strong>no</strong> pertenecen a investigación</li>
              <li><strong>Formato Investigación:</strong> Asesorías del área de investigación</li>
              <li>Docente con ambos tipos → <strong>.zip</strong> con los dos documentos</li>
              <li>"Todos los docentes" → <strong>.zip</strong> con una carpeta por docente</li>
            </ul>
          </div>

          {/* Card Excel */}
          <div className="docente-reportes-programa-info-card docente-reportes-programa-info-card--excel">
            <div className="docente-reportes-programa-info-card-header">
              <div className="docente-reportes-programa-info-card-icon-wrap docente-reportes-programa-info-card-icon-wrap--excel">
                <svg viewBox="0 0 20 20" fill="currentColor" className="docente-reportes-programa-info-card-icon">
                  <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </div>
              <div>
                <span className="docente-reportes-programa-info-card-title">Exportar Excel</span>
                <span className="docente-reportes-programa-info-card-badge docente-reportes-programa-info-card-badge--excel">Todos los estados</span>
              </div>
            </div>
            <ul className="docente-reportes-programa-info-list">
              <li>Incluye asesorías de <strong>todos los estados</strong>: Aprobada, En curso, Finalizada y Cancelada</li>
              <li><strong>No investigación:</strong> Una hoja con todas las asesorías del docente</li>
              <li><strong>Investigación:</strong> Una hoja independiente por cada grupo</li>
              <li>"Todos los docentes" → <strong>.zip</strong> con un .xlsx por docente</li>
            </ul>
          </div>
        </div>

        {/* Nota de advertencia */}
        <div className="docente-reportes-programa-info-nota">
          <svg className="docente-reportes-programa-info-nota-icon" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
          <span>
            <strong>Nota:</strong> El reporte DOCX filtra solo asesorías <strong>Finalizadas</strong>,
            mientras que el Excel incluye asesorías en <strong>cualquier estado</strong> del periodo seleccionado.
          </span>
        </div>

        {/* Card contenido del registro */}
        <div className="docente-reportes-programa-info-card docente-reportes-programa-info-card--detalle">
          <div className="docente-reportes-programa-info-card-header">
            <div className="docente-reportes-programa-info-card-icon-wrap docente-reportes-programa-info-card-icon-wrap--detalle">
              <svg viewBox="0 0 20 20" fill="currentColor" className="docente-reportes-programa-info-card-icon">
                <path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h6a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
              </svg>
            </div>
            <div>
              <span className="docente-reportes-programa-info-card-title">Contenido de cada registro</span>
              <span className="docente-reportes-programa-info-card-badge docente-reportes-programa-info-card-badge--detalle">Información detallada</span>
            </div>
          </div>
          <ul className="docente-reportes-programa-info-list docente-reportes-programa-info-list--detalle">
            <li>Fecha y hora de la asesoría</li>
            <li>Información del estudiante o grupo atendido</li>
            <li>Temas abordados en cada sesión</li>
            <li>Control de asistencia (docente y estudiante)</li>
            <li>Observaciones, compromisos y comentarios</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default ReportesPrograma;