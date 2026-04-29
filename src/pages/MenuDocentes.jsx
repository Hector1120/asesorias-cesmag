import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "../styles/PageDocente.css";
import logoImage from "../assets/logo_cesmag.png";
import centreLogo from "../assets/logo2.png";
import Carousel from "../components/carousel/carousel";
import VisualizarHorario from "../components/VisualizeHorario";
import { User, UserCircle, Lock, AlertTriangle, RefreshCw } from "lucide-react";
import {
  Calendar,
  Book,
  Users,
  CalendarArrowUp,
  MapPin,
  LogOut,
} from "lucide-react";
import {
  CheckSquare,
  Clock,
  FileText,
  UserCheck,
  Info,
  CalendarPlus,
} from "lucide-react";
import {
  CheckCircle,
  BookOpen,
  UserX,
  HelpCircle,
  GraduationCap,
} from "lucide-react";
import {
  Eye,
  Clipboard,
  MessageSquare,
  Filter,
  Download,
  ListChecks,
  AlertCircle,
} from "lucide-react";
import {
  Search,
  X,
  Database,
  BarChart2,
  PieChart,
  Settings,
  CalendarClock,
  Copy,
} from "lucide-react";
import Perfil from "./Perfil";
import CambiarClave from "./CambiarClave";
import VisualizarAsignatura from "../components/VisualizeAsignatura";

