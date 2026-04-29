import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "../styles/PageEstudiante.css";
import logoImage from "../assets/logo_cesmag.png";
import centreLogo from "../assets/logo2.png";
import HeroInicio from "../components/HeroInicio/HeroInicio";
import {
  User,
  UserCircle,
  Lock,
  Calendar,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  FlaskConical,
  Info,
  AlertTriangle,
} from "lucide-react";
import Perfil from "./Perfil";
import CambiarClave from "./CambiarClave";
import { X, LogOut, MessageCircleMoreIcon } from "lucide-react";

const Estudiante = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { logout, usuario } = useAuth();
  const [activeSection, setActiveSection] = useState(
    () => searchParams.get("seccion") || "",
  );
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showPerfil, setShowPerfil] = useState(false);
  const [showCambiarClave, setShowCambiarClave] = useState(false);
  const [filtroEstado, setFiltroEstado] = useState("");
  const [filtroFecha, setFiltroFecha] = useState("");
  const [filtroAsignatura, setFiltroAsignatura] = useState("");
  const [filtroDocente, setFiltroDocente] = useState("");
  const [filtroAsistencia, setFiltroAsistencia] = useState("");
  const [filtroFechaEspecifica, setFiltroFechaEspecifica] = useState("");
  const [periodoVigente, setPeriodoVigente] = useState(null);
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  // Estados para la gestión de asesorías
  const [asignaturas, setAsignaturas] = useState([]);
  const [docentesDisponibles, setDocentesDisponibles] = useState([]);
  const [horariosDisponibles, setHorariosDisponibles] = useState([]);
  const [misAsesorias, setMisAsesorias] = useState([]);
  const [asignaturaSeleccionada, setAsignaturaSeleccionada] = useState("");
  const [docenteSeleccionado, setDocenteSeleccionado] = useState("");
  const [bloquesSeleccionados, setBloquesSeleccionados] = useState([]);
  const [motivoAsesoria, setMotivoAsesoria] = useState("");
  const [motivoCancelacion, setMotivoCancelacion] = useState("");
  const [motivoCancelacionTexto, setMotivoCancelacionTexto] = useState("");
  const [mensajeExito, setMensajeExito] = useState("");
  const [mensajeError, setMensajeError] = useState("");
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [asesoriaACancelar, setAsesoriaACancelar] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(null);
  const [calendarView, setCalendarView] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const [perteneceAlPeriodo, setPerteneceAlPeriodo] = useState(true);
  const [mensajePeriodo, setMensajePeriodo] = useState("");
  const [semestreSeleccionado, setSemestreSeleccionado] = useState("");
  const [semestresDisponibles, setSemestresDisponibles] = useState([]);
  const [semestreEstudiante, setSemestreEstudiante] = useState("");
  const [showAsistenciaModal, setShowAsistenciaModal] = useState(false);
  const [asesoriaAsistencia, setAsesoriaAsistencia] = useState(null);
  const [bloquesAsistencia, setBloquesAsistencia] = useState([]);

  const [showComentarModal, setShowComentarModal] = useState(false);
  const [asesoriaAComentar, setAsesoriaAcomentar] = useState(null);
  const [comentario, setComentario] = useState("");
  const [comentarioPlaceholder, setComentarioPlaceholder] = useState(
    "¿Cómo fue tu experiencia con esta asesoría?",
  );

  // Modal de coherencia
  const [showCoherenciaModal, setShowCoherenciaModal] = useState(false);
  const [coherenciaCallback, setCoherenciaCallback] = useState(null);
  const [bloquesAsistenciaOriginales, setBloquesAsistenciaOriginales] =
    useState([]);
  const [coherenciaAsesoria, setCoherenciaAsesoria] = useState(null);

  const [showPeriodoMensaje, setShowPeriodoMensaje] = useState(true);

  const [esAsignaturaInvestigacion, setEsAsignaturaInvestigacion] =
    useState(false);
  const [grupoInvestigacion, setGrupoInvestigacion] = useState(null);
  const [cargandoGrupo, setCargandoGrupo] = useState(false);

  // ─── REF DE GUARDIA: evita la doble llamada a la API al inicializar semestre ───
  const cargandoSemestreInicial = useRef(false);

  const isInitialMount = useRef(true);


  // ─── CARGAR PERÍODO VIGENTE AL MONTAR ──────────────────────────────────────
  useEffect(() => {
    const cargarPeriodoVigente = async () => {
      try {
        const response = await fetch(
          "https://api.academicadvising.online/periodo-vigente/",
          { method: "GET", credentials: "include" },
        );
        if (response.ok) {
          const data = await response.json();
          setPeriodoVigente(data);
        }
      } catch (error) {
        console.error("Error al cargar período vigente:", error);
      }
    };
    cargarPeriodoVigente();
  }, []);

  // ─── SINCRONIZAR searchParams → activeSection ──────────────────────────────
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      setSearchParams({}, { replace: true });
      setActiveSection("");
      return;
    }
    // Solo actuar si el cambio vino del navegador (botón atrás/adelante),
    // no desde handleSectionClick que ya actualizó el estado directamente.
    const seccion = searchParams.get("seccion") || "";
    setActiveSection(seccion);
    setShowPerfil(false);
    setShowCambiarClave(false);
  }, [searchParams]);

  // ─── REACCIONAR AL CAMBIO DE SECCIÓN ───────────────────────────────────────
  // BUG FIX 1: resetear estado sucio del formulario al entrar a solicitar-asesoria
  // BUG FIX 2: limpiar filtros al entrar a mis-asesorias
  useEffect(() => {
    if (activeSection === "solicitar-asesoria") {
      // Resetear todos los campos del formulario para evitar estado sucio
      setSemestreSeleccionado("");
      setAsignaturaSeleccionada("");
      setDocenteSeleccionado("");
      setBloquesSeleccionados([]);
      setMotivoAsesoria(""); // BUG FIX: motivo no se limpiaba al navegar
      setCalendarView(false); // BUG FIX: vista calendario persistía
      setSelectedDate(null); // BUG FIX: fecha seleccionada persistía
      setHorariosDisponibles([]);
      setDocentesDisponibles([]);
      setEsAsignaturaInvestigacion(false);
      setGrupoInvestigacion(null);
      cargarAsignaturas();
    }
    if (activeSection === "mis-asesorias") {
      limpiarFiltros(); // BUG FIX: filtros persistían entre visitas
      cargarMisAsesorias(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection]);

  // ─── REACCIONAR AL CAMBIO DE SEMESTRE SELECCIONADO ────────────────────────
  // BUG FIX 3: usar ref de guardia para evitar doble llamada a la API.
  // Cuando cargarAsignaturas() llama internamente a setSemestreSeleccionado(),
  // este effect se dispararía de nuevo causando una segunda petición redundante.
  // La ref cargandoSemestreInicial bloquea ese segundo disparo.
  useEffect(() => {
    if (
      activeSection === "solicitar-asesoria" &&
      semestreSeleccionado &&
      !cargandoSemestreInicial.current
    ) {
      cargarAsignaturas(semestreSeleccionado);
      setAsignaturaSeleccionada("");
      setDocenteSeleccionado("");
      setBloquesSeleccionados([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [semestreSeleccionado]);

  // ─── VERIFICAR PERTENENCIA AL PERÍODO ──────────────────────────────────────
  useEffect(() => {
    const verificarPeriodo = async () => {
      try {
        const response = await fetch(
          "https://api.academicadvising.online/verificar-periodo-estudiante/",
          { method: "GET", credentials: "include" },
        );
        if (response.ok) {
          const data = await response.json();
          setPerteneceAlPeriodo(data.pertenece_periodo_activo);
          setMensajePeriodo(data.mensaje || "");
        }
      } catch (error) {
        console.error("Error al verificar periodo:", error);
      }
    };
    verificarPeriodo();
  }, []);

  // ─── REACCIONAR AL CAMBIO DE ASIGNATURA ────────────────────────────────────
  useEffect(() => {
    if (asignaturaSeleccionada) {
      cargarDocentes(asignaturaSeleccionada);
      cargarGrupoInvestigacion(asignaturaSeleccionada);
    } else {
      setDocentesDisponibles([]);
      setDocenteSeleccionado("");
      setEsAsignaturaInvestigacion(false);
      setGrupoInvestigacion(null);
    }
  }, [asignaturaSeleccionada]);

  // ─── REACCIONAR AL CAMBIO DE DOCENTE ───────────────────────────────────────
  useEffect(() => {
    if (docenteSeleccionado) {
      cargarHorarios(docenteSeleccionado);
    } else {
      setHorariosDisponibles([]);
      setBloquesSeleccionados([]);
    }
  }, [docenteSeleccionado]);

  // ─── NAVEGACIÓN POR TECLADO EN CALENDARIO ──────────────────────────────────
  useEffect(() => {
    if (!calendarView) return;
    const handleKeyDown = (event) => {
      if (event.key === "ArrowLeft") {
        const newMonth = new Date(currentMonth);
        newMonth.setMonth(newMonth.getMonth() - 1);
        setCurrentMonth(newMonth);
      } else if (event.key === "ArrowRight") {
        const newMonth = new Date(currentMonth);
        newMonth.setMonth(newMonth.getMonth() + 1);
        setCurrentMonth(newMonth);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [calendarView, currentMonth]);

  // ─── AUTO-LIMPIAR MENSAJES ──────────────────────────────────────────────────
  useEffect(() => {
    if (mensajeExito) {
      const timer = setTimeout(() => setMensajeExito(""), 3000);
      return () => clearTimeout(timer);
    }
  }, [mensajeExito]);

  useEffect(() => {
    if (mensajeError) {
      const timer = setTimeout(() => setMensajeError(""), 5000);
      return () => clearTimeout(timer);
    }
  }, [mensajeError]);

  // ─── CARGA INICIAL SILENCIOSA DE ASESORÍAS ─────────────────────────────────
  useEffect(() => {
    cargarMisAsesorias(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── CERRAR MENÚS AL HACER CLIC FUERA ──────────────────────────────────────
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        showUserMenu &&
        !event.target.closest(".estudiante-user-menu-button") &&
        !event.target.closest(".estudiante-user-menu-dropdown")
      ) {
        setShowUserMenu(false);
      }
      if (
        showMobileMenu &&
        !event.target.closest(".estudiante-hamburger-btn") &&
        !event.target.closest(".estudiante-mobile-menu")
      ) {
        setShowMobileMenu(false);
      }
    };
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, [showUserMenu, showMobileMenu]);

  // ─── MODALES ────────────────────────────────────────────────────────────────
  const openAsistenciaModal = (asesoria) => {
    setAsesoriaAsistencia(asesoria);
    const asistenciaInicial = asesoria.bloques.map((bloque) => ({
      bloque_id: bloque.id,
      asistencia_docente:
        bloque.asistencia_docente_por_estudiante || "Pendiente",
      puede_modificar: !bloque.asistencia_registrada_por_estudiante,
    }));
    setBloquesAsistencia(asistenciaInicial);
    setShowAsistenciaModal(true);
  };

  const openComentarModal = (
    asesoria,
    placeholder = "¿Cómo fue tu experiencia con esta asesoría?",
  ) => {
    setAsesoriaAcomentar(asesoria);
    setComentario(asesoria.comentario || "");
    setComentarioPlaceholder(placeholder);
    setShowComentarModal(true);
  };

  const closeComentarModal = () => {
    setShowComentarModal(false);
    setAsesoriaAcomentar(null);
    setComentario("");
    setComentarioPlaceholder("¿Cómo fue tu experiencia con esta asesoría?");
  };

  const closeAsistenciaModal = () => {
    setShowAsistenciaModal(false);
    setAsesoriaAsistencia(null);
    setBloquesAsistencia([]);
  };

  // ─── ENVIAR COMENTARIO ──────────────────────────────────────────────────────
  const enviarComentario = async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `https://api.academicadvising.online/comentar-asesoria/${asesoriaAComentar.id}/`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ comentario }),
          credentials: "include",
        },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Error al guardar el comentario");
      }
      const asesoriaId = asesoriaAComentar.id;
      setMisAsesorias((prev) =>
        prev.map((a) =>
          a.id === asesoriaId
            ? {
                ...a,
                comentario: comentario || null,
                fecha_comentario: new Date().toISOString(),
              }
            : a,
        ),
      );
      closeComentarModal();
      setMensajeExito("¡Comentario guardado exitosamente!");
    } catch (error) {
      console.error("Error al guardar comentario:", error);
      setMensajeError(
        error.message || "No se pudo guardar el comentario. Intenta más tarde.",
      );
    } finally {
      setLoading(false);
    }
  };

  // ─── ENVIAR ASISTENCIA ──────────────────────────────────────────────────────
  const enviarAsistencia = async () => {
    setLoading(true);
    try {
      const asesoriaId = asesoriaAsistencia.id;
      const asesoriaBase = misAsesorias.find((a) => a.id === asesoriaId);

      const bloquesOriginalesSnapshot = (asesoriaBase?.bloques ?? []).map(
        (b) => ({
          bloque_id: b.id,
          asistencia_docente:
            b.asistencia_docente_por_estudiante || "Pendiente",
        }),
      );

      const response = await fetch(
        `https://api.academicadvising.online/registrar-asistencia-docente/${asesoriaAsistencia.id}/`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bloques_asistencia: bloquesAsistencia.map((bloque) => ({
              bloque_id: bloque.bloque_id,
              asistencia_docente: bloque.asistencia_docente,
            })),
          }),
          credentials: "include",
        },
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Error al registrar la asistencia");
      }

      const docenteAsistioAlgunBloque = bloquesAsistencia.some(
        (bloque) => bloque.asistencia_docente === "Si asistió",
      );
      const todosNoAsistieron = bloquesAsistencia.every(
        (bloque) => bloque.asistencia_docente === "No asistió",
      );

      const asesoriaActualizada = asesoriaBase
        ? {
            ...asesoriaBase,
            bloques: asesoriaBase.bloques.map((bloque) => {
              const nuevoEstado = bloquesAsistencia.find(
                (b) => b.bloque_id === bloque.id,
              );
              return {
                ...bloque,
                asistencia_docente: nuevoEstado
                  ? nuevoEstado.asistencia_docente
                  : bloque.asistencia_docente,
                asistencia_registrada_por_estudiante: true,
                asistencia_docente_por_estudiante: nuevoEstado
                  ? nuevoEstado.asistencia_docente
                  : bloque.asistencia_docente_por_estudiante,
              };
            }),
            puede_comentar: docenteAsistioAlgunBloque,
            puede_registrar_asistencia: false,
          }
        : null;

      setMisAsesorias((prevAsesorias) =>
        prevAsesorias.map((asesoria) =>
          asesoria.id === asesoriaId ? asesoriaActualizada : asesoria,
        ),
      );

      closeAsistenciaModal();
      setMensajeExito(data.message);

      if (todosNoAsistieron && asesoriaBase?.comentario) {
        setTimeout(() => {
          setBloquesAsistenciaOriginales(bloquesOriginalesSnapshot);
          setCoherenciaAsesoria(asesoriaBase);
          setCoherenciaCallback(() => () => asesoriaActualizada);
          setShowCoherenciaModal(true);
        }, 400);
        return;
      }

      if (
        docenteAsistioAlgunBloque &&
        asesoriaActualizada &&
        !asesoriaActualizada.comentario
      ) {
        setTimeout(() => {
          openComentarModal(asesoriaActualizada);
        }, 400);
      }
    } catch (error) {
      console.error("Error al registrar asistencia:", error);
      setMensajeError(
        error.message ||
          "No se pudo registrar la asistencia. Intenta más tarde.",
      );
    } finally {
      setLoading(false);
    }
  };

  // ─── MODAL DE COHERENCIA ────────────────────────────────────────────────────
  const handleCoherenciaEditarComentario = () => {
    setShowCoherenciaModal(false);
    const asesoriaActualizada = coherenciaCallback?.();
    if (asesoriaActualizada) {
      setTimeout(() => {
        openComentarModal(
          asesoriaActualizada,
          "Describe lo ocurrido con la inasistencia del docente (opcional)",
        );
      }, 200);
    }
    setCoherenciaCallback(null);
    setCoherenciaAsesoria(null);
    setBloquesAsistenciaOriginales([]);
  };

  const handleCoherenciaMantenerComentario = () => {
    setShowCoherenciaModal(false);
    setCoherenciaCallback(null);
    setCoherenciaAsesoria(null);
    setBloquesAsistenciaOriginales([]);
  };

  const handleCoherenciaCancelar = async () => {
    setShowCoherenciaModal(false);
    if (coherenciaAsesoria && bloquesAsistenciaOriginales.length > 0) {
      try {
        await fetch(
          `https://api.academicadvising.online/registrar-asistencia-docente/${coherenciaAsesoria.id}/`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              bloques_asistencia: bloquesAsistenciaOriginales,
            }),
            credentials: "include",
          },
        );
      } catch (error) {
        console.error("Error al revertir asistencia:", error);
      }
      cargarMisAsesorias(false);
    }
    setCoherenciaCallback(null);
    setCoherenciaAsesoria(null);
    setBloquesAsistenciaOriginales([]);
  };

  // ─── FILTRADO ────────────────────────────────────────────────────────────────
  const filtrarAsesorias = () => {
    let resultado = [...misAsesorias];

    if (filtroEstado !== "") {
      resultado = resultado.filter((a) => a.estado === filtroEstado);
    }

    if (filtroFecha !== "") {
      const parsearFechaLocal = (fechaStr) => {
        const parts = fechaStr.split("-");
        return new Date(parts[0], parts[1] - 1, parts[2]);
      };
      const hoy = new Date();
      const hoyNorm = new Date(
        hoy.getFullYear(),
        hoy.getMonth(),
        hoy.getDate(),
      );

      resultado = resultado.filter((asesoria) => {
        const fechaAse = parsearFechaLocal(asesoria.fecha);
        const fechaNorm = new Date(
          fechaAse.getFullYear(),
          fechaAse.getMonth(),
          fechaAse.getDate(),
        );
        switch (filtroFecha) {
          case "hoy":
            return fechaNorm.getTime() === hoyNorm.getTime();
          case "semana": {
            const inicio = new Date(hoyNorm);
            inicio.setDate(hoyNorm.getDate() - hoyNorm.getDay());
            const fin = new Date(inicio);
            fin.setDate(inicio.getDate() + 6);
            return fechaNorm >= inicio && fechaNorm <= fin;
          }
          case "mes": {
            const inicio = new Date(
              hoyNorm.getFullYear(),
              hoyNorm.getMonth(),
              1,
            );
            const fin = new Date(
              hoyNorm.getFullYear(),
              hoyNorm.getMonth() + 1,
              0,
            );
            return fechaNorm >= inicio && fechaNorm <= fin;
          }
          case "pasadas":
            return fechaNorm < hoyNorm;
          case "futuras":
            return fechaNorm > hoyNorm;
          default:
            return true;
        }
      });
    }

    if (filtroFechaEspecifica !== "") {
      resultado = resultado.filter(
        (asesoria) => asesoria.fecha === filtroFechaEspecifica,
      );
    }

    if (filtroAsignatura !== "") {
      resultado = resultado.filter((a) => a.asignatura === filtroAsignatura);
    }

    if (filtroDocente !== "") {
      resultado = resultado.filter((a) => a.nombre_docente === filtroDocente);
    }

    if (filtroAsistencia !== "") {
      if (filtroAsistencia === "pendiente_registro") {
        resultado = resultado.filter(
          (a) =>
            a.estado === "Finalizada" &&
            a.bloques &&
            a.bloques.some((b) => !b.asistencia_registrada_por_estudiante),
        );
      }
    }

    if (
      filtroEstado === "" &&
      filtroFecha === "" &&
      filtroFechaEspecifica === "" &&
      filtroAsignatura === "" &&
      filtroDocente === "" &&
      filtroAsistencia === ""
    ) {
      resultado.sort((a, b) => {
        const prioridad = (estado) => {
          if (estado === "Aprobada") return 0;
          if (estado === "En curso") return 1;
          if (estado === "Finalizada") return 2;
          return 3;
        };
        const diff = prioridad(a.estado) - prioridad(b.estado);
        if (diff !== 0) return diff;
        return a.fecha.localeCompare(b.fecha);
      });
    }

    return resultado;
  };

  const misAsesoriasFiltradas = filtrarAsesorias();

  const hayFiltrosActivos =
    filtroEstado !== "" ||
    filtroFecha !== "" ||
    filtroFechaEspecifica !== "" ||
    filtroAsignatura !== "" ||
    filtroDocente !== "" ||
    filtroAsistencia !== "";

  const limpiarFiltros = () => {
    setFiltroEstado("");
    setFiltroFecha("");
    setFiltroFechaEspecifica("");
    setFiltroAsignatura("");
    setFiltroDocente("");
    setFiltroAsistencia("");
  };

  const docentesEnAsesorias = [
    ...new Map(
      misAsesorias.map((a) => [a.nombre_docente, a.nombre_docente]),
    ).values(),
  ];

  // ─── CARGA DE DATOS ─────────────────────────────────────────────────────────

  // BUG FIX 3: usar cargandoSemestreInicial para evitar el doble disparo del
  // useEffect de semestreSeleccionado cuando cargarAsignaturas() inicializa el semestre.
  const cargarAsignaturas = async (semestre = "") => {
    setLoading(true);
    try {
      const url = semestre
        ? `https://api.academicadvising.online/obtener-asignaturas-por-semestre?semestre=${semestre}`
        : "https://api.academicadvising.online/obtener-asignaturas-por-semestre";

      const response = await fetch(url, {
        method: "GET",
        credentials: "include",
      });

      if (!response.ok) throw new Error("Error al cargar asignaturas");

      const data = await response.json();
      setAsignaturas(data.asignaturas);
      setSemestresDisponibles(data.semestres_disponibles || []);
      setSemestreEstudiante(data.semestre_estudiante || "");

      // Solo establecer el semestre inicial cuando no se está cambiando manualmente
      if (!semestre) {
        // Activar guardia ANTES de actualizar el state para que el useEffect
        // de semestreSeleccionado no dispare una segunda llamada a la API
        cargandoSemestreInicial.current = true;
        setSemestreSeleccionado(data.semestre_estudiante || "");
        // React procesa el setState de forma síncrona en este contexto,
        // pero el useEffect se ejecuta tras el render; la ref se mantiene
        // hasta que el useEffect del semestre evalúe la condición y la ignore.
        // Usamos requestAnimationFrame para liberar la guardia tras ese ciclo.
        requestAnimationFrame(() => {
          cargandoSemestreInicial.current = false;
        });
      }
    } catch (error) {
      console.error("Error al cargar asignaturas:", error);
      setMensajeError(
        "No se pudieron cargar las asignaturas. Intenta más tarde.",
      );
    } finally {
      setLoading(false);
    }
  };

  const cargarDocentes = async (asignaturaId) => {
    setLoading(true);
    try {
      const response = await fetch(
        `https://api.academicadvising.online/obtener-docentes-por-asignatura/${asignaturaId}/`,
        { method: "GET", credentials: "include" },
      );
      if (!response.ok) throw new Error("Error al cargar docentes");
      const data = await response.json();
      setDocentesDisponibles(data.docentes);
    } catch (error) {
      console.error("Error al cargar docentes:", error);
      setMensajeError("No se pudieron cargar los docentes. Intenta más tarde.");
    } finally {
      setLoading(false);
    }
  };

  const cargarHorarios = async (docenteId) => {
    setLoading(true);
    try {
      const response = await fetch(
        `https://api.academicadvising.online/obtener-horarios-disponibles/${docenteId}/?asignatura_id=${asignaturaSeleccionada}`,
        { method: "GET", credentials: "include" },
      );
      if (!response.ok) throw new Error("Error al cargar horarios");
      const data = await response.json();
      setHorariosDisponibles(data.bloques_horario);
    } catch (error) {
      console.error("Error al cargar horarios:", error);
      setMensajeError(
        "No se pudieron cargar los horarios disponibles. Intenta más tarde.",
      );
    } finally {
      setLoading(false);
    }
  };

  /**
   * Carga las asesorías desde el servidor.
   * @param {boolean} mostrarPendientes - Si es true, muestra el aviso de asistencias pendientes.
   *   Usar true solo cuando el usuario entra a la sección o presiona "Actualizar" manualmente.
   *   Usar false (o sin parámetro) cuando la recarga es interna/silenciosa.
   */
  const cargarMisAsesorias = async (mostrarPendientes = false) => {
    setLoading(true);
    try {
      const response = await fetch(
        "https://api.academicadvising.online/mis-asesorias/",
        { method: "GET", credentials: "include" },
      );
      if (!response.ok) throw new Error("Error al cargar asesorías");
      const data = await response.json();
      setMisAsesorias(data.asesorias);

      if (mostrarPendientes) {
        const pendientesRegistro = data.asesorias.filter(
          (a) =>
            a.estado === "Finalizada" &&
            a.bloques &&
            a.bloques.some(
              (bloque) => bloque.asistencia_docente === "Pendiente",
            ),
        );
        if (pendientesRegistro.length > 0) {
          setMensajeError(
            `Tienes ${pendientesRegistro.length} asesoría(s) pendiente(s) por registrar la asistencia del docente`,
          );
        }
      }
    } catch (error) {
      console.error("Error al cargar mis asesorías:", error);
      setMensajeError(
        "No se pudieron cargar tus asesorías. Intenta más tarde.",
      );
    } finally {
      setLoading(false);
    }
  };

  const cargarGrupoInvestigacion = async (asignaturaId) => {
    setCargandoGrupo(true);
    setGrupoInvestigacion(null);
    setEsAsignaturaInvestigacion(false);
    try {
      const response = await fetch(
        `https://api.academicadvising.online/obtener-grupo-investigacion-estudiante/?asignatura_id=${asignaturaId}`,
        { method: "GET", credentials: "include" },
      );
      if (response.ok) {
        const data = await response.json();
        setEsAsignaturaInvestigacion(data.es_investigacion);
        if (data.es_investigacion && data.grupo) {
          setGrupoInvestigacion(data.grupo);
          setDocenteSeleccionado(data.grupo.docente_id.toString());
        } else {
          setDocenteSeleccionado("");
        }
      }
    } catch (error) {
      console.error("Error al cargar grupo de investigación:", error);
    } finally {
      setCargandoGrupo(false);
    }
  };

  // ─── ACCIONES ───────────────────────────────────────────────────────────────
  const solicitarAsesoria = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMensajeExito("");
    setMensajeError("");
    try {
      if (
        !asignaturaSeleccionada ||
        !docenteSeleccionado ||
        bloquesSeleccionados.length === 0
      ) {
        throw new Error("Por favor completa todos los campos requeridos.");
      }
      const response = await fetch(
        "https://api.academicadvising.online/solicitar-asesoria/",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            asignatura_id: asignaturaSeleccionada,
            docente_id: docenteSeleccionado,
            bloques_horario_ids: bloquesSeleccionados,
            motivo: motivoAsesoria,
          }),
          credentials: "include",
        },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Error al solicitar la asesoría");
      }
      setMensajeExito(
        "¡Tu solicitud de asesoría ha sido enviada exitosamente!",
      );
      setAsignaturaSeleccionada("");
      setDocenteSeleccionado("");
      setBloquesSeleccionados([]);
      setMotivoAsesoria("");
    } catch (error) {
      console.error("Error al solicitar asesoría:", error);
      setMensajeError(
        error.message || "No se pudo solicitar la asesoría. Intenta más tarde.",
      );
    } finally {
      setLoading(false);
    }
  };

  const cancelarAsesoria = async () => {
    if (!motivoCancelacion) {
      setMensajeError("Por favor selecciona un motivo de cancelación.");
      return;
    }
    if (motivoCancelacion === "Otro" && !motivoCancelacionTexto.trim()) {
      setMensajeError("Por favor describe el motivo de cancelación.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(
        `https://api.academicadvising.online/cancelar-asesoria/${asesoriaACancelar.id}/`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            motivo: motivoCancelacion,
            motivo_texto: motivoCancelacionTexto,
          }),
          credentials: "include",
        },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Error al cancelar la asesoría");
      }
      const ahora = new Date();
      const fechaCancelacionLocal = ahora.toLocaleString("sv", {
        timeZone: "America/Bogota",
      }).slice(0, 16);
      setMisAsesorias((prevAsesorias) =>
        prevAsesorias.map((a) =>
          a.id === asesoriaACancelar.id
            ? {
                ...a,
                estado: "Cancelada",
                cancelada_por: "Estudiante",
                motivo_cancelacion: motivoCancelacion,
                descripcion_cancelacion:
                  motivoCancelacion === "Otro" ? motivoCancelacionTexto : null,
                fecha_cancelacion: fechaCancelacionLocal,
              }
            : a,
        ),
      );
      setMensajeExito("La asesoría ha sido cancelada exitosamente.");
      setShowCancelModal(false);
      setAsesoriaACancelar(null);
      setMotivoCancelacion("");
      setMotivoCancelacionTexto("");
    } catch (error) {
      console.error("Error al cancelar asesoría:", error);
      setMensajeError(
        error.message || "No se pudo cancelar la asesoría. Intenta más tarde.",
      );
    } finally {
      setLoading(false);
    }
  };

  // ─── NAVEGACIÓN ─────────────────────────────────────────────────────────────
  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const confirmLogout = () => setShowLogoutConfirm(true);

  const handleConfirmLogout = async (confirm) => {
    if (confirm) await handleLogout();
    setShowLogoutConfirm(false);
  };

  const handleSectionClick = (section) => {
    setShowPerfil(false);
    setShowCambiarClave(false);
    setMensajeExito("");
    setMensajeError("");

    // Siempre actualizar activeSection directamente
    setActiveSection(section);

    // Sincronizar URL
    if (section) {
      setSearchParams({ seccion: section }, { replace: false });
    } else {
      setSearchParams({}, { replace: false });
    }
    window.scrollTo(0, 0);
  };

  const toggleUserMenu = (e) => {
    e.stopPropagation();
    setShowUserMenu(!showUserMenu);
    setShowMobileMenu(false);
  };

  // ─── HELPERS DE SELECCIÓN ───────────────────────────────────────────────────
  const toggleBloqueSeleccion = (bloqueId) => {
    setBloquesSeleccionados((prevBloques) => {
      if (prevBloques.includes(bloqueId)) {
        return prevBloques.filter((id) => id !== bloqueId);
      }
      return [...prevBloques, bloqueId];
    });
  };

  const toggleAsistenciaBloque = (bloqueId) => {
    setBloquesAsistencia((prevState) =>
      prevState.map((item) =>
        item.bloque_id === bloqueId
          ? {
              ...item,
              asistencia_docente:
                (item.asistencia_docente || "Pendiente") === "Pendiente"
                  ? "Si asistió"
                  : (item.asistencia_docente || "Pendiente") === "Si asistió"
                    ? "No asistió"
                    : "Pendiente",
            }
          : item,
      ),
    );
  };

  const openCancelModal = (asesoria) => {
    setAsesoriaACancelar(asesoria);
    setShowCancelModal(true);
  };

  // ─── HELPERS DE CALENDARIO ──────────────────────────────────────────────────
  const generateCalendarDays = (
    date,
    horarios,
    setSelectedDate,
    selectedDate,
  ) => {
    const month = date.getMonth();
    const year = date.getFullYear();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const firstDayOfWeek = firstDay.getDay();
    const daysInMonth = lastDay.getDate();
    const calendarDays = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      calendarDays.push(
        <div
          key={`empty-${i}`}
          className="estudiante-calendar-day empty"
        ></div>,
      );
    }

    const availableDates = new Set();
    horarios.forEach((horario) => {
      const [y, m, d] = horario.fecha.split("-");
      const horarioFecha = new Date(y, m - 1, parseInt(d, 10));
      availableDates.add(horarioFecha.toDateString());
    });

    for (let day = 1; day <= daysInMonth; day++) {
      const currentDate = new Date(year, month, day);
      const dateString = currentDate.toDateString();
      const isAvailable = availableDates.has(dateString);
      const isSelected =
        selectedDate && selectedDate.toDateString() === dateString;

      calendarDays.push(
        <div
          key={`day-${day}`}
          className={`estudiante-calendar-day ${isAvailable ? "available" : ""} ${isSelected ? "selected" : ""}`}
          onClick={() => isAvailable && setSelectedDate(new Date(currentDate))}
        >
          {day}
          {isAvailable && <span className="disponible-indicator"></span>}
        </div>,
      );
    }

    return calendarDays;
  };

  // ─── HELPERS DE FORMATO ──────────────────────────────────────────────────────
  function formatearFecha(fecha) {
    const meses = [
      "Enero",
      "Febrero",
      "Marzo",
      "Abril",
      "Mayo",
      "Junio",
      "Julio",
      "Agosto",
      "Septiembre",
      "Octubre",
      "Noviembre",
      "Diciembre",
    ];
    const partes = fecha.split("-");
    const anio = partes[0];
    const mes = parseInt(partes[1], 10) - 1;
    const dia = partes[2];
    return `${meses[mes]} ${dia} ${anio}`;
  }

  function ajustarFecha(fecha) {
    const meses = [
      "enero",
      "febrero",
      "marzo",
      "abril",
      "mayo",
      "junio",
      "julio",
      "agosto",
      "septiembre",
      "octubre",
      "noviembre",
      "diciembre",
    ];
    const diasSemana = [
      "domingo",
      "lunes",
      "martes",
      "miércoles",
      "jueves",
      "viernes",
      "sábado",
    ];
    const dateObj = new Date(fecha);
    const nombreDiaSemana = diasSemana[dateObj.getDay()];
    const nombreMes = meses[dateObj.getMonth()];
    const dia = dateObj.getDate();
    const anio = dateObj.getFullYear();
    let horas = dateObj.getHours();
    const minutos = dateObj.getMinutes();
    const esPM = horas >= 12;
    if (horas > 12) horas = horas - 12;
    else if (horas === 0) horas = 12;
    const minutosFormato =
      minutos > 0 ? `:${minutos.toString().padStart(2, "0")}` : "";
    const periodo = esPM ? "pm" : "am";
    return `${nombreDiaSemana}, ${dia} de ${nombreMes} de ${anio}, ${horas}${minutosFormato}${periodo}`;
  }

  const formatearHorario = (hora) => {
    if (!hora) return "";
    const [horaStr, minutosStr] = hora.split(":");
    let horas = parseInt(horaStr, 10);
    const minutos = minutosStr || "00";
    const ampm = horas >= 12 ? "pm" : "am";
    horas = horas % 12;
    horas = horas ? horas : 12;
    return `${horas}:${minutos} ${ampm}`;
  };

  const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1);

  const mostrarHorario = (bloques) => {
    if (bloques.length === 1) {
      return (
        <span className="horario-bloque">
          {formatearHorario(bloques[0].hora_inicio)}
          <span className="horario-separador">-</span>
          {formatearHorario(bloques[0].hora_fin)}
        </span>
      );
    }

    const sonConsecutivos = bloques.every((bloque, index) => {
      if (index === 0) return true;
      const bloqueAnterior = bloques[index - 1];
      return bloqueAnterior.hora_fin === bloque.hora_inicio;
    });

    if (sonConsecutivos) {
      return (
        <span className="horario-bloque horario-bloque-consecutivo">
          {formatearHorario(bloques[0].hora_inicio)}
          <span className="horario-separador">-</span>
          {formatearHorario(bloques[bloques.length - 1].hora_fin)}
          <span className="horario-bloque-badge">{bloques.length} bloques</span>
        </span>
      );
    }

    return (
      <div className="horario-container">
        {bloques.map((bloque, index) => (
          <span key={index} className="horario-bloque">
            {formatearHorario(bloque.hora_inicio)}
            <span className="horario-separador">-</span>
            {formatearHorario(bloque.hora_fin)}
          </span>
        ))}
      </div>
    );
  };

  const calcularEstadoAsistenciaDisplay = (bloques) => {
    if (!bloques || bloques.length === 0)
      return { texto: "Sin información", clase: "pendiente" };

    // Escenario 2: Conflicto detectado entre docente y estudiante
    if (bloques.some((b) => b.hay_conflicto_asistencia))
      return { texto: "En revisión", clase: "revision" };

    // Escenario 1: Docente registró pero el estudiante no ha confirmado aún
    const estudianteNoRegistroNada = bloques.every(
      (b) => !b.asistencia_registrada_por_estudiante,
    );
    const docenteRegistroAlguno = bloques.some(
      (b) => b.asistencia_docente_por_docente !== "Pendiente",
    );
    if (estudianteNoRegistroNada && docenteRegistroAlguno) {
      const docenteAsistioTodos = bloques.every(
        (b) => b.asistencia_docente_por_docente === "Si asistió",
      );
      const docenteNoAsistioNinguno = bloques.every(
        (b) => b.asistencia_docente_por_docente === "No asistió",
      );
      if (docenteAsistioTodos)
        return {
          icono: "✓",
          principal: "El docente registró que asistió a todos los bloques",
          nota: "Pendiente tu confirmación",
          clase: "confirmacion-asistio",
        };
      if (docenteNoAsistioNinguno)
        return {
          icono: "✗",
          principal: "El docente registró que no asistió a ningún bloque",
          nota: "Pendiente tu confirmación",
          clase: "confirmacion-no-asistio",
        };
      return {
        icono: "~",
        principal: "El docente registró asistencia parcial",
        nota: "Pendiente tu confirmación",
        clase: "confirmacion-parcial",
      };
    }

    // Escenario 3: Sin conflicto — mostrar estado normal
    const todosAsistieron = bloques.every(
      (b) => b.asistencia_docente === "Si asistió",
    );
    const todosFaltaron = bloques.every(
      (b) => b.asistencia_docente === "No asistió",
    );
    const algunosPendientes = bloques.some(
      (b) => b.asistencia_docente === "Pendiente",
    );
    const algunosAsistieron = bloques.some(
      (b) => b.asistencia_docente === "Si asistió",
    );
    if (todosAsistieron)
      return { texto: "Asistió a todos los bloques", clase: "asistio" };
    if (todosFaltaron)
      return { texto: "No asistió a ningún bloque", clase: "no-asistio" };
    if (algunosPendientes)
      return {
        texto: "Asistencia pendiente de registro",
        clase: "pendiente",
      };
    if (algunosAsistieron)
      return { texto: "Asistió parcialmente", clase: "parcial" };
    return { texto: "Asistió parcialmente", clase: "parcial" };
  };

  // ─── ESCENARIOS DE PERÍODO ───────────────────────────────────────────────────
  // Escenario 2: periodoVigente === null  → no hay período activo
  // Escenario 3: periodoVigente !== null && !perteneceAlPeriodo → no vinculado
  const motivoAccionBloqueada = perteneceAlPeriodo
    ? ""
    : !periodoVigente
      ? "No hay un período académico activo"
      : "No estás vinculado al período activo";

  // ─── RENDER DE SECCIONES ─────────────────────────────────────────────────────
  const renderSectionContent = () => {
    if (showPerfil) return <Perfil />;
    if (showCambiarClave) return <CambiarClave />;

    switch (activeSection) {
      case "solicitar-asesoria":
        return (
          <div className="estudiante-section-content">
            <h2>Solicitar Asesoría</h2>

            <form onSubmit={solicitarAsesoria} className="estudiante-form">
              {/* Sección 0: Selector de Semestre */}
              <div className="estudiante-form-group">
                <label>Semestre:</label>
                <div className="estudiante-semestre-selector">
                  <select
                    value={semestreSeleccionado}
                    onChange={(e) => {
                      setSemestreSeleccionado(e.target.value);
                      setAsignaturaSeleccionada("");
                      setDocenteSeleccionado("");
                      setBloquesSeleccionados([]);
                      setEsAsignaturaInvestigacion(false);
                      setGrupoInvestigacion(null);
                    }}
                  >
                    <option value="">Selecciona un semestre</option>
                    {semestresDisponibles.map((s) => (
                      <option key={s.valor} value={s.valor}>
                        {s.label}
                        {s.valor === semestreEstudiante ? " (mi semestre)" : ""}
                      </option>
                    ))}
                  </select>
                  {semestreSeleccionado &&
                    semestreSeleccionado !== semestreEstudiante && (
                      <div className="estudiante-semestre-aviso">
                        <div className="estudiante-semestre-aviso-banner">
                          <div className="estudiante-semestre-aviso-icon-box">
                            <AlertTriangle size={16} />
                          </div>
                          <div>
                            <div className="estudiante-semestre-aviso-title">
                              Semestre diferente al tuyo
                            </div>
                            <div className="estudiante-semestre-aviso-sub">
                              Seleccionaste un semestre distinto
                            </div>
                          </div>
                        </div>
                        <div className="estudiante-semestre-aviso-body">
                          <p className="estudiante-semestre-aviso-text">
                            Estás buscando asignaturas de un semestre diferente
                            al tuyo. Esto aplica para homologaciones,
                            recuperaciones o avances de semestre.
                          </p>
                          <button
                            type="button"
                            className="estudiante-semestre-reset-btn"
                            onClick={() =>
                              setSemestreSeleccionado(semestreEstudiante)
                            }
                          >
                            Volver a mi semestre
                          </button>
                        </div>
                      </div>
                    )}
                </div>
              </div>

              {/* Sección 1: Selección de Asignatura */}
              <div className="estudiante-form-group">
                <label>Asignatura:</label>
                <select
                  value={asignaturaSeleccionada}
                  onChange={(e) => setAsignaturaSeleccionada(e.target.value)}
                  required
                  disabled={!semestreSeleccionado}
                >
                  <option value="">
                    {semestreSeleccionado
                      ? "Selecciona una asignatura"
                      : "Primero selecciona un semestre"}
                  </option>
                  {asignaturas.map((asignatura) => (
                    <option key={asignatura.id} value={asignatura.id}>
                      {asignatura.nombre} - {asignatura.semestre}
                    </option>
                  ))}
                </select>
                {semestreSeleccionado &&
                  asignaturas.length === 0 &&
                  !loading && (
                    <p className="estudiante-asignaturas-vacio">
                      No hay asignaturas disponibles para este semestre en el
                      periodo activo.
                    </p>
                  )}
              </div>

              {/* Sección 2: Selección de Docente */}
              {asignaturaSeleccionada && (
                <div className="estudiante-form-group">
                  <label>Docente:</label>
                  {cargandoGrupo ? (
                    <p className="estudiante-asignaturas-vacio">
                      Verificando grupo de investigación...
                    </p>
                  ) : esAsignaturaInvestigacion ? (
                    grupoInvestigacion ? (
                      <div className="estudiante-grupo-investigacion-info">
                        <div className="estudiante-grupo-inv-banner">
                          <div className="estudiante-grupo-inv-banner-icon">
                            <FlaskConical size={16} />
                          </div>
                          <div className="estudiante-grupo-inv-banner-text">
                            <span className="estudiante-grupo-inv-banner-title">
                              Asesoría de investigación
                            </span>
                            <span className="estudiante-grupo-inv-banner-sub">
                              Docente asignado automáticamente
                            </span>
                          </div>
                        </div>

                        <div className="estudiante-grupo-inv-detalle">
                          <p>
                            <span className="estudiante-mis-asesorias-info-label">
                              Grupo
                            </span>
                            {grupoInvestigacion.nombre_proyecto ||
                              `Grupo ID ${grupoInvestigacion.id}`}
                          </p>
                          <p>
                            <span className="estudiante-mis-asesorias-info-label">
                              Docente asesor
                            </span>
                            {grupoInvestigacion.docente_nombre}
                          </p>
                          <p style={{ alignItems: "flex-start" }}>
                            <span
                              className="estudiante-mis-asesorias-info-label"
                              style={{ marginTop: "4px" }}
                            >
                              Integrantes
                            </span>
                            <span className="estudiante-grupo-inv-chips">
                              {grupoInvestigacion.estudiantes.map((e, i) => (
                                <span
                                  key={i}
                                  className="estudiante-grupo-inv-chip"
                                >
                                  <span className="estudiante-grupo-inv-chip-dot"></span>
                                  {e.nombre_usuario}
                                </span>
                              ))}
                            </span>
                          </p>
                        </div>

                        <p className="estudiante-grupo-inv-nota">
                          <Info
                            size={14}
                            className="estudiante-grupo-inv-nota-icon"
                          />
                          La asesoría se agendará para todos los integrantes
                          del grupo. El docente ya está asignado.
                        </p>
                      </div>
                    ) : (
                      <div className="estudiante-grupo-inv-sin-grupo-card">
                        <div className="estudiante-grupo-inv-sin-grupo-banner">
                          <div className="estudiante-grupo-inv-sin-grupo-icon">
                            <AlertTriangle size={16} />
                          </div>
                          <div>
                            <div className="estudiante-grupo-inv-sin-grupo-title">
                              Sin grupo de investigación
                            </div>
                            <div className="estudiante-grupo-inv-sin-grupo-sub">
                              No puedes solicitar esta asesoría aún
                            </div>
                          </div>
                        </div>
                        <div className="estudiante-grupo-inv-sin-grupo-body">
                          <p className="estudiante-grupo-inv-sin-grupo-text">
                            No estás asignado a ningún grupo de investigación
                            activo para esta asignatura.
                          </p>
                          <div className="estudiante-grupo-inv-sin-grupo-steps">
                            <div className="estudiante-grupo-inv-sin-grupo-step">
                              <span className="inv-step-num">1</span>
                              <span>
                                Contacta al{" "}
                                <strong>Director de programa</strong> para
                                solicitar tu vinculación a un grupo.
                              </span>
                            </div>
                            <div className="estudiante-grupo-inv-sin-grupo-step">
                              <span className="inv-step-num">2</span>
                              <span>
                                Una vez asignado, regresa aquí para solicitar
                                tu asesoría.
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  ) : (
                    <>
                      <select
                        value={docenteSeleccionado}
                        onChange={(e) => {
                          setDocenteSeleccionado(e.target.value);
                          setSelectedDate(null);
                          setBloquesSeleccionados([]);
                        }}
                        required
                      >
                        <option value="">Selecciona un docente</option>
                        {docentesDisponibles.map((docente) => (
                          <option key={docente.id} value={docente.id}>
                            {docente.nombre_usuario} ({docente.correo})
                            {docente.subtipo ? ` - ${docente.subtipo}` : ""}
                          </option>
                        ))}
                      </select>
                      {docentesDisponibles.length > 1 && (
                        <details className="estudiante-docentes-lista-detalle">
                          <summary>
                            Ver todos los docentes disponibles (
                            {docentesDisponibles.length})
                          </summary>
                          <div className="estudiante-docentes-lista">
                            {docentesDisponibles.map((docente) => (
                              <div
                                key={docente.id}
                                className={`estudiante-docente-card ${
                                  docenteSeleccionado === docente.id.toString()
                                    ? "seleccionado"
                                    : ""
                                }`}
                                onClick={() => {
                                  setDocenteSeleccionado(docente.id.toString());
                                  setSelectedDate(null);
                                  setBloquesSeleccionados([]);
                                }}
                              >
                                <div className="docente-card-header">
                                  <h5>{docente.nombre_usuario}</h5>
                                  {docente.subtipo && (
                                    <span className="docente-subtipo-badge">
                                      {docente.subtipo}
                                    </span>
                                  )}
                                </div>
                                <p className="docente-correo">
                                  {docente.correo}
                                </p>
                              </div>
                            ))}
                          </div>
                        </details>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Sección 3: Selección de Horario */}
              {docenteSeleccionado && (
                <div className="estudiante-form-group">
                  <label>Selecciona un horario disponible:</label>

                  <div className="estudiante-calendar-toggle">
                    <button
                      type="button"
                      onClick={() => setCalendarView(!calendarView)}
                      className="estudiante-calendar-toggle-btn"
                    >
                      <Calendar size={18} />
                      {calendarView ? "Ver como lista" : "Ver calendario"}
                    </button>
                  </div>

                  {calendarView ? (
                    <div className="estudiante-calendar-container">
                      <div className="estudiante-calendar-header">
                        <button
                          type="button"
                          onClick={() => {
                            const newMonth = new Date(currentMonth);
                            newMonth.setMonth(newMonth.getMonth() - 1);
                            setCurrentMonth(newMonth);
                          }}
                          className="estudiante-calendar-nav-btn"
                        >
                          <ChevronLeft size={20} />
                        </button>
                        <h3>
                          {currentMonth.toLocaleString("default", {
                            month: "long",
                            year: "numeric",
                          })}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            const newMonth = new Date(currentMonth);
                            newMonth.setMonth(newMonth.getMonth() + 1);
                            setCurrentMonth(newMonth);
                          }}
                          className="estudiante-calendar-nav-btn"
                        >
                          <ChevronRight size={20} />
                        </button>
                      </div>

                      <div className="estudiante-calendar-days">
                        <div>Dom</div>
                        <div>Lun</div>
                        <div>Mar</div>
                        <div>Mié</div>
                        <div>Jue</div>
                        <div>Vie</div>
                        <div>Sáb</div>
                      </div>

                      <div className="estudiante-calendar-grid">
                        {generateCalendarDays(
                          currentMonth,
                          horariosDisponibles,
                          setSelectedDate,
                          selectedDate,
                        )}
                      </div>

                      {selectedDate && (
                        <div className="estudiante-time-slots">
                          <h4>
                            Horarios disponibles para{" "}
                            {capitalize(
                              selectedDate.toLocaleString("es-ES", {
                                month: "long",
                              }),
                            )}{" "}
                            {selectedDate.getDate()}{" "}
                            {selectedDate.getFullYear()}
                          </h4>
                          <div className="estudiante-time-slots-grid">
                            {horariosDisponibles
                              .filter((horario) => {
                                const [y, m, d] = horario.fecha.split("-");
                                const horarioFecha = new Date(
                                  y,
                                  m - 1,
                                  parseInt(d, 10),
                                );
                                return (
                                  horarioFecha.toDateString() ===
                                  selectedDate.toDateString()
                                );
                              })
                              .map((horario) => (
                                <div
                                  key={horario.id}
                                  className={`estudiante-time-slot ${
                                    bloquesSeleccionados.includes(horario.id)
                                      ? "selected"
                                      : ""
                                  }`}
                                  onClick={() =>
                                    toggleBloqueSeleccion(horario.id)
                                  }
                                >
                                  <span>
                                    {formatearHorario(horario.hora_inicio)} -{" "}
                                    {formatearHorario(horario.hora_fin)}
                                  </span>
                                  <span className="estudiante-time-slot-lugar">
                                    {horario.lugar || "No especificado"}
                                  </span>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="estudiante-horario-list-container">
                      <div className="estudiante-horario-list">
                        {horariosDisponibles.length > 0 ? (
                          horariosDisponibles.map((bloque) => (
                            <div
                              key={bloque.id}
                              className={`estudiante-horario-item-compact ${
                                bloquesSeleccionados.includes(bloque.id)
                                  ? "selected"
                                  : ""
                              }`}
                              onClick={() => toggleBloqueSeleccion(bloque.id)}
                            >
                              <div className="estudiante-horario-header">
                                <div className="estudiante-horario-day-compact">
                                  <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    className="icon-small"
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <rect
                                      x="3"
                                      y="4"
                                      width="18"
                                      height="18"
                                      rx="2"
                                      ry="2"
                                    ></rect>
                                    <line x1="16" y1="2" x2="16" y2="6"></line>
                                    <line x1="8" y1="2" x2="8" y2="6"></line>
                                    <line x1="3" y1="10" x2="21" y2="10"></line>
                                  </svg>
                                  <span className="day-text">
                                    {bloque.dia_semana}
                                  </span>
                                </div>
                                <div className="estudiante-horario-date-compact">
                                  {formatearFecha(bloque.fecha)}
                                </div>
                              </div>

                              <div className="estudiante-horario-details">
                                <div className="estudiante-horario-time-compact">
                                  <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    className="icon-small"
                                    width="12"
                                    height="12"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <circle cx="12" cy="12" r="10"></circle>
                                    <polyline points="12 6 12 12 16 14"></polyline>
                                  </svg>
                                  <span>
                                    {formatearHorario(bloque.hora_inicio)} -{" "}
                                    {formatearHorario(bloque.hora_fin)}
                                  </span>
                                </div>
                                <div className="estudiante-horario-lugar-compact">
                                  <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    className="icon-small"
                                    width="12"
                                    height="12"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                                    <circle cx="12" cy="10" r="3"></circle>
                                  </svg>
                                  <span>
                                    {bloque.lugar || "No especificado"}
                                  </span>
                                </div>
                              </div>

                              {bloquesSeleccionados.includes(bloque.id) && (
                                <div className="selection-indicator">
                                  <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    width="16"
                                    height="16"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="3"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <polyline points="20 6 9 17 4 12"></polyline>
                                  </svg>
                                </div>
                              )}
                            </div>
                          ))
                        ) : (
                          <div className="estudiante-no-data">
                            No hay horarios disponibles para este docente.
                          </div>
                        )}
                      </div>

                      {bloquesSeleccionados.length > 0 && (
                        <div className="selection-summary">
                          <span>
                            {bloquesSeleccionados.length} bloque
                            {bloquesSeleccionados.length > 1 ? "s" : ""}{" "}
                            seleccionado
                            {bloquesSeleccionados.length > 1 ? "s" : ""}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <input
                    type="hidden"
                    value={bloquesSeleccionados.join(",")}
                    required={bloquesSeleccionados.length > 0}
                  />
                </div>
              )}

              {/* Sección 4: Motivo */}
              {bloquesSeleccionados.length > 0 && (
                <div className="estudiante-form-group">
                  <label>Motivo de la asesoría (opcional):</label>
                  <textarea
                    value={motivoAsesoria}
                    onChange={(e) => setMotivoAsesoria(e.target.value)}
                    placeholder="Describe brevemente el motivo de tu solicitud de asesoría..."
                    rows={4}
                  />
                </div>
              )}

              <button
                type="submit"
                className="estudiante-submit-button"
                disabled={
                  loading ||
                  !asignaturaSeleccionada ||
                  !docenteSeleccionado ||
                  bloquesSeleccionados.length === 0 ||
                  (esAsignaturaInvestigacion && !grupoInvestigacion)
                }
              >
                {loading ? "Enviando..." : "Solicitar Asesoría"}
              </button>
            </form>
          </div>
        );

      case "mis-asesorias":
        return (
          <div className="estudiante-mis-asesorias-visualizar-materia-container">
            <div className="estudiante-mis-asesorias-materia-header">
              <h2>Mis Asesorías</h2>
              <p className="estudiante-mis-asesorias-subtitle">
                Aquí encontrarás todas las asesorías que has solicitado y su
                estado actual.
              </p>
            </div>

            {loading ? (
              <div className="estudiante-mis-asesorias-loading-container">
                <div className="estudiante-mis-asesorias-loading-spinner"></div>
                <p>Cargando asesorías...</p>
              </div>
            ) : (
              <>
                {/* ── BLOQUE DE FILTROS ── */}
                <div className="estudiante-mis-asesorias-filtros-container">
                  <div className="estudiante-mis-asesorias-filtros-inputs">
                    <div className="estudiante-mis-asesorias-filtro-grupo">
                      <label htmlFor="filtro-estado">Estado:</label>
                      <select
                        id="filtro-estado"
                        value={filtroEstado}
                        onChange={(e) => setFiltroEstado(e.target.value)}
                      >
                        <option value="">Todos</option>
                        <option value="Aprobada">Aprobada</option>
                        <option value="En curso">En curso</option>
                        <option value="Finalizada">Finalizada</option>
                        <option value="Cancelada">Cancelada</option>
                      </select>
                    </div>

                    <div className="estudiante-mis-asesorias-filtro-grupo">
                      <label htmlFor="filtro-fecha">Período:</label>
                      <select
                        id="filtro-fecha"
                        value={filtroFecha}
                        onChange={(e) => {
                          setFiltroFecha(e.target.value);
                          if (e.target.value !== "")
                            setFiltroFechaEspecifica("");
                        }}
                      >
                        <option value="">Todas las fechas</option>
                        <option value="hoy">Hoy</option>
                        <option value="semana">Esta semana</option>
                        <option value="mes">Este mes</option>
                        <option value="pasadas">Pasadas</option>
                        <option value="futuras">Futuras</option>
                      </select>
                    </div>

                    <div className="estudiante-mis-asesorias-filtro-grupo">
                      <label htmlFor="filtro-fecha-especifica">
                        Fecha exacta
                        {periodoVigente
                          ? ` (${periodoVigente.fecha_inicio} → ${periodoVigente.fecha_fin})`
                          : ""}
                        :
                      </label>
                      <input
                        id="filtro-fecha-especifica"
                        type="date"
                        value={filtroFechaEspecifica}
                        min={
                          periodoVigente
                            ? periodoVigente.fecha_inicio
                            : undefined
                        }
                        max={
                          periodoVigente ? periodoVigente.fecha_fin : undefined
                        }
                        onChange={(e) => {
                          setFiltroFechaEspecifica(e.target.value);
                          if (e.target.value !== "") setFiltroFecha("");
                        }}
                        className="estudiante-mis-asesorias-input-fecha"
                      />
                    </div>

                    <div className="estudiante-mis-asesorias-filtro-grupo">
                      <label htmlFor="filtro-asignatura">Asignatura:</label>
                      <select
                        id="filtro-asignatura"
                        value={filtroAsignatura}
                        onChange={(e) => setFiltroAsignatura(e.target.value)}
                      >
                        <option value="">Todas</option>
                        {[
                          ...new Set(misAsesorias.map((a) => a.asignatura)),
                        ].map((asignatura) => (
                          <option key={asignatura} value={asignatura}>
                            {asignatura}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="estudiante-mis-asesorias-filtro-grupo">
                      <label htmlFor="filtro-docente">Docente:</label>
                      <select
                        id="filtro-docente"
                        value={filtroDocente}
                        onChange={(e) => setFiltroDocente(e.target.value)}
                      >
                        <option value="">Todos</option>
                        {docentesEnAsesorias.map((nombre) => (
                          <option key={nombre} value={nombre}>
                            {nombre}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="estudiante-mis-asesorias-filtro-grupo">
                      <label htmlFor="filtro-asistencia">Asistencia:</label>
                      <select
                        id="filtro-asistencia"
                        value={filtroAsistencia}
                        onChange={(e) => setFiltroAsistencia(e.target.value)}
                      >
                        <option value="">Todas</option>
                        <option value="pendiente_registro">
                          ⏳ Pendiente de registro
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="estudiante-mis-asesorias-filtros-actions">
                    <button
                      onClick={limpiarFiltros}
                      className="estudiante-mis-asesorias-clear-filter"
                      disabled={!hayFiltrosActivos}
                    >
                      <span className="estudiante-mis-asesorias-clear-filter-icon">
                        ↺
                      </span>
                      Limpiar Filtros
                    </button>
                  </div>
                </div>

                <div className="estudiante-mis-asesorias-acciones-container">
                  <button
                    onClick={() => cargarMisAsesorias(true)}
                    className="estudiante-mis-asesorias-refresh-button"
                    disabled={loading}
                  >
                    {loading ? "Cargando..." : "Actualizar"}
                  </button>
                </div>

                {misAsesoriasFiltradas.length === 0 ? (
                  <div className="estudiante-mis-asesorias-no-asignaturas">
                    <p>
                      No se encontraron asesorías con los filtros seleccionados.
                    </p>
                  </div>
                ) : (
                  <div className="estudiante-mis-asesorias-asignaturas-grid">
                    {misAsesoriasFiltradas.map((asesoria) => (
                      <div
                        key={asesoria.id}
                        className="estudiante-mis-asesorias-asignatura-card"
                      >
                        <div className="estudiante-mis-asesorias-asignatura-header">
                          <h3>{asesoria.asignatura}</h3>
                          <span className="estudiante-mis-asesorias-asignatura-semestre">
                            {asesoria.estado}
                          </span>
                        </div>
                        <div className="estudiante-mis-asesorias-asignatura-info">
                          <p>
                            <span className="estudiante-mis-asesorias-info-label">
                              Docente:
                            </span>{" "}
                            {asesoria.nombre_docente}
                          </p>
                          <p>
                            <span className="estudiante-mis-asesorias-info-label">
                              Correo Docente:
                            </span>{" "}
                            ({asesoria.docente})
                          </p>
                          <p>
                            <span className="estudiante-mis-asesorias-info-label">
                              Fecha:
                            </span>{" "}
                            {formatearFecha(asesoria.fecha)}
                          </p>
                          <p>
                            <span className="estudiante-mis-asesorias-info-label estudiante-mis-asesorias-horario-label">
                              Horario: {mostrarHorario(asesoria.bloques)}
                            </span>
                          </p>
                          <p>
                            <span className="estudiante-mis-asesorias-info-label">
                              Lugar:
                            </span>{" "}
                            {asesoria.lugar || "No especificado"}
                          </p>
                          {asesoria.es_grupal && asesoria.grupo && (
                            <div className="estudiante-mis-asesorias-grupo-container">
                              <p>
                                <span className="estudiante-mis-asesorias-info-label">
                                  🔬 Grupo de investigación:
                                </span>{" "}
                                {asesoria.grupo.nombre_proyecto ||
                                  `Grupo ID ${asesoria.grupo.id}`}
                              </p>
                              <p>
                                <span className="estudiante-mis-asesorias-info-label">
                                  Integrantes:
                                </span>{" "}
                                {asesoria.grupo.estudiantes
                                  .map((e) => e.nombre_usuario)
                                  .join(", ")}
                              </p>
                            </div>
                          )}
                          <p>
                            <span className="estudiante-mis-asesorias-info-label">
                              Fecha Solicitada:
                            </span>{" "}
                            {ajustarFecha(asesoria.fecha_solicitud)}
                          </p>
                          {asesoria.motivo && (
                            <p>
                              <span className="estudiante-mis-asesorias-info-label">
                                Motivo:
                              </span>{" "}
                              {asesoria.motivo}
                            </p>
                          )}
                          {asesoria.estado === "Finalizada" &&
                            asesoria.compromisos && (
                              <div className="ema-compromisos-card">
                                <div className="ema-compromisos-header">
                                  <span className="ema-compromisos-icon">📋</span>
                                  <span className="ema-compromisos-titulo">
                                    Compromisos para próxima asesoría
                                  </span>
                                </div>
                                <p className="ema-compromisos-texto">
                                  {asesoria.compromisos}
                                </p>
                              </div>
                            )}

                          {asesoria.estado === "Cancelada" && (
                            <div className="estudiante-mis-asesorias-cancelacion-info">
                              <p className="estudiante-mis-asesorias-cancelacion-titulo">
                                Información de cancelación
                              </p>
                              {asesoria.cancelada_por && (
                                <p>
                                  <span className="estudiante-mis-asesorias-info-label">Cancelada por:</span>{" "}
                                  <span className={`estudiante-mis-asesorias-cancelada-por estudiante-mis-asesorias-cancelada-por-${asesoria.cancelada_por.toLowerCase()}`}>
                                    {asesoria.cancelada_por}
                                  </span>
                                </p>
                              )}
                              {asesoria.motivo_cancelacion && (
                                <p>
                                  <span className="estudiante-mis-asesorias-info-label">Motivo:</span>{" "}
                                  {asesoria.motivo_cancelacion === "Otro" && asesoria.descripcion_cancelacion
                                    ? asesoria.descripcion_cancelacion
                                    : asesoria.motivo_cancelacion}
                                </p>
                              )}
                              {asesoria.fecha_cancelacion && (
                                <p>
                                  <span className="estudiante-mis-asesorias-info-label">Fecha de cancelación:</span>{" "}
                                  {ajustarFecha(asesoria.fecha_cancelacion)}
                                </p>
                              )}
                            </div>
                          )}

                          {asesoria.estado === "Aprobada" && (
                            <button
                              className="estudiante-mis-asesorias-cancel-button"
                              onClick={() => openCancelModal(asesoria)}
                              disabled={!!motivoAccionBloqueada}
                              title={motivoAccionBloqueada}
                            >
                              <X size={16} /> Cancelar Asesoría
                            </button>
                          )}

                          {asesoria.estado === "Finalizada" && (() => {
                            const estado = calcularEstadoAsistenciaDisplay(asesoria.bloques);
                            const esConfirmacion = "principal" in estado;
                            return (
                              <div className="estudiante-mis-asesorias-asistencia-docente-info">
                                {esConfirmacion ? (
                                  <div className={`ema-confirmacion-badge ema-${estado.clase}`}>
                                    <span className="ema-confirmacion-icono">{estado.icono}</span>
                                    <span className="ema-confirmacion-cuerpo">
                                      <span className="ema-confirmacion-principal">{estado.principal}</span>
                                      <span className="ema-confirmacion-nota">{estado.nota}</span>
                                    </span>
                                  </div>
                                ) : (
                                  <p>
                                    <span className="estudiante-mis-asesorias-info-label">
                                      Asistencia docente:
                                    </span>
                                    <span
                                      className={`estudiante-mis-asesorias-asistencia-estado estudiante-mis-asesorias-${estado.clase}`}
                                    >
                                      {estado.texto}
                                    </span>
                                  </p>
                                )}
                              </div>
                            );
                          })()}

                          {asesoria.estado === "Finalizada" &&
                            asesoria.bloques &&
                            asesoria.bloques.some(
                              (b) => !b.asistencia_registrada_por_estudiante,
                            ) && (
                              <button
                                className="estudiante-mis-asesorias-reg-asistencia-button"
                                onClick={() => openAsistenciaModal(asesoria)}
                                disabled={!!motivoAccionBloqueada}
                                title={motivoAccionBloqueada}
                              >
                                ✓ Registrar Asistencia Docente
                              </button>
                            )}

                          {asesoria.estado === "Finalizada" && (
                            <div className="estudiante-mis-asesorias-comentario-container">
                              {!asesoria.comentario ? (
                                <button
                                  className="estudiante-mis-asesorias-comentar-button"
                                  onClick={() => openComentarModal(asesoria)}
                                  disabled={!!motivoAccionBloqueada}
                                  title={motivoAccionBloqueada}
                                >
                                  <MessageCircleMoreIcon size={16} /> Agregar
                                  Comentario
                                </button>
                              ) : (
                                <div className="estudiante-mis-asesorias-comentario-info">
                                  <p>
                                    <MessageCircleMoreIcon size={16} />
                                    <span className="estudiante-mis-asesorias-info-label">
                                      Comentario:
                                    </span>{" "}
                                    {asesoria.comentario}
                                  </p>
                                  {asesoria.fecha_comentario && (
                                    <p className="estudiante-mis-asesorias-fecha-comentario">
                                      {ajustarFecha(asesoria.fecha_comentario)}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        );

      default:
        return (
          <>
            {!perteneceAlPeriodo && showPeriodoMensaje && (
              <div className="estudiante-periodo-mensaje-overlay">
                <div className="estudiante-periodo-mensaje-container">
                  <div className="estudiante-periodo-mensaje-icono">⚠️</div>
                  <h3 className="estudiante-periodo-mensaje-titulo">
                    {!periodoVigente
                      ? "No hay un período académico activo actualmente."
                      : "No estás vinculado al período académico activo."}
                  </h3>
                  <p className="estudiante-periodo-mensaje-texto">
                    Solo puedes consultar tus asesorías.
                  </p>
                  {periodoVigente && (
                    <p className="estudiante-periodo-mensaje-texto">
                      Comunícate con el administrador o director del programa.
                    </p>
                  )}
                  <button
                    className="estudiante-periodo-mensaje-boton"
                    onClick={() => setShowPeriodoMensaje(false)}
                  >
                    Entendido
                  </button>
                </div>
              </div>
            )}
            <HeroInicio
              onSolicitarAsesoria={() =>
                handleSectionClick("solicitar-asesoria")
              }
              perteneceAlPeriodo={perteneceAlPeriodo}
              mensajePeriodo={mensajePeriodo}
              setMensajeError={setMensajeError}
            />
          </>
        );
    }
  };

  // ─── RENDER PRINCIPAL ────────────────────────────────────────────────────────
  return (
    <div className="estudiante-background-image">
      <div className="estudiante-container">
        <nav className="estudiante-navbar-unified">
          <div className="estudiante-nav-left">
            <div
              className="estudiante-nav-logos"
              onClick={() => window.location.reload()}
            >
              <div className="estudiante-nav-logo">
                <img
                  src={logoImage}
                  alt="Logo Cesmag"
                  className="estudiante-logo-image"
                />
              </div>
              <div className="estudiante-nav-centre-logo-container">
                <img
                  src={centreLogo}
                  alt="Logo Central"
                  className="estudiante-centre-logo"
                />
              </div>
            </div>
            <h1 className="estudiante-welcome-text">Bienvenido Estudiante</h1>
          </div>

          <div className="estudiante-nav-right-combined">
            <ul className="estudiante-nav-options-right">
              <li>
                <button
                  onClick={() => handleSectionClick("solicitar-asesoria")}
                  className={`estudiante-nav-btn ${activeSection === "solicitar-asesoria" ? "estudiante-active" : ""}`}
                  disabled={!perteneceAlPeriodo}
                  title={
                    !perteneceAlPeriodo
                      ? "No estás inscrito en el periodo activo"
                      : ""
                  }
                >
                  <Calendar size={16} />
                  <span>Solicitar Asesoría</span>
                </button>
              </li>
              <li>
                <button
                  onClick={() => handleSectionClick("mis-asesorias")}
                  className={`estudiante-nav-btn ${activeSection === "mis-asesorias" ? "estudiante-active" : ""}`}
                >
                  <ClipboardList size={16} />
                  <span>Mis Asesorías</span>
                </button>
              </li>
            </ul>

            <div className="estudiante-user-actions-only">
              <button
                className="estudiante-user-menu-button"
                onClick={(e) => toggleUserMenu(e)}
                title="Menú de usuario"
              >
                <User size={16} />
              </button>
              <button
                className="estudiante-logout-button-compact"
                onClick={confirmLogout}
                title="Cerrar sesión"
              >
                <LogOut size={16} />
              </button>
            </div>

            <button
              className={`estudiante-hamburger-btn ${showMobileMenu ? "open" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                setShowMobileMenu(!showMobileMenu);
                setShowUserMenu(false); // ← solo cierra el dropdown de usuario
              }}
              aria-label="Menú"
            >
              <span></span>
              <span></span>
              <span></span>
            </button>
          </div>

          {showMobileMenu && (
            <div className="estudiante-mobile-menu open">
              <button
                className={`estudiante-mobile-menu-item ${!activeSection && !showPerfil && !showCambiarClave ? "estudiante-active" : ""}`}
                onClick={() => {
                  handleSectionClick("");
                  setShowMobileMenu(false);
                }}
              >
                <UserCheck size={18} />
                Inicio
              </button>
              <button
                className={`estudiante-mobile-menu-item ${activeSection === "solicitar-asesoria" ? "estudiante-active" : ""}`}
                onClick={() => {
                  if (!perteneceAlPeriodo) return;
                  handleSectionClick("solicitar-asesoria");
                  setShowMobileMenu(false);
                }}
                disabled={!perteneceAlPeriodo}
                title={
                  !perteneceAlPeriodo
                    ? "No estás inscrito en el periodo activo"
                    : ""
                }
              >
                <Calendar size={18} />
                Solicitar Asesoría
              </button>
              <button
                className={`estudiante-mobile-menu-item ${activeSection === "mis-asesorias" ? "estudiante-active" : ""}`}
                onClick={() => {
                  handleSectionClick("mis-asesorias");
                  setShowMobileMenu(false);
                }}
              >
                <ClipboardList size={18} />
                Mis Asesorías
              </button>
            </div>
          )}
        </nav>

        {showUserMenu && (
          <div className="estudiante-user-menu-dropdown">
            <ul>
              <li
                onClick={() => {
                  setShowPerfil(true);
                  setShowCambiarClave(false);
                  setActiveSection("");
                  setShowUserMenu(false);
                }}
              >
                <UserCircle size={16} />
                <span>Perfil</span>
              </li>
              <li
                onClick={() => {
                  setShowCambiarClave(true);
                  setShowPerfil(false);
                  setActiveSection("");
                  setShowUserMenu(false);
                }}
              >
                <Lock size={16} />
                <span>Cambiar Clave</span>
              </li>
            </ul>
          </div>
        )}

        <div
          className={`estudiante-content-area${
            !activeSection && !showPerfil && !showCambiarClave
              ? " hero-sin-padding"
              : ""
          }`}
        >
          {renderSectionContent()}
        </div>

        {showLogoutConfirm && (
          <div className="estudiante-logout-confirmation">
            <div className="estudiante-confirmation-content">
              <img
                src={centreLogo}
                alt="Logo Central"
                className="estudiante-confirmation-logo"
              />
              <p>¿Estás seguro que quieres cerrar sesión?</p>
              <button onClick={() => handleConfirmLogout(true)}>Sí</button>
              <button onClick={() => handleConfirmLogout(false)}>No</button>
            </div>
          </div>
        )}

        {showCancelModal && (
          <div className="estudiante-cancelar-modal-overlay">
            <div className="estudiante-cancelar-modal-content">
              <h3>Cancelar Asesoría</h3>
              <p>¿Estás seguro que deseas cancelar esta asesoría?</p>
              <p>
                <strong>Asignatura:</strong> {asesoriaACancelar?.asignatura}
                <br />
                <strong>Docente:</strong>{" "}
                {asesoriaACancelar?.nombre_docente || asesoriaACancelar?.docente}
                <br />
                <strong>Fecha:</strong>{" "}
                {formatearFecha(asesoriaACancelar?.fecha)}
                <br />
                <strong>Hora:</strong>{" "}
                {mostrarHorario(asesoriaACancelar.bloques)}
                <br />
                <strong>Lugar:</strong>{" "}
                {asesoriaACancelar?.lugar || "No especificado"}
              </p>

              <div className="estudiante-cancelar-motivo-container">
                <label className="estudiante-cancelar-motivo-label">
                  Motivo de cancelación <span className="estudiante-cancelar-required">*</span>
                </label>
                <select
                  className="estudiante-cancelar-motivo-select"
                  value={motivoCancelacion}
                  onChange={(e) => {
                    setMotivoCancelacion(e.target.value);
                    if (e.target.value !== "Otro") setMotivoCancelacionTexto("");
                  }}
                  disabled={loading}
                >
                  <option value="">-- Selecciona un motivo --</option>
                  <option value="Problemas personales">Problemas personales</option>
                  <option value="Cruce de horario">Cruce de horario</option>
                  <option value="Ya no necesita la asesoría">Ya no necesita la asesoría</option>
                  <option value="Otro">Otro</option>
                </select>

                {motivoCancelacion === "Otro" && (
                  <textarea
                    className="estudiante-cancelar-motivo-textarea"
                    placeholder="Describe el motivo de cancelación..."
                    value={motivoCancelacionTexto}
                    onChange={(e) => setMotivoCancelacionTexto(e.target.value)}
                    rows={3}
                    disabled={loading}
                  />
                )}
              </div>

              <div className="estudiante-cancelar-modal-buttons">
                <button
                  onClick={cancelarAsesoria}
                  className="estudiante-cancelar-confirm-button"
                  disabled={loading}
                >
                  {loading ? "Procesando..." : "Confirmar Cancelación"}
                </button>
                <button
                  onClick={() => {
                    setShowCancelModal(false);
                    setAsesoriaACancelar(null);
                    setMotivoCancelacion("");
                    setMotivoCancelacionTexto("");
                  }}
                  className="estudiante-cancelar-back-button"
                  disabled={loading}
                >
                  Volver
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Asistencia */}
        {showAsistenciaModal && asesoriaAsistencia && (
          <div className="estudiante-asistencia-modal-overlay">
            <div className="estudiante-asistencia-modal">
              <div className="estudiante-asistencia-modal-header">
                <h3>Registrar Asistencia del Docente</h3>
              </div>

              <div className="estudiante-asistencia-modal-body">
                <div className="estudiante-asistencia-info-container">
                  <h4>Detalles de la Asesoría</h4>
                  <div className="estudiante-asistencia-info-grid">
                    <div className="estudiante-asistencia-info-item">
                      <span className="estudiante-asistencia-info-label">
                        Docente:
                      </span>
                      <span className="estudiante-asistencia-info-value">
                        {asesoriaAsistencia.nombre_docente}
                      </span>
                    </div>
                    <div className="estudiante-asistencia-info-item">
                      <span className="estudiante-asistencia-info-label">
                        Asignatura:
                      </span>
                      <span className="estudiante-asistencia-info-value">
                        {asesoriaAsistencia.asignatura}
                      </span>
                    </div>
                    <div className="estudiante-asistencia-info-item">
                      <span className="estudiante-asistencia-info-label">
                        Estado:
                      </span>
                      <span className="estudiante-asistencia-info-value">
                        {asesoriaAsistencia.estado}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="estudiante-asistencia-section">
                  <h4>Bloques de Asesoría</h4>
                  <p>
                    Por favor registra la asistencia del docente a cada bloque:
                  </p>

                  <div className="estudiante-asistencia-bloques">
                    {asesoriaAsistencia.bloques.map((bloque, index) => {
                      const estadoBloque = bloquesAsistencia.find(
                        (b) => b.bloque_id === bloque.id,
                      );
                      const asistencia = estadoBloque
                        ? estadoBloque.asistencia_docente
                        : "Pendiente";

                      return (
                        <div
                          key={index}
                          className="estudiante-asistencia-bloque-item"
                        >
                          <div className="bloque-info">
                            <span>Fecha: {formatearFecha(bloque.fecha)}</span>
                            <span>
                              Horario: {bloque.hora_inicio} - {bloque.hora_fin}
                            </span>
                            <span>
                              Lugar: {bloque.lugar || "No especificado"}
                            </span>
                          </div>
                          <div className="bloque-asistencia">
                            <button
                              className={`asistencia-toggle ${asistencia
                                .toLowerCase()
                                .replace(" ", "-")}`}
                              onClick={() => toggleAsistenciaBloque(bloque.id)}
                            >
                              <span className="asistencia-text">
                                {asistencia === "Pendiente"
                                  ? "⏳ Pendiente"
                                  : asistencia === "Si asistió"
                                    ? "✅ Sí asistió"
                                    : "❌ No asistió"}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="estudiante-asistencia-info">
                    <p className="asistencia-nota">
                      <strong>Instrucciones:</strong>
                      <br />• Puedes cambiar entre "Pendiente", "Sí asistió" y
                      "No asistió" haciendo clic
                      <br />• Debes registrar <strong>TODOS</strong> los bloques
                      antes de guardar
                      {bloquesAsistencia.some(
                        (b) => b.asistencia_docente === "Pendiente",
                      ) && (
                        <span style={{ color: "#ff6b00", fontWeight: "bold" }}>
                          <br />
                          ⚠️{" "}
                          <strong>
                            Tienes bloques pendientes por registrar
                          </strong>
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <div className="estudiante-asistencia-modal-footer">
                <button
                  onClick={closeAsistenciaModal}
                  className="estudiante-asistencia-modal-cancel"
                >
                  Cancelar
                </button>
                <button
                  onClick={enviarAsistencia}
                  className="estudiante-asistencia-modal-confirm"
                  disabled={
                    loading ||
                    bloquesAsistencia.some(
                      (b) => b.asistencia_docente === "Pendiente",
                    )
                  }
                >
                  {loading ? "Guardando..." : "Guardar Asistencia"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Comentario */}
        {showComentarModal && asesoriaAComentar && (
          <div className="estudiante-comentar-modal-overlay">
            <div className="estudiante-comentar-modal">
              <div className="estudiante-comentar-modal-header">
                <h3>Agregar Comentario</h3>
              </div>

              <div className="estudiante-comentar-modal-body">
                <div className="estudiante-comentar-info-grid">
                  <p>
                    <span className="estudiante-comentar-info-label">
                      Docente:
                    </span>{" "}
                    {asesoriaAComentar.nombre_docente}
                  </p>
                  <p>
                    <span className="estudiante-comentar-info-label">
                      Asignatura:
                    </span>{" "}
                    {asesoriaAComentar.asignatura}
                  </p>
                  <p>
                    <span className="estudiante-comentar-info-label">
                      Fecha:
                    </span>{" "}
                    {formatearFecha(asesoriaAComentar.fecha)}
                  </p>
                  <p>
                    <span className="estudiante-comentar-info-label">
                      Horario:
                    </span>{" "}
                    {mostrarHorario(asesoriaAComentar.bloques)}
                  </p>
                  <p>
                    <span className="estudiante-comentar-info-label">
                      Lugar:
                    </span>{" "}
                    {asesoriaAComentar.lugar || "No especificado"}
                  </p>
                </div>

                <div className="estudiante-comentar-form-group">
                  <label>Comentario (opcional):</label>
                  <textarea
                    value={comentario}
                    onChange={(e) => setComentario(e.target.value)}
                    placeholder={comentarioPlaceholder}
                    rows={4}
                  />
                </div>

                <p className="estudiante-comentar-nota">
                  💡 El comentario es opcional. Puedes omitirlo si lo prefieres.
                </p>
              </div>

              <div className="estudiante-comentar-modal-footer">
                <button
                  onClick={closeComentarModal}
                  className="estudiante-comentar-modal-cancel"
                  disabled={loading}
                >
                  Omitir
                </button>
                <button
                  onClick={enviarComentario}
                  className="estudiante-comentar-modal-confirm"
                  disabled={loading || !comentario.trim()}
                >
                  {loading ? "Guardando..." : "Guardar Comentario"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Coherencia */}
        {showCoherenciaModal && coherenciaAsesoria && (
          <div className="estudiante-cancelar-modal-overlay">
            <div className="estudiante-cancelar-modal-content">
              <div style={{ fontSize: "2rem", textAlign: "center" }}>⚠️</div>
              <h3 style={{ textAlign: "center" }}>Comentario existente</h3>
              <p style={{ textAlign: "center" }}>
                Has indicado que el docente <strong>no asistió</strong> a ningún
                bloque, pero ya existe un comentario registrado. ¿Deseas
                editarlo o mantenerlo?
              </p>
              <div
                style={{
                  background: "rgba(0,0,0,0.06)",
                  borderLeft: "3px solid #aaa",
                  borderRadius: "6px",
                  padding: "10px 14px",
                  margin: "10px 0 4px 0",
                  fontSize: "0.9rem",
                }}
              >
                <span
                  style={{
                    fontWeight: "600",
                    display: "block",
                    marginBottom: "4px",
                    fontSize: "0.8rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    opacity: 0.7,
                  }}
                >
                  💬 Tu comentario actual:
                </span>
                <span style={{ fontStyle: "italic" }}>
                  "{coherenciaAsesoria.comentario}"
                </span>
              </div>
              <div className="estudiante-cancelar-modal-buttons">
                <button
                  onClick={handleCoherenciaEditarComentario}
                  className="estudiante-cancelar-confirm-button"
                >
                  ✏️ Editar comentario
                </button>
                <button
                  onClick={handleCoherenciaMantenerComentario}
                  className="estudiante-mis-asesorias-refresh-button"
                >
                  💬 Mantener comentario
                </button>
                <button
                  onClick={handleCoherenciaCancelar}
                  className="estudiante-cancelar-back-button"
                >
                  ↩ Cancelar
                </button>
              </div>
            </div>
          </div>
        )}

        {mensajeExito && createPortal(
          <div className="estudiante-success-message">{mensajeExito}</div>,
          document.body
        )}
        {mensajeError && createPortal(
          <div className="estudiante-error-message">{mensajeError}</div>,
          document.body
        )}

        <div className="estudiante-footer-bar">
          <img
            src={logoImage}
            alt="Logo Cesmag"
            className="estudiante-footer-logo"
          />
          <span className="estudiante-footer-text">
            Todos los derechos son reservados © {new Date().getFullYear()}
          </span>
          <img
            src={centreLogo}
            alt="Logo Central"
            className="estudiante-footer-logo"
          />
        </div>
      </div>
    </div>
  );
};

export default Estudiante;