const MenuDocentes = () => {
  const navigate = useNavigate();
  const { logout, usuario } = useAuth();
  const [activeSection, setActiveSection] = useState("");
  const [dia, setDia] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFin, setHoraFin] = useState("");
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showPerfil, setShowPerfil] = useState(false);
  const [showCambiarClave, setShowCambiarClave] = useState(false);
  const [permisoEditar, setPermisoEditar] = useState(false);
  const [permisoEliminar, setPermisoEliminar] = useState(false);
  const [horarioSeleccionado, setHorarioSeleccionado] = useState(null);
  const [modoEdicion, setModoEdicion] = useState(false);
  const [horarios, setHorarios] = useState([]);
  const [periodo, setPeriodo] = useState("");
  const [fechaInicioPeriodo, setFechaInicioPeriodo] = useState("");
  const [fechaFinPeriodo, setFechaFinPeriodo] = useState("");
  // Añade esto junto a los demás estados en la parte superior del componente
  const [asesoriasView, setAsesoriasView] = useState("estudiantes");
  // Estados para el permiso y notificaciones
  const [puedeCrearHorarios, setPuedeCrearHorarios] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [tipoMensaje, setTipoMensaje] = useState("");
  // Nuevo estado para controlar la verificación de permisos en curso
  const [verificandoPermisos, setVerificandoPermisos] = useState(false);

  const [asesoriasEstudiantes, setAsesoriasEstudiantes] = useState([]);

  const [asesoriasFinalizadas, setAsesoriasFinalizadas] = useState([]);
  const [fechaFiltroAsistencia, setFechaFiltroAsistencia] = useState("");
  const [filtroFecha, setFiltroFecha] = useState("");
  const [lugar, setLugar] = useState("");
  const [fechaInicioFiltro, setFechaInicioFiltro] = useState("");
  const [fechaFinFiltro, setFechaFinFiltro] = useState("");
  const [asignaturaFiltro, setAsignaturaFiltro] = useState("");
  const [estadoAsistioFiltro, setEstadoAsistioFiltro] = useState(true);
  const [estadoNoAsistioFiltro, setEstadoNoAsistioFiltro] = useState(true);
  const [estadoFiltroHistorial, setEstadoFiltroHistorial] = useState("");
  const [asignaturas, setAsignaturas] = useState([]);
  const [cargandoExportacion, setCargandoExportacion] = useState(false);
  const [historialAsesorias, setHistorialAsesorias] = useState([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [paginaActual, setPaginaActual] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [itemsPorPagina, setItemsPorPagina] = useState(10);
  const [totalAsesorias, setTotalAsesorias] = useState(0);
  const [filtrosAplicados, setFiltrosAplicados] = useState(false);
  const [asesoriaSeleccionada, setAsesoriaSeleccionada] = useState(null);
  const [mostrarModalDetalles, setMostrarModalDetalles] = useState(false);
  const [cargandoDetalles, setCargandoDetalles] = useState(false);
  const [cargandoReporte, setCargandoReporte] = useState(false);
  const [fecha, setFecha] = useState("");
  const [motivo, setMotivo] = useState("");

  const [filtroFechaEspecifica, setFiltroFechaEspecifica] = useState("");
  const [filtroCorreoEstudiante, setFiltroCorreoEstudiante] = useState("");
  const [periodoActivo, setPeriodoActivo] = useState(null);
  const [perteneceAlPeriodo, setPerteneceAlPeriodo] = useState(null);
  const [showModalSinPeriodo, setShowModalSinPeriodo] = useState(true);

  const [registrandoHorario, setRegistrandoHorario] = useState(false);
  const [creandoHorarioAdicional, setCreandoHorarioAdicional] = useState(false);

  const [showMobileMenu, setShowMobileMenu] = useState(false);

  // === CANCELACIÓN DE BLOQUES ===
  const [cancelaciones, setCancelaciones] = useState([]);
  const [cargandoCancelaciones, setCargandoCancelaciones] = useState(false);
  const [mostrarModalCancelacion, setMostrarModalCancelacion] = useState(false);
  const [cancelacionForm, setCancelacionForm] = useState({
    fecha: "",
    hora_inicio: "",
    hora_fin: "",
    motivo: "Otro",
    descripcion: "",
  });
  const [enviandoCancelacion, setEnviandoCancelacion] = useState(false);
  const [mostrarListaCancelaciones, setMostrarListaCancelaciones] =
    useState(false);
  const [cancelacionesTab, setCancelacionesTab] = useState("vigentes");
  const [mensajeModal, setMensajeModal] = useState({ texto: "", tipo: "" });

  // Estados específicos para asesorías pendientes
  const [filtroFechaPendientes, setFiltroFechaPendientes] = useState("");
  const [filtroFechaEspecificaPendientes, setFiltroFechaEspecificaPendientes] =
    useState("");
  const [
    filtroCorreoEstudiantePendientes,
    setFiltroCorreoEstudiantePendientes,
  ] = useState("");

  const [
    filtroFechaEspecificaFinalizadas,
    setFiltroFechaEspecificaFinalizadas,
  ] = useState("");
  const [
    filtroCorreoEstudianteFinalizadas,
    setFiltroCorreoEstudianteFinalizadas,
  ] = useState("");
  const [
    filtroNombreEstudianteFinalizadas,
    setFiltroNombreEstudianteFinalizadas,
  ] = useState("");
  const [filtroAsignaturaFinalizadas, setFiltroAsignaturaFinalizadas] =
    useState("");
  const [
    filtroAsistenciaEstudiantePendiente,
    setFiltroAsistenciaEstudiantePendiente,
  ] = useState(false);
  const [
    filtroAsistenciaDocentePendiente,
    setFiltroAsistenciaDocentePendiente,
  ] = useState(false);

  const handleRegistrarHorarioAdicional = async (e) => {
    e.preventDefault();

    if (creandoHorarioAdicional) {
      return;
    }

    // Calcular fecha y hora actual en Bogotá (UTC-5) de forma confiable
    const ahoraUTC = new Date();
    const offsetBogotaMs = -5 * 60 * 60 * 1000;
    const ahoraBogotaMs =
      ahoraUTC.getTime() +
      offsetBogotaMs +
      ahoraUTC.getTimezoneOffset() * 60 * 1000;
    const ahoraBogota = new Date(ahoraBogotaMs);
    const fechaHoy = formatearFechaParaAPI(ahoraBogota);

    // Validación de lugar
    if (!lugar.trim()) {
      mostrarMensaje("El lugar de encuentro es obligatorio", "error");
      return;
    }

    // Validación de fecha
    if (!fecha) {
      mostrarMensaje("La fecha es obligatoria", "error");
      return;
    }

    // Validar que la fecha no haya pasado
    if (fecha < fechaHoy) {
      mostrarMensaje(
        "No se puede crear un horario adicional en una fecha que ya pasó",
        "error",
      );
      return;
    }

    // Validar que si es hoy, la hora de inicio no haya pasado
    if (fecha === fechaHoy) {
      const [horaH, minH] = horaInicio.split(":").map(Number);
      const horaInicioMinutos = horaH * 60 + minH;
      const ahoraMinutos =
        ahoraBogota.getHours() * 60 + ahoraBogota.getMinutes();
      if (horaInicioMinutos < ahoraMinutos) {
        mostrarMensaje(
          "No se puede crear un horario adicional con una hora de inicio que ya pasó",
          "error",
        );
        return;
      }
    }

    // Validación de intervalos de 15 minutos
    if (!validateTimeInterval(horaInicio, horaFin)) {
      mostrarMensaje(
        "La duración debe ser múltiplo de 15 minutos (15, 30, 45, 60 minutos, etc.)",
        "error",
      );
      return;
    }

    // ── Validar que la fecha no sea festivo ───────────────────────────────────
    const festivosAño = await obtenerFestivosColombiaFrontend(
      parseInt(fecha.split("-")[0], 10),
    );
    if (festivosAño.has(fecha)) {
      const [y, m, d] = fecha.split("-");
      mostrarMensaje(
        `El ${d}/${m}/${y} es día festivo en Colombia. No se pueden crear horarios en días festivos.`,
        "error",
      );
      return;
    }

    setCreandoHorarioAdicional(true);

    try {
      const response = await fetch(
        "https://api.academicadvising.online/crear-horario-adicional/",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            dia,
            fecha,
            hora_inicio: horaInicio,
            hora_fin: horaFin,
            lugar: lugar.trim(),
            motivo: motivo.trim(),
          }),
        },
      );

      const data = await response.json();

      if (response.ok) {
        mostrarMensaje("Horario adicional creado con éxito", "exito");
        setDia("");
        setFecha("");
        setHoraInicio("");
        setHoraFin("");
        setLugar("");
        setMotivo("");

        if (activeSection === "visualizar-horario") {
          setActiveSection("");
          setTimeout(() => setActiveSection("visualizar-horario"), 100);
        }
      } else {
        mostrarMensaje(
          data.mensaje || "Error al crear horario adicional",
          "error",
        );
      }
    } catch (error) {
      console.error("Error al crear horario adicional:", error);
      mostrarMensaje("Error al conectar con el servidor", "error");
    } finally {
      setCreandoHorarioAdicional(false);
    }
  };

  const obtenerDiaDeFecha = (fechaStr) => {
    if (!fechaStr) return "";
    const diasMap = [
      "Domingo",
      "Lunes",
      "Martes",
      "Miércoles",
      "Jueves",
      "Viernes",
      "Sábado",
    ];
    const fecha = new Date(fechaStr + "T00:00:00");
    return diasMap[fecha.getDay()];
  };

  const obtenerPeriodoVigente = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/periodo-vigente/",
        {
          credentials: "include",
        },
      );
      if (!response.ok)
        throw new Error("No se pudo obtener el periodo vigente");
      const data = await response.json();
      setPeriodo(data.codigo);
      setFechaInicioPeriodo(data.fecha_inicio);
      setFechaFinPeriodo(data.fecha_fin);
      setPeriodoActivo({
        ...data,
        fecha_inicio: data.fecha_inicio,
        fecha_fin: data.fecha_fin,
      });

      // Verificar si el docente pertenece al periodo activo
      try {
        const resAsignaturas = await fetch(
          "https://api.academicadvising.online/obtener-asignaturas-docente/",
          { credentials: "include" },
        );
        if (resAsignaturas.ok) {
          setPerteneceAlPeriodo(true);
        } else if (resAsignaturas.status === 403) {
          setPerteneceAlPeriodo(false);
        } else {
          setPerteneceAlPeriodo(false);
        }
      } catch {
        setPerteneceAlPeriodo(false);
      }
    } catch (error) {
      console.error("Error al obtener el periodo vigente:", error);
      setPerteneceAlPeriodo(false);
    }
  };

  // Función para verificar si el docente tiene permiso para crear horarios
  const verificarPermisoCrearHorarios = async () => {
    // No verificar nuevamente si ya se está realizando una verificación
    if (verificandoPermisos) return puedeCrearHorarios; // Devuelve el valor actual si está verificando

    try {
      setVerificandoPermisos(true);
      const response = await fetch(
        "https://api.academicadvising.online/verificar-permiso-crear-horarios/",
        {
          method: "GET",
          credentials: "include",
        },
      );

      if (!response.ok) {
        throw new Error("Error al verificar permisos");
      }

      const data = await response.json();
      // Actualizar el estado de permisos sin mostrar el mensaje
      setPuedeCrearHorarios(data.puede_crear_horarios);
      return data.puede_crear_horarios;
    } catch (error) {
      console.error("Error al verificar permisos:", error);
      return false;
    } finally {
      setVerificandoPermisos(false);
    }
  };

  // Función para mostrar mensajes temporales
  const mostrarMensaje = (texto, tipo) => {
    setMensaje(texto);
    setTipoMensaje(tipo);
    // Los mensajes informativos duran más porque tienen más contenido
    const duracion = tipo === "info" ? 6000 : 3000;
    setTimeout(() => {
      setMensaje("");
      setTipoMensaje("");
    }, duracion);
  };

  // Carga inmediata al entrar a la vista de asistencia (sin debounce).
  // Se separa del efecto de filtros para evitar que el timer pendiente
  // sobreescriba los datos ya filtrados cuando el usuario actúa rápido.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (asesoriasView === "asistencia") {
      obtenerAsesoriasFinalizadas(filtroFecha || "");
    }
  }, [asesoriasView]); // eslint-disable-line react-hooks/exhaustive-deps

  // Recarga con debounce cuando cambian los filtros (incluye filtroFecha
  // para que los botones Hoy/Semana/Mes/Pasadas también cancelen el timer
  // previo y no haya condición de carrera).
  useEffect(() => {
    if (asesoriasView !== "asistencia") return;
    const timeoutId = setTimeout(() => {
      obtenerAsesoriasFinalizadas(filtroFecha || "");
    }, 500);
    return () => clearTimeout(timeoutId);
  }, [
    // eslint-disable-line react-hooks/exhaustive-deps
    filtroFechaEspecificaFinalizadas,
    filtroCorreoEstudianteFinalizadas,
    filtroNombreEstudianteFinalizadas,
    filtroAsignaturaFinalizadas,
    filtroAsistenciaEstudiantePendiente,
    filtroAsistenciaDocentePendiente,
    filtroFecha,
  ]);

  useEffect(() => {
    obtenerPeriodoVigente();
    verificarPermisoCrearHorarios();

    /*// Iniciar la verificación periódica de permisos (cada 30 segundos)
    const intervalId = setInterval(() => {
      verificarPermisoCrearHorarios();
    }, 30000);

    // Limpiar el intervalo cuando el componente se desmonte
    return () => clearInterval(intervalId);
  }, []);*/
  }, []);

  // Función para validar que la diferencia entre horas sea múltiplo de 15 minutos
  const validateTimeInterval = (start, end) => {
    if (!start || !end) return true; // No validar si falta algún valor

    const [startHour, startMinute] = start.split(":").map(Number);
    const [endHour, endMinute] = end.split(":").map(Number);

    const startMinutes = startHour * 60 + startMinute;
    const endMinutes = endHour * 60 + endMinute;
    const diffMinutes = endMinutes - startMinutes;

    return diffMinutes >= 15 && diffMinutes % 15 === 0;
  };

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const confirmLogout = () => {
    setShowLogoutConfirm(true);
  };

  const handleConfirmLogout = async (confirm) => {
    if (confirm) {
      await handleLogout();
    }
    setShowLogoutConfirm(false);
  };

  const handleRegistrarHorario = async (e) => {
    e.preventDefault();

    // PREVENIR MÚLTIPLES PETICIONES
    if (registrandoHorario) {
      return;
    }

    // Verificar si tiene permiso para crear horarios (verificación inmediata)
    const tienePermiso = await verificarPermisoCrearHorarios();

    if (!tienePermiso) {
      mostrarMensaje("No tienes permiso para crear horarios", "error");
      return;
    }

    // Validación de intervalos de 15 minutos
    if (!validateTimeInterval(horaInicio, horaFin)) {
      mostrarMensaje(
        "La duración debe ser múltiplo de 15 minutos (15, 30, 45, 60 minutos, etc.)",
        "error",
      );
      return;
    }

    // Validación de lugar
    if (!lugar.trim()) {
      mostrarMensaje("El lugar de encuentro es obligatorio", "error");
      return;
    }

    // Validar última semana del periodo
    if (fechaFinPeriodo) {
      const hoy = new Date();
      const fechaHoy = formatearFechaParaAPI(hoy);
      const finPeriodo = new Date(fechaFinPeriodo);
      const hoyDate = new Date(fechaHoy);
      const diasParaFin = Math.floor(
        (finPeriodo - hoyDate) / (1000 * 60 * 60 * 24),
      );

      if (diasParaFin <= 6) {
        // Calcular la fecha que corresponde al día seleccionado en esta semana
        const diasSemana = {
          Lunes: 1,
          Martes: 2,
          Miércoles: 3,
          Jueves: 4,
          Viernes: 5,
        };
        const diaObjetivo = diasSemana[dia];
        const diaActual = hoy.getDay(); // 0=Dom, 1=Lun...
        const diffDias = diaObjetivo - diaActual;
        const fechaDiaSemana = new Date(hoy);
        fechaDiaSemana.setDate(hoy.getDate() + diffDias);
        const fechaDiaSemanaStr = formatearFechaParaAPI(fechaDiaSemana);

        if (fechaDiaSemanaStr < fechaHoy) {
          mostrarMensaje(
            `Estás en la última semana del periodo y el ${dia} ya pasó`,
            "error",
          );
          return;
        }

        if (fechaDiaSemanaStr === fechaHoy) {
          const ahora = new Date();
          const [horaH, minH] = horaInicio.split(":").map(Number);
          const horaInicioDate = new Date();
          horaInicioDate.setHours(horaH, minH, 0, 0);
          if (horaInicioDate <= ahora) {
            mostrarMensaje(
              `Estás en la última semana del periodo y la hora de inicio ya pasó para hoy`,
              "error",
            );
            return;
          }
        }
      }
    }
    const diasSemanaMap = {
      Lunes: 1,
      Martes: 2,
      Miércoles: 3,
      Jueves: 4,
      Viernes: 5,
    };
    const diaObjetivo = diasSemanaMap[dia];

    if (fechaInicioPeriodo && fechaFinPeriodo) {
      const años = new Set();
      const inicio = new Date(fechaInicioPeriodo);
      const fin = new Date(fechaFinPeriodo);
      for (let y = inicio.getFullYear(); y <= fin.getFullYear(); y++)
        años.add(y);

      let festivosCombinados = new Set();
      for (const año of años) {
        const f = await obtenerFestivosColombiaFrontend(año);
        f.forEach((d) => festivosCombinados.add(d));
      }

      // Contar cuántas fechas del período coinciden con el día seleccionado y son festivas
      const festivosDelDia = [];
      let cursor = new Date(fechaInicioPeriodo + "T00:00:00");
      const fechaFin = new Date(fechaFinPeriodo + "T00:00:00");
      while (cursor <= fechaFin) {
        // getDay(): 0=dom, 1=lun, ..., 5=vie
        if (cursor.getDay() === diaObjetivo) {
          const str = formatearFechaParaAPI(cursor);
          if (festivosCombinados.has(str)) festivosDelDia.push(str);
        }
        cursor.setDate(cursor.getDate() + 1);
      }

      if (festivosDelDia.length > 0) {
        const listaFmt = festivosDelDia
          .map((d) => {
            const [y, m, dia2] = d.split("-");
            return `${dia2}/${m}/${y}`;
          })
          .join(", ");
        mostrarMensaje(
          `Se omitirán automáticamente ${festivosDelDia.length} fecha(s) festiva(s): ${listaFmt}`,
          "info",
        );
        // Pequeña pausa para que el mensaje sea visible antes del fetch
        await new Promise((r) => setTimeout(r, 800));
      }
    }
    setRegistrandoHorario(true);
    try {
      const response = await fetch(
        "https://api.academicadvising.online/registrar-horario/",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            periodo,
            dia,
            hora_inicio: horaInicio,
            hora_fin: horaFin,
            lugar: lugar.trim(), // Incluir el lugar en el cuerpo
          }),
        },
      );

      const data = await response.json();

      if (response.ok) {
        mostrarMensaje("Horario registrado con éxito", "exito");
        setDia("");
        setHoraInicio("");
        setHoraFin("");
        setLugar(""); // Limpiar el campo de lugar

        // Si estamos en la sección de visualizar horario, actualizar la vista
        if (activeSection === "visualizar-horario") {
          setActiveSection("");
          setTimeout(() => setActiveSection("visualizar-horario"), 100);
        }
      } else {
        mostrarMensaje(data.mensaje || "Error al registrar horario", "error");
      }
    } catch (error) {
      console.error("Error al registrar horario:", error);
      mostrarMensaje("Error al conectar con el servidor", "error");
    } finally {
      setRegistrandoHorario(false);
    }
  };

  // Agregar función para verificar permisos de un horario
  const verificarPermisosHorario = async (horarioId) => {
    try {
      const response = await fetch(
        `https://api.academicadvising.online/verificar-permisos-horario/${horarioId}/`,
        {
          method: "GET",
          credentials: "include",
        },
      );

      if (!response.ok) {
        throw new Error("Error al verificar permisos");
      }

      const data = await response.json();
      setPermisoEditar(data.puede_editar);
      setPermisoEliminar(data.puede_eliminar);
    } catch (error) {
      console.error("Error al verificar permisos:", error);
      setPermisoEditar(false);
      setPermisoEliminar(false);
    }
  };

  const obtenerAsesoriasFinalizadas = async (filtro = "") => {
    try {
      let url =
        "https://api.academicadvising.online/asesorias-finalizadas-docente/";
      const params = new URLSearchParams();

      // Filtros de fecha predeterminados
      if (filtro && ["hoy", "semana", "mes", "pasadas"].includes(filtro)) {
        params.append("filtro_temporal", filtro);
      }

      // Filtro de fecha específica
      if (
        filtroFechaEspecificaFinalizadas &&
        /^\d{4}-\d{2}-\d{2}$/.test(filtroFechaEspecificaFinalizadas)
      ) {
        params.append("fecha_especifica", filtroFechaEspecificaFinalizadas);
      }

      // Filtro por correo del estudiante
      if (filtroCorreoEstudianteFinalizadas.trim()) {
        params.append(
          "correo_estudiante",
          filtroCorreoEstudianteFinalizadas.trim(),
        );
      }

      // Filtro por nombre del estudiante
      if (filtroNombreEstudianteFinalizadas.trim()) {
        params.append(
          "nombre_estudiante",
          filtroNombreEstudianteFinalizadas.trim(),
        );
      }

      // Filtro por asignatura
      if (filtroAsignaturaFinalizadas) {
        params.append("asignatura_id", filtroAsignaturaFinalizadas);
      }

      // Filtros de asistencia pendiente
      if (filtroAsistenciaEstudiantePendiente) {
        params.append("asistencia_estudiante_pendiente", "true");
      }

      if (filtroAsistenciaDocentePendiente) {
        params.append("asistencia_docente_pendiente", "true");
      }

      // Construir URL final
      if (params.toString()) {
        url += `?${params.toString()}`;
      }

      console.log("URL de consulta:", url);

      const response = await fetch(url, {
        method: "GET",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Error al obtener las asesorías finalizadas");
      }

      const data = await response.json();
      // IMPORTANTE: Los datos ya vienen filtrados del backend
      setAsesoriasFinalizadas(data.asesorias);
      setFechaFiltroAsistencia(filtro);
    } catch (error) {
      console.error("Error:", error);
      mostrarMensaje("Error al cargar las asesorías finalizadas", "error");
    }
  };

  const limpiarFiltrosFinalizadas = () => {
    setFiltroFecha("");
    setFiltroFechaEspecificaFinalizadas("");
    setFiltroCorreoEstudianteFinalizadas("");
    setFiltroNombreEstudianteFinalizadas("");
    setFiltroAsignaturaFinalizadas("");
    setFiltroAsistenciaEstudiantePendiente(false);
    setFiltroAsistenciaDocentePendiente(false);
    // Cargar todas las asesorías sin filtros
    setTimeout(() => {
      obtenerAsesoriasFinalizadas();
    }, 100);
    mostrarMensaje("Filtros limpiados", "exito");
  };

  // Función para aplicar filtros
  const aplicarFiltrosFinalizadas = () => {
    // Validar que la fecha específica esté dentro del período académico si se selecciona
    if (filtroFechaEspecificaFinalizadas && periodoActivo) {
      if (
        filtroFechaEspecificaFinalizadas < periodoActivo.fecha_inicio ||
        filtroFechaEspecificaFinalizadas > periodoActivo.fecha_fin
      ) {
        mostrarMensaje(
          "La fecha debe estar dentro del período académico activo",
          "warning",
        );
        return;
      }
    }

    obtenerAsesoriasFinalizadas();
  };

  // Función para manejar el cambio de fecha específica para finalizadas
  const handleFechaEspecificaFinalizadasChange = (fecha) => {
    // Validar que la fecha esté dentro del período académico
    if (fecha && periodoActivo) {
      if (
        fecha < periodoActivo.fecha_inicio ||
        fecha > periodoActivo.fecha_fin
      ) {
        mostrarMensaje(
          "La fecha debe estar dentro del período académico activo",
          "warning",
        );
        return;
      }
    }

    setFiltroFechaEspecificaFinalizadas(fecha);
    // Limpiar filtros de fecha predeterminados
    setFiltroFecha("");
    // No llamar obtenerAsesoriasFinalizadas() aquí: el estado aún no se
    // ha actualizado (closure obsoleto). El useEffect de filtros lo maneja
    // correctamente tras el re-render.
  };

  // Función para actualizar la asistencia de una asesoría
  const actualizarAsistencia = async (asesoriaId, datos) => {
    try {
      const asesoria = asesoriasFinalizadas.find((a) => a.id === asesoriaId);
      if (!asesoria) return;

      // No enviamos `bloques` aquí: el backend preserva las asistencias ya
      // registradas en cada bloque y solo actualiza los campos generales
      // (compromisos, temas_tratados, observaciones) que vienen en `datos`.

      const response = await fetch(
        `https://api.academicadvising.online/registrar-asistencia-asesoria/${asesoriaId}/`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(datos),
        },
      );

      if (!response.ok) {
        throw new Error("Error al actualizar la asistencia");
      }

      mostrarMensaje("Compromisos actualizados correctamente", "exito");
      obtenerAsesoriasFinalizadas(fechaFiltroAsistencia);
    } catch (error) {
      console.error("Error:", error);
      mostrarMensaje("Error al registrar la asistencia", "error");
    }
  };

  const opcionesAsistencia = [
    { valor: "Pendiente", texto: "Pendiente", clase: "pending" },
    { valor: "Si asistió", texto: "Si asistió", clase: "success" },
    { valor: "No asistió", texto: "No asistió", clase: "error" },
  ];

  // Componente de selector de asistencia
  const SelectorAsistencia = ({
    valor,
    onChange,
    label,
    bloqueId,
    asesoriaId,
    tipo, // 'estudiante' o 'docente'
    disabled = false,
  }) => {
    const handleChange = async (nuevoValor) => {
      const datosActualizacion = {};

      // ✅ Mapear correctamente a los campos del modelo
      if (tipo === "estudiante") {
        datosActualizacion.asistencia_estudiante_por_docente = nuevoValor;
      } else if (tipo === "docente") {
        datosActualizacion.asistencia_docente_por_docente = nuevoValor;
      }

      console.log("DEBUG - Datos de actualización:", datosActualizacion); // Para debugging

      await actualizarAsistenciaBloque(
        asesoriaId,
        bloqueId,
        datosActualizacion,
        tipo === "estudiante" ? "asistencia_estudiante" : "asistencia_docente",
      );
    };

    return (
      <div className="docentes-asesorias-selector-asistencia">
        <label className="docentes-asesorias-selector-label">{label}:</label>
        <div className="docentes-asesorias-selector-opciones">
          {opcionesAsistencia.map((opcion) => (
            <button
              key={opcion.valor}
              className={`docentes-asesorias-selector-opcion ${opcion.clase} ${
                valor === opcion.valor ? "active" : ""
              } ${disabled ? "disabled" : ""}`}
              onClick={() => !disabled && handleChange(opcion.valor)}
              disabled={disabled}
            >
              {opcion.texto}
            </button>
          ))}
        </div>
      </div>
    );
  };

  // Modificar la función que actualiza un bloque específico
  const actualizarAsistenciaBloque = async (
    asesoriaId,
    bloqueId,
    datosActualizados,
    campo = null,
  ) => {
    try {
      // 1. Obtener el bloque actual
      const asesoriaActual = asesoriasFinalizadas.find(
        (a) => a.id === asesoriaId,
      );
      const bloqueActual = asesoriaActual?.bloques?.find(
        (b) => b.id === bloqueId,
      );
      if (!bloqueActual) {
        mostrarMensaje("Bloque no encontrado", "error");
        return;
      }

      // 2. Usar los nombres CORRECTOS de los campos del modelo
      let asistenciaEstudiante =
        datosActualizados.asistencia_estudiante_por_docente || // ✅ Campo correcto
        bloqueActual.asistencia_estudiante_por_docente ||
        "Pendiente";

      let asistenciaDocente =
        datosActualizados.asistencia_docente_por_docente || // ✅ Campo correcto
        bloqueActual.asistencia_docente_por_docente ||
        "Pendiente";

      // 3. Lógica automática: Si el docente no asistió, establecer automáticamente que el estudiante tampoco asistió
      if (asistenciaDocente === "No asistió") {
        asistenciaEstudiante = "No asistió";

        // Mostrar mensaje informativo al usuario
        if (
          datosActualizados.asistencia_estudiante_por_docente === "Si asistió"
        ) {
          mostrarMensaje(
            "Como el docente no asistió, la asistencia del estudiante se ha establecido automáticamente como 'No asistió'",
            "info",
          );
        }
      }

      // 4. Validación adicional: evitar que se establezca manualmente asistencia del estudiante si el docente no asistió
      if (
        asistenciaDocente === "No asistió" &&
        datosActualizados.asistencia_estudiante_por_docente === "Si asistió"
      ) {
        mostrarMensaje(
          "No se puede registrar asistencia del estudiante si el docente no asistió",
          "error",
        );
        return;
      }

      // 5. Preparar payload para el backend usando los nombres CORRECTOS del modelo
      const payload = {
        bloques: [
          {
            id: bloqueId,
            // ✅ Usar los nombres correctos que espera el backend
            asistencia_estudiante: asistenciaEstudiante,
            asistencia_docente: asistenciaDocente,
            temas_tratados:
              datosActualizados.temas_tratados ||
              bloqueActual.temas_tratados ||
              "",
            observaciones:
              datosActualizados.observaciones ||
              bloqueActual.observaciones ||
              "",
          },
        ],
      };

      console.log("DEBUG - Payload enviado al backend:", payload); // Para debugging

      // 6. Enviar al backend
      const response = await fetch(
        `https://api.academicadvising.online/registrar-asistencia-asesoria/${asesoriaId}/`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Error al actualizar la asistencia");
      }

      // 7. Actualizar estado local con la respuesta
      const result = await response.json();
      console.log("DEBUG - Respuesta del backend:", result); // Para debugging

      setAsesoriasFinalizadas((prev) =>
        prev.map((a) => {
          if (a.id === asesoriaId) {
            return {
              ...a,
              bloques: a.bloques.map((b) => {
                if (b.id === bloqueId) {
                  const bloqueActualizado = result.bloques?.find(
                    (rb) => rb.id === bloqueId,
                  );
                  return bloqueActualizado ? { ...b, ...bloqueActualizado } : b;
                }
                return b;
              }),
            };
          }
          return a;
        }),
      );

      const mensajesPorCampo = {
        temas_tratados: "Temas tratados actualizados correctamente",
        observaciones: "Observaciones actualizadas correctamente",
        asistencia_estudiante:
          "Asistencia del estudiante actualizada correctamente",
        asistencia_docente: "Tu asistencia actualizada correctamente",
      };
      mostrarMensaje(
        mensajesPorCampo[campo] || "Información actualizada correctamente",
        "exito",
      );
    } catch (error) {
      console.error("Error:", error);
      mostrarMensaje(
        error.message || "Error al actualizar la asistencia",
        "error",
      );
    }
  };

  const aplicarATodosBloques = async (asesoriaId, campo, valor) => {
    const asesoriaActual = asesoriasFinalizadas.find(
      (a) => a.id === asesoriaId,
    );
    if (
      !asesoriaActual ||
      !asesoriaActual.bloques ||
      asesoriaActual.bloques.length <= 1
    )
      return;

    try {
      const camposRestringidos = [
        "asistencia_estudiante",
        "temas_tratados",
        "observaciones",
      ];
      let bloquesSaltados = 0;

      const bloques = asesoriaActual.bloques.map((b) => {
        const asistenciaDocente =
          campo === "asistencia_docente"
            ? valor
            : b.asistencia_docente_por_docente || "Pendiente";
        const esteBloqueNoAsistio = asistenciaDocente === "No asistió";

        // Si este bloque tiene docente "No asistió", no se aplica el valor
        // a ningún campo restringido (regla de integridad por bloque)
        if (esteBloqueNoAsistio && camposRestringidos.includes(campo)) {
          bloquesSaltados += 1;
          return {
            id: b.id,
            asistencia_docente: asistenciaDocente,
            asistencia_estudiante: "No asistió",
            temas_tratados: b.temas_tratados || "",
            observaciones: b.observaciones || "",
          };
        }

        const asistenciaEstudiante =
          campo === "asistencia_estudiante"
            ? valor
            : esteBloqueNoAsistio
              ? "No asistió"
              : b.asistencia_estudiante_por_docente || "Pendiente";

        return {
          id: b.id,
          asistencia_docente: asistenciaDocente,
          asistencia_estudiante: asistenciaEstudiante,
          temas_tratados:
            campo === "temas_tratados" ? valor : b.temas_tratados || "",
          observaciones:
            campo === "observaciones" ? valor : b.observaciones || "",
        };
      });

      const response = await fetch(
        `https://api.academicadvising.online/registrar-asistencia-asesoria/${asesoriaId}/`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ bloques }),
        },
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.error || "Error al aplicar a todos los bloques",
        );
      }

      const result = await response.json();

      setAsesoriasFinalizadas((prev) =>
        prev.map((a) => {
          if (a.id === asesoriaId) {
            return {
              ...a,
              bloques: a.bloques.map((b) => {
                const bloqueActualizado = result.bloques?.find(
                  (rb) => rb.id === b.id,
                );
                return bloqueActualizado ? { ...b, ...bloqueActualizado } : b;
              }),
            };
          }
          return a;
        }),
      );

      const nombreCampo = {
        temas_tratados: "Temas tratados",
        observaciones: "Observaciones",
        asistencia_docente: "Asistencia del docente",
        asistencia_estudiante: "Asistencia del estudiante",
      };
      const mensajeExito =
        bloquesSaltados > 0
          ? `${nombreCampo[campo] || "Valor"} aplicado. ${bloquesSaltados} bloque${bloquesSaltados > 1 ? "s" : ""} omitido${bloquesSaltados > 1 ? "s" : ""} porque el docente no asistió.`
          : `${nombreCampo[campo] || "Valor"} aplicado a todos los bloques correctamente`;
      mostrarMensaje(mensajeExito, "exito");
    } catch (error) {
      console.error("Error:", error);
      mostrarMensaje(
        error.message || "Error al aplicar a todos los bloques",
        "error",
      );
    }
  };

  // 3. Componente para renderizar un bloque individual de asesoría
  const BloqueAsistencia = ({ bloque, asesoriaId, actualizar, esUnico }) => {
    const [asistio, setAsistio] = useState(bloque.asistio || false);
    const [temasTratados, setTemasTratados] = useState(
      bloque.temas_tratados || "",
    );
    const [observaciones, setObservaciones] = useState(
      bloque.observaciones || "",
    );

    const handleChange = async (field, value) => {
      let newAsistio = asistio;
      let newTemas = temasTratados;
      let newObs = observaciones;

      if (field === "asistio") {
        newAsistio = value;
        setAsistio(value);
      } else if (field === "temasTratados") {
        newTemas = value;
        setTemasTratados(value);
      } else if (field === "observaciones") {
        newObs = value;
        setObservaciones(value);
      }

      await actualizar(asesoriaId, bloque.id, newAsistio, newTemas, newObs);
    };

    return (
      <div className="docentes-asesorias-bloque-card">
        <div className="docentes-asesorias-bloque-header">
          {!esUnico && ( // Solo mostrar fecha/hora si no es único (para evitar duplicados)
            <div className="docentes-asesorias-bloque-fecha">
              <Calendar size={14} />
              <span>{formatFecha(bloque.fecha)}</span>
              <Clock size={14} />
              <span>
                {formatearHorario(bloque.hora_inicio)} -{" "}
                {formatearHorario(bloque.hora_fin)}
              </span>
            </div>
          )}
          <div className="docentes-asesorias-bloque-switch">
            <label className="docentes-asesorias-asistencia-switch-label">
              <input
                type="checkbox"
                checked={asistio}
                onChange={(e) => handleChange("asistio", e.target.checked)}
              />
              <span className="docentes-asesorias-asistencia-slider"></span>
            </label>
            <span className="docentes-asesorias-asistencia-switch-text">
              {esUnico ? "Asistió a la asesoría" : "Asistió a este bloque"}
            </span>
          </div>
        </div>

        <div className="docentes-asesorias-bloque-content">
          <div className="docentes-asesorias-bloque-form-field">
            <div className="docentes-asesorias-tab-header">
              <FileText size={16} />
              <label>
                {esUnico ? "Temas tratados:" : "Temas tratados en este bloque:"}
              </label>
            </div>
            <textarea
              value={temasTratados}
              onChange={(e) => setTemasTratados(e.target.value)}
              onBlur={(e) => handleChange("temasTratados", e.target.value)}
              placeholder={
                esUnico
                  ? "Describe los temas tratados en la asesoría"
                  : "Describe los temas tratados en este bloque"
              }
              rows="2"
              className="docentes-asesorias-asistencia-textarea"
            />
          </div>

          <div className="docentes-asesorias-bloque-form-field">
            <div className="docentes-asesorias-tab-header">
              <Eye size={16} />
              <label>
                {esUnico ? "Observaciones:" : "Observaciones para este bloque:"}
              </label>
            </div>
            <textarea
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              onBlur={(e) => handleChange("observaciones", e.target.value)}
              placeholder={
                esUnico
                  ? "Observaciones adicionales"
                  : "Observaciones adicionales de este bloque"
              }
              rows="2"
              className="docentes-asesorias-asistencia-textarea"
            />
          </div>
        </div>
      </div>
    );
  };

  const handleSectionClick = async (section) => {
    // Determinar si vamos a activar o desactivar la sección
    const activatingSection = activeSection !== section;

    if (section === "estudiantes-asesorias" && activeSection !== section) {
      obtenerAsesoriasEstudiantes();
      if (asesoriasView === "asistencia") {
        obtenerAsesoriasFinalizadas();
      }
    }

    // Si está activando la sección registrar-horario
    if (section === "registrar-horario" && activatingSection) {
      try {
        const tienePermiso = await verificarPermisoCrearHorarios();
        if (!tienePermiso) {
          mostrarMensaje("No tienes permiso para registrar horarios", "error");
          return;
        } else {
          mostrarMensaje(
            "¡Ahora tienes permiso para registrar horarios!",
            "exito",
          );
        }
      } catch (e) {
        mostrarMensaje("Error al verificar permisos", "error");
        return;
      }
    }

    obtenerPeriodoVigente();
    setActiveSection(activeSection === section ? "" : section);
    setShowPerfil(false);
    setShowCambiarClave(false);
    // Scroll to top of content area when switching sections
    window.scrollTo(0, 0);
  };

  const toggleUserMenu = (e) => {
    e.stopPropagation();
    verificarPermisoCrearHorarios();
    setShowMobileMenu(false);
    setShowUserMenu(!showUserMenu);
  };
  useEffect(() => {
    const obtenerDatosIniciales = async () => {
      try {
        await obtenerAsesoriasFinalizadas(fechaFiltroAsistencia);
      } catch (error) {
        console.error("Error cargando asesorías:", error);
      }
    };

    obtenerDatosIniciales();
  }, [fechaFiltroAsistencia]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showUserMenu) {
        setShowUserMenu(false);
        setShowPerfil(false);
        setShowCambiarClave(false);
        setActiveSection("");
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

    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, [showUserMenu]);

  const handleMobileNavClick = (section) => {
    setShowMobileMenu(false);
    handleSectionClick(section);
  };

  // Función para obtener las asesorías con estudiantes inscritos
  // Función para obtener las asesorías con estudiantes inscritos
  const obtenerAsesoriasEstudiantes = async (fecha = null) => {
    try {
      let url =
        "https://api.academicadvising.online/asesorias-programadas-docente/";

      if (fecha) {
        url += `?fecha=${fecha}`;
      }

      console.log("Consultando URL:", url);

      const response = await fetch(url, {
        method: "GET",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Error al obtener las asesorías");
      }

      const data = await response.json();
      console.log("Datos recibidos:", data);

      // IMPORTANTE: Los datos ya vienen filtrados del backend, no necesitamos filtrar aquí
      setAsesoriasEstudiantes(data.asesorias);
    } catch (error) {
      console.error("Error al cargar los estudiantes inscritos:", error);
    }
  };

  // Función para formatear una fecha como YYYY-MM-DD
  const formatearFechaParaAPI = (fecha) => {
    const año = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");
    return `${año}-${mes}-${dia}`;
  };

  // Función para manejar el cambio de filtro de fecha (modificada)
  const handleFiltroFechaChange = (nuevoFiltro) => {
    setFiltroFecha(nuevoFiltro);
    // Limpiar fecha específica cuando se selecciona un filtro predeterminado
    setFiltroFechaEspecifica("");

    if (nuevoFiltro === "hoy") {
      const fechaHoy = new Date();
      // Para asesorías finalizadas, llamar con el filtro específico
      if (asesoriasView === "asistencia") {
        obtenerAsesoriasFinalizadas("hoy");
      } else {
        obtenerAsesoriasEstudiantes(formatearFechaParaAPI(fechaHoy));
      }
    } else if (nuevoFiltro) {
      // Para otros filtros predeterminados
      if (asesoriasView === "asistencia") {
        obtenerAsesoriasFinalizadas(nuevoFiltro);
      } else {
        obtenerAsesoriasEstudiantes();
      }
    } else {
      // Sin filtro
      if (asesoriasView === "asistencia") {
        obtenerAsesoriasFinalizadas();
      } else {
        obtenerAsesoriasEstudiantes();
      }
    }
  };

  // Nueva función para manejar el cambio de fecha específica
  const handleFechaEspecificaChange = (fecha) => {
    // Validar que la fecha no sea anterior a hoy
    if (fecha) {
      const hoy = new Date();
      const fechaHoy = formatearFechaParaAPI(hoy);

      if (fecha < fechaHoy) {
        mostrarMensaje(
          "No se pueden seleccionar fechas anteriores a hoy",
          "warning",
        );
        return;
      }

      // Validar que esté dentro del período académico
      if (periodoActivo) {
        if (
          fecha < periodoActivo.fecha_inicio ||
          fecha > periodoActivo.fecha_fin
        ) {
          mostrarMensaje(
            "La fecha debe estar dentro del período académico activo",
            "warning",
          );
          return;
        }
      }
    }

    setFiltroFechaEspecifica(fecha);
    // Limpiar filtros de fecha predeterminados
    setFiltroFecha("");

    if (fecha) {
      obtenerAsesoriasEstudiantes(fecha);
    } else {
      obtenerAsesoriasEstudiantes();
    }
  };

  // Función para formatear fecha
  const formatFecha = (fechaStr) => {
    if (!fechaStr) return "";
    const fecha = new Date(fechaStr);
    const options = {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    };
    return fecha.toLocaleDateString("es-ES", { ...options, timeZone: "UTC" });
  };
  {
    /* Función para formatear la fecha */
  }
  const formatearFecha = (fechaStr) => {
    if (!fechaStr) return "";

    // Crear un objeto Date con la fecha recibida
    const fechaUTC = new Date(fechaStr);

    // Ajustar la zona horaria restando 5 horas
    const fechaLocal = new Date(fechaUTC.getTime() - 5 * 60 * 60 * 1000);

    // Array con los nombres de los meses en español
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

    // Obtener los componentes de la fecha ajustada
    const dia = fechaLocal.getDate();
    const mes = meses[fechaLocal.getMonth()];
    const año = fechaLocal.getFullYear();

    // Obtener la hora en formato 12 horas
    let hora = fechaLocal.getHours();
    const minutos = fechaLocal.getMinutes().toString().padStart(2, "0");
    const ampm = hora >= 12 ? "pm" : "am";

    // Ajustar la hora al formato de 12 horas
    hora = hora % 12;
    hora = hora ? hora : 12; // Si es 0, cambiarlo a 12

    // Construir el string formateado
    return `${mes} ${dia} ${año} ${hora}:${minutos} ${ampm}`;
  };
  // Función para convertir horario a formato am/pm
  const formatearHorario = (hora) => {
    if (!hora) return "";

    const [horaStr, minutosStr] = hora.split(":");
    let horas = parseInt(horaStr, 10);
    const minutos = minutosStr || "00";
    const ampm = horas >= 12 ? "pm" : "am";
    horas = horas % 12;
    horas = horas ? horas : 12; // las 0 horas deben ser 12 en formato 12h

    return `${horas}:${minutos} ${ampm}`;
  };
  // Función dedicada para actualizar manualmente los permisos
  const actualizarPermisos = async () => {
    mostrarMensaje("Verificando permisos...", "info");
    const tienePermiso = await verificarPermisoCrearHorarios();
    if (tienePermiso) {
      mostrarMensaje("¡Tienes permiso para registrar horarios!", "exito");
    } else {
      mostrarMensaje("No tienes permiso para registrar horarios", "error");
    }
  };

  // ── Festivos ────────────────────────────────────────────────────────────────

  /**
   * Descarga los festivos de Colombia para un año dado desde la API pública
   * de Nager.Date. Retorna un Set de strings "YYYY-MM-DD".
   */
  const obtenerFestivosColombiaFrontend = async (año) => {
    try {
      const res = await fetch(
        `https://date.nager.at/api/v3/PublicHolidays/${año}/CO`,
      );
      if (!res.ok) return new Set();
      const data = await res.json();
      return new Set(data.map((f) => f.date)); // "YYYY-MM-DD"
    } catch {
      return new Set();
    }
  };

  /**
   * Retorna true si la fecha (string "YYYY-MM-DD") es festivo en Colombia.
   * Acepta opcionalmente un Set ya cargado para evitar llamadas repetidas.
   */
  const esFestivoFrontend = async (fechaStr, festivosSet = null) => {
    const año = parseInt(fechaStr.split("-")[0], 10);
    const festivos =
      festivosSet ?? (await obtenerFestivosColombiaFrontend(año));
    return festivos.has(fechaStr);
  };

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

    // Corregir las 5 horas de desfase manualmente
    dateObj.setHours(dateObj.getHours() - 5);

    const nombreDiaSemana = diasSemana[dateObj.getDay()];
    const nombreMes = meses[dateObj.getMonth()];
    const dia = dateObj.getDate();
    const anio = dateObj.getFullYear();

    let horas = dateObj.getHours();
    const minutos = dateObj.getMinutes();

    // Determinar AM/PM y convertir a formato 12 horas
    const esPM = horas >= 12;
    if (horas > 12) {
      horas = horas - 12;
    } else if (horas === 0) {
      horas = 12;
    }

    // Formato para mostrar minutos solo si no son cero
    const minutosFormato =
      minutos > 0 ? `:${minutos.toString().padStart(2, "0")}` : "";
    const periodo = esPM ? "pm" : "am";

    return `${nombreDiaSemana}, ${dia} de ${nombreMes} de ${anio}, ${horas}${minutosFormato}${periodo}`;
  }

  // Formatea una fecha local (ya en hora Colombia) sin restar zona horaria
  function formatearFechaLocal(fecha) {
    if (!fecha) return "";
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
    return `${nombreDiaSemana}, ${dia} de ${nombreMes} de ${anio}, ${horas}${minutosFormato}${esPM ? "pm" : "am"}`;
  }

  // Nueva función para manejar filtros de fecha en asesorías pendientes
  const handleFiltroFechaPendientesChange = (nuevoFiltro) => {
    setFiltroFechaPendientes(nuevoFiltro);
    setFiltroFechaEspecificaPendientes("");

    // Aplicar el filtro directamente llamando al backend
    if (nuevoFiltro === "hoy") {
      const fechaHoy = new Date();
      obtenerAsesoriasEstudiantes(formatearFechaParaAPI(fechaHoy));
    } else if (nuevoFiltro) {
      // Para otros filtros, llamar sin fecha específica y dejar que el frontend filtre
      obtenerAsesoriasEstudiantes();
    } else {
      // Si no hay filtro, obtener todas
      obtenerAsesoriasEstudiantes();
    }
  };

  // Nueva función para manejar fecha específica en asesorías pendientes
  const handleFechaEspecificaPendientesChange = (fecha) => {
    if (fecha) {
      const hoy = new Date();
      const fechaHoy = formatearFechaParaAPI(hoy);

      if (fecha < fechaHoy) {
        mostrarMensaje(
          "No se pueden seleccionar fechas anteriores a hoy",
          "warning",
        );
        return;
      }

      if (periodoActivo) {
        if (
          fecha < periodoActivo.fecha_inicio ||
          fecha > periodoActivo.fecha_fin
        ) {
          mostrarMensaje(
            "La fecha debe estar dentro del período académico activo",
            "warning",
          );
          return;
        }
      }
    }

    setFiltroFechaEspecificaPendientes(fecha);
    setFiltroFechaPendientes("");

    if (fecha) {
      obtenerAsesoriasEstudiantes(fecha);
    } else {
      obtenerAsesoriasEstudiantes();
    }
  };

  // Función mejorada para filtrar asesorías
  const filtrarAsesorias = (asesorias, seccion = "pendientes") => {
    if (!asesorias || asesorias.length === 0) return [];

    let asesoriasFiltradas = [...asesorias];

    // Usar diferentes variables según la sección
    const filtroFechaActual =
      seccion === "pendientes" ? filtroFechaPendientes : filtroFecha;
    const filtroFechaEspecificaActual =
      seccion === "pendientes"
        ? filtroFechaEspecificaPendientes
        : filtroFechaEspecificaFinalizadas;
    const filtroCorreoActual =
      seccion === "pendientes"
        ? filtroCorreoEstudiantePendientes
        : filtroCorreoEstudianteFinalizadas;

    // IMPORTANTE: Si hay una fecha específica, el backend ya filtró por fecha
    // Solo aplicamos filtros adicionales del frontend

    // Filtro por correo de estudiante (solo frontend)
    if (filtroCorreoActual && filtroCorreoActual.trim()) {
      const q = filtroCorreoActual.toLowerCase().trim();
      asesoriasFiltradas = asesoriasFiltradas.filter((asesoria) => {
        const participantes =
          asesoria.es_grupal && asesoria.participantes?.length
            ? asesoria.participantes
            : asesoria.estudiante
              ? [asesoria.estudiante]
              : [];
        return participantes.some(
          (p) =>
            (p.correo || p.correo || "").toLowerCase().includes(q) ||
            (p.nombre_usuario || p.nombre || "").toLowerCase().includes(q),
        );
      });
    }

    // CORREGIDO: Solo aplicar filtros de fecha predeterminados si NO hay fecha específica
    // y si NO estamos usando los filtros del backend (que ya vienen filtrados)
    if (
      !filtroFechaEspecificaActual &&
      filtroFechaActual &&
      seccion === "pendientes"
    ) {
      const hoy = new Date();
      const hoyUTC = new Date(
        Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()),
      );

      const diaSemana = hoy.getDay();
      const inicioSemana = new Date(hoyUTC);
      inicioSemana.setUTCDate(hoyUTC.getUTCDate() - diaSemana);

      const finSemana = new Date(inicioSemana);
      finSemana.setUTCDate(inicioSemana.getUTCDate() + 6);

      const inicioMes = new Date(
        Date.UTC(hoy.getFullYear(), hoy.getMonth(), 1),
      );
      const finMes = new Date(
        Date.UTC(hoy.getFullYear(), hoy.getMonth() + 1, 0),
      );

      // CORREGIDO: Usar la fecha del primer bloque para la comparación
      asesoriasFiltradas = asesoriasFiltradas.filter((asesoria) => {
        // Usar fecha_inicio si existe, sino usar fecha
        const fechaStr = asesoria.fecha_inicio || asesoria.fecha;
        const fechaParts = fechaStr.split("-");
        const fechaAsesoria = new Date(
          Date.UTC(
            parseInt(fechaParts[0]),
            parseInt(fechaParts[1]) - 1,
            parseInt(fechaParts[2]),
          ),
        );

        switch (filtroFechaActual) {
          case "hoy":
            return fechaAsesoria.getTime() === hoyUTC.getTime();
          case "semana":
            return fechaAsesoria >= inicioSemana && fechaAsesoria <= finSemana;
          case "mes":
            return fechaAsesoria >= inicioMes && fechaAsesoria <= finMes;
          case "futuras":
            return fechaAsesoria > hoyUTC;
          case "pasadas":
            return fechaAsesoria < hoyUTC;
          default:
            return true;
        }
      });
    }

    return asesoriasFiltradas;
  };
  // Añadir esta función para obtener las asignaturas del docente
  const obtenerAsignaturas = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/obtener-asignaturas-docente/",
        {
          credentials: "include",
        },
      );
      if (!response.ok)
        throw new Error("No se pudieron obtener las asignaturas");
      const data = await response.json();
      setAsignaturas(data.asignaturas);
    } catch (error) {
      console.error("Error al obtener asignaturas:", error);
    }
  };

  // Añadir esta llamada al useEffect inicial
  useEffect(() => {
    obtenerPeriodoVigente();
    verificarPermisoCrearHorarios();
    obtenerAsignaturas(); // Añadir esta línea

    // El resto del código existente...
  }, []);

  // Añadir esta función para exportar el historial
  const exportarHistorial = async () => {
    try {
      setCargandoExportacion(true);

      // Construir la URL con los parámetros de filtro
      let url =
        "https://api.academicadvising.online/exportar-historial-asesorias/?";

      if (fechaInicioFiltro) {
        url += `fecha_inicio=${fechaInicioFiltro}&`;
      }

      if (fechaFinFiltro) {
        url += `fecha_fin=${fechaFinFiltro}&`;
      }

      if (asignaturaFiltro) {
        url += `asignatura_id=${asignaturaFiltro}&`;
      }

      if (estadoFiltroHistorial) {
        url += `estado_asesoria=${encodeURIComponent(estadoFiltroHistorial)}&`;
      }

      // Modificación: Revisar y aplicar correctamente los filtros de asistencia
      if (estadoAsistioFiltro && !estadoNoAsistioFiltro) {
        url += `estado=asistio&`;
      } else if (!estadoAsistioFiltro && estadoNoAsistioFiltro) {
        url += `estado=no_asistio&`;
      } else if (!estadoAsistioFiltro && !estadoNoAsistioFiltro) {
        mostrarMensaje(
          "Seleccione al menos un estado de asistencia para exportar",
          "error",
        );
        setCargandoExportacion(false);
        return;
      }
      // Si ambos están seleccionados, no se aplica filtro de asistencia

      // Realizar la solicitud para exportar
      const response = await fetch(url, {
        method: "GET",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Error al exportar el historial");
      }

      // Obtener el blob del archivo Excel
      const blob = await response.blob();

      // Crear un enlace para descargar el archivo
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;

      // Obtener el nombre del archivo desde los headers o usar uno predeterminado
      const contentDisposition = response.headers.get("Content-Disposition");
      let filename = "Historial_Asesorias.xlsx";

      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename="(.+)"/);
        if (filenameMatch && filenameMatch[1]) {
          filename = filenameMatch[1];
        }
      }

      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();

      mostrarMensaje("Historial exportado correctamente", "exito");
    } catch (error) {
      console.error("Error al exportar historial:", error);
      mostrarMensaje("Error al exportar el historial", "error");
    } finally {
      setCargandoExportacion(false);
    }
  };

  const generarReporteWord = async () => {
    try {
      setCargandoReporte(true);

      // Construir URL base idéntica a la original
      let url =
        "https://api.academicadvising.online/generar-reporte-asesoria-propio/?";

      // Aplicar periodo activo como base
      const periodoActivoData = periodoActivo;
      if (periodoActivoData) {
        url += `periodo=${periodoActivoData.codigo}&`;
        url += `fecha_inicio=${periodoActivoData.fecha_inicio}&`;
        url += `fecha_fin=${periodoActivoData.fecha_fin}&`;
      }

      // Filtros opcionales del usuario (misma lógica original)
      if (fechaInicioFiltro && periodoActivo) {
        const fechaInicioPeriodo = new Date(periodoActivo.fecha_inicio);
        const fechaInicioUsuario = new Date(fechaInicioFiltro);
        if (fechaInicioUsuario >= fechaInicioPeriodo) {
          url += `fecha_inicio=${fechaInicioFiltro}&`;
        }
      }

      if (fechaFinFiltro && periodoActivo) {
        const fechaFinPeriodo = new Date(periodoActivo.fecha_fin);
        const fechaFinUsuario = new Date(fechaFinFiltro);
        if (fechaFinUsuario <= fechaFinPeriodo) {
          url += `fecha_fin=${fechaFinFiltro}&`;
        }
      }

      if (asignaturaFiltro) {
        url += `asignatura_id=${asignaturaFiltro}&`;
      }

      if (estadoFiltroHistorial) {
        url += `estado_asesoria=${encodeURIComponent(estadoFiltroHistorial)}&`;
      }

      // Filtros de asistencia (misma lógica original)
      if (estadoAsistioFiltro && !estadoNoAsistioFiltro) {
        url += `estado=asistio&`;
      } else if (!estadoAsistioFiltro && estadoNoAsistioFiltro) {
        url += `estado=no_asistio&`;
      } else if (!estadoAsistioFiltro && !estadoNoAsistioFiltro) {
        mostrarMensaje(
          "Seleccione al menos un estado de asistencia para generar el reporte",
          "error",
        );
        setCargandoReporte(false);
        return;
      }

      const response = await fetch(url, {
        method: "GET",
        credentials: "include",
      });

      if (!response.ok) {
        const errorData = await response.text();
        throw new Error(errorData || "Error al generar el reporte");
      }

      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;

      // ── Detectar tipo de archivo por Content-Type ────────────────────────
      //    El backend envía .docx o .zip según el contenido encontrado.
      const contentType = response.headers.get("Content-Type") || "";
      const contentDisposition =
        response.headers.get("Content-Disposition") || "";

      let filename = "Reporte_Asesorias.docx"; // fallback

      // Intentar extraer nombre del header Content-Disposition
      const filenameMatch = contentDisposition.match(/filename="(.+)"/);
      if (filenameMatch && filenameMatch[1]) {
        filename = filenameMatch[1];
      } else if (contentType.includes("zip")) {
        // Si es zip pero no trajo nombre, construir uno genérico
        filename = "Reportes_Asesorias.zip";
      }

      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);

      // Mensaje informativo según el tipo de archivo descargado
      if (filename.endsWith(".zip")) {
        mostrarMensaje(
          "Reportes generados y descargados en un archivo .zip",
          "exito",
        );
      } else {
        mostrarMensaje("Reporte generado y descargado correctamente", "exito");
      }
    } catch (error) {
      console.error("Error al generar reporte:", error);
      mostrarMensaje(error.message || "Error al generar el reporte", "error");
    } finally {
      setCargandoReporte(false);
    }
  };

  // Función para obtener la fecha actual en formato YYYY-MM-DD
  const obtenerFechaActual = () => {
    const hoy = new Date();
    return hoy.toISOString().split("T")[0];
  };

  // Función para validar el rango de fechas
  const validarRangoFechas = (fechaInicio, fechaFin) => {
    if (fechaInicio && fechaFin) {
      const inicio = new Date(fechaInicio);
      const fin = new Date(fechaFin);

      if (inicio > fin) {
        mostrarMensaje(
          "La fecha de inicio no puede ser mayor que la fecha final",
          "error",
        );
        return false;
      }
    }
    return true;
  };

  // Añadir esta función para cargar el historial de asesorías
  const cargarHistorialAsesorias = async (
    pagina = 1,
    aplicarFiltros = false,
  ) => {
    try {
      setCargandoHistorial(true);

      // Construir la URL con los parámetros de paginación y filtros
      let url = `https://api.academicadvising.online/historial-asesorias/?pagina=${pagina}&items_por_pagina=${itemsPorPagina}`;

      // Añadir filtros si están aplicados
      if (aplicarFiltros) {
        if (fechaInicioFiltro) {
          url += `&fecha_inicio=${fechaInicioFiltro}`;
        }

        if (fechaFinFiltro) {
          url += `&fecha_fin=${fechaFinFiltro}`;
        }

        if (asignaturaFiltro) {
          url += `&asignatura_id=${asignaturaFiltro}`;
        }

        if (estadoFiltroHistorial) {
          url += `&estado=${encodeURIComponent(estadoFiltroHistorial)}`;
        }

        // Actualizar el manejo de filtros de asistencia usando los nuevos estados
        if (estadoAsistioFiltro && !estadoNoAsistioFiltro) {
          url += `&asistio=Si asistió`;
        } else if (!estadoAsistioFiltro && estadoNoAsistioFiltro) {
          url += `&asistio=No asistió`;
        } else if (!estadoAsistioFiltro && !estadoNoAsistioFiltro) {
          setHistorialAsesorias([]);
          setTotalPaginas(1);
          setTotalAsesorias(0);
          mostrarMensaje(
            "Seleccione al menos un estado de asistencia",
            "error",
          );
          setCargandoHistorial(false);
          return;
        }
        // Si ambos están seleccionados, no se aplica filtro específico
      }

      const response = await fetch(url, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Error al cargar el historial de asesorías");
      }

      const data = await response.json();

      setHistorialAsesorias(data.asesorias);
      setPaginaActual(data.paginacion.pagina_actual);
      setTotalPaginas(data.paginacion.total_paginas);
      setTotalAsesorias(data.paginacion.total);

      if (aplicarFiltros) {
        setFiltrosAplicados(true);
        mostrarMensaje("Filtros aplicados correctamente", "exito");
      }
    } catch (error) {
      console.error("Error al cargar historial:", error);
      mostrarMensaje("Error al cargar el historial de asesorías", "error");
    } finally {
      setCargandoHistorial(false);
    }
  };
  // Añadir esta función para aplicar los filtros
  const aplicarFiltros = () => {
    // Validar rango de fechas antes de aplicar filtros
    if (!validarRangoFechas(fechaInicioFiltro, fechaFinFiltro)) {
      return;
    }
    cargarHistorialAsesorias(1, true);
  };

  // Función para manejar el cambio de fecha de inicio
  const manejarCambioFechaInicio = (nuevaFecha) => {
    setFechaInicioFiltro(nuevaFecha);
    // Validar en tiempo real si hay una fecha final seleccionada
    if (fechaFinFiltro) {
      validarRangoFechas(nuevaFecha, fechaFinFiltro);
    }
  };

  // Función para manejar el cambio de fecha final
  const manejarCambioFechaFin = (nuevaFecha) => {
    setFechaFinFiltro(nuevaFecha);
    // Validar en tiempo real si hay una fecha de inicio seleccionada
    if (fechaInicioFiltro) {
      validarRangoFechas(fechaInicioFiltro, nuevaFecha);
    }
  };

  // Modificar la función limpiarFiltros para restablecer las fechas del período
  const limpiarFiltros = () => {
    setFechaInicioFiltro(fechaInicioPeriodo);
    setFechaFinFiltro(fechaFinPeriodo);
    setAsignaturaFiltro("");
    setEstadoAsistioFiltro(true);
    setEstadoNoAsistioFiltro(true);
    setEstadoFiltroHistorial("");
    setFiltrosAplicados(false);
    cargarHistorialAsesorias(1, false);
    //setFiltroFecha("");
    //setFiltroFechaEspecifica("");
    //setFiltroCorreoEstudiante("");
    //obtenerAsesoriasEstudiantes();
    mostrarMensaje("Filtros limpiados", "exito");
  };

  const limpiarFiltrosPendientes = () => {
    setFiltroFecha("");
    setFiltroFechaPendientes("");
    setFiltroFechaEspecificaPendientes("");
    setFiltroCorreoEstudiantePendientes("");
    obtenerAsesoriasEstudiantes();
    mostrarMensaje("Filtros limpiados", "exito");
  };

  // Función para obtener las fechas mínima y máxima del período activo
  const obtenerRangoFechasPeriodo = () => {
    if (!periodoActivo) return { min: null, max: null };

    // Obtener fecha de hoy en formato YYYY-MM-DD
    const hoy = new Date();
    const fechaHoy = formatearFechaParaAPI(hoy);

    // La fecha mínima es el mayor entre hoy y el inicio del período
    const fechaInicioPeriodo = periodoActivo.fecha_inicio;
    const fechaMinima =
      fechaHoy > fechaInicioPeriodo ? fechaHoy : fechaInicioPeriodo;

    return {
      min: fechaMinima,
      max: periodoActivo.fecha_fin,
    };
  };

  // Añadir función para cambiar de página
  const cambiarPagina = (nuevaPagina) => {
    cargarHistorialAsesorias(nuevaPagina, filtrosAplicados);
  };

  // useEffect para obtener el periodo activo al cargar el componente
  useEffect(() => {
    const cargarPeriodoActivo = async () => {
      const periodo = await obtenerPeriodoVigente();
      if (periodo) {
        setPeriodoActivo(periodo);
      }
    };
    cargarPeriodoActivo();
  }, []);

  // Modificar el useEffect para cargar el período y historial cuando se seleccione la sección
  useEffect(() => {
    if (activeSection === "historial") {
      const inicializar = async () => {
        await obtenerPeriodoVigente();
        cargarHistorialAsesorias();
      };
      inicializar();
    }
  }, [activeSection]);

  useEffect(() => {
    // Cargar datos iniciales
    obtenerAsesoriasEstudiantes();

    // Opcional: Configurar un intervalo para refrescar datos periódicamente
    const intervalo = setInterval(() => {
      // Mantener el mismo filtro que esté activo
      if (filtroFecha === "hoy") {
        const fechaHoy = new Date();
        obtenerAsesoriasEstudiantes(formatearFechaParaAPI(fechaHoy));
      } else {
        obtenerAsesoriasEstudiantes();
      }
    }, 300000); // Cada 5 minutos

    // Limpiar el intervalo al desmontar
    return () => clearInterval(intervalo);
  }, []); // Dependencias vacías para ejecutarse solo al montar
  // Función para ver detalles de una asesoría específica
  const verDetallesAsesoria = async (asesoriaId) => {
    try {
      setCargandoDetalles(true);

      // Buscar la asesoría en los datos ya cargados
      const asesoria = historialAsesorias.find((a) => a.id === asesoriaId);

      if (asesoria) {
        setAsesoriaSeleccionada(asesoria);
        setMostrarModalDetalles(true);
      } else {
        // Si por alguna razón no está en el historial actual, cargarla desde el backend
        const response = await fetch(
          `https://api.academicadvising.online/obtener-asesoria/${asesoriaId}/`,
          {
            credentials: "include",
          },
        );

        if (!response.ok) {
          throw new Error("Error al cargar los detalles de la asesoría");
        }

        const data = await response.json();
        setAsesoriaSeleccionada(data);
        setMostrarModalDetalles(true);
      }
    } catch (error) {
      console.error("Error al cargar detalles:", error);
      mostrarMensaje("Error al cargar los detalles de la asesoría", "error");
    } finally {
      setCargandoDetalles(false);
    }
  };

  // Función auxiliar para formatear estados de asistencia
  const formatearEstadoAsistencia = (estado) => {
    switch (estado) {
      case "Si asistió":
        return { texto: "Sí asistió", color: "asistio", icon: CheckCircle };
      case "No asistió":
        return { texto: "No asistió", color: "no-asistio", icon: UserX };
      case "Pendiente":
        return { texto: "Pendiente", color: "pendiente", icon: Clock };
      default:
        return { texto: estado, color: "pendiente", icon: Clock };
    }
  };

  // Función auxiliar para mostrar conflictos de asistencia
  const mostrarConflictoAsistencia = (bloque) => {
    if (bloque.conflicto_asistencia) {
      return (
        <span className="docente-conflicto-chip">
          <AlertTriangle size={13} />
          Conflicto en registro de asistencia
        </span>
      );
    }
    return null;
  };

  // === FUNCIONES DE CANCELACIÓN DE BLOQUES ===
  const obtenerCancelaciones = async () => {
    try {
      setCargandoCancelaciones(true);
      const response = await fetch(
        "https://api.academicadvising.online/listar-cancelaciones-docente/",
        { credentials: "include" },
      );
      if (!response.ok) throw new Error("Error al obtener cancelaciones");
      const data = await response.json();
      setCancelaciones(data.cancelaciones);
    } catch (error) {
      console.error("Error:", error);
      mostrarMensaje("Error al cargar las cancelaciones", "error");
    } finally {
      setCargandoCancelaciones(false);
    }
  };

  const handleCancelarBloque = async () => {
    if (enviandoCancelacion) return;
    setMensajeModal({ texto: "", tipo: "" });

    const { fecha, hora_inicio, hora_fin, motivo, descripcion } =
      cancelacionForm;

    // ── Validación 1: campos obligatorios ──────────────────────────────────
    if (!fecha || !hora_inicio || !hora_fin) {
      setMensajeModal({
        texto:
          "Completa todos los campos requeridos (fecha, hora inicio y hora fin).",
        tipo: "error",
      });
      return;
    }

    // ── Calcular minutos de las horas ──────────────────────────────────────
    const [hIni, mIni] = hora_inicio.split(":").map(Number);
    const [hFin, mFin] = hora_fin.split(":").map(Number);
    const minIni = hIni * 60 + mIni;
    const minFin = hFin * 60 + mFin;

    // ── Validación: rango entre 07:00 y 20:00 ─────────────────────────────
    if (minIni < 7 * 60 || minFin > 20 * 60) {
      setMensajeModal({
        texto: "El rango horario debe estar entre las 7:00 AM y las 8:00 PM.",
        tipo: "error",
      });
      return;
    }

    // ── Validación: inicio < fin ───────────────────────────────────────────
    if (minIni >= minFin) {
      setMensajeModal({
        texto: "La hora de inicio debe ser anterior a la hora de fin.",
        tipo: "error",
      });
      return;
    }

    // ── Validación: múltiplos de 15 minutos ───────────────────────────────
    if (mIni % 15 !== 0 || mFin % 15 !== 0) {
      setMensajeModal({
        texto:
          "Las horas deben estar en intervalos de 15 minutos (00, 15, 30 ó 45).",
        tipo: "error",
      });
      return;
    }

    // ── Validación: fecha no pasada + hora actual si es hoy ───────────────
    const ahoraUTC = new Date();
    const offsetBogotaMs = -5 * 60 * 60 * 1000;
    const ahoraBogotaMs =
      ahoraUTC.getTime() +
      offsetBogotaMs +
      ahoraUTC.getTimezoneOffset() * 60 * 1000;
    const ahoraBogota = new Date(ahoraBogotaMs);
    const fechaHoy = formatearFechaParaAPI(ahoraBogota);

    if (fecha < fechaHoy) {
      setMensajeModal({
        texto: "No puedes cancelar un bloque en una fecha que ya pasó.",
        tipo: "error",
      });
      return;
    }

    if (fecha === fechaHoy) {
      const horaActualMinutos =
        ahoraBogota.getHours() * 60 + ahoraBogota.getMinutes();
      if (minIni <= horaActualMinutos) {
        const horaActualFormateada = `${String(ahoraBogota.getHours()).padStart(2, "0")}:${String(ahoraBogota.getMinutes()).padStart(2, "0")}`;
        setMensajeModal({
          texto: `La hora de inicio (${hora_inicio}) ya pasó. Actualmente son las ${horaActualFormateada}. Selecciona una hora futura.`,
          tipo: "error",
        });
        return;
      }
    }

    // ── Validación: no fin de semana ──────────────────────────────────────
    const diaSemana = new Date(fecha + "T00:00:00").getDay();
    if (diaSemana === 0 || diaSemana === 6) {
      setMensajeModal({
        texto:
          "Los horarios de asesoría son de lunes a viernes. No se pueden cancelar bloques en fin de semana.",
        tipo: "error",
      });
      return;
    }

    // ── Validación: dentro del periodo activo ─────────────────────────────
    if (periodoActivo) {
      if (
        fecha < periodoActivo.fecha_inicio ||
        fecha > periodoActivo.fecha_fin
      ) {
        setMensajeModal({
          texto: `La fecha debe estar dentro del periodo activo (${periodoActivo.fecha_inicio} – ${periodoActivo.fecha_fin}).`,
          tipo: "error",
        });
        return;
      }
    }

    // ── Enviar al backend ─────────────────────────────────────────────────
    setEnviandoCancelacion(true);
    try {
      const response = await fetch(
        "https://api.academicadvising.online/cancelar-bloque-docente/",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            fecha,
            hora_inicio,
            hora_fin,
            motivo,
            descripcion,
          }),
        },
      );

      const data = await response.json();

      if (response.ok) {
        obtenerCancelaciones();
        // Cerrar modal y limpiar formulario tras éxito
        setMostrarModalCancelacion(false);
        setMensajeModal({ texto: "", tipo: "" });
        setCancelacionForm({
          fecha: "",
          hora_inicio: "",
          hora_fin: "",
          motivo: "Otro",
          descripcion: "",
        });
        // Mostrar mensaje de éxito en la pantalla principal
        mostrarMensaje(
          `✓ Cancelación registrada. ${data.asesorias_canceladas} asesoría(s) cancelada(s), ${data.estudiantes_notificados} estudiante(s) notificado(s).`,
          "exito",
        );
      } else {
        setMensajeModal({
          texto: data.mensaje || "Error al registrar la cancelación.",
          tipo: "error",
        });
      }
    } catch (error) {
      console.error("Error:", error);
      setMensajeModal({
        texto: "Error al conectar con el servidor.",
        tipo: "error",
      });
    } finally {
      setEnviandoCancelacion(false);
    }
  };

  const handleEliminarCancelacion = async (cancelacionId) => {
    if (
      !window.confirm(
        "¿Quieres reactivar este horario?\n\nLos bloques volverán a estar disponibles para los estudiantes.",
      )
    )
      return;

    try {
      const response = await fetch(
        `https://api.academicadvising.online/eliminar-cancelacion-bloque/${cancelacionId}/`,
        { method: "DELETE", credentials: "include" },
      );

      const data = await response.json();
      if (response.ok) {
        mostrarMensaje("Horario reactivado correctamente", "exito");
        obtenerCancelaciones();
      } else {
        mostrarMensaje(
          data.mensaje || "Error al eliminar la cancelación",
          "error",
        );
      }
    } catch (error) {
      console.error("Error:", error);
      mostrarMensaje("Error al conectar con el servidor", "error");
    }
  };

  /**
   * Devuelve los datos de los participantes de una asesoría.
   * Para asesorías individuales: array con el único estudiante.
   * Para asesorías grupales: todos los integrantes del grupo.
   */
  const obtenerParticipantes = (asesoria) => {
    if (asesoria.es_grupal && asesoria.participantes?.length > 0) {
      return asesoria.participantes;
    }
    if (asesoria.estudiante) {
      return [asesoria.estudiante];
    }
    return [];
  };

  const renderSectionContent = () => {
    if (showPerfil) {
      return <Perfil />;
    }
    if (showCambiarClave) {
      return <CambiarClave />;
    }
    switch (activeSection) {
      case "registrar-horario":
        return (
          <div className="docente-section-content docente-horario-section">
            <div className="docente-horario-header">
              <h2>Registrar Horario</h2>
              <div className="docente-periodo-info">
                <span className="docente-periodo-dates">Periodo:</span>
                <div className="docente-periodo-badge">
                  {periodo || "Cargando..."}
                </div>
                <p>
                  Fechas:{" "}
                  <span className="docente-periodo-dates">
                    {fechaInicioPeriodo && fechaFinPeriodo
                      ? `${formatFecha(fechaInicioPeriodo)} - ${formatFecha(fechaFinPeriodo)}`
                      : "Cargando fechas..."}
                  </span>
                </p>
              </div>
            </div>

            {puedeCrearHorarios ? (
              <form
                onSubmit={handleRegistrarHorario}
                className="docente-horario-form"
              >
                <div className="docente-form-grid">
                  {/* Sección combinada de día y horario */}
                  <div className="docente-day-time-container">
                    {/* Día */}
                    <div className="docente-form-group docente-day-group">
                      <label htmlFor="dia">
                        <span className="docente-label-text">
                          Día de la semana
                        </span>
                        <select
                          id="dia"
                          value={dia}
                          onChange={(e) => setDia(e.target.value)}
                          required
                          className="docente-form-control"
                        >
                          <option value="">Seleccione un día</option>
                          <option value="Lunes">Lunes</option>
                          <option value="Martes">Martes</option>
                          <option value="Miércoles">Miércoles</option>
                          <option value="Jueves">Jueves</option>
                          <option value="Viernes">Viernes</option>
                        </select>
                      </label>
                    </div>

                    {/* Horario compacto */}
                    <div className="docente-time-inputs-compact">
                      <div className="docente-form-group">
                        <label htmlFor="hora-inicio">
                          <span className="docente-label-text">
                            Hora Inicio
                          </span>
                          <div className="docente-time-input-wrapper">
                            <input
                              id="hora-inicio"
                              type="time"
                              value={horaInicio}
                              onChange={(e) => setHoraInicio(e.target.value)}
                              min="07:00"
                              max="19:45"
                              step="900"
                              required
                              className="docente-form-control"
                            />
                            {/*<span className="docente-time-icon">🕗</span>*/}
                          </div>
                        </label>
                      </div>

                      <div className="docente-form-group">
                        <label htmlFor="hora-fin">
                          <span className="docente-label-text">Hora Fin</span>
                          <div className="docente-time-input-wrapper">
                            <input
                              id="hora-fin"
                              type="time"
                              value={horaFin}
                              onChange={(e) => setHoraFin(e.target.value)}
                              min="07:15"
                              max="20:00"
                              step="900"
                              required
                              className="docente-form-control"
                            />
                            {/*<span className="docente-time-icon">🕗</span>*/}
                          </div>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Lugar */}
                  <div className="docente-form-group docente-location-group">
                    <label htmlFor="lugar">
                      <span className="docente-label-text">
                        Lugar de encuentro para todos los bloques de horario de
                        asesoría
                      </span>
                      <div className="docente-location-input-wrapper">
                        <input
                          id="lugar"
                          type="text"
                          value={lugar}
                          onChange={(e) => setLugar(e.target.value)}
                          placeholder="Ej: Aula Hall San Francisco, Aula 2, Piso 3 Edificio Italia"
                          required
                          className="docente-form-control"
                        />
                        <span className="docente-location-icon">📍</span>
                      </div>
                    </label>
                  </div>
                </div>

                {/* Información adicional */}
                <div className="docente-horario-info">
                  <div className="docente-info-icon">ℹ️</div>
                  <div className="docente-info-text">
                    <p>
                      Este horario se aplicará a todos los{" "}
                      {dia.toLowerCase() || "días seleccionados"} del periodo
                      académico.
                    </p>
                    <p>
                      El horario debe estar entre las <strong>7:00 AM</strong> y
                      las <strong>8:00 PM</strong>.
                    </p>
                    <p>
                      <strong>Formato requerido:</strong> Los horarios deben
                      comenzar y terminar en intervalos de{" "}
                      <strong>15 minutos exactos</strong> (00, 15, 30 ó 45).
                      <br />
                      Ejemplos válidos: <strong>7:00-7:15</strong> |{" "}
                      <strong>12:30-12:45</strong>
                      <br />
                      No válidos: 7:05-7:20 | 12:20-12:35
                    </p>
                    <p>
                      Si deseas editar algún bloque de horario, lo puedes hacer
                      en la sesión de <strong>Visualizar Horario</strong> con
                      permiso del <strong>Director</strong>.
                    </p>
                  </div>
                </div>

                {/* Botón de submit */}
                <button
                  type="submit"
                  className="docente-submit-button"
                  disabled={registrandoHorario}
                >
                  <span className="docente-button-icon">✓</span>
                  <span>
                    {registrandoHorario
                      ? "Registrando..."
                      : "Registrar Horario"}
                  </span>
                </button>
              </form>
            ) : (
              <div className="docente-no-permission">
                <div className="docente-no-permission-icon">
                  <AlertTriangle size={48} />
                </div>
                <div className="docente-no-permission-message">
                  <h3>No tienes permiso para registrar horarios</h3>
                  <p>
                    Comunícate con el director de programa para solicitar el
                    permiso.
                  </p>
                  <button
                    className="docente-refresh-permissions-button"
                    onClick={actualizarPermisos}
                    disabled={verificandoPermisos}
                  >
                    <div className="docente-refresh-button-content">
                      <RefreshCw
                        size={20}
                        className={`docente-refresh-icon ${
                          verificandoPermisos ? "spin" : ""
                        }`}
                      />
                      <span>Verificar permisos</span>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      case "crear-horario-adicional":
        return (
          <div className="docente-section-content docente-horario-section">
            <div className="docente-horario-header">
              <h2>Crear Horario Alternativo</h2>
              <div className="docente-periodo-info">
                <span className="docente-periodo-dates">Periodo:</span>
                <div className="docente-periodo-badge">
                  {periodo || "Cargando..."}
                </div>
                <p>
                  Fechas:{" "}
                  <span className="docente-periodo-dates">
                    {fechaInicioPeriodo && fechaFinPeriodo
                      ? `${formatFecha(fechaInicioPeriodo)} - ${formatFecha(fechaFinPeriodo)}`
                      : "Cargando fechas..."}
                  </span>
                </p>
              </div>
            </div>

            <form
              onSubmit={handleRegistrarHorarioAdicional}
              className="docente-horario-form"
            >
              <div className="docente-form-grid">
                {/* Fecha específica */}
                <div className="docente-form-group">
                  <label htmlFor="fecha">
                    <span className="docente-label-text">Fecha específica</span>
                    <input
                      id="fecha"
                      type="date"
                      value={fecha}
                      onChange={async (e) => {
                        const nuevaFecha = e.target.value;
                        if (!nuevaFecha) return;

                        const diaSemana = new Date(
                          nuevaFecha + "T00:00:00",
                        ).getDay();
                        if (diaSemana === 0 || diaSemana === 6) {
                          mostrarMensaje(
                            "Solo se pueden crear horarios de lunes a viernes",
                            "error",
                          );
                          return;
                        }

                        // Verificar festivo en tiempo real al seleccionar la fecha
                        const año = parseInt(nuevaFecha.split("-")[0], 10);
                        const festivos =
                          await obtenerFestivosColombiaFrontend(año);
                        if (festivos.has(nuevaFecha)) {
                          const [y, m, d] = nuevaFecha.split("-");
                          mostrarMensaje(
                            `El ${d}/${m}/${y} es día festivo. Selecciona otra fecha.`,
                            "error",
                          );
                          return;
                        }

                        setFecha(nuevaFecha);
                        setDia(obtenerDiaDeFecha(nuevaFecha));
                      }}
                      min={fechaInicioPeriodo}
                      max={fechaFinPeriodo}
                      required
                      className="docente-form-control"
                    />
                  </label>
                </div>

                {/* Día de la semana */}
                <div className="docente-form-group">
                  <label htmlFor="dia-adicional">
                    <span className="docente-label-text">Día de la semana</span>
                    <input
                      id="dia-adicional"
                      type="text"
                      value={dia || "Se calculará al seleccionar una fecha"}
                      readOnly
                      className="docente-form-control"
                      style={{
                        backgroundColor: "var(--input-disabled-bg, #f0f0f0)",
                        cursor: "default",
                      }}
                    />
                  </label>
                </div>

                {/* Horarios */}
                <div className="docente-time-inputs-compact">
                  <div className="docente-form-group">
                    <label htmlFor="hora-inicio-adicional">
                      <span className="docente-label-text">Hora Inicio</span>
                      <div className="docente-time-input-wrapper">
                        <input
                          id="hora-inicio-adicional"
                          type="time"
                          value={horaInicio}
                          onChange={(e) => setHoraInicio(e.target.value)}
                          min="07:00"
                          max="19:45"
                          step="900"
                          required
                          className="docente-form-control"
                        />
                      </div>
                    </label>
                  </div>

                  <div className="docente-form-group">
                    <label htmlFor="hora-fin-adicional">
                      <span className="docente-label-text">Hora Fin</span>
                      <div className="docente-time-input-wrapper">
                        <input
                          id="hora-fin-adicional"
                          type="time"
                          value={horaFin}
                          onChange={(e) => setHoraFin(e.target.value)}
                          min="07:15"
                          max="20:00"
                          step="900"
                          required
                          className="docente-form-control"
                        />
                      </div>
                    </label>
                  </div>
                </div>

                {/* Lugar */}

                <label htmlFor="lugar-adicional">
                  <span className="docente-label-text">Lugar de encuentro</span>
                  <div className="docente-location-input-wrapper">
                    <input
                      id="lugar-adicional"
                      type="text"
                      value={lugar}
                      onChange={(e) => setLugar(e.target.value)}
                      placeholder="Ej: Aula Hall San Francisco, Aula 2, Piso 3 Edificio Italia"
                      required
                      className="docente-form-control"
                    />
                    <span className="docente-location-icon">📍</span>
                  </div>
                </label>

                {/* Motivo */}
                <div className="docente-form-group">
                  <label htmlFor="motivo">
                    <span className="docente-label-text">
                      Motivo (opcional)
                    </span>
                    <textarea
                      id="motivo"
                      value={motivo}
                      onChange={(e) => setMotivo(e.target.value)}
                      placeholder="Describe el motivo del horario alternativo..."
                      className="docente-form-control"
                      rows="3"
                    />
                  </label>
                </div>
              </div>

              {/* Información adicional */}
              <div className="docente-horario-info">
                <div className="docente-info-icon">ℹ️</div>
                <div className="docente-info-text">
                  <p>
                    Este horario alternativo será válido únicamente para la
                    fecha seleccionada.
                  </p>
                  <p>
                    El horario debe estar entre las <strong>7:00 AM</strong> y
                    las <strong>8:00 PM</strong>.
                  </p>
                  <p>
                    <strong>Formato requerido:</strong> Los horarios deben
                    comenzar y terminar en intervalos de{" "}
                    <strong>15 minutos exactos</strong> (00, 15, 30 ó 45).
                  </p>
                  <p>
                    El día seleccionado debe coincidir con el día de la semana
                    de la fecha elegida.
                  </p>
                </div>
              </div>

              {/* Botón de submit */}
              <button
                type="submit"
                className="docente-submit-button"
                disabled={creandoHorarioAdicional}
              >
                <span className="docente-button-icon">✓</span>
                <span>
                  {creandoHorarioAdicional
                    ? "Creando..."
                    : "Crear Horario Alternativo"}
                </span>
              </button>
            </form>
          </div>
        );
      case "visualizar-horario":
        return (
          <div>
            <VisualizarHorario />
          </div>
        );

      case "visualizar-materia":
        return (
          <div>
            <VisualizarAsignatura />
          </div>
        );
      case "estudiantes-asesorias":
        return (
          <div className="docente-asesorias-section">
            <div className="docente-asesorias-header">
              <div className="docente-asesorias-title-container">
                <h2>Gestión de Asesorías</h2>
                <div className="docente-asesorias-subtitle">
                  <Calendar size={18} />
                  <span>ACADEMIC ADVISING - CESMAG</span>
                </div>
              </div>
              <div className="docente-asesorias-stats">
                <div className="docente-stat-card">
                  <div className="docente-stat-icon">
                    <Users size={18} />
                  </div>
                  <div className="docente-stat-info">
                    <span className="docente-stat-value">
                      {asesoriasEstudiantes.length}
                    </span>
                    <span className="docente-stat-label">
                      Asesorias Pendientes
                    </span>
                  </div>
                </div>
                <div className="docente-stat-card">
                  <div className="docente-stat-icon">
                    <CheckCircle size={18} />
                  </div>
                  <div className="docente-stat-info">
                    <span className="docente-stat-value">
                      {/*{asesoriasFinalizadas.filter((a) =>a.asistencia_estudiante).length}*/}
                      {asesoriasFinalizadas.length}
                    </span>
                    <span className="docente-stat-label">
                      Asesorias Finalizadas
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="docente-asesorias-nav">
              <button
                className={`docente-asesoria-nav-button ${asesoriasView === "estudiantes" ? "active" : ""} ${!perteneceAlPeriodo ? "docente-disabled" : ""}`}
                onClick={() =>
                  perteneceAlPeriodo && setAsesoriasView("estudiantes")
                }
                disabled={!perteneceAlPeriodo}
                title={
                  !perteneceAlPeriodo ? "No perteneces al periodo activo" : ""
                }
              >
                <div className="docente-nav-button-icon">
                  <CalendarClock size={18} />
                </div>
                <span>Asesorías Pendientes</span>
                {!perteneceAlPeriodo && (
                  <span className="docente-lock-icon">🔒</span>
                )}
              </button>
              <button
                className={`docente-asesoria-nav-button ${asesoriasView === "asistencia" ? "active" : ""} ${!perteneceAlPeriodo ? "docente-disabled" : ""}`}
                onClick={() =>
                  perteneceAlPeriodo && setAsesoriasView("asistencia")
                }
                disabled={!perteneceAlPeriodo}
                title={
                  !perteneceAlPeriodo ? "No perteneces al periodo activo" : ""
                }
              >
                <div className="docente-nav-button-icon">
                  <CheckSquare size={18} />
                </div>
                <span>Registrar Asistencia</span>
                {!perteneceAlPeriodo && (
                  <span className="docente-lock-icon">🔒</span>
                )}
              </button>
              <button
                className={`docente-asesoria-nav-button ${asesoriasView === "historial" ? "active" : ""}`}
                onClick={() => setAsesoriasView("historial")}
              >
                <div className="docente-nav-button-icon">
                  <Clock size={18} />
                </div>
                <span>Historial de Asesorías</span>
              </button>

              <button
                className={`docente-asesoria-nav-button ${asesoriasView === "cancelaciones" ? "active" : ""} ${!perteneceAlPeriodo ? "docente-disabled" : ""}`}
                onClick={() => {
                  if (!perteneceAlPeriodo) return;
                  setAsesoriasView("cancelaciones");
                  setCancelacionesTab("vigentes");
                  obtenerCancelaciones();
                }}
                disabled={!perteneceAlPeriodo}
                title={
                  !perteneceAlPeriodo ? "No perteneces al periodo activo" : ""
                }
              >
                <div className="docente-nav-button-icon">
                  <AlertTriangle size={18} />
                </div>
                <span>Cancelar Bloques</span>
                {!perteneceAlPeriodo && (
                  <span className="docente-lock-icon">🔒</span>
                )}
              </button>
            </div>

            <div className="docente-asesorias-content">
              {asesoriasView === "estudiantes" && (
                <div className="docente-asesorias-pendientes-view">
                  <div className="docente-asesorias-pendientes-header">
                    <div className="docente-asesorias-pendientes-title">
                      <CalendarClock size={20} />
                      <h3>Asesorías Pendientes</h3>
                    </div>

                    {/* Sección de filtros mejorada */}
                    <div
                      className={`docente-asesorias-pendientes-filter-section ${
                        filtroFecha ||
                        filtroFechaEspecifica ||
                        filtroCorreoEstudiante.trim()
                          ? "has-active-filters"
                          : ""
                      }`}
                    >
                      {/* Filtros de fecha predeterminados */}
                      <div className="docente-asesorias-pendientes-filter-buttons">
                        <button
                          className={`docente-asesorias-pendientes-filter-button ${
                            filtroFechaPendientes === "hoy" ? "active" : ""
                          }`}
                          onClick={() =>
                            handleFiltroFechaPendientesChange("hoy")
                          }
                        >
                          Hoy
                        </button>
                        <button
                          className={`docente-asesorias-pendientes-filter-button ${
                            filtroFechaPendientes === "semana" ? "active" : ""
                          }`}
                          onClick={() =>
                            handleFiltroFechaPendientesChange("semana")
                          }
                        >
                          Esta Semana
                        </button>
                        <button
                          className={`docente-asesorias-pendientes-filter-button ${
                            filtroFechaPendientes === "mes" ? "active" : ""
                          }`}
                          onClick={() =>
                            handleFiltroFechaPendientesChange("mes")
                          }
                        >
                          Este Mes
                        </button>
                        <button
                          className={`docente-asesorias-pendientes-filter-button ${
                            filtroFechaPendientes === "futuras" ? "active" : ""
                          }`}
                          onClick={() =>
                            handleFiltroFechaPendientesChange("futuras")
                          }
                        >
                          Futuras
                        </button>
                      </div>

                      {/* Filtros avanzados */}
                      <div className="docente-asesorias-pendientes-advanced-filters">
                        {/* Selector de fecha específica */}
                        <div
                          className={`docente-asesorias-pendientes-filter-field ${
                            filtroFechaEspecificaPendientes ? "active" : ""
                          }`}
                        >
                          <label>Fecha específica:</label>
                          <div className="docente-asesorias-pendientes-input-with-icon">
                            <Calendar size={16} />
                            <input
                              type="date"
                              value={filtroFechaEspecificaPendientes}
                              onChange={(e) =>
                                handleFechaEspecificaPendientesChange(
                                  e.target.value,
                                )
                              }
                              min={(() => {
                                if (!periodoActivo) return undefined;
                                const hoy = new Date();
                                const fechaHoy = formatearFechaParaAPI(hoy);
                                const fechaInicioPeriodo =
                                  periodoActivo.fecha_inicio;
                                return fechaHoy > fechaInicioPeriodo
                                  ? fechaHoy
                                  : fechaInicioPeriodo;
                              })()}
                              max={periodoActivo?.fecha_fin}
                              className="docente-asesorias-pendientes-filter-input"
                              title={
                                periodoActivo
                                  ? `Solo fechas desde hoy hasta ${formatFecha(periodoActivo.fecha_fin)}`
                                  : "Seleccionar fecha específica"
                              }
                            />
                          </div>
                        </div>

                        {/* Buscador por correo */}
                        <div
                          className={`docente-asesorias-pendientes-filter-field ${
                            filtroCorreoEstudiantePendientes.trim()
                              ? "active"
                              : ""
                          }`}
                        >
                          <label>Correo estudiante:</label>
                          <div className="docente-asesorias-pendientes-input-with-icon">
                            <Search size={16} />
                            <input
                              type="text"
                              placeholder="Buscar por correo..."
                              value={filtroCorreoEstudiantePendientes}
                              onChange={(e) =>
                                setFiltroCorreoEstudiantePendientes(
                                  e.target.value,
                                )
                              }
                              className="docente-asesorias-pendientes-filter-input"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Botón para limpiar filtros */}
                      <button
                        onClick={limpiarFiltrosPendientes}
                        className={`docente-asesorias-pendientes-refresh-button ${
                          !filtroFecha &&
                          !filtroFechaEspecifica &&
                          !filtroCorreoEstudiante.trim()
                            ? "active"
                            : ""
                        }`}
                      >
                        <RefreshCw size={16} />
                        <span>Limpiar</span>
                      </button>
                    </div>

                    {/* Contador de resultados */}
                    {(filtroFecha ||
                      filtroFechaEspecifica ||
                      filtroCorreoEstudiante.trim()) &&
                      asesoriasEstudiantes.length > 0 && (
                        <div className="docente-asesorias-pendientes-results-counter">
                          <span>
                            Mostrando{" "}
                            {
                              filtrarAsesorias(
                                asesoriasEstudiantes,
                                "pendientes",
                              ).length
                            }{" "}
                            de {asesoriasEstudiantes.length} asesorías
                            {filtroFechaEspecifica &&
                              ` para el ${formatFecha(filtroFechaEspecifica)}`}
                            {filtroCorreoEstudiante.trim() &&
                              ` que contienen "${filtroCorreoEstudiante.trim()}"`}
                          </span>
                        </div>
                      )}
                  </div>

                  {filtrarAsesorias(asesoriasEstudiantes, "pendientes").length >
                  0 ? (
                    <div className="docente-asesorias-pendientes-grid">
                      {filtrarAsesorias(asesoriasEstudiantes, "pendientes").map(
                        (asesoria) => (
                          <div
                            key={asesoria.id}
                            className="docente-asesorias-pendientes-card"
                          >
                            <div className="docente-asesorias-pendientes-card-header">
                              <div className="docente-asesorias-pendientes-header-left">
                                <div className="docente-asesorias-pendientes-asignatura-badge">
                                  {asesoria.asignatura}
                                </div>
                                <div className="docente-asesorias-pendientes-fecha">
                                  <Calendar size={14} />
                                  <span>
                                    {formatFecha(
                                      asesoria.fecha_inicio || asesoria.fecha,
                                    )}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="docente-asesorias-pendientes-content">
                              {/* Perfil del estudiante / integrantes del grupo */}
                              {asesoria.es_grupal && asesoria.grupo ? (
                                <div className="docente-grupo-investigacion-profile">
                                  <div className="docente-grupo-investigacion-avatar">
                                    <Users size={24} />
                                  </div>
                                  <div className="docente-grupo-investigacion-details">
                                    <h3>
                                      🔬{" "}
                                      {asesoria.grupo.nombre_proyecto ||
                                        `Grupo ID ${asesoria.grupo.id}`}
                                    </h3>
                                    <h4
                                      style={{
                                        fontSize: "0.8rem",
                                        opacity: 0.8,
                                      }}
                                    >
                                      Grupo de Investigación
                                    </h4>
                                    <div
                                      className="docente-grupo-investigacion-metadata"
                                      style={{
                                        flexDirection: "column",
                                        alignItems: "flex-start",
                                        gap: "6px",
                                      }}
                                    >
                                      {obtenerParticipantes(asesoria).map(
                                        (est, idx) => (
                                          <div
                                            key={idx}
                                            style={{
                                              display: "flex",
                                              flexDirection: "column",
                                              gap: "2px",
                                            }}
                                          >
                                            <span className="docente-grupo-investigacion-badge">
                                              <User size={12} />
                                              <span>{est.nombre_usuario}</span>
                                            </span>
                                            <span className="docente-grupo-investigacion-integrante-info">
                                              {est.correo}
                                              {est.semestre &&
                                                ` · Sem. ${est.semestre}`}
                                              {est.grupo &&
                                                ` — Grupo ${est.grupo}`}
                                            </span>
                                          </div>
                                        ),
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="docente-asesorias-pendientes-profile">
                                  <div className="docente-asesorias-pendientes-avatar">
                                    <User size={24} />
                                  </div>
                                  <div className="docente-asesorias-pendientes-details">
                                    <h3>
                                      {asesoria.estudiante?.nombre_usuario}
                                    </h3>
                                    <h4>{asesoria.estudiante?.correo}</h4>
                                    <div className="docente-asesorias-pendientes-metadata">
                                      <span className="docente-asesorias-pendientes-badge">
                                        <BookOpen size={12} />
                                        <span>
                                          Semestre{" "}
                                          {asesoria.estudiante?.semestre}
                                        </span>
                                      </span>
                                      {asesoria.estudiante?.grupo && (
                                        <span className="docente-asesorias-pendientes-badge">
                                          <Users size={12} />
                                          <span>
                                            Grupo {asesoria.estudiante.grupo}
                                          </span>
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* Sección de bloques */}
                              <div className="docente-asesorias-pendientes-bloques-section">
                                <div className="docente-asesorias-pendientes-section-title">
                                  <Clock size={16} />
                                  <h4>Horarios programados</h4>
                                </div>

                                {asesoria.bloques &&
                                asesoria.bloques.length > 0 ? (
                                  <div className="docente-asesorias-pendientes-bloques-list">
                                    {asesoria.bloques.map((bloque, index) => (
                                      <div
                                        key={index}
                                        className="docente-asesorias-pendientes-bloque-card"
                                      >
                                        <div className="docente-asesorias-pendientes-bloque-header">
                                          <div className="docente-asesorias-pendientes-bloque-fecha">
                                            <Clock size={14} />
                                            <span>
                                              {formatearHorario(
                                                bloque.hora_inicio,
                                              )}{" "}
                                              -{" "}
                                              {formatearHorario(
                                                bloque.hora_fin,
                                              )}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="docente-asesorias-pendientes-bloque-card">
                                    <div className="docente-asesorias-pendientes-bloque-header">
                                      <div className="docente-asesorias-pendientes-bloque-fecha">
                                        <Clock size={14} />
                                        <span>
                                          {formatearHorario(
                                            asesoria.hora_inicio,
                                          )}{" "}
                                          -{" "}
                                          {formatearHorario(asesoria.hora_fin)}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Motivo de la asesoría */}
                              <div className="docente-asesorias-pendientes-general">
                                <div className="docente-asesorias-pendientes-section-title">
                                  <MessageSquare size={16} />
                                  <h4>Motivo de asesoría</h4>
                                </div>
                                <p>{asesoria.motivo || "No especificado"}</p>
                              </div>
                            </div>
                          </div>
                        ),
                      )}
                    </div>
                  ) : (
                    <div className="docente-asesorias-pendientes-empty-state">
                      <div className="docente-asesorias-pendientes-empty-icon">
                        <UserX size={48} />
                      </div>
                      <h4>No hay asesorías pendientes</h4>
                      <p>
                        {filtroFecha ||
                        filtroFechaEspecifica ||
                        filtroCorreoEstudiante.trim()
                          ? "No se encontraron asesorías que coincidan con los filtros aplicados."
                          : "No se encontraron estudiantes inscritos en asesorías actualmente."}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {asesoriasView === "asistencia" && (
                <div className="docentes-asesorias-asistencia-view">
                  <div className="docentes-asesorias-asistencia-header">
                    <div className="docentes-asesorias-asistencia-title">
                      <CheckSquare size={20} />
                      <h3>Registrar Asistencia</h3>
                    </div>
                    <p className="docentes-asesorias-asistencia-description">
                      Registra la asistencia, temas tratados y observaciones de
                      las asesorías finalizadas.
                    </p>

                    {/* Sección de filtros mejorada */}
                    <div className="docentes-asesorias-asistencia-filter-section-expanded">
                      {/* Filtros de fecha predeterminados */}
                      <div className="docentes-asesorias-asistencia-filter-buttons">
                        <button
                          className={`docentes-asesorias-asistencia-filter-button ${
                            filtroFecha === "hoy" ? "active" : ""
                          }`}
                          onClick={() => {
                            setFiltroFecha("hoy");
                            setFiltroFechaEspecificaFinalizadas("");
                            obtenerAsesoriasFinalizadas("hoy");
                          }}
                        >
                          Hoy
                        </button>
                        <button
                          className={`docentes-asesorias-asistencia-filter-button ${
                            filtroFecha === "semana" ? "active" : ""
                          }`}
                          onClick={() => {
                            setFiltroFecha("semana");
                            setFiltroFechaEspecificaFinalizadas("");
                            obtenerAsesoriasFinalizadas("semana");
                          }}
                        >
                          Esta Semana
                        </button>
                        <button
                          className={`docentes-asesorias-asistencia-filter-button ${
                            filtroFecha === "mes" ? "active" : ""
                          }`}
                          onClick={() => {
                            setFiltroFecha("mes");
                            setFiltroFechaEspecificaFinalizadas("");
                            obtenerAsesoriasFinalizadas("mes");
                          }}
                        >
                          Este Mes
                        </button>
                        <button
                          className={`docentes-asesorias-asistencia-filter-button ${
                            filtroFecha === "pasadas" ? "active" : ""
                          }`}
                          onClick={() => {
                            setFiltroFecha("pasadas");
                            setFiltroFechaEspecificaFinalizadas("");
                            obtenerAsesoriasFinalizadas("pasadas");
                          }}
                        >
                          Pasadas
                        </button>
                      </div>

                      {/* Filtros avanzados expandidos */}
                      <div className="docentes-asesorias-asistencia-advanced-filters-grid">
                        {/* Primera fila: Fecha específica y búsquedas */}
                        <div className="docentes-asesorias-filter-row">
                          {/* Selector de fecha específica */}
                          <div
                            className={`docentes-asesorias-filter-field ${
                              filtroFechaEspecificaFinalizadas ? "active" : ""
                            }`}
                          >
                            <label>Fecha específica:</label>
                            <div className="docentes-asesorias-input-with-icon">
                              <Calendar size={16} />
                              <input
                                type="date"
                                value={filtroFechaEspecificaFinalizadas}
                                onChange={(e) =>
                                  handleFechaEspecificaFinalizadasChange(
                                    e.target.value,
                                  )
                                }
                                min={periodoActivo?.fecha_inicio}
                                max={periodoActivo?.fecha_fin}
                                className="docentes-asesorias-filter-input"
                                title={
                                  periodoActivo
                                    ? `Fechas del período: ${formatFecha(
                                        periodoActivo.fecha_inicio,
                                      )} hasta ${formatFecha(
                                        periodoActivo.fecha_fin,
                                      )}`
                                    : "Seleccionar fecha específica"
                                }
                              />
                            </div>
                          </div>

                          {/* Buscador por correo */}
                          <div
                            className={`docentes-asesorias-filter-field ${
                              filtroCorreoEstudianteFinalizadas.trim()
                                ? "active"
                                : ""
                            }`}
                          >
                            <label>Correo estudiante:</label>
                            <div className="docentes-asesorias-input-with-icon">
                              <Search size={16} />
                              <input
                                type="text"
                                placeholder="Buscar por correo..."
                                value={filtroCorreoEstudianteFinalizadas}
                                onChange={(e) =>
                                  setFiltroCorreoEstudianteFinalizadas(
                                    e.target.value,
                                  )
                                }
                                className="docentes-asesorias-filter-input"
                              />
                            </div>
                          </div>

                          {/* Buscador por nombre */}
                          <div
                            className={`docentes-asesorias-filter-field ${
                              filtroNombreEstudianteFinalizadas.trim()
                                ? "active"
                                : ""
                            }`}
                          >
                            <label>Nombre estudiante:</label>
                            <div className="docentes-asesorias-input-with-icon">
                              <User size={16} />
                              <input
                                type="text"
                                placeholder="Buscar por nombre..."
                                value={filtroNombreEstudianteFinalizadas}
                                onChange={(e) =>
                                  setFiltroNombreEstudianteFinalizadas(
                                    e.target.value,
                                  )
                                }
                                className="docentes-asesorias-filter-input"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Segunda fila: Asignatura y estados pendientes */}
                        <div className="docentes-asesorias-filter-row">
                          {/* Selector de asignatura */}
                          <div
                            className={`docentes-asesorias-filter-field ${
                              filtroAsignaturaFinalizadas ? "active" : ""
                            }`}
                          >
                            <label>Asignatura:</label>
                            <div className="docentes-asesorias-input-with-icon">
                              <BookOpen size={16} />
                              <select
                                value={filtroAsignaturaFinalizadas}
                                onChange={(e) =>
                                  setFiltroAsignaturaFinalizadas(e.target.value)
                                }
                                className="docentes-asesorias-filter-select"
                              >
                                <option value="">Todas las asignaturas</option>
                                {asignaturas.map((asignatura) => (
                                  <option
                                    key={asignatura.id}
                                    value={asignatura.id}
                                  >
                                    {asignatura.nombre}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {/* Filtros de asistencia pendiente */}
                          <div className="docentes-asesorias-filter-field">
                            <label>Asistencias pendientes:</label>
                            <div className="docentes-asesorias-checkbox-group">
                              <label className="docentes-asesorias-checkbox-option">
                                <input
                                  type="checkbox"
                                  checked={filtroAsistenciaEstudiantePendiente}
                                  onChange={(e) =>
                                    setFiltroAsistenciaEstudiantePendiente(
                                      e.target.checked,
                                    )
                                  }
                                />
                                <span>Estudiante pendiente</span>
                              </label>
                              <label className="docentes-asesorias-checkbox-option">
                                <input
                                  type="checkbox"
                                  checked={filtroAsistenciaDocentePendiente}
                                  onChange={(e) =>
                                    setFiltroAsistenciaDocentePendiente(
                                      e.target.checked,
                                    )
                                  }
                                />
                                <span>Docente pendiente</span>
                              </label>
                            </div>
                          </div>

                          {/* Botones de acción */}

                          {/* Botones de acción */}
                          <div className="docentes-asesorias-filter-actions">
                            <button
                              onClick={limpiarFiltrosFinalizadas}
                              className="docentes-asesorias-clear-filters-btn"
                            >
                              <RefreshCw size={16} />
                              <span>Limpiar</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Contador de resultados con filtros activos */}
                      {(filtroFecha ||
                        filtroFechaEspecificaFinalizadas ||
                        filtroCorreoEstudianteFinalizadas.trim() ||
                        filtroNombreEstudianteFinalizadas.trim() ||
                        filtroAsignaturaFinalizadas ||
                        filtroAsistenciaEstudiantePendiente ||
                        filtroAsistenciaDocentePendiente) && (
                        <div className="docentes-asesorias-results-counter">
                          <div className="docentes-asesorias-results-info">
                            <span>
                              Mostrando {asesoriasFinalizadas.length} asesorías
                              con filtros activos:
                            </span>
                            <div className="docentes-asesorias-active-filters">
                              {filtroFecha && (
                                <span className="docentes-asesorias-filter-tag">
                                  Período: {filtroFecha}
                                  <button
                                    onClick={() => {
                                      setFiltroFecha("");
                                      obtenerAsesoriasFinalizadas();
                                    }}
                                  >
                                    <X size={12} />
                                  </button>
                                </span>
                              )}
                              {filtroFechaEspecificaFinalizadas && (
                                <span className="docentes-asesorias-filter-tag">
                                  Fecha:{" "}
                                  {formatFecha(
                                    filtroFechaEspecificaFinalizadas,
                                  )}
                                  <button
                                    onClick={() => {
                                      setFiltroFechaEspecificaFinalizadas("");
                                      obtenerAsesoriasFinalizadas();
                                    }}
                                  >
                                    <X size={12} />
                                  </button>
                                </span>
                              )}
                              {filtroCorreoEstudianteFinalizadas.trim() && (
                                <span className="docentes-asesorias-filter-tag">
                                  Correo: {filtroCorreoEstudianteFinalizadas}
                                  <button
                                    onClick={() => {
                                      setFiltroCorreoEstudianteFinalizadas("");
                                      obtenerAsesoriasFinalizadas();
                                    }}
                                  >
                                    <X size={12} />
                                  </button>
                                </span>
                              )}
                              {filtroNombreEstudianteFinalizadas.trim() && (
                                <span className="docentes-asesorias-filter-tag">
                                  Nombre: {filtroNombreEstudianteFinalizadas}
                                  <button
                                    onClick={() => {
                                      setFiltroNombreEstudianteFinalizadas("");
                                      obtenerAsesoriasFinalizadas();
                                    }}
                                  >
                                    <X size={12} />
                                  </button>
                                </span>
                              )}
                              {filtroAsignaturaFinalizadas && (
                                <span className="docentes-asesorias-filter-tag">
                                  Asignatura:{" "}
                                  {
                                    asignaturas.find(
                                      (a) =>
                                        a.id == filtroAsignaturaFinalizadas,
                                    )?.nombre
                                  }
                                  <button
                                    onClick={() => {
                                      setFiltroAsignaturaFinalizadas("");
                                      obtenerAsesoriasFinalizadas();
                                    }}
                                  >
                                    <X size={12} />
                                  </button>
                                </span>
                              )}
                              {filtroAsistenciaEstudiantePendiente && (
                                <span className="docentes-asesorias-filter-tag">
                                  Estudiante pendiente
                                  <button
                                    onClick={() => {
                                      setFiltroAsistenciaEstudiantePendiente(
                                        false,
                                      );
                                      obtenerAsesoriasFinalizadas();
                                    }}
                                  >
                                    <X size={12} />
                                  </button>
                                </span>
                              )}
                              {filtroAsistenciaDocentePendiente && (
                                <span className="docentes-asesorias-filter-tag">
                                  Docente pendiente
                                  <button
                                    onClick={() => {
                                      setFiltroAsistenciaDocentePendiente(
                                        false,
                                      );
                                      obtenerAsesoriasFinalizadas();
                                    }}
                                  >
                                    <X size={12} />
                                  </button>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {filtrarAsesorias(asesoriasFinalizadas, "finalizadas").map(
                    (asesoria) => (
                      <div
                        key={asesoria.id}
                        className="docentes-asesorias-asistencia-card"
                      >
                        <div className="docentes-asesorias-asistencia-card-header">
                          <div className="docentes-asesorias-asistencia-header-left">
                            <div className="docentes-asesorias-asistencia-asignatura-badge">
                              {asesoria.asignatura}
                            </div>
                            <div className="docentes-asesorias-asistencia-fecha">
                              <Calendar size={14} />
                              <span>{formatFecha(asesoria.fecha)}</span>
                            </div>
                          </div>
                          <div className="docentes-asesorias-asistencia-status">
                            {asesoria.asistencia_docente ===
                              "Asistencia pendiente de registro" ||
                            asesoria.asistencia_estudiante ===
                              "Asistencia pendiente de registro" ? (
                              <span className="docentes-asesorias-asistencia-status-badge pending">
                                <HelpCircle size={14} />
                                <span>Asistencias Pendientes</span>
                              </span>
                            ) : (
                              <span className="docentes-asesorias-asistencia-status-badge success">
                                <CheckCircle size={14} />
                                <span>Asistencias registradas</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="docentes-asesorias-asistencia-content">
                          {asesoria.es_grupal && asesoria.grupo ? (
                            <div className="docente-grupo-investigacion-profile">
                              <div className="docente-grupo-investigacion-avatar">
                                <Users size={28} />
                              </div>
                              <div className="docente-grupo-investigacion-details">
                                <h3>
                                  🔬{" "}
                                  {asesoria.grupo.nombre_proyecto ||
                                    `Grupo ID ${asesoria.grupo.id}`}
                                </h3>
                                <h4
                                  style={{ fontSize: "0.8rem", opacity: 0.8 }}
                                >
                                  Grupo de Investigación
                                </h4>
                                <div
                                  className="docente-grupo-investigacion-metadata"
                                  style={{
                                    flexDirection: "column",
                                    alignItems: "flex-start",
                                    gap: "6px",
                                  }}
                                >
                                  {obtenerParticipantes(asesoria).map(
                                    (est, idx) => (
                                      <div
                                        key={idx}
                                        style={{
                                          display: "flex",
                                          flexDirection: "column",
                                          gap: "2px",
                                        }}
                                      >
                                        <span className="docente-grupo-investigacion-badge">
                                          <User size={12} />
                                          <span>{est.nombre_usuario}</span>
                                        </span>
                                        <span className="docente-grupo-investigacion-integrante-info">
                                          {est.correo}
                                          {est.semestre &&
                                            ` · Sem. ${est.semestre}`}
                                          {est.grupo && ` — Grupo ${est.grupo}`}
                                        </span>
                                      </div>
                                    ),
                                  )}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="docentes-asesorias-asistencia-profile">
                              <div className="docentes-asesorias-asistencia-avatar">
                                <User size={28} />
                              </div>
                              <div className="docentes-asesorias-asistencia-details">
                                <h3>{asesoria.estudiante?.nombre_usuario}</h3>
                                <h4>{asesoria.estudiante?.correo}</h4>
                                <div className="docentes-asesorias-asistencia-metadata">
                                  <span className="docentes-asesorias-asistencia-badge">
                                    <BookOpen size={12} />
                                    <span>
                                      Semestre {asesoria.estudiante?.semestre}
                                    </span>
                                  </span>
                                  {asesoria.estudiante?.grupo && (
                                    <span className="docentes-asesorias-asistencia-badge">
                                      <Users size={12} />
                                      <span>
                                        Grupo {asesoria.estudiante.grupo}
                                      </span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Bloques de Horario con hora visible para bloques individuales */}
                          <div className="docentes-asesorias-bloques-section">
                            <h4 className="docentes-asesorias-section-title1">
                              <Clock size={16} />
                              <span>
                                Bloques de Horario (
                                {asesoria.bloques ? asesoria.bloques.length : 0}
                                )
                              </span>
                            </h4>

                            {asesoria.bloques && asesoria.bloques.length > 0 ? (
                              <div className="docentes-asesorias-bloques-list">
                                {asesoria.bloques.map((bloque) => {
                                  const docenteNoAsistio =
                                    bloque.asistencia_docente_por_docente ===
                                    "No asistió";
                                  const tieneMultiplesBloques =
                                    asesoria.bloques.length > 1;
                                  return (
                                    <div
                                      key={`${asesoria.id}-bloque-${bloque.id}`}
                                      className="docentes-asesorias-bloque-card"
                                    >
                                      <div className="docentes-asesorias-bloque-header">
                                        {!asesoria.es_bloque_unico && (
                                          <div className="docentes-asesorias-bloque-fecha">
                                            <Calendar size={14} />
                                            <span>
                                              {formatFecha(bloque.fecha)}
                                            </span>
                                            <div className="docentes-asesorias-bloque-hora">
                                              <Clock size={14} />
                                              <span>
                                                {formatearHorario(
                                                  bloque.hora_inicio,
                                                )}{" "}
                                                -{" "}
                                                {formatearHorario(
                                                  bloque.hora_fin,
                                                )}
                                              </span>
                                            </div>
                                          </div>
                                        )}
                                        {asesoria.es_bloque_unico && (
                                          <div className="docentes-asesorias-bloque-fecha">
                                            <Calendar size={14} />
                                            <span>
                                              {formatFecha(bloque.fecha)}
                                            </span>
                                            <div className="docentes-asesorias-bloque-hora">
                                              <Clock size={14} />
                                              <span>
                                                {formatearHorario(
                                                  bloque.hora_inicio,
                                                )}{" "}
                                                -{" "}
                                                {formatearHorario(
                                                  bloque.hora_fin,
                                                )}
                                              </span>
                                            </div>
                                          </div>
                                        )}

                                        {/* Mostrar lugar del bloque */}
                                        <div className="docentes-asesorias-bloque-lugar">
                                          <MapPin size={14} />
                                          <span>
                                            {bloque.lugar ||
                                              "Lugar no especificado"}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="docentes-asesorias-bloque-content">
                                        {/* Selectores de asistencia usando los nuevos campos del modelo */}
                                        <div className="docentes-asesorias-asistencia-section">
                                          <h5 className="docentes-asesorias-subsection-title">
                                            <UserCheck size={16} />
                                            Registro de Asistencia
                                          </h5>

                                          <SelectorAsistencia
                                            valor={
                                              bloque.asistencia_docente_por_docente ||
                                              "Pendiente"
                                            }
                                            asesoriaId={asesoria.id}
                                            bloqueId={bloque.id}
                                            tipo="docente"
                                            label="Mi asistencia a este bloque"
                                          />
                                          {tieneMultiplesBloques && (
                                            <button
                                              className="docentes-asesorias-aplicar-todos-btn"
                                              onClick={() =>
                                                aplicarATodosBloques(
                                                  asesoria.id,
                                                  "asistencia_docente",
                                                  bloque.asistencia_docente_por_docente ||
                                                    "Pendiente",
                                                )
                                              }
                                            >
                                              <Copy size={12} />
                                              Aplicar a todos los bloques
                                            </button>
                                          )}

                                          <SelectorAsistencia
                                            valor={
                                              bloque.asistencia_estudiante_por_docente ||
                                              "Pendiente"
                                            }
                                            asesoriaId={asesoria.id}
                                            bloqueId={bloque.id}
                                            tipo="estudiante"
                                            label={
                                              asesoria.es_grupal
                                                ? "Asistencia del grupo"
                                                : "Asistencia del estudiante"
                                            }
                                            disabled={docenteNoAsistio}
                                          />
                                          {tieneMultiplesBloques &&
                                            !docenteNoAsistio && (
                                              <button
                                                className="docentes-asesorias-aplicar-todos-btn"
                                                onClick={() =>
                                                  aplicarATodosBloques(
                                                    asesoria.id,
                                                    "asistencia_estudiante",
                                                    bloque.asistencia_estudiante_por_docente ||
                                                      "Pendiente",
                                                  )
                                                }
                                              >
                                                <Copy size={12} />
                                                Aplicar a todos los bloques
                                              </button>
                                            )}

                                          {/* Mostrar información adicional si hay registro del estudiante/grupo */}
                                          {bloque.asistencia_docente_por_estudiante &&
                                            bloque.asistencia_docente_por_estudiante !==
                                              "Pendiente" && (
                                              <div className="docentes-asesorias-registro-estudiante">
                                                <div className="docentes-asesorias-info-badge">
                                                  <Info size={14} />
                                                  <span>
                                                    {asesoria.es_grupal
                                                      ? "El grupo"
                                                      : "El estudiante"}{" "}
                                                    registró que el docente:{" "}
                                                    {
                                                      bloque.asistencia_docente_por_estudiante
                                                    }
                                                  </span>
                                                </div>
                                                {bloque.hay_conflicto_asistencia_docente && (
                                                  <div className="docentes-asesorias-conflicto-badge">
                                                    <AlertTriangle size={14} />
                                                    <span>
                                                      Hay discrepancia en el
                                                      registro de asistencia
                                                    </span>
                                                  </div>
                                                )}
                                              </div>
                                            )}

                                          {docenteNoAsistio && (
                                            <div className="docentes-asesorias-docente-no-asistio-msg">
                                              <AlertCircle size={14} />
                                              <span>
                                                No es posible registrar
                                                información adicional porque el
                                                docente no asistió al bloque
                                              </span>
                                            </div>
                                          )}
                                        </div>

                                        {/* Campos de texto para temas y observaciones */}
                                        <div className="docentes-asesorias-bloque-form-field">
                                          <div className="docentes-asesorias-tab-header">
                                            <FileText size={16} />
                                            <label>
                                              {asesoria.es_bloque_unico
                                                ? "Temas tratados:"
                                                : "Temas tratados en este bloque:"}
                                            </label>
                                          </div>
                                          <textarea
                                            value={bloque.temas_tratados || ""}
                                            disabled={docenteNoAsistio}
                                            onChange={(e) => {
                                              if (docenteNoAsistio) return;
                                              const updatedAsesorias =
                                                asesoriasFinalizadas.map(
                                                  (a) => {
                                                    if (a.id === asesoria.id) {
                                                      const updatedBloques =
                                                        a.bloques.map((b) =>
                                                          b.id === bloque.id
                                                            ? {
                                                                ...b,
                                                                temas_tratados:
                                                                  e.target
                                                                    .value,
                                                              }
                                                            : b,
                                                        );
                                                      return {
                                                        ...a,
                                                        bloques: updatedBloques,
                                                      };
                                                    }
                                                    return a;
                                                  },
                                                );
                                              setAsesoriasFinalizadas(
                                                updatedAsesorias,
                                              );
                                            }}
                                            onBlur={(e) => {
                                              if (docenteNoAsistio) return;
                                              actualizarAsistenciaBloque(
                                                asesoria.id,
                                                bloque.id,
                                                {
                                                  temas_tratados:
                                                    e.target.value,
                                                },
                                                "temas_tratados",
                                              );
                                            }}
                                            placeholder={
                                              docenteNoAsistio
                                                ? "No disponible — el docente no asistió"
                                                : asesoria.es_bloque_unico
                                                  ? "Describe los temas tratados en la asesoría"
                                                  : "Describe los temas tratados en este bloque"
                                            }
                                            rows="2"
                                            className={`docentes-asesorias-asistencia-textarea${docenteNoAsistio ? " textarea-bloqueada" : ""}`}
                                          />
                                          {tieneMultiplesBloques &&
                                            !docenteNoAsistio && (
                                              <button
                                                className="docentes-asesorias-aplicar-todos-btn"
                                                onClick={() =>
                                                  aplicarATodosBloques(
                                                    asesoria.id,
                                                    "temas_tratados",
                                                    bloque.temas_tratados || "",
                                                  )
                                                }
                                              >
                                                <Copy size={12} />
                                                Aplicar a todos los bloques
                                              </button>
                                            )}
                                        </div>

                                        <div className="docentes-asesorias-bloque-form-field">
                                          <div className="docentes-asesorias-tab-header">
                                            <Eye size={16} />
                                            <label>
                                              {asesoria.es_bloque_unico
                                                ? "Observaciones:"
                                                : "Observaciones para este bloque:"}
                                            </label>
                                          </div>
                                          <textarea
                                            value={bloque.observaciones || ""}
                                            disabled={docenteNoAsistio}
                                            onChange={(e) => {
                                              if (docenteNoAsistio) return;
                                              const updatedAsesorias =
                                                asesoriasFinalizadas.map(
                                                  (a) => {
                                                    if (a.id === asesoria.id) {
                                                      const updatedBloques =
                                                        a.bloques.map((b) =>
                                                          b.id === bloque.id
                                                            ? {
                                                                ...b,
                                                                observaciones:
                                                                  e.target
                                                                    .value,
                                                              }
                                                            : b,
                                                        );
                                                      return {
                                                        ...a,
                                                        bloques: updatedBloques,
                                                      };
                                                    }
                                                    return a;
                                                  },
                                                );
                                              setAsesoriasFinalizadas(
                                                updatedAsesorias,
                                              );
                                            }}
                                            onBlur={(e) => {
                                              if (docenteNoAsistio) return;
                                              actualizarAsistenciaBloque(
                                                asesoria.id,
                                                bloque.id,
                                                {
                                                  observaciones: e.target.value,
                                                },
                                                "observaciones",
                                              );
                                            }}
                                            placeholder={
                                              docenteNoAsistio
                                                ? "No disponible — el docente no asistió"
                                                : asesoria.es_bloque_unico
                                                  ? "Observaciones adicionales"
                                                  : "Observaciones adicionales de este bloque"
                                            }
                                            rows="2"
                                            className={`docentes-asesorias-asistencia-textarea${docenteNoAsistio ? " textarea-bloqueada" : ""}`}
                                          />
                                          {tieneMultiplesBloques &&
                                            !docenteNoAsistio && (
                                              <button
                                                className="docentes-asesorias-aplicar-todos-btn"
                                                onClick={() =>
                                                  aplicarATodosBloques(
                                                    asesoria.id,
                                                    "observaciones",
                                                    bloque.observaciones || "",
                                                  )
                                                }
                                              >
                                                <Copy size={12} />
                                                Aplicar a todos los bloques
                                              </button>
                                            )}
                                        </div>

                                        {/* Información de fechas de registro */}
                                        <div className="docentes-asesorias-fechas-registro">
                                          {bloque.fecha_registro_docente && (
                                            <small className="docentes-asesorias-fecha-info">
                                              <Clock size={12} />
                                              Registrado por docente:{" "}
                                              {formatearFecha(
                                                bloque.fecha_registro_docente,
                                              )}
                                            </small>
                                          )}
                                          {bloque.fecha_registro_estudiante && (
                                            <small className="docentes-asesorias-fecha-info">
                                              <Clock size={12} />
                                              Registrado por estudiante:{" "}
                                              {formatearFecha(
                                                bloque.fecha_registro_estudiante,
                                              )}
                                            </small>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="docentes-asesorias-bloques-empty">
                                <AlertCircle size={18} />
                                <span>
                                  No hay bloques de horario disponibles
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Información General de la Asesoría - Solo compromisos */}
                          <div className="docentes-asesorias-asistencia-general">
                            <h4 className="docentes-asesorias-section-title">
                              <ListChecks size={16} />
                              <span>Información General</span>
                            </h4>

                            <div className="docentes-asesorias-asistencia-form">
                              <div className="docentes-asesorias-asistencia-tab">
                                <div className="docentes-asesorias-asistencia-tab-header">
                                  <Clipboard size={16} />
                                  <label>Compromisos:</label>
                                </div>
                                <textarea
                                  value={asesoria.compromisos || ""}
                                  onChange={(e) => {
                                    const updatedAsesorias =
                                      asesoriasFinalizadas.map((a) =>
                                        a.id === asesoria.id
                                          ? {
                                              ...a,
                                              compromisos: e.target.value,
                                            }
                                          : a,
                                      );
                                    setAsesoriasFinalizadas(updatedAsesorias);
                                  }}
                                  onBlur={(e) => {
                                    actualizarAsistencia(asesoria.id, {
                                      compromisos: e.target.value,
                                    });
                                  }}
                                  placeholder="Compromisos adquiridos para futuras asesorías"
                                  rows="2"
                                  className="docentes-asesorias-asistencia-textarea"
                                />
                              </div>
                            </div>
                          </div>

                          {asesoria.comentario && (
                            <div
                              className={
                                asesoria.es_grupal
                                  ? "docente-grupo-investigacion-comentario"
                                  : "docentes-asesorias-comentario-estudiante"
                              }
                            >
                              <div className="docentes-asesorias-comentario-header">
                                <MessageSquare size={15} />
                                <span>
                                  {asesoria.es_grupal
                                    ? "Comentario del grupo"
                                    : "Comentario del estudiante"}
                                </span>
                              </div>
                              <p className="docentes-asesorias-comentario-texto">
                                "{asesoria.comentario}"
                              </p>
                              {asesoria.fecha_comentario && (
                                <small className="docentes-asesorias-comentario-fecha">
                                  {ajustarFecha(asesoria.fecha_comentario)}
                                </small>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ),
                  )}
                </div>
              )}
              {asesoriasView === "historial" && (
                <div className="docente-historial-asesorias-view">
                  <div className="docente-historial-asesorias-view-header">
                    <div className="docente-historial-asesorias-view-title">
                      <Clock size={20} />
                      <h3>Historial de Asesorías</h3>
                    </div>
                    <div className="docente-historial-asesorias-view-actions">
                      <button
                        className="docente-historial-asesorias-export-button"
                        onClick={exportarHistorial}
                        disabled={cargandoExportacion}
                      >
                        <Download size={16} />
                        <span>
                          {cargandoExportacion
                            ? "Exportando..."
                            : "Exportar a Excel"}
                        </span>
                      </button>
                      <button
                        className="docente-historial-asesorias-export-button docente-historial-word-report-button"
                        onClick={generarReporteWord}
                        disabled={cargandoReporte}
                      >
                        <FileText size={16} />
                        <span>
                          {cargandoReporte
                            ? "Generando..."
                            : "Generar Reporte Word"}
                        </span>
                      </button>
                    </div>
                  </div>

                  <p className="docente-historial-asesorias-view-description">
                    Consulta el registro histórico completo de todas las
                    asesorías realizadas.
                  </p>

                  {/* ── Panel de información de reportes ── */}
                  <div className="docente-historial-reporte-info-panel">
                    {/* Card Word */}
                    <div className="docente-historial-reporte-info-card docente-historial-reporte-info-card--word">
                      <div className="docente-historial-reporte-info-header">
                        <div className="docente-historial-reporte-info-icon-wrap docente-historial-reporte-info-icon-wrap--word">
                          <FileText size={16} />
                        </div>
                        <div>
                          <span className="docente-historial-reporte-info-name">
                            Reporte Word
                          </span>
                          <span className="docente-historial-reporte-info-badge docente-historial-reporte-info-badge--word">
                            .docx
                          </span>
                        </div>
                      </div>
                      <ul className="docente-historial-reporte-info-list">
                        <li>
                          <strong>Investigación:</strong> solo asesorías{" "}
                          <span className="docente-historial-reporte-info-tag docente-historial-reporte-info-tag--finalizada">
                            Finalizadas
                          </span>
                        </li>
                        <li>
                          <strong>No investigación:</strong> todos los estados —{" "}
                          <span className="docente-historial-reporte-info-tag docente-historial-reporte-info-tag--aprobada">
                            Aprobada
                          </span>{" "}
                          <span className="docente-historial-reporte-info-tag docente-historial-reporte-info-tag--encurso">
                            En curso
                          </span>{" "}
                          <span className="docente-historial-reporte-info-tag docente-historial-reporte-info-tag--finalizada">
                            Finalizada
                          </span>{" "}
                          <span className="docente-historial-reporte-info-tag docente-historial-reporte-info-tag--cancelada">
                            Cancelada
                          </span>
                        </li>
                        <li>
                          Si hay ambos tipos → descarga en <strong>.zip</strong>
                        </li>
                      </ul>
                    </div>

                    {/* Card Excel */}
                    <div className="docente-historial-reporte-info-card docente-historial-reporte-info-card--excel">
                      <div className="docente-historial-reporte-info-header">
                        <div className="docente-historial-reporte-info-icon-wrap docente-historial-reporte-info-icon-wrap--excel">
                          <Download size={16} />
                        </div>
                        <div>
                          <span className="docente-historial-reporte-info-name">
                            Exportar Excel
                          </span>
                          <span className="docente-historial-reporte-info-badge docente-historial-reporte-info-badge--excel">
                            .xlsx
                          </span>
                        </div>
                      </div>
                      <ul className="docente-historial-reporte-info-list">
                        <li>
                          <strong>No investigación:</strong> una hoja con todos
                          los estados —{" "}
                          <span className="docente-historial-reporte-info-tag docente-historial-reporte-info-tag--aprobada">
                            Aprobada
                          </span>{" "}
                          <span className="docente-historial-reporte-info-tag docente-historial-reporte-info-tag--encurso">
                            En curso
                          </span>{" "}
                          <span className="docente-historial-reporte-info-tag docente-historial-reporte-info-tag--finalizada">
                            Finalizada
                          </span>{" "}
                          <span className="docente-historial-reporte-info-tag docente-historial-reporte-info-tag--cancelada">
                            Cancelada
                          </span>
                        </li>
                        <li>
                          <strong>Investigación:</strong> una hoja independiente
                          por cada grupo, con todos los estados
                        </li>
                      </ul>
                    </div>
                    {/* Nota de filtros */}
                    <div className="docente-historial-reporte-info-nota">
                      <Filter size={13} />
                      <span>
                        Ambos reportes respetan los{" "}
                        <strong>filtros activos</strong>: puedes acotar los
                        datos por <strong>rango de fechas</strong>,{" "}
                        <strong>asignatura</strong>,{" "}
                        <strong>estado de asesoría</strong>,{" "}
                        <strong>asistencia del estudiante</strong> u otros
                        criterios antes de exportar.
                      </span>
                    </div>
                  </div>

                  <div className="docente-historial-filters-container">
                    <div className="docente-historial-filters-header">
                      <Filter size={16} />
                      <h4>Filtros de búsqueda</h4>
                    </div>

                    <div className="docente-historial-filters-form">
                      {/* Fila 1: Fechas */}
                      <div className="docente-historial-filter-row">
                        <div className="docente-historial-filter-field">
                          <label>Rango de fechas:</label>
                          <div className="docente-historial-date-range-inputs">
                            <div className="docente-historial-input-with-icon">
                              <Calendar
                                size={16}
                                className="docente-historial-input-icon"
                              />
                              <input
                                type="date"
                                className="docente-historial-form-control"
                                placeholder="Desde"
                                value={fechaInicioFiltro}
                                min={fechaInicioPeriodo}
                                max={fechaFinPeriodo}
                                onChange={(e) =>
                                  manejarCambioFechaInicio(e.target.value)
                                }
                              />
                            </div>
                            <span className="docente-historial-date-separator">
                              a
                            </span>
                            <div className="docente-historial-input-with-icon">
                              <Calendar
                                size={16}
                                className="docente-historial-input-icon"
                              />
                              <input
                                type="date"
                                className="docente-historial-form-control"
                                placeholder="Hasta"
                                value={fechaFinFiltro}
                                min={fechaInicioPeriodo}
                                max={fechaFinPeriodo}
                                onChange={(e) =>
                                  manejarCambioFechaFin(e.target.value)
                                }
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Fila 2: Asignatura */}
                      <div className="docente-historial-filter-row">
                        <div className="docente-historial-filter-field">
                          <label>Asignatura:</label>
                          <div
                            className="docente-historial-input-with-icon"
                            onClick={(e) => {
                              if (e.target.tagName !== "SELECT")
                                e.currentTarget
                                  .querySelector("select")
                                  ?.click();
                            }}
                          >
                            <BookOpen
                              size={16}
                              className="docente-historial-input-icon"
                            />
                            <select
                              className="docente-historial-form-control"
                              value={asignaturaFiltro}
                              onChange={(e) =>
                                setAsignaturaFiltro(e.target.value)
                              }
                            >
                              <option value="">Todas las asignaturas</option>
                              {asignaturas.map((asignatura) => (
                                <option
                                  key={asignatura.id}
                                  value={asignatura.id}
                                >
                                  {asignatura.nombre}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>

                      {/* Fila 3: Estado asesoría */}
                      <div className="docente-historial-filter-row">
                        <div className="docente-historial-filter-field">
                          <label>Estado de asesoría:</label>
                          <div
                            className="docente-historial-input-with-icon"
                            onClick={(e) => {
                              if (e.target.tagName !== "SELECT")
                                e.currentTarget
                                  .querySelector("select")
                                  ?.click();
                            }}
                          >
                            <ListChecks
                              size={16}
                              className="docente-historial-input-icon"
                            />
                            <select
                              className="docente-historial-form-control"
                              value={estadoFiltroHistorial}
                              onChange={(e) =>
                                setEstadoFiltroHistorial(e.target.value)
                              }
                            >
                              <option value="">Todos los estados</option>
                              <option value="Aprobada">Aprobada</option>
                              <option value="En curso">En curso</option>
                              <option value="Finalizada">Finalizada</option>
                              <option value="Cancelada">Cancelada</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      {/* Fila 4: Asistencia y botones */}
                      <div className="docente-historial-filter-row">
                        <div className="docente-historial-filter-field">
                          <label>Estado: (Estudiantes)</label>
                          <div className="docente-historial-checkbox-group">
                            <label className="docente-historial-checkbox-option">
                              <input
                                type="checkbox"
                                checked={estadoAsistioFiltro}
                                onChange={(e) =>
                                  setEstadoAsistioFiltro(e.target.checked)
                                }
                              />
                              <span>Asistieron</span>
                            </label>
                            <label className="docente-historial-checkbox-option">
                              <input
                                type="checkbox"
                                checked={estadoNoAsistioFiltro}
                                onChange={(e) =>
                                  setEstadoNoAsistioFiltro(e.target.checked)
                                }
                              />
                              <span>No asistieron</span>
                            </label>
                          </div>
                        </div>

                        <div className="docente-historial-filter-actions">
                          <button
                            className="btn btn-apply"
                            onClick={aplicarFiltros}
                          >
                            <Search size={16} />
                            <span>Aplicar filtros</span>
                          </button>
                          <button
                            className="btn btn-clear"
                            onClick={limpiarFiltros}
                          >
                            <X size={16} />
                            <span>Limpiar</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {cargandoHistorial ? (
                    <div className="docente-historial-asesorias-loading-state">
                      <RefreshCw
                        size={32}
                        className="docente-historial-asesorias-spinner"
                      />
                      <p>Cargando historial de asesorías...</p>
                    </div>
                  ) : historialAsesorias.length > 0 ? (
                    <div className="docente-historial-asesorias-table-container">
                      <div className="docente-historial-asesorias-table-scroll">
                        <table className="docente-historial-asesorias-table">
                          <thead>
                            <tr>
                              <th>Fecha</th>
                              <th>Hora</th>
                              <th>Estudiante</th>
                              <th>Asignatura</th>
                              <th>Estado</th>
                              <th>Asistencia por Bloque</th>
                              <th>Conflictos</th>
                              <th>Acción</th>
                            </tr>
                          </thead>
                          <tbody>
                            {historialAsesorias.map((asesoria) => (
                              <tr key={asesoria.id}>
                                <td className="docente-historial-td-fecha">
                                  {formatFecha(asesoria.fecha_inicio)}
                                </td>
                                <td className="docente-historial-tabla-hora-cell">
                                  {asesoria.bloques &&
                                  asesoria.bloques.length > 0 ? (
                                    asesoria.bloques.map((bloque, index) => (
                                      <span
                                        key={index}
                                        className="docente-historial-tabla-hora-bloque"
                                      >
                                        {formatearHorario(bloque.hora_inicio)} -{" "}
                                        {formatearHorario(bloque.hora_fin)}
                                      </span>
                                    ))
                                  ) : (
                                    <div className="docente-historial-tabla-hora-unico">
                                      {asesoria.hora_inicio_primer_bloque} -{" "}
                                      {asesoria.hora_fin_ultimo_bloque}
                                    </div>
                                  )}
                                </td>
                                <td>
                                  {asesoria.es_grupal && asesoria.grupo ? (
                                    <div className="docente-grupo-investigacion-tabla-cell">
                                      <div className="docente-grupo-investigacion-tabla-nombre">
                                        🔬{" "}
                                        {asesoria.grupo.nombre_proyecto ||
                                          `Grupo ID ${asesoria.grupo.id}`}
                                      </div>
                                      {obtenerParticipantes(asesoria).map(
                                        (est, idx) => (
                                          <div
                                            key={idx}
                                            className="docente-grupo-investigacion-tabla-integrante"
                                          >
                                            {est.nombre_usuario}
                                          </div>
                                        ),
                                      )}
                                    </div>
                                  ) : (
                                    asesoria.estudiante?.nombre
                                  )}
                                </td>
                                <td>{asesoria.asignatura.nombre}</td>
                                <td>
                                  <span
                                    className={`docente-historial-estado-asesoria docente-historial-estado-asesoria-${asesoria.estado
                                      .toLowerCase()
                                      .replace(/\s+/g, "-")}`}
                                  >
                                    {asesoria.estado}
                                  </span>
                                  {asesoria.estado === "Cancelada" &&
                                    asesoria.motivo_cancelacion && (
                                      <span className="docente-historial-motivo-cancelacion">
                                        {asesoria.motivo_cancelacion ===
                                          "Otro" &&
                                        asesoria.descripcion_cancelacion
                                          ? `Otro: ${asesoria.descripcion_cancelacion}`
                                          : asesoria.motivo_cancelacion}
                                      </span>
                                    )}
                                </td>
                                <td>
                                  {asesoria.estado === "Cancelada" ? (
                                    <span className="docente-historial-asesorias-status-badge docente-historial-asesorias-status-pendiente">
                                      No aplica registro por bloques
                                    </span>
                                  ) : (
                                    /* Componente actualizado para mostrar asistencia por bloque */
                                    <div className="docente-historial-bloques-asistencia">
                                      {asesoria.bloques &&
                                      asesoria.bloques.length > 0 ? (
                                        asesoria.bloques.map(
                                          (bloque, index) => (
                                            <div
                                              key={index}
                                              className="docente-historial-bloque-asistencia-item"
                                            >
                                              <div className="docente-historial-bloque-info">
                                                <span className="docente-historial-bloque-hora">
                                                  {formatearHorario(
                                                    bloque.hora_inicio,
                                                  )}{" "}
                                                  -{" "}
                                                  {formatearHorario(
                                                    bloque.hora_fin,
                                                  )}
                                                  :
                                                </span>
                                                <div className="docente-historial-asistencia-detalles">
                                                  <div className="docente-historial-asistencia-estudiante">
                                                    <small>Estudiante:</small>
                                                    {bloque.asistencia_estudiante_por_docente ===
                                                    "Si asistió" ? (
                                                      <span className="docente-historial-asesorias-status-badge docente-historial-asesorias-status-asistio">
                                                        <CheckCircle
                                                          size={12}
                                                        />{" "}
                                                        Asistió
                                                      </span>
                                                    ) : bloque.asistencia_estudiante_por_docente ===
                                                      "No asistió" ? (
                                                      <span className="docente-historial-asesorias-status-badge docente-historial-asesorias-status-no-asistio">
                                                        <UserX size={12} /> No
                                                        asistió
                                                      </span>
                                                    ) : (
                                                      <span className="docente-historial-asesorias-status-badge docente-historial-asesorias-status-pendiente">
                                                        <Clock size={12} />{" "}
                                                        Pendiente
                                                      </span>
                                                    )}
                                                  </div>
                                                  <div className="docente-historial-asistencia-docente">
                                                    <small>Docente:</small>
                                                    {bloque.estado_asistencia_docente_final ===
                                                    "Si asistió" ? (
                                                      <span className="docente-historial-asesorias-status-badge docente-historial-asesorias-status-asistio">
                                                        <CheckCircle
                                                          size={12}
                                                        />{" "}
                                                        Asistió
                                                      </span>
                                                    ) : bloque.estado_asistencia_docente_final ===
                                                      "No asistió" ? (
                                                      <span className="docente-historial-asesorias-status-badge docente-historial-asesorias-status-no-asistio">
                                                        <UserX size={12} /> No
                                                        asistió
                                                      </span>
                                                    ) : bloque.estado_asistencia_docente_final ===
                                                      "En revisión" ? (
                                                      <span className="docente-historial-asesorias-status-badge docente-historial-asesorias-status-revision">
                                                        <AlertTriangle
                                                          size={12}
                                                        />{" "}
                                                        En revisión
                                                      </span>
                                                    ) : (
                                                      <span className="docente-historial-asesorias-status-badge docente-historial-asesorias-status-pendiente">
                                                        <Clock size={12} />{" "}
                                                        Pendiente
                                                      </span>
                                                    )}
                                                  </div>
                                                </div>
                                              </div>
                                            </div>
                                          ),
                                        )
                                      ) : (
                                        <span className="docente-historial-asesorias-status-badge docente-historial-asesorias-status-pendiente">
                                          <Clock size={14} /> Sin bloques
                                          registrados
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <div className="docente-historial-asesorias-conflictos-cell">
                                    {/* Nueva columna para mostrar conflictos */}
                                    {asesoria.bloques &&
                                    asesoria.bloques.some(
                                      (bloque) => bloque.conflicto_asistencia,
                                    ) ? (
                                      <span className="docente-historial-asesorias-status-badge docente-historial-asesorias-status-conflicto">
                                        <AlertTriangle size={12} /> Conflicto
                                        detectado
                                      </span>
                                    ) : (
                                      <span className="docente-historial-asesorias-status-badge docente-historial-asesorias-status-ok">
                                        <CheckCircle size={12} /> Sin conflictos
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td>
                                  <div className="docente-historial-asesorias-action-cell">
                                    <button
                                      className="docente-historial-asesorias-action-button docente-historial-asesorias-view-button"
                                      onClick={() =>
                                        verDetallesAsesoria(asesoria.id)
                                      }
                                    >
                                      <Eye size={16} />
                                      <span>Ver</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {/* fin table-scroll */}

                      {/* Paginación */}
                      <div className="docente-historial-asesorias-pagination">
                        <div className="docente-historial-asesorias-pagination-info">
                          Mostrando {historialAsesorias.length} de{" "}
                          {totalAsesorias} asesorías
                        </div>
                        <div className="docente-historial-asesorias-pagination-controls">
                          <button
                            className="docente-historial-asesorias-pagination-button"
                            disabled={paginaActual === 1}
                            onClick={() => cambiarPagina(1)}
                          >
                            &laquo;
                          </button>
                          <button
                            className="docente-historial-asesorias-pagination-button"
                            disabled={paginaActual === 1}
                            onClick={() => cambiarPagina(paginaActual - 1)}
                          >
                            &lsaquo;
                          </button>

                          <span className="docente-historial-asesorias-pagination-current">
                            Página {paginaActual} de {totalPaginas}
                          </span>

                          <button
                            className="docente-historial-asesorias-pagination-button"
                            disabled={paginaActual === totalPaginas}
                            onClick={() => cambiarPagina(paginaActual + 1)}
                          >
                            &rsaquo;
                          </button>
                          <button
                            className="docente-historial-asesorias-pagination-button"
                            disabled={paginaActual === totalPaginas}
                            onClick={() => cambiarPagina(totalPaginas)}
                          >
                            &raquo;
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="docente-historial-asesorias-empty-state">
                      <div className="docente-historial-asesorias-empty-icon">
                        <Database size={48} />
                      </div>
                      <h4>
                        {filtrosAplicados
                          ? "No se encontraron resultados"
                          : "Historial disponible"}
                      </h4>
                      <p>
                        {filtrosAplicados
                          ? "No hay asesorías que coincidan con los filtros seleccionados."
                          : "Aplica filtros para ver el historial de asesorías realizadas."}
                      </p>
                      <div className="docente-historial-asesorias-export-info">
                        <small>
                          Puedes exportar todo el historial o aplicar filtros
                          para exportar datos específicos.
                        </small>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {asesoriasView === "cancelaciones" && (
                <div className="docente-cancel-view">
                  <div className="docente-cancel-header">
                    <div className="docente-cancel-title">
                      <AlertTriangle size={20} />
                      <h3>Cancelar Bloques de Horario</h3>
                    </div>
                    <p className="docente-cancel-description">
                      Cancela un rango de horario en una fecha específica. Las
                      asesorías programadas dentro de ese rango serán canceladas
                      y los estudiantes serán notificados por correo.
                    </p>
                    <button
                      className="docente-cancel-btn-new"
                      onClick={() => setMostrarModalCancelacion(true)}
                    >
                      <AlertTriangle size={16} />
                      <span>Registrar Nueva Cancelación</span>
                    </button>
                  </div>

                  {/* Sub-encabezado lista */}
                  <div className="docente-cancel-lista-header">
                    <div className="docente-cancel-lista-header-left">
                      <Clock size={18} />
                      <h4>Cancelaciones Registradas</h4>
                    </div>
                    <button
                      onClick={obtenerCancelaciones}
                      className="docente-cancel-refresh-btn"
                    >
                      <RefreshCw size={16} />
                      <span>Actualizar</span>
                    </button>
                  </div>

                  {/* Tabs vigentes / pasadas */}
                  <div className="docente-cancel-tabs">
                    <button
                      className={`docente-cancel-tab-btn ${cancelacionesTab === "vigentes" ? "active" : ""}`}
                      onClick={() => setCancelacionesTab("vigentes")}
                    >
                      <Clock size={15} />
                      <span>Vigentes</span>
                      <span className="docente-cancel-tab-count">
                        {cancelaciones.filter((c) => !c.es_pasada).length}
                      </span>
                    </button>
                    <button
                      className={`docente-cancel-tab-btn ${cancelacionesTab === "pasadas" ? "active" : ""}`}
                      onClick={() => setCancelacionesTab("pasadas")}
                    >
                      <CheckCircle size={15} />
                      <span>Pasadas</span>
                      <span className="docente-cancel-tab-count pasadas">
                        {cancelaciones.filter((c) => c.es_pasada).length}
                      </span>
                    </button>
                  </div>

                  {cargandoCancelaciones ? (
                    <div className="docente-cancel-loading-state">
                      <RefreshCw size={32} className="docente-cancel-spinner" />
                      <p>Cargando cancelaciones...</p>
                    </div>
                  ) : (
                    (() => {
                      const lista = cancelaciones.filter((c) =>
                        cancelacionesTab === "vigentes"
                          ? !c.es_pasada
                          : c.es_pasada,
                      );

                      return lista.length > 0 ? (
                        <div className="docente-cancel-grid">
                          {lista.map((cancelacion) => (
                            <div
                              key={cancelacion.id}
                              className={`docente-cancel-card ${cancelacion.es_pasada ? "docente-cancel-card-pasada" : ""}`}
                            >
                              <div className="docente-cancel-card-header">
                                <div className="docente-cancel-card-fecha">
                                  <Calendar size={14} />
                                  <span>
                                    <strong>
                                      {formatFecha(cancelacion.fecha)}
                                    </strong>
                                  </span>
                                </div>
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px",
                                  }}
                                >
                                  {cancelacion.es_pasada && (
                                    <span className="docente-cancel-pasada-badge">
                                      Pasada
                                    </span>
                                  )}
                                  <span className="docente-cancel-motivo-badge">
                                    {cancelacion.motivo}
                                  </span>
                                </div>
                              </div>

                              <div className="docente-cancel-card-body">
                                <div className="docente-cancel-card-horario">
                                  <Clock size={14} />
                                  <span>
                                    {formatearHorario(cancelacion.hora_inicio)}{" "}
                                    – {formatearHorario(cancelacion.hora_fin)}
                                  </span>
                                </div>

                                {cancelacion.descripcion && (
                                  <>
                                    <p className="docente-cancel-card-descripcion-label">
                                      <strong>Descripción del motivo:</strong>
                                    </p>
                                    <p className="docente-cancel-card-descripcion">
                                      {cancelacion.descripcion}
                                    </p>
                                  </>
                                )}

                                <div className="docente-cancel-card-stats">
                                  <span>
                                    <strong>
                                      {cancelacion.asesorias_canceladas_count}
                                    </strong>{" "}
                                    asesoría(s) cancelada(s)
                                  </span>
                                  <span>
                                    <strong>
                                      {cancelacion.bloques_bloqueados_count}
                                    </strong>{" "}
                                    bloque(s) bloqueado(s)
                                  </span>
                                </div>

                                <small className="docente-cancel-card-fecha-registro">
                                  Registrado:{" "}
                                  {formatearFecha(cancelacion.fecha_creacion)}
                                </small>
                              </div>

                              <div className="docente-cancel-card-footer">
                                {!cancelacion.es_pasada ? (
                                  <button
                                    className="docente-cancel-delete-btn"
                                    onClick={() =>
                                      handleEliminarCancelacion(cancelacion.id)
                                    }
                                  >
                                    <RefreshCw size={14} />
                                    <span>Reactivar</span>
                                  </button>
                                ) : (
                                  <span className="docente-cancel-pasada-info">
                                    No se puede reactivar — fecha ya
                                    transcurrida
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="docente-cancel-empty-state">
                          <div className="docente-cancel-empty-icon">
                            <CheckCircle size={48} />
                          </div>
                          <h4>
                            {cancelacionesTab === "vigentes"
                              ? "Sin cancelaciones vigentes"
                              : "Sin cancelaciones pasadas"}
                          </h4>
                          <p>
                            {cancelacionesTab === "vigentes"
                              ? "No tienes cancelaciones de bloques activas para el periodo actual."
                              : "No hay cancelaciones anteriores registradas."}
                          </p>
                        </div>
                      );
                    })()
                  )}
                </div>
              )}
            </div>
          </div>
        );
      default:
        return (
          <div className="docente-welcome-content">
            <Carousel />
          </div>
        );
    }
  };

  return (
    <div className="estudiante-background-image">
      <div className="estudiante-container">
        <nav className="estudiante-navbar-unified">
          {/* ── Logos + título ── */}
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
            <h1 className="estudiante-welcome-text">Bienvenido Docente</h1>
          </div>

          {/* ── Opciones escritorio + acciones usuario + hamburguesa ── */}
          <div className="estudiante-nav-right-combined">
            {/* Lista horizontal — visible solo en pantallas > 1366px */}
            <ul className="estudiante-nav-options-right">
              <li>
                <a
                  href="#"
                  onClick={() =>
                    perteneceAlPeriodo &&
                    handleSectionClick("registrar-horario")
                  }
                  className={`${activeSection === "registrar-horario" ? "docente-active" : ""} ${!puedeCrearHorarios || !perteneceAlPeriodo ? "docente-disabled" : ""}`}
                  style={
                    !perteneceAlPeriodo
                      ? {
                          opacity: 0.5,
                          cursor: "not-allowed",
                          pointerEvents: "none",
                        }
                      : {}
                  }
                  title={
                    !perteneceAlPeriodo
                      ? "No perteneces al periodo activo"
                      : !puedeCrearHorarios
                        ? "Sin permiso"
                        : ""
                  }
                >
                  <CalendarArrowUp size={18} />
                  Registrar Horario
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={() =>
                    perteneceAlPeriodo &&
                    handleSectionClick("crear-horario-adicional")
                  }
                  className={`${activeSection === "crear-horario-adicional" ? "docente-active" : ""} ${!perteneceAlPeriodo ? "docente-disabled" : ""}`}
                  style={
                    !perteneceAlPeriodo
                      ? {
                          opacity: 0.5,
                          cursor: "not-allowed",
                          pointerEvents: "none",
                        }
                      : {}
                  }
                >
                  <CalendarPlus size={18} />
                  Crear Horario Alternativo
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={() => {
                    if (!perteneceAlPeriodo) return;
                    verificarPermisoCrearHorarios();
                    handleSectionClick("visualizar-horario");
                  }}
                  className={`${activeSection === "visualizar-horario" ? "docente-active" : ""} ${!perteneceAlPeriodo ? "docente-disabled" : ""}`}
                  style={
                    !perteneceAlPeriodo
                      ? {
                          opacity: 0.5,
                          cursor: "not-allowed",
                          pointerEvents: "none",
                        }
                      : {}
                  }
                >
                  <Calendar size={18} />
                  Visualizar Horario
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={() => {
                    if (!perteneceAlPeriodo) return;
                    verificarPermisoCrearHorarios();
                    handleSectionClick("visualizar-materia");
                  }}
                  className={`${activeSection === "visualizar-materia" ? "docente-active" : ""} ${!perteneceAlPeriodo ? "docente-disabled" : ""}`}
                  style={
                    !perteneceAlPeriodo
                      ? {
                          opacity: 0.5,
                          cursor: "not-allowed",
                          pointerEvents: "none",
                        }
                      : {}
                  }
                >
                  <Book size={18} />
                  Visualizar Materia
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={() => {
                    if (!perteneceAlPeriodo) return;
                    verificarPermisoCrearHorarios();
                    handleSectionClick("estudiantes-asesorias");
                  }}
                  className={`${activeSection === "estudiantes-asesorias" ? "docente-active" : ""} ${!perteneceAlPeriodo ? "docente-disabled" : ""}`}
                  style={
                    !perteneceAlPeriodo
                      ? {
                          opacity: 0.5,
                          cursor: "not-allowed",
                          pointerEvents: "none",
                        }
                      : {}
                  }
                >
                  <Users size={18} />
                  Gestión de Asesorías
                </a>
              </li>
            </ul>

            {/* Acciones de usuario — siempre visibles */}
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

            {/* Botón hamburguesa — visible solo en ≤ 1366px */}
            <button
              className={`estudiante-hamburger-btn${showMobileMenu ? " open" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                setShowUserMenu(false); // ← NUEVO: cierra menú usuario
                setShowMobileMenu((prev) => !prev);
              }}
              aria-label="Abrir menú de navegación"
            >
              <span />
              <span />
              <span />
            </button>
          </div>

          {/* ── Menú desplegable móvil / tablet ── */}
          {showMobileMenu && (
            <div className="estudiante-mobile-menu open">
              {/* Registrar Horario */}
              <button
                className={`estudiante-mobile-menu-item${activeSection === "registrar-horario" ? " estudiante-active" : ""}${!puedeCrearHorarios || !perteneceAlPeriodo ? " docente-disabled" : ""}`}
                onClick={() => {
                  if (!puedeCrearHorarios || !perteneceAlPeriodo) return;
                  handleMobileNavClick("registrar-horario");
                }}
                disabled={!puedeCrearHorarios || !perteneceAlPeriodo}
              >
                <CalendarArrowUp size={18} />
                Registrar Horario
              </button>

              {/* Crear Horario Alternativo */}
              <button
                className={`estudiante-mobile-menu-item${activeSection === "crear-horario-adicional" ? " estudiante-active" : ""}${!perteneceAlPeriodo ? " docente-disabled" : ""}`}
                onClick={() => {
                  if (!perteneceAlPeriodo) return;
                  handleMobileNavClick("crear-horario-adicional");
                }}
                disabled={!perteneceAlPeriodo}
              >
                <CalendarPlus size={18} />
                Crear Horario Alternativo
              </button>

              {/* Visualizar Horario */}
              <button
                className={`estudiante-mobile-menu-item${activeSection === "visualizar-horario" ? " estudiante-active" : ""}${!perteneceAlPeriodo ? " docente-disabled" : ""}`}
                onClick={() => {
                  if (!perteneceAlPeriodo) return;
                  verificarPermisoCrearHorarios();
                  handleMobileNavClick("visualizar-horario");
                }}
                disabled={!perteneceAlPeriodo}
              >
                <Calendar size={18} />
                Visualizar Horario
              </button>

              {/* Visualizar Materia */}
              <button
                className={`estudiante-mobile-menu-item${activeSection === "visualizar-materia" ? " estudiante-active" : ""}${!perteneceAlPeriodo ? " docente-disabled" : ""}`}
                onClick={() => {
                  if (!perteneceAlPeriodo) return;
                  verificarPermisoCrearHorarios();
                  handleMobileNavClick("visualizar-materia");
                }}
                disabled={!perteneceAlPeriodo}
              >
                <Book size={18} />
                Visualizar Materia
              </button>

              {/* Gestión de Asesorías */}
              <button
                className={`estudiante-mobile-menu-item${activeSection === "estudiantes-asesorias" ? " estudiante-active" : ""}${!perteneceAlPeriodo ? " docente-disabled" : ""}`}
                onClick={() => {
                  if (!perteneceAlPeriodo) return;
                  verificarPermisoCrearHorarios();
                  handleMobileNavClick("estudiantes-asesorias");
                }}
                disabled={!perteneceAlPeriodo}
              >
                <Users size={18} />
                Gestión de Asesorías
              </button>
            </div>
          )}
        </nav>

        {/* Modal sin periodo activo */}
        {perteneceAlPeriodo === false && showModalSinPeriodo && (
          <div className="docente-sin-periodo-overlay">
            <div className="docente-sin-periodo-container">
              <div className="docente-sin-periodo-icono">⚠️</div>
              <h3 className="docente-sin-periodo-titulo">
                {!periodoActivo
                  ? "No hay un período académico activo actualmente."
                  : "No estás vinculado al período académico activo."}
              </h3>
              <p className="docente-sin-periodo-texto">
                No es posible gestionar horarios ni asesorías.
              </p>
              {periodoActivo && (
                <p className="docente-sin-periodo-texto">
                  Comunícate con el administrador o director del programa.
                </p>
              )}
              <button
                className="docente-sin-periodo-boton"
                onClick={() => setShowModalSinPeriodo(false)}
              >
                Entendido
              </button>
            </div>
          </div>
        )}

        {/* Mensaje de notificación */}
        {mensaje && (
          <div className={`docente-mensaje-notificacion ${tipoMensaje}`}>
            {mensaje}
          </div>
        )}

        {showUserMenu && (
          <div className="estudiante-user-menu-dropdown">
            <ul>
              <li
                onClick={() => {
                  setShowPerfil(true);
                  setShowCambiarClave(false);
                  setActiveSection("");
                  setShowUserMenu(false);
                  verificarPermisoCrearHorarios(); // Verificar permisos aquí también
                }}
              >
                <UserCircle size={20} strokeWidth={2} />
                <span>Perfil</span>
              </li>
              <li
                onClick={() => {
                  setShowCambiarClave(true);
                  setShowPerfil(false);
                  setActiveSection("");
                  setShowUserMenu(false);
                  verificarPermisoCrearHorarios(); // Verificar permisos aquí también
                }}
              >
                <Lock size={20} strokeWidth={2} />
                <span>Cambiar Clave</span>
              </li>
            </ul>
          </div>
        )}

        <div className="docente-content-area">{renderSectionContent()}</div>

        {/* Ventana emergente de confirmación */}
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
        {mostrarModalDetalles && asesoriaSeleccionada && (
          <div className="docente-modal-detalle-asesoria-backdrop">
            <div className="docente-modal-detalle-asesoria docente-modal-detalle-asesoria-lg">
              <div className="docente-modal-detalle-asesoria-header">
                <h3>
                  <FileText size={20} />
                  Detalles de la Asesoría
                </h3>
                <button
                  className="docente-modal-detalle-asesoria-close"
                  onClick={() => setMostrarModalDetalles(false)}
                >
                  <X size={20} />
                </button>
              </div>

              {cargandoDetalles ? (
                <div className="docente-modal-detalle-asesoria-loading">
                  <RefreshCw
                    size={32}
                    className="docente-modal-detalle-asesoria-spinner"
                  />
                  <p>Cargando detalles...</p>
                </div>
              ) : (
                <div className="docente-modal-detalle-asesoria-content">
                  {/* Información principal */}
                  <div className="docente-modal-detalle-asesoria-section">
                    <h4 className="docente-modal-detalle-asesoria-title">
                      Información General
                    </h4>
                    <div className="docente-modal-detalle-asesoria-grid">
                      <div className="docente-modal-detalle-asesoria-item">
                        <span className="docente-modal-detalle-asesoria-label">
                          Estado:
                        </span>
                        <span
                          className={`docente-modal-detalle-asesoria-status-badge status-${asesoriaSeleccionada.estado.toLowerCase()}`}
                        >
                          {asesoriaSeleccionada.estado}
                        </span>
                      </div>

                      <div className="docente-modal-detalle-asesoria-item">
                        <span className="docente-modal-detalle-asesoria-label">
                          Fecha de solicitud:
                        </span>
                        <span>
                          {ajustarFecha(asesoriaSeleccionada.fecha_solicitud)}
                        </span>
                      </div>

                      <div className="docente-modal-detalle-asesoria-item">
                        <span className="docente-modal-detalle-asesoria-label">
                          Total de bloques:
                        </span>
                        <span>
                          {asesoriaSeleccionada.total_bloques ||
                            asesoriaSeleccionada.bloques?.length ||
                            0}
                        </span>
                      </div>

                      <div className="docente-modal-detalle-asesoria-item">
                        <span className="docente-modal-detalle-asesoria-label">
                          Asignatura:
                        </span>
                        <span>{asesoriaSeleccionada.asignatura.nombre}</span>
                      </div>
                    </div>
                  </div>

                  {/* Resumen de asistencia general */}
                  <div className="docente-modal-detalle-asesoria-section">
                    <h4 className="docente-modal-detalle-asesoria-title">
                      <Users size={16} /> Resumen de Asistencia
                    </h4>
                    <div className="docente-modal-detalle-asesoria-grid">
                      <div className="docente-modal-detalle-asesoria-item">
                        <span className="docente-modal-detalle-asesoria-label">
                          Asistencia del{" "}
                          {asesoriaSeleccionada.es_grupal
                            ? "grupo"
                            : "estudiante"}
                          :
                        </span>
                        <span
                          className={`docente-modal-detalle-asesoria-status-badge status-${asesoriaSeleccionada.asistencia_estudiante
                            .toLowerCase()
                            .replace(/ /g, "-")}`}
                        >
                          {asesoriaSeleccionada.asistencia_estudiante}
                        </span>
                      </div>

                      <div className="docente-modal-detalle-asesoria-item">
                        <span className="docente-modal-detalle-asesoria-label">
                          Asistencia del docente:
                        </span>
                        <span
                          className={`docente-modal-detalle-asesoria-status-badge status-${asesoriaSeleccionada.asistencia_docente
                            .toLowerCase()
                            .replace(/ /g, "-")}`}
                        >
                          {asesoriaSeleccionada.asistencia_docente}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Información del estudiante / grupo */}
                  <div className="docente-modal-detalle-asesoria-section">
                    <h4 className="docente-modal-detalle-asesoria-title">
                      {asesoriaSeleccionada.es_grupal ? (
                        <Users size={16} />
                      ) : (
                        <User size={16} />
                      )}
                      {asesoriaSeleccionada.es_grupal
                        ? "Grupo de Investigación"
                        : "Estudiante"}
                    </h4>

                    {asesoriaSeleccionada.es_grupal &&
                    asesoriaSeleccionada.grupo ? (
                      <>
                        <div
                          className="docente-modal-detalle-asesoria-grid"
                          style={{ marginBottom: "12px" }}
                        >
                          <div className="docente-modal-detalle-asesoria-item">
                            <span className="docente-modal-detalle-asesoria-label">
                              Nombre del proyecto:
                            </span>
                            <span>
                              🔬{" "}
                              {asesoriaSeleccionada.grupo.nombre_proyecto ||
                                `Grupo ID ${asesoriaSeleccionada.grupo.id}`}
                            </span>
                          </div>
                        </div>
                        {obtenerParticipantes(asesoriaSeleccionada).map(
                          (est, idx) => (
                            <div
                              key={idx}
                              className="docente-modal-detalle-asesoria-grid"
                              style={{
                                borderTop:
                                  idx > 0
                                    ? "1px solid rgba(0,0,0,0.07)"
                                    : "none",
                                paddingTop: idx > 0 ? "10px" : 0,
                                marginBottom: "10px",
                              }}
                            >
                              <div className="docente-modal-detalle-asesoria-item">
                                <span className="docente-modal-detalle-asesoria-label">
                                  Integrante {idx + 1}:
                                </span>
                                <span>{est.nombre_usuario}</span>
                              </div>
                              <div className="docente-modal-detalle-asesoria-item">
                                <span className="docente-modal-detalle-asesoria-label">
                                  Correo:
                                </span>
                                <span className="correo-largo">
                                  {est.correo}
                                </span>
                              </div>
                              <div className="docente-modal-detalle-asesoria-item">
                                <span className="docente-modal-detalle-asesoria-label">
                                  Semestre:
                                </span>
                                <span>{est.semestre || "No especificado"}</span>
                              </div>
                              <div className="docente-modal-detalle-asesoria-item">
                                <span className="docente-modal-detalle-asesoria-label">
                                  Grupo:
                                </span>
                                <span>{est.grupo || "No especificado"}</span>
                              </div>
                            </div>
                          ),
                        )}
                      </>
                    ) : (
                      <div className="docente-modal-detalle-asesoria-grid">
                        <div className="docente-modal-detalle-asesoria-item">
                          <span className="docente-modal-detalle-asesoria-label">
                            Nombre:
                          </span>
                          <span>{asesoriaSeleccionada.estudiante?.nombre}</span>
                        </div>
                        <div className="docente-modal-detalle-asesoria-item">
                          <span className="docente-modal-detalle-asesoria-label">
                            Correo:
                          </span>
                          <span className="correo-largo">
                            {asesoriaSeleccionada.estudiante?.correo}
                          </span>
                        </div>
                        <div className="docente-modal-detalle-asesoria-item">
                          <span className="docente-modal-detalle-asesoria-label">
                            Semestre:
                          </span>
                          <span>
                            {asesoriaSeleccionada.estudiante?.semestre ||
                              "No especificado"}
                          </span>
                        </div>
                        <div className="docente-modal-detalle-asesoria-item">
                          <span className="docente-modal-detalle-asesoria-label">
                            Grupo:
                          </span>
                          <span>
                            {asesoriaSeleccionada.estudiante?.grupo ||
                              "No especificado"}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Información del docente */}
                  <div className="docente-modal-detalle-asesoria-section">
                    <h4 className="docente-modal-detalle-asesoria-title">
                      <GraduationCap size={16} /> Docente
                    </h4>
                    <div className="docente-modal-detalle-asesoria-grid">
                      <div className="docente-modal-detalle-asesoria-item">
                        <span className="docente-modal-detalle-asesoria-label">
                          Nombre:
                        </span>
                        <span>{asesoriaSeleccionada.docente.nombre}</span>
                      </div>
                      <div className="docente-modal-detalle-asesoria-item">
                        <span className="docente-modal-detalle-asesoria-label">
                          Correo:
                        </span>
                        <span className="correo-largo">
                          {asesoriaSeleccionada.docente.correo}
                        </span>
                      </div>
                      {asesoriaSeleccionada.docente.subtipo && (
                        <div className="docente-modal-detalle-asesoria-item">
                          <span className="docente-modal-detalle-asesoria-label">
                            Subtipo:
                          </span>
                          <span>{asesoriaSeleccionada.docente.subtipo}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Información del período */}
                  {asesoriaSeleccionada.periodo && (
                    <div className="docente-modal-detalle-asesoria-section">
                      <h4 className="docente-modal-detalle-asesoria-title">
                        <Calendar size={16} /> Período Académico
                      </h4>
                      <div className="docente-modal-detalle-asesoria-grid">
                        <div className="docente-modal-detalle-asesoria-item">
                          <span className="docente-modal-detalle-asesoria-label">
                            Código:
                          </span>
                          <span>{asesoriaSeleccionada.periodo.codigo}</span>
                        </div>
                        <div className="docente-modal-detalle-asesoria-item">
                          <span className="docente-modal-detalle-asesoria-label">
                            Vigencia:
                          </span>
                          <span>
                            {asesoriaSeleccionada.periodo.fecha_inicio} -{" "}
                            {asesoriaSeleccionada.periodo.fecha_fin}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Bloques de horario detallados */}
                  <div className="docente-modal-detalle-asesoria-section">
                    <h4 className="docente-modal-detalle-asesoria-title">
                      <CalendarClock size={16} /> Bloques de Horario
                    </h4>
                    <div className="docente-modal-detalle-asesoria-bloques-list">
                      {asesoriaSeleccionada.bloques &&
                        asesoriaSeleccionada.bloques.map((bloque, index) => {
                          const estadoEstudiante = formatearEstadoAsistencia(
                            bloque.asistencia_estudiante_por_docente,
                          );
                          const estadoDocentePorDocente =
                            formatearEstadoAsistencia(
                              bloque.asistencia_docente_por_docente,
                            );
                          const estadoDocentePorEstu =
                            formatearEstadoAsistencia(
                              bloque.asistencia_docente_por_estudiante,
                            );
                          const IconoEstudiante = estadoEstudiante.icon;
                          const IconoDocentePorDocente =
                            estadoDocentePorDocente.icon;
                          const IconoDocentePorEstu = estadoDocentePorEstu.icon;

                          return (
                            <div
                              key={bloque.id}
                              className="docente-modal-detalle-asesoria-bloque-item"
                            >
                              <div className="docente-modal-detalle-asesoria-bloque-header">
                                <h5>
                                  <Clock size={14} />
                                  Bloque {index + 1}
                                </h5>
                                {mostrarConflictoAsistencia(bloque)}
                              </div>

                              {bloque.conflicto_asistencia && (
                                <p className="docente-conflicto-hint">
                                  El docente puede corregir su registro en caso
                                  de error.
                                </p>
                              )}

                              <div className="docente-modal-detalle-asesoria-bloque-info">
                                <div className="docente-modal-detalle-asesoria-bloque-datetime">
                                  <div className="docente-modal-detalle-asesoria-fecha">
                                    <Calendar size={16} />
                                    <span>{formatFecha(bloque.fecha)}</span>
                                    {bloque.dia_semana && (
                                      <span className="docente-modal-detalle-asesoria-dia">
                                        ({bloque.dia_semana})
                                      </span>
                                    )}
                                  </div>
                                  <div className="docente-modal-detalle-asesoria-horario">
                                    <Clock size={16} />
                                    <span>
                                      {formatearHorario(bloque.hora_inicio)} -{" "}
                                      {formatearHorario(bloque.hora_fin)}
                                    </span>
                                  </div>
                                  <div className="docente-modal-detalle-asesoria-lugar">
                                    <MapPin size={16} />
                                    <span>
                                      {bloque.lugar || "No especificado"}
                                    </span>
                                  </div>
                                </div>

                                <div className="docente-modal-detalle-asesoria-asistencias">
                                  <h6>Registro de Asistencias</h6>

                                  {/* Asistencia del estudiante (registrada por el docente) */}
                                  <div className="docente-modal-detalle-asesoria-asistencia-item">
                                    <span className="docente-modal-detalle-asesoria-label">
                                      Estudiante (reg. por docente):
                                    </span>
                                    <span
                                      className={`docente-modal-detalle-asesoria-status-badge docente-modal-detalle-asesoria-status-${estadoEstudiante.color}`}
                                    >
                                      <IconoEstudiante size={14} />
                                      {estadoEstudiante.texto}
                                    </span>
                                  </div>

                                  {/* Asistencia del docente (autorregistro) */}
                                  <div className="docente-modal-detalle-asesoria-asistencia-item">
                                    <span className="docente-modal-detalle-asesoria-label">
                                      Docente (autorregistro):
                                    </span>
                                    <span
                                      className={`docente-modal-detalle-asesoria-status-badge docente-modal-detalle-asesoria-status-${estadoDocentePorDocente.color}`}
                                    >
                                      <IconoDocentePorDocente size={14} />
                                      {estadoDocentePorDocente.texto}
                                    </span>
                                  </div>

                                  {/* Asistencia del docente (registrada por el estudiante/grupo) */}
                                  <div className="docente-modal-detalle-asesoria-asistencia-item">
                                    <span className="docente-modal-detalle-asesoria-label">
                                      Docente (reg. por{" "}
                                      {asesoriaSeleccionada.es_grupal
                                        ? "grupo"
                                        : "estudiante"}
                                      ):
                                    </span>
                                    <span
                                      className={`docente-modal-detalle-asesoria-status-badge docente-modal-detalle-asesoria-status-${estadoDocentePorEstu.color}`}
                                    >
                                      <IconoDocentePorEstu size={14} />
                                      {estadoDocentePorEstu.texto}
                                    </span>
                                  </div>

                                  {/* Estado final calculado */}
                                  <div className="docente-modal-detalle-asesoria-asistencia-item estado-final">
                                    <span className="docente-modal-detalle-asesoria-label">
                                      <strong>Estado final docente:</strong>
                                    </span>
                                    <span
                                      className={`docente-modal-detalle-asesoria-status-badge status-final`}
                                    >
                                      {bloque.estado_asistencia_docente_final}
                                    </span>
                                  </div>
                                </div>

                                {/* Fechas de registro */}
                                {(bloque.fecha_registro_docente ||
                                  bloque.fecha_registro_estudiante) && (
                                  <div className="docente-modal-detalle-asesoria-fechas-registro">
                                    <h6>Fechas de Registro</h6>
                                    {bloque.fecha_registro_docente && (
                                      <div className="docente-modal-detalle-asesoria-fecha-registro">
                                        <span className="docente-modal-detalle-asesoria-label">
                                          Registro del docente:
                                        </span>
                                        <span>
                                          {ajustarFecha(
                                            bloque.fecha_registro_docente,
                                          )}
                                        </span>
                                      </div>
                                    )}
                                    {bloque.fecha_registro_estudiante && (
                                      <div className="docente-modal-detalle-asesoria-fecha-registro">
                                        <span className="docente-modal-detalle-asesoria-label">
                                          Registro del{" "}
                                          {asesoriaSeleccionada.es_grupal
                                            ? "grupo"
                                            : "estudiante"}
                                          :
                                        </span>
                                        <span>
                                          {ajustarFecha(
                                            bloque.fecha_registro_estudiante,
                                          )}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Contenido del bloque */}
                                {(bloque.temas_tratados ||
                                  bloque.observaciones) && (
                                  <div className="docente-modal-detalle-asesoria-contenido-bloque">
                                    {bloque.temas_tratados && (
                                      <div className="docente-modal-detalle-asesoria-temas">
                                        <span className="docente-modal-detalle-asesoria-label">
                                          <BookOpen size={14} />
                                          Temas tratados:
                                        </span>
                                        <p>{bloque.temas_tratados}</p>
                                      </div>
                                    )}
                                    {bloque.observaciones && (
                                      <div className="docente-modal-detalle-asesoria-observaciones">
                                        <span className="docente-modal-detalle-asesoria-label">
                                          <MessageSquare size={14} />
                                          Observaciones:
                                        </span>
                                        <p>{bloque.observaciones}</p>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Mostrar detalles de conflictos si los hay */}
                                {bloque.conflictos_detalle &&
                                  Object.keys(bloque.conflictos_detalle)
                                    .length > 0 && (
                                    <div className="docente-modal-detalle-asesoria-conflictos-detalle">
                                      <h6 className="conflicto-title">
                                        <AlertTriangle size={16} />
                                        Detalles del Conflicto
                                      </h6>
                                      {bloque.conflictos_detalle
                                        .asistencia_docente && (
                                        <div className="conflicto-item">
                                          <p>
                                            <strong>
                                              Conflicto en asistencia del
                                              docente:
                                            </strong>
                                          </p>
                                          <p>
                                            • Docente registró:{" "}
                                            {
                                              bloque.conflictos_detalle
                                                .asistencia_docente.docente_dice
                                            }
                                          </p>
                                          <p>
                                            • Estudiante registró:{" "}
                                            {
                                              bloque.conflictos_detalle
                                                .asistencia_docente
                                                .estudiante_dice
                                            }
                                          </p>
                                          <p className="conflicto-correccion-hint">
                                            El docente puede corregir su
                                            registro en caso de error.
                                          </p>
                                        </div>
                                      )}
                                    </div>
                                  )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>

                  {/* Motivo de la asesoría */}
                  <div className="docente-modal-detalle-asesoria-section">
                    <h4 className="docente-modal-detalle-asesoria-title">
                      <HelpCircle size={16} /> Motivo de la asesoría
                    </h4>
                    <div className="docente-modal-detalle-asesoria-text-content">
                      {asesoriaSeleccionada.motivo ||
                        "No se especificó un motivo."}
                    </div>
                  </div>

                  {/* Información de cancelación — solo si fue cancelada */}
                  {asesoriaSeleccionada.estado === "Cancelada" && (
                    <div className="docente-modal-detalle-asesoria-section docente-modal-detalle-cancelacion-section">
                      <h4 className="docente-modal-detalle-asesoria-title docente-modal-detalle-cancelacion-titulo">
                        <X size={16} /> Información de Cancelación
                      </h4>
                      <div className="docente-modal-detalle-asesoria-grid">
                        {asesoriaSeleccionada.cancelada_por && (
                          <div className="docente-modal-detalle-asesoria-item">
                            <span className="docente-modal-detalle-asesoria-label">
                              ¿Quién canceló?
                            </span>
                            <span
                              className={`docente-modal-cancelada-por docente-modal-cancelada-por-${asesoriaSeleccionada.cancelada_por.toLowerCase()}`}
                            >
                              {asesoriaSeleccionada.cancelada_por}
                            </span>
                          </div>
                        )}
                        {asesoriaSeleccionada.motivo_cancelacion && (
                          <div className="docente-modal-detalle-asesoria-item">
                            <span className="docente-modal-detalle-asesoria-label">
                              Motivo:
                            </span>
                            <span>
                              {asesoriaSeleccionada.motivo_cancelacion ===
                                "Otro" &&
                              asesoriaSeleccionada.descripcion_cancelacion
                                ? asesoriaSeleccionada.descripcion_cancelacion
                                : asesoriaSeleccionada.motivo_cancelacion}
                            </span>
                          </div>
                        )}
                        {asesoriaSeleccionada.fecha_cancelacion && (
                          <div className="docente-modal-detalle-asesoria-item">
                            <span className="docente-modal-detalle-asesoria-label">
                              Fecha de cancelación:
                            </span>
                            <span>
                              {formatearFechaLocal(
                                asesoriaSeleccionada.fecha_cancelacion,
                              )}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Información general de la asesoría - Solo si está finalizada */}
                  {(asesoriaSeleccionada.estado === "Finalizada" ||
                    asesoriaSeleccionada.ha_finalizado) && (
                    <>
                      {/* Temas tratados generales */}
                      {asesoriaSeleccionada.temas_tratados && (
                        <div className="docente-modal-detalle-asesoria-section">
                          <h4 className="docente-modal-detalle-asesoria-title">
                            <BookOpen size={16} /> Temas Tratados (General)
                          </h4>
                          <div className="docente-modal-detalle-asesoria-text-content">
                            {asesoriaSeleccionada.temas_tratados}
                          </div>
                        </div>
                      )}

                      {/* Observaciones generales */}
                      {asesoriaSeleccionada.observaciones && (
                        <div className="docente-modal-detalle-asesoria-section">
                          <h4 className="docente-modal-detalle-asesoria-title">
                            <MessageSquare size={16} /> Observaciones (General)
                          </h4>
                          <div className="docente-modal-detalle-asesoria-text-content">
                            {asesoriaSeleccionada.observaciones}
                          </div>
                        </div>
                      )}

                      {/* Compromisos */}
                      {asesoriaSeleccionada.compromisos && (
                        <div className="docente-modal-detalle-asesoria-section">
                          <h4 className="docente-modal-detalle-asesoria-title">
                            <CheckSquare size={16} /> Compromisos
                          </h4>
                          <div className="docente-modal-detalle-asesoria-text-content">
                            {asesoriaSeleccionada.compromisos}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {asesoriaSeleccionada.comentario && (
                    <div className="docente-modal-detalle-asesoria-section">
                      <h4 className="docente-modal-detalle-asesoria-title">
                        <MessageSquare size={16} />{" "}
                        {asesoriaSeleccionada.es_grupal
                          ? "Comentario del grupo"
                          : "Comentario del estudiante"}
                      </h4>
                      <div className="docente-modal-detalle-asesoria-text-content">
                        <p>"{asesoriaSeleccionada.comentario}"</p>
                        {asesoriaSeleccionada.fecha_comentario && (
                          <small>
                            Comentado el{" "}
                            {ajustarFecha(
                              asesoriaSeleccionada.fecha_comentario,
                            )}
                          </small>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="docente-modal-detalle-asesoria-footer">
                <button
                  className="docente-modal-detalle-asesoria-btn-secondary"
                  onClick={() => setMostrarModalDetalles(false)}
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {mostrarModalCancelacion && (
          <div className="docente-cancel-modal-backdrop">
            <div className="docente-cancel-modal">
              <div className="docente-cancel-modal-header">
                <h3>
                  <AlertTriangle size={20} />
                  Registrar Cancelación de Bloque
                </h3>
                <button
                  className="docente-cancel-modal-close"
                  onClick={() => {
                    setMostrarModalCancelacion(false);
                    setMensajeModal({ texto: "", tipo: "" });
                    setCancelacionForm({
                      fecha: "",
                      hora_inicio: "",
                      hora_fin: "",
                      motivo: "Otro",
                      descripcion: "",
                    });
                  }}
                >
                  <X size={20} />
                </button>
              </div>

              <div className="docente-cancel-modal-content">
                {/* ── NUEVO: Mensaje de error/éxito dentro del modal ── */}
                {mensajeModal.texto && (
                  <div
                    className={`docente-cancel-modal-mensaje ${mensajeModal.tipo}`}
                  >
                    {mensajeModal.tipo === "exito" ? (
                      <CheckCircle size={16} />
                    ) : (
                      <AlertTriangle size={16} />
                    )}
                    <span>{mensajeModal.texto}</span>
                  </div>
                )}

                {/* Fecha */}
                <div className="docente-cancel-form-group">
                  <label>
                    <span className="docente-cancel-label">Fecha *</span>
                    <input
                      type="date"
                      value={cancelacionForm.fecha}
                      onChange={(e) =>
                        setCancelacionForm({
                          ...cancelacionForm,
                          fecha: e.target.value,
                        })
                      }
                      min={(() => {
                        const hoy = new Date();
                        const fechaHoy = formatearFechaParaAPI(hoy);
                        return periodoActivo
                          ? fechaHoy > periodoActivo.fecha_inicio
                            ? fechaHoy
                            : periodoActivo.fecha_inicio
                          : fechaHoy;
                      })()}
                      max={periodoActivo?.fecha_fin}
                      className="docente-cancel-input"
                    />
                  </label>
                </div>

                {/* Hora inicio y fin */}
                <div className="docente-cancel-time-row">
                  <div className="docente-cancel-form-group">
                    <label>
                      <span className="docente-cancel-label">
                        Hora Inicio *
                      </span>
                      <input
                        type="time"
                        value={cancelacionForm.hora_inicio}
                        onChange={(e) =>
                          setCancelacionForm({
                            ...cancelacionForm,
                            hora_inicio: e.target.value,
                          })
                        }
                        min="07:00"
                        max="19:45"
                        step="900"
                        className="docente-cancel-input"
                      />
                    </label>
                  </div>
                  <div className="docente-cancel-form-group">
                    <label>
                      <span className="docente-cancel-label">Hora Fin *</span>
                      <input
                        type="time"
                        value={cancelacionForm.hora_fin}
                        onChange={(e) =>
                          setCancelacionForm({
                            ...cancelacionForm,
                            hora_fin: e.target.value,
                          })
                        }
                        min="07:15"
                        max="20:00"
                        step="900"
                        className="docente-cancel-input"
                      />
                    </label>
                  </div>
                </div>

                {/* Motivo */}
                <div className="docente-cancel-form-group">
                  <label>
                    <span className="docente-cancel-label">Motivo *</span>
                    <select
                      value={cancelacionForm.motivo}
                      onChange={(e) =>
                        setCancelacionForm({
                          ...cancelacionForm,
                          motivo: e.target.value,
                        })
                      }
                      className="docente-cancel-input"
                    >
                      <option value="Reunión">Reunión</option>
                      <option value="Capacitación">Capacitación</option>
                      <option value="Enfermedad">Enfermedad</option>
                      <option value="Asunto personal">Asunto personal</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </label>
                </div>

                {/* Descripción */}
                <div className="docente-cancel-form-group">
                  <label>
                    <span className="docente-cancel-label">
                      Descripción (opcional)
                    </span>
                    <textarea
                      value={cancelacionForm.descripcion}
                      onChange={(e) =>
                        setCancelacionForm({
                          ...cancelacionForm,
                          descripcion: e.target.value,
                        })
                      }
                      placeholder="Describe el motivo con más detalle..."
                      rows="3"
                      className="docente-cancel-textarea"
                    />
                  </label>
                </div>

                {/* Aviso */}
                <div className="docente-cancel-aviso">
                  <div className="docente-cancel-aviso-icon">⚠️</div>
                  <div className="docente-cancel-aviso-text">
                    <p>
                      Todas las asesorías <strong>Aprobadas</strong> o{" "}
                      <strong>En Curso</strong> dentro del rango horario serán
                      canceladas y los estudiantes serán{" "}
                      <strong>notificados por correo</strong>.
                    </p>
                  </div>
                </div>
              </div>

              <div className="docente-cancel-modal-footer">
                <button
                  className="docente-cancel-modal-btn-secondary"
                  onClick={() => {
                    setMostrarModalCancelacion(false);
                    setMensajeModal({ texto: "", tipo: "" });
                    setCancelacionForm({
                      fecha: "",
                      hora_inicio: "",
                      hora_fin: "",
                      motivo: "Otro",
                      descripcion: "",
                    });
                  }}
                >
                  Cancelar
                </button>
                <button
                  className="docente-cancel-modal-btn-primary"
                  onClick={handleCancelarBloque}
                  disabled={enviandoCancelacion}
                >
                  {enviandoCancelacion
                    ? "Registrando..."
                    : "Confirmar Cancelación"}
                </button>
              </div>
            </div>
          </div>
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

export default MenuDocentes;
