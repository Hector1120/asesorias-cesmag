import React, { useState, useEffect, useRef, useLayoutEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "../styles/PageEstudiante.css";
import "../styles/PageDirector.css";
import logoImage from "../assets/logo_cesmag.png";
import centreLogo from "../assets/logo2.png";
import Carousel from "../components/carousel/carousel";
import {
  User,
  UserCircle,
  Lock,
  Search,
  Eye,
  EyeOff,
  LogOut,
  CalendarPlus,
  Pencil,
  Trash2,
} from "lucide-react";
import Perfil from "./Perfil";
import CambiarClave from "./CambiarClave";
import ReportesPrograma from "./ReportesPrograma";

const Director = ({
  navbarOptions = [],
  welcomeText = "Bienvenido Director",
}) => {
  const navigate = useNavigate();
  const { logout, usuario } = useAuth();
  const [activeSection, setActiveSection] = useState("");
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showPerfil, setShowPerfil] = useState(false);
  const [showCambiarClave, setShowCambiarClave] = useState(false);
  const [modoGestionEstudiantes, setModoGestionEstudiantes] = useState("");
  const [estudianteEdicion, setEstudianteEdicion] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [mensajeUsuario, setMensajeUsuario] = useState("");
  const [listaEstudiantes, setListaEstudiantes] = useState([]);
  const [listaEstudiantesFiltrada, setListaEstudiantesFiltrada] = useState([]);
  const [modoGestionDocentes, setModoGestionDocentes] = useState("");
  const [docenteEdicion, setDocenteEdicion] = useState(null);
  const [listaDocentes, setListaDocentes] = useState([]);
  const [listaDocentesFiltrada, setListaDocentesFiltrada] = useState([]);
  const [modoGestionAsignaturas, setModoGestionAsignaturas] = useState("");
  const [listaAsignaturas, setListaAsignaturas] = useState([]);
  const [listaAsignaturasFiltrada, setListaAsignaturasFiltrada] = useState([]);
  const [listaAreas, setListaAreas] = useState([]);
  const [nuevaAreaNombre, setNuevaAreaNombre] = useState("");
  const [areaEdicion, setAreaEdicion] = useState(null);
  const [listaAreasFiltrada, setListaAreasFiltrada] = useState([]);
  const [horariosDocentes, setHorariosDocentes] = useState([]);
  const [cargandoHorarios, setCargandoHorarios] = useState(false);
  const [mensajeHorarios, setMensajeHorarios] = useState("");
  const [filtroCorreoHorarios, setFiltroCorreoHorarios] = useState("");
  const [vistaExpandida, setVistaExpandida] = useState(false);
  const [docentesExpandidos, setDocentesExpandidos] = useState({});
  const [peticionRealizada, setPeticionRealizada] = useState(false);
  const [actualizandoPermisos, setActualizandoPermisos] = useState(false);
  const [archivoExcel, setArchivoExcel] = useState(null);
  const [importandoEstudiantes, setImportandoEstudiantes] = useState(false);
  const [resultadoImportacion, setResultadoImportacion] = useState(null);
  const [hayPeriodoActivo, setHayPeriodoActivo] = useState(true);
  const [mensajePeriodo, setMensajePeriodo] = useState("");
  const [creandoEstudiante, setCreandoEstudiante] = useState(false);
  const [creandoDocente, setCreandoDocente] = useState(false);
  const [editandoEstudiante, setEditandoEstudiante] = useState(false);
  const [editandoDocente, setEditandoDocente] = useState(false);
  const [creandoArea, setCreandoArea] = useState(false);
  const [creandoAsignatura, setCreandoAsignatura] = useState(false);
  const [editandoArea, setEditandoArea] = useState(false);
  const [editandoAsignatura, setEditandoAsignatura] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [navOverflows, setNavOverflows] = useState(false);

  const navbarRef = useRef(null);
  const navOptionsRef = useRef(null);
  const navOptionsNaturalWidth = useRef(null);

  useLayoutEffect(() => {
    if (!navOptionsRef.current || !navbarRef.current) return;

    // Mide el ancho natural de las opciones mientras son visibles (primer render)
    navOptionsNaturalWidth.current = navOptionsRef.current.scrollWidth;

    const checkOverflow = () => {
      if (!navbarRef.current || navOptionsNaturalWidth.current === null) return;
      const navbarEl = navbarRef.current;
      const navLeftEl = navbarEl.querySelector(".estudiante-nav-left");
      const userActionsEl = navbarEl.querySelector(
        ".estudiante-user-actions-only",
      );
      const navbarWidth = navbarEl.clientWidth;
      const navLeftWidth = navLeftEl ? navLeftEl.offsetWidth : 0;
      const userActionsWidth = userActionsEl ? userActionsEl.offsetWidth : 0;
      // Espacio reservado para el botón hamburguesa (40px) + gaps + padding derecho (~32px)
      const reservedSpace = 72;
      const available =
        navbarWidth - navLeftWidth - userActionsWidth - reservedSpace;
      setNavOverflows(navOptionsNaturalWidth.current > available);
    };

    checkOverflow();

    const observer = new ResizeObserver(checkOverflow);
    observer.observe(navbarRef.current);
    return () => observer.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [mostrarResultadoImportacion, setMostrarResultadoImportacion] =
    useState(false);
  const [filtrosAreas, setFiltrosAreas] = useState({
    nombre: "",
  });

  // NUEVO ESTADO: Para verificar si el director pertenece al periodo activo
  const [directorEnPeriodoActivo, setDirectorEnPeriodoActivo] = useState(true);
  const [mensajePeriodoDirector, setMensajePeriodoDirector] = useState("");
  const [showPeriodoModal, setShowPeriodoModal] = useState(false);

  const [filtrosAsignaturas, setFiltrosAsignaturas] = useState({
    nombre: "",
    area: "",
    semestre: "",
  });

  const [nuevaArea, setNuevaArea] = useState({
    nombre: "",
    docentes: [],
  });
  const [nuevaAsignatura, setNuevaAsignatura] = useState({
    nombre: "",
    area: "",
    semestre: "",
    docentes: [],
  });
  const [asignaturaEdicion, setAsignaturaEdicion] = useState({
    id: null,
    nombre: "",
    area: "",
    semestre: "",
    docentes: [],
    nuevaArea: "", // Nuevo campo para almacenar el valor de la nueva área
  });

  const [filtrosDocentes, setFiltrosDocentes] = useState({
    correo: "",
    nombre_usuario: "",
  });
  const [nuevoDocente, setNuevoDocente] = useState({
    correo: "",
    nombre_usuario: "",
    subtipo_docente: "",
  });
  const [filtros, setFiltros] = useState({
    correo: "",
    nombre_usuario: "",
    rol: "",
    semestre: "",
    grupo: "",
  });
  const [nuevoUsuario, setNuevoUsuario] = useState({
    correo: "",
    nombre_usuario: "",
    rol: "Estudiante",
    semestre: "", // Default value
    grupo: "", // Default value
  });

  // ── Estados de búsqueda (solo texto, sin cálculos aquí) ──────────────────────
  const [busquedaEstudianteNuevo, setBusquedaEstudianteNuevo] = useState("");
  const [busquedaEstudianteEdicion, setBusquedaEstudianteEdicion] =
    useState("");

  // ── Listas auxiliares para los selectores del formulario de grupos ────────────
  const [listaAsignaturasInvestigacion, setListaAsignaturasInvestigacion] =
    useState([]);
  const [listaDocentesGrupo, setListaDocentesGrupo] = useState([]);
  const [listaEstudiantesGrupo, setListaEstudiantesGrupo] = useState([]);

  // ── Cálculos derivados: DEBEN ir DESPUÉS de que listaEstudiantesGrupo exista ──
  const estudiantesFiltradosNuevo = busquedaEstudianteNuevo.trim()
    ? listaEstudiantesGrupo.filter((est) => {
        const q = busquedaEstudianteNuevo.toLowerCase();
        return (
          est.nombre_usuario?.toLowerCase().includes(q) ||
          est.correo?.toLowerCase().includes(q)
        );
      })
    : [];

  const estudiantesFiltradosEdicion = busquedaEstudianteEdicion.trim()
    ? listaEstudiantesGrupo.filter((est) => {
        const q = busquedaEstudianteEdicion.toLowerCase();
        return (
          est.nombre_usuario?.toLowerCase().includes(q) ||
          est.correo?.toLowerCase().includes(q)
        );
      })
    : [];

  const [modoGestionGrupos, setModoGestionGrupos] = useState("");
  const [listaGrupos, setListaGrupos] = useState([]);
  const [listaGruposFiltrada, setListaGruposFiltrada] = useState([]);
  const [grupoEdicion, setGrupoEdicion] = useState(null);
  const [grupoEdicionEstadoOriginal, setGrupoEdicionEstadoOriginal] =
    useState(null);
  const [creandoGrupo, setCreandoGrupo] = useState(false);
  const [editandoGrupo, setEditandoGrupo] = useState(false);
  const [filtrosGrupos, setFiltrosGrupos] = useState({
    nombre_proyecto: "",
    asignatura: "",
    estado: "",
  });
  const [nuevoGrupo, setNuevoGrupo] = useState({
    nombre_proyecto: "",
    asignatura_id: "",
    docente_id: "",
    estudiantes_ids: [],
    estado: "Activo",
  });

  const [grupoAClonar, setGrupoAClonar] = useState(null);
  const [clonandoGrupo, setClonandoGrupo] = useState(false);
  const [datosClonacion, setDatosClonacion] = useState({
    nombre_proyecto: "",
    docente_id: "",
    estudiantes_ids: [],
  });
  // Redirigir al subdirectorio correcto si el usuario tiene un subtipo asignado
  // y está en la ruta genérica /directores (navbarOptions vacío)
  useEffect(() => {
    if (navbarOptions.length > 0 || !usuario?.subtipo_director) return;
    const subtipo = usuario.subtipo_director;
    if (subtipo === "Director de Ing.Sistemas") {
      navigate("/directores/ing-sistemas", { replace: true });
    } else if (subtipo === "Director de Ing.Electrónica") {
      navigate("/directores/ing-electronica", { replace: true });
    } else if (subtipo === "Director de Humanidades") {
      navigate("/directores/humanidades", { replace: true });
    } else if (subtipo === "Director de Ciencias Básicas") {
      navigate("/directores/ciencias-basicas", { replace: true });
    } else if (subtipo === "Director de Idiomas") {
      navigate("/directores/idiomas", { replace: true });
    }
  }, [usuario?.subtipo_director, navbarOptions.length, navigate]);

  useEffect(() => {
    if (mensajeUsuario) {
      const timer = setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);

      return () => clearTimeout(timer);
    }
  }, [mensajeUsuario]);

  useEffect(() => {
    if (mensajeHorarios) {
      const timer = setTimeout(() => {
        setMensajeHorarios("");
      }, 3000);

      return () => clearTimeout(timer);
    }
  }, [mensajeHorarios]);

  // Si no se proporcionan opciones específicas, usar estas opciones predeterminadas
  const defaultOptions = [
    { id: "gestion-usuarios", label: "Gestión de Usuarios" },
    { id: "gestion-horarios", label: "Gestión de Horarios" },
    { id: "gestion-asignaturas", label: "Gestión de Asignaturas" },
  ];

  // Usar opciones proporcionadas o las predeterminadas
  const options = navbarOptions.length > 0 ? navbarOptions : defaultOptions;

  // MODIFICAR el useEffect existente para verificar también la pertenencia del director
  useEffect(() => {
    const verificarPeriodoActivoYDirector = async () => {
      try {
        // Primero verificamos si existe periodo activo
        const responsePeriodo = await fetch(
          "https://api.academicadvising.online/periodo-vigente/",
          {
            method: "GET",
            credentials: "include",
          },
        );

        if (!responsePeriodo.ok) {
          setHayPeriodoActivo(false);
          setDirectorEnPeriodoActivo(false);
          setMensajePeriodoDirector(
            "No hay un período académico activo. La gestión académica se encuentra deshabilitada. Solo es posible consultar reportes.",
          );
          return;
        }

        const periodoData = await responsePeriodo.json();
        setHayPeriodoActivo(true);

        // Verificamos si el director pertenece al periodo activo
        try {
          // Intentamos obtener los horarios de docentes (esto requiere que el director esté en el periodo)
          const responseHorarios = await fetch(
            "https://api.academicadvising.online/obtener-horarios-docentes/",
            {
              method: "GET",
              credentials: "include",
            },
          );

          if (responseHorarios.ok) {
            setDirectorEnPeriodoActivo(true);
            setMensajePeriodoDirector("");
          } else {
            const errorData = await responseHorarios.json();
            if (
              responseHorarios.status === 400 &&
              errorData.mensaje?.includes(
                "No está registrado como Director en el periodo activo",
              )
            ) {
              setDirectorEnPeriodoActivo(false);
              setMensajePeriodoDirector(
                "No hay un período académico activo. La gestión académica se encuentra deshabilitada. Solo es posible consultar reportes.",
              );
            } else {
              // Otro tipo de error, asumimos que sí está
              setDirectorEnPeriodoActivo(true);
              setMensajePeriodoDirector("");
            }
          }
        } catch (error) {
          console.error("Error al verificar pertenencia del director:", error);
          // Por defecto, asumimos que no está para ser conservadores
          setDirectorEnPeriodoActivo(false);
          setMensajePeriodoDirector(
            "No hay un período académico activo. La gestión académica se encuentra deshabilitada. Solo es posible consultar reportes.",
          );
        }
      } catch (error) {
        console.error("Error al verificar periodo activo:", error);
        setHayPeriodoActivo(false);
        setDirectorEnPeriodoActivo(false);
        setMensajePeriodoDirector(
          "No hay un período académico activo. La gestión académica se encuentra deshabilitada. Solo es posible consultar reportes.",
        );
      }
    };

    verificarPeriodoActivoYDirector();
  }, []);

  useEffect(() => {
    if (!directorEnPeriodoActivo) {
      setShowPeriodoModal(true);
    }
  }, [directorEnPeriodoActivo]);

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
  const handleRolChange = (e) => {
    setNuevoUsuario({
      ...nuevoUsuario,
      rol: e.target.value,
    });
  };

  // FUNCIÓN AUXILIAR: Para verificar si un botón debe estar habilitado
  const botonHabilitado = (seccionId) => {
    // El botón de reportes siempre está habilitado
    if (seccionId === "reportes-programa" || seccionId === "reportes") {
      return true;
    }
    // Los demás botones solo están habilitados si el director pertenece al periodo activo
    return directorEnPeriodoActivo;
  };

  // MODIFICAR la función handleSectionClick para prevenir clics en secciones no permitidas
  const handleSectionClick = (section) => {
    // Si la sección no es de reportes y el director no está en periodo activo, no hacer nada
    if (
      section !== "reportes-programa" &&
      section !== "reportes" &&
      !directorEnPeriodoActivo
    ) {
      return;
    }

    setModoGestionEstudiantes("");
    setModoGestionDocentes("");
    setModoGestionAsignaturas("");
    setActiveSection(activeSection === section ? "" : section);
    setShowPerfil(false);
    setShowCambiarClave(false);
    window.scrollTo(0, 0);
  };

  const toggleUserMenu = (e) => {
    e.stopPropagation(); // Evita que el click cierre el menú inmediatamente
    setShowMobileMenu(false);
    setShowUserMenu(!showUserMenu);
  };

  const formatearHora = (hora) => {
    if (!hora) return "";

    const [horaStr, minutosStr] = hora.split(":");
    let horas = parseInt(horaStr, 10);
    const minutos = minutosStr || "00";
    const ampm = horas >= 12 ? "pm" : "am";
    horas = horas % 12;
    horas = horas ? horas : 12; // las 0 horas deben ser 12 en formato 12h

    return `${horas}:${minutos} ${ampm}`;
  };

  // Función para formatear fecha
  const formatFecha = (fechaStr) => {
    if (!fechaStr) return "";
    const fecha = new Date(fechaStr);

    const opciones = { day: "numeric", month: "long", year: "numeric" };
    const fechaFormateada = fecha.toLocaleDateString("es-ES", {
      ...opciones,
      timeZone: "UTC",
    });

    // fechaFormateada devuelve: "22 de septiembre de 2025"
    const [dia, mes, año] = fechaFormateada.split(" de ");
    return `${mes.charAt(0).toUpperCase() + mes.slice(1)} ${dia} de ${año}`;
  };

  const handleArchivoExcelChange = (e) => {
    const archivo = e.target.files[0];
    if (archivo) {
      // Validar que sea un archivo Excel
      if (archivo.name.endsWith(".xlsx") || archivo.name.endsWith(".xls")) {
        setArchivoExcel(archivo);
        setMensajeUsuario("");
      } else {
        setMensajeUsuario(
          "Por favor seleccione un archivo Excel (.xlsx o .xls)",
        );
        setArchivoExcel(null);
      }
    }
  };

  const handleImportarEstudiantes = async (e) => {
    e.preventDefault();

    if (!archivoExcel) {
      setMensajeUsuario("Por favor seleccione un archivo Excel");
      return;
    }

    setImportandoEstudiantes(true);
    setMensajeUsuario("");

    const formData = new FormData();
    formData.append("archivo", archivoExcel);

    try {
      const response = await fetch(
        "https://api.academicadvising.online/importar-estudiantes-excel/",
        {
          method: "POST",
          credentials: "include",
          body: formData,
        },
      );

      const data = await response.json();

      if (response.ok) {
        setResultadoImportacion(data.resultados);
        setMostrarResultadoImportacion(true);
        setMensajeUsuario(data.mensaje);
        setArchivoExcel(null);
        // Limpiar el input file
        const fileInput = document.getElementById("archivoExcel");
        if (fileInput) fileInput.value = "";

        // Actualizar la lista de usuarios si está visible
        if (modoGestionEstudiantes === "listar") {
          await handleListarEstudiantes();
        }
      } else {
        setMensajeUsuario(data.mensaje || "Error al importar estudiantes");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión al importar estudiantes");
      console.error("Error:", error);
    } finally {
      setImportandoEstudiantes(false);
    }
  };

  const handleObtenerFormatoExcel = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/obtener-plantilla-estudiantes/",
        {
          method: "GET",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (response.ok) {
        // Mostrar información del formato en un alert o modal
        const formatoInfo = `
FORMATO REQUERIDO PARA IMPORTAR ESTUDIANTES:

Columnas necesarias en el archivo Excel:
• Columna C: Código semestre-grupo (formato: 1-A-M, 2-B-T, etc.)
• Columna H: Nombre completo del estudiante
• Columna M: Correo electrónico institucional

Semestres válidos: 1 al 10
Grupos válidos: A, B, C, D, E

Notas importantes:
• El archivo debe ser formato Excel (.xlsx o .xls)
• Se generará automáticamente una contraseña para cada estudiante
• Se enviará un correo con las credenciales a cada estudiante
• Se asignará automáticamente al período activo actual
      `;

        alert(formatoInfo);
      } else {
        setMensajeUsuario("Error al obtener información del formato");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    }
  };

  const cerrarResultadoImportacion = () => {
    setMostrarResultadoImportacion(false);
    setResultadoImportacion(null);
  };

  const renderResultadoImportacion = () => {
    if (!resultadoImportacion) return null;

    return (
      <div className="admin-importacion-resultado-overlay">
        <div className="admin-importacion-resultado-modal">
          <div className="admin-importacion-resultado-header">
            <h3>Resultado de la Importación</h3>
            <button
              className="admin-close-button"
              onClick={cerrarResultadoImportacion}
            >
              ×
            </button>
          </div>

          <div className="admin-importacion-resultado-summary">
            <div className="admin-resultado-stat">
              <span className="admin-stat-number success">
                {resultadoImportacion.exitosos}
              </span>
              <span className="admin-stat-label">Estudiantes creados</span>
            </div>
            <div className="admin-resultado-stat">
              <span className="admin-stat-number error">
                {resultadoImportacion.errores}
              </span>
              <span className="admin-stat-label">Errores encontrados</span>
            </div>
          </div>

          {resultadoImportacion.estudiantes_creados.length > 0 && (
            <div className="admin-estudiantes-creados">
              <h4>Estudiantes creados exitosamente:</h4>
              <div className="admin-estudiantes-lista">
                {resultadoImportacion.estudiantes_creados.map(
                  (estudiante, index) => (
                    <div key={index} className="admin-estudiante-item">
                      <span className="admin-estudiante-nombre">
                        {estudiante.nombre}
                      </span>
                      <span className="admin-estudiante-correo">
                        {estudiante.correo}
                      </span>
                      <span className="admin-estudiante-semestre">
                        Sem: {estudiante.semestre}
                      </span>
                      <span className="admin-estudiante-grupo">
                        Grupo: {estudiante.grupo}
                      </span>
                      <span
                        className={`admin-correo-status ${
                          estudiante.correo_enviado ? "success" : "error"
                        }`}
                      >
                        {estudiante.correo_enviado
                          ? "✓ Correo enviado"
                          : "✗ Error en correo"}
                      </span>
                    </div>
                  ),
                )}
              </div>
            </div>
          )}

          {resultadoImportacion.detalles_errores.length > 0 && (
            <div className="admin-errores-detalle">
              <h4>Errores encontrados:</h4>
              <div className="admin-errores-lista">
                {resultadoImportacion.detalles_errores.map((error, index) => (
                  <div key={index} className="admin-error-item">
                    {error}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="admin-importacion-resultado-actions">
            <button
              className="admin-submit-button"
              onClick={cerrarResultadoImportacion}
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    );
  };

  const handleCrearEstudiante = async (e) => {
    e.preventDefault();
    if (creandoEstudiante) {
      return;
    }

    setCreandoEstudiante(true);
    setMensajeUsuario("");
    try {
      const response = await fetch(
        "https://api.academicadvising.online/crear-estudiante/",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(nuevoUsuario),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setMensajeUsuario(
          `Estudiante creado exitosamente. Contraseña enviada a ${nuevoUsuario.correo}`,
        );
        setNuevoUsuario({
          correo: "",
          nombre_usuario: "",
          rol: "Estudiante",
          semestre: "",
          grupo: "",
        });
        // Actualizar la lista de usuarios en segundo plano, pero NO cambiar el modo
        fetch("https://api.academicadvising.online/listar-estudiantes/", {
          method: "GET",
          credentials: "include",
        })
          .then((response) => response.json())
          .then((data) => {
            if (response.ok) {
              setListaEstudiantes(data);
              setListaEstudiantesFiltrada(data);
            }
          })
          .catch((error) => console.error("Error actualizando lista:", error));
      } else {
        setMensajeUsuario(data.mensaje || "Error al crear usuario");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    } finally {
      setCreandoEstudiante(false);
    }
  };

  const handleEditarEstudiante = async (usuario) => {
    setEstudianteEdicion({ ...usuario, password: "" }); // Add password field
    setModoGestionEstudiantes("editar");
    setShowPassword(false);
  };

  const handleSubmitEdicion = async (e) => {
    e.preventDefault();

    // PREVENIR MÚLTIPLES PETICIONES
    if (editandoEstudiante) {
      return;
    }

    setEditandoEstudiante(true);
    setMensajeUsuario("");

    try {
      const response = await fetch(
        `https://api.academicadvising.online/detalle-estudiante/${estudianteEdicion.id}/`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            correo: estudianteEdicion.correo,
            nombre_usuario: estudianteEdicion.nombre_usuario,
            is_active: estudianteEdicion.is_active,
            password: estudianteEdicion.password,
            semestre: estudianteEdicion.semestre,
            grupo: estudianteEdicion.grupo,
          }),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setMensajeUsuario("Usuario actualizado exitosamente");
        await handleListarEstudiantes();
        setModoGestionEstudiantes("listar");
        setEstudianteEdicion(null);
      } else {
        setMensajeUsuario(data.mensaje || "Error al actualizar usuario");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    } finally {
      setEditandoEstudiante(false);
    }
  };

  const handleListarEstudiantes = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/listar-estudiantes/",
        {
          method: "GET",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (response.ok) {
        setListaEstudiantes(data);
        setListaEstudiantesFiltrada(data);
        setModoGestionEstudiantes("listar");
      } else {
        setMensajeUsuario("Error al obtener la lista de estudiantes");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    }
  };

  const aplicarFiltros = () => {
    let usuariosFiltrados = [...listaEstudiantes];

    // Filtrar por correo
    if (filtros.correo) {
      usuariosFiltrados = usuariosFiltrados.filter((usuario) =>
        usuario.correo.toLowerCase().includes(filtros.correo.toLowerCase()),
      );
    }
    // Filtrar por nombre
    if (filtros.nombre_usuario) {
      usuariosFiltrados = usuariosFiltrados.filter((usuario) =>
        usuario.nombre_usuario
          .toLowerCase()
          .includes(filtros.nombre_usuario.toLowerCase()),
      );
    }

    // Filtrar por semestre
    if (filtros.semestre) {
      usuariosFiltrados = usuariosFiltrados.filter(
        (usuario) => usuario.semestre === filtros.semestre,
      );
    }

    // Filtrar por grupo
    if (filtros.grupo) {
      usuariosFiltrados = usuariosFiltrados.filter(
        (usuario) => usuario.grupo === filtros.grupo,
      );
    }

    setListaEstudiantesFiltrada(usuariosFiltrados);
  };

  const handleFiltroChange = (e) => {
    const { name, value } = e.target;
    setFiltros({
      ...filtros,
      [name]: value,
    });
  };
  const handleEliminarEstudiante = async (usuarioAEliminar) => {
    const confirmacion = window.confirm(
      `¿Estás seguro de desactivar al estudiante ${usuarioAEliminar.correo}?\n\nEl estudiante quedará inactivo pero se conservará su historial.`,
    );

    if (confirmacion) {
      try {
        const response = await fetch(
          `https://api.academicadvising.online/detalle-estudiante/${usuarioAEliminar.id}/`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              correo: usuarioAEliminar.correo,
              nombre_usuario: usuarioAEliminar.nombre_usuario,
              semestre: usuarioAEliminar.semestre || "",
              grupo: usuarioAEliminar.grupo || "",
              is_active: false,
            }),
          },
        );

        const data = await response.json();

        if (response.ok) {
          setMensajeUsuario(
            data.mensaje || "Estudiante desactivado exitosamente",
          );
          await handleListarEstudiantes();
        } else {
          setMensajeUsuario(data.mensaje || "Error al desactivar estudiante");
        }

        setTimeout(() => setMensajeUsuario(""), 3000);
      } catch (error) {
        setMensajeUsuario("Error de conexión");
        console.error("Error:", error);
        setTimeout(() => setMensajeUsuario(""), 3000);
      }
    }
  };

  const handleCrearDocente = async (e) => {
    e.preventDefault();
    if (creandoDocente) {
      return;
    }
    setCreandoDocente(true);
    setMensajeUsuario("");
    try {
      const response = await fetch(
        "https://api.academicadvising.online/crear-docente/",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(nuevoDocente),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setMensajeUsuario(
          `Docente creado exitosamente. Contraseña enviada a ${nuevoDocente.correo}`,
        );
        setNuevoDocente({
          correo: "",
          nombre_usuario: "",
          subtipo_docente: "",
        });
        // Actualizar la lista de docentes en segundo plano, pero NO cambiar el modo
        fetch("https://api.academicadvising.online/listar-docentes/", {
          method: "GET",
          credentials: "include",
        })
          .then((response) => response.json())
          .then((data) => {
            if (response.ok) {
              setListaDocentes(data);
              setListaDocentesFiltrada(data);
            }
          })
          .catch((error) => console.error("Error actualizando lista:", error));
      } else {
        setMensajeUsuario(data.mensaje || "Error al crear docente");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    } finally {
      setCreandoDocente(false);
    }
  };

  const handleListarDocentes = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/listar-docentes/",
        {
          method: "GET",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (response.ok) {
        setListaDocentes(data);
        setListaDocentesFiltrada(data);
        setModoGestionDocentes("listar");
      } else {
        setMensajeUsuario("Error al obtener la lista de docentes");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    }
  };

  const handleEditarDocente = async (docente) => {
    setDocenteEdicion({ ...docente, password: "" });
    setModoGestionDocentes("editar");
    setShowPassword(false);
  };

  const handleSubmitEdicionDocente = async (e) => {
    e.preventDefault();

    // PREVENIR MÚLTIPLES PETICIONES
    if (editandoDocente) {
      return;
    }

    setEditandoDocente(true);
    setMensajeUsuario("");

    try {
      const response = await fetch(
        `https://api.academicadvising.online/detalle-docente/${docenteEdicion.id}/`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            correo: docenteEdicion.correo,
            nombre_usuario: docenteEdicion.nombre_usuario,
            is_active: docenteEdicion.is_active,
            password: docenteEdicion.password,
          }),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setMensajeUsuario("Docente actualizado exitosamente");
        await handleListarDocentes();
        setModoGestionDocentes("listar");
        setDocenteEdicion(null);
      } else {
        setMensajeUsuario(data.mensaje || "Error al actualizar docente");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    } finally {
      setEditandoDocente(false);
    }
  };

  const handleEliminarDocente = async (docenteAEliminar) => {
    const confirmacion = window.confirm(
      `¿Estás seguro de desactivar al docente ${docenteAEliminar.correo}?\n\nEl docente quedará inactivo pero se conservarán todas sus relaciones con asignaturas y áreas.`,
    );

    if (confirmacion) {
      try {
        const response = await fetch(
          `https://api.academicadvising.online/detalle-docente/${docenteAEliminar.id}/`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              correo: docenteAEliminar.correo,
              nombre_usuario: docenteAEliminar.nombre_usuario,
              is_active: false,
            }),
          },
        );

        const data = await response.json();

        if (response.ok) {
          setMensajeUsuario(data.mensaje || "Docente desactivado exitosamente");
          await handleListarDocentes();
        } else {
          setMensajeUsuario(data.mensaje || "Error al desactivar docente");
        }

        setTimeout(() => setMensajeUsuario(""), 3000);
      } catch (error) {
        setMensajeUsuario("Error de conexión");
        console.error("Error:", error);
        setTimeout(() => setMensajeUsuario(""), 3000);
      }
    }
  };

  const aplicarFiltrosDocentes = () => {
    let docentesFiltrados = [...listaDocentes];

    // Filtrar por correo
    if (filtrosDocentes.correo) {
      docentesFiltrados = docentesFiltrados.filter((docente) =>
        docente.correo
          .toLowerCase()
          .includes(filtrosDocentes.correo.toLowerCase()),
      );
    }
    // Filtrar por nombre
    if (filtrosDocentes.nombre_usuario) {
      docentesFiltrados = docentesFiltrados.filter((docente) =>
        docente.nombre_usuario
          .toLowerCase()
          .includes(filtrosDocentes.nombre_usuario.toLowerCase()),
      );
    }

    setListaDocentesFiltrada(docentesFiltrados);
  };

  const handleFiltroDocenteChange = (e) => {
    const { name, value } = e.target;
    setFiltrosDocentes({
      ...filtrosDocentes,
      [name]: value,
    });
  };

  const limpiarFiltrosDocentes = () => {
    setFiltrosDocentes({
      correo: "",
      nombre_usuario: "",
    });
  };

  // Aplicar filtros cada vez que cambian los filtros o la lista de usuarios
  useEffect(() => {
    aplicarFiltros();
  }, [filtros, listaEstudiantes]);

  useEffect(() => {
    aplicarFiltrosDocentes();
  }, [filtrosDocentes, listaDocentes]);

  const limpiarFiltros = () => {
    setFiltros({
      correo: "",
      nombre_usuario: "",
      rol: "",
      semestre: "",
      grupo: "",
    });
  };

  const renderListaEstudiantes = () => {
    return (
      <div className="director-users-list-container">
        <div className="director-search-form">
          <h3>Filtrar Estudiantes</h3>
          <div className="director-search-fields">
            <div className="director-form-group">
              <label htmlFor="filtroCorreo">Correo:</label>
              <div className="director-search-input">
                <input
                  type="text"
                  id="filtroCorreo"
                  name="correo"
                  value={filtros.correo}
                  onChange={handleFiltroChange}
                  placeholder="Buscar por correo"
                />
                <Search size={20} className="director-search-icon" />
              </div>
            </div>
            <div className="director-form-group">
              <label htmlFor="filtroNombre">Nombre:</label>
              <div className="director-search-input">
                <input
                  type="text"
                  id="filtroNombre"
                  name="nombre_usuario"
                  value={filtros.nombre_usuario}
                  onChange={handleFiltroChange}
                  placeholder="Buscar por nombre"
                />
                <Search size={20} className="director-search-icon" />
              </div>
            </div>

            <div className="director-form-group">
              <label htmlFor="filtroSemestre">Semestre:</label>
              <select
                id="filtroSemestre"
                name="semestre"
                value={filtros.semestre}
                onChange={handleFiltroChange}
              >
                <option value="">Todos</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                  <option key={num} value={num.toString()}>
                    {num}
                  </option>
                ))}
              </select>
            </div>

            <div className="director-form-group">
              <label htmlFor="filtroGrupo">Grupo:</label>
              <select
                id="filtroGrupo"
                name="grupo"
                value={filtros.grupo}
                onChange={handleFiltroChange}
              >
                <option value="">Todos</option>
                {["A", "B", "C", "D", "E"].map((letra) => (
                  <option key={letra} value={letra}>
                    {letra}
                  </option>
                ))}
              </select>
            </div>
            <div className="director-form-group">
              <button
                type="button"
                className="director-clear-filter"
                onClick={limpiarFiltros}
              >
                Limpiar Filtros
              </button>
            </div>
          </div>
        </div>
        <div className="director-users-table-container">
          <p>Total de usuarios mostrados: {listaEstudiantesFiltrada.length}</p>
          <table className="director-users-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Correo</th>
                <th>Nombre</th>
                <th>Rol</th>
                <th>Semestre</th>
                <th>Grupo</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {listaEstudiantesFiltrada.length > 0 ? (
                listaEstudiantesFiltrada.map((usuarioItem) => (
                  <tr key={usuarioItem.id}>
                    <td>{usuarioItem.id}</td>
                    <td>{usuarioItem.correo}</td>
                    <td>{usuarioItem.nombre_usuario}</td>
                    <td>{usuarioItem.rol}</td>
                    <td>{usuarioItem.semestre}</td>
                    <td>{usuarioItem.grupo}</td>
                    <td>
                      <span
                        className={`${
                          usuarioItem.is_active
                            ? "director-status-activo"
                            : "director-status-inactivo"
                        }`}
                      >
                        {usuarioItem.is_active ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td>
                      <div className="director-table-actions">
                        <button
                          className="director-edit-button"
                          onClick={() => handleEditarEstudiante(usuarioItem)}
                          title="Editar Usuario"
                        >
                          ✏️
                        </button>
                        <button
                          className="director-delete-button"
                          onClick={() => handleEliminarEstudiante(usuarioItem)}
                          title="Eliminar Usuario"
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="director-no-results">
                    No se encontraron usuarios con los filtros aplicados
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderListaDocentes = () => {
    return (
      <div className="director-users-list-container">
        <div className="director-search-form">
          <h3>Filtrar Docentes</h3>
          <div className="director-search-fields">
            <div className="director-form-group">
              <label htmlFor="filtroCorreoDocente">Correo:</label>
              <div className="director-search-input">
                <input
                  type="text"
                  id="filtroCorreoDocente"
                  name="correo"
                  value={filtrosDocentes.correo}
                  onChange={handleFiltroDocenteChange}
                  placeholder="Buscar por correo"
                />
                <Search size={20} className="director-search-icon" />
              </div>
            </div>
            <div className="director-form-group">
              <label htmlFor="filtroNombreDocente">Nombre:</label>
              <div className="director-search-input">
                <input
                  type="text"
                  id="filtroNombreDocente"
                  name="nombre_usuario"
                  value={filtrosDocentes.nombre_usuario}
                  onChange={handleFiltroDocenteChange}
                  placeholder="Buscar por nombre"
                />
                <Search size={20} className="director-search-icon" />
              </div>
            </div>
            <div className="director-form-group">
              <button
                type="button"
                className="director-clear-filter"
                onClick={limpiarFiltrosDocentes}
              >
                Limpiar Filtros
              </button>
            </div>
          </div>
        </div>

        <div className="director-users-table-container">
          <p>Total de docentes mostrados: {listaDocentesFiltrada.length}</p>
          <table className="director-users-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Correo</th>
                <th>Nombre</th>
                <th>Tipo Docente</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {listaDocentesFiltrada.length > 0 ? (
                listaDocentesFiltrada.map((docente) => (
                  <tr key={docente.id}>
                    <td>{docente.id}</td>
                    <td>{docente.correo}</td>
                    <td>{docente.nombre_usuario}</td>
                    <td>{docente.subtipo_docente}</td>
                    <td>
                      <span
                        className={`${
                          docente.is_active
                            ? "director-status-activo"
                            : "director-status-inactivo"
                        }`}
                      >
                        {docente.is_active ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td>
                      <div className="director-table-actions">
                        <button
                          className="director-edit-button"
                          onClick={() => handleEditarDocente(docente)}
                          title="Editar Docente"
                        >
                          ✏️
                        </button>
                        <button
                          className="director-delete-button"
                          onClick={() => handleEliminarDocente(docente)}
                          title="Eliminar Docente"
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="director-no-results">
                    No se encontraron docentes con los filtros aplicados
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // Función para cargar la lista de áreas
  const cargarAreas = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/listar-areas/",
        {
          method: "GET",
          credentials: "include",
        },
      );

      if (response.ok) {
        const data = await response.json();
        // Acceder a la propiedad "areas" que contiene el array
        const areasData = data.areas || [];
        setListaAreas(areasData);
        setListaAreasFiltrada(areasData);
      } else {
        console.error("Error al cargar áreas");
        setMensajeUsuario("Error al cargar áreas");
      }
    } catch (error) {
      console.error("Error de conexión:", error);
      setMensajeUsuario("Error de conexión");
    }
  };

  // Función para listar las áreas
  const handleListarAreas = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/listar-areas/",
        {
          method: "GET",
          credentials: "include",
        },
      );

      if (response.ok) {
        const data = await response.json();
        // Acceder a la propiedad "areas" que contiene el array
        const areasData = data.areas || [];
        setListaAreas(areasData);
        setListaAreasFiltrada(areasData);
        setModoGestionAsignaturas("listar-areas");
      } else {
        setMensajeUsuario("Error al obtener la lista de áreas");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    }
  };

  // Función para cargar el detalle de un área
  const handleEditarArea = async (area) => {
    try {
      const response = await fetch(
        `https://api.academicadvising.online/detalle-area/${area.id}/`,
        {
          method: "GET",
          credentials: "include",
        },
      );

      if (response.ok) {
        const detalleArea = await response.json();
        setAreaEdicion({
          ...detalleArea,
          docentes: detalleArea.docentes.map((docente) => docente.correo),
        });
        setModoGestionAsignaturas("editar-area");
        cargarDocentes();
      } else {
        setMensajeUsuario("Error al obtener los detalles del área");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    }
  };

  // Función para guardar los cambios en un área
  const handleSubmitEdicionArea = async (e) => {
    e.preventDefault();

    // PREVENIR MÚLTIPLES PETICIONES
    if (editandoArea) {
      return;
    }

    setEditandoArea(true);
    setMensajeUsuario("");

    try {
      const response = await fetch(
        `https://api.academicadvising.online/detalle-area/${areaEdicion.id}/`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            nombre: areaEdicion.nombre,
            docentes: areaEdicion.docentes,
          }),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setMensajeUsuario("Área actualizada exitosamente");
        await handleListarAreas();
        setAreaEdicion(null);
      } else {
        setMensajeUsuario(data.mensaje || "Error al actualizar el área");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    } finally {
      setEditandoArea(false);
    }
  };

  // Función para eliminar un área
  const handleEliminarArea = async (area) => {
    const confirmacion = window.confirm(
      `¿Estás seguro de eliminar el área "${area.nombre}"? Esta acción solo es posible si el área no tiene asignaturas asociadas.`,
    );

    if (confirmacion) {
      try {
        const response = await fetch(
          `https://api.academicadvising.online/detalle-area/${area.id}/`,
          {
            method: "DELETE",
            credentials: "include",
          },
        );

        if (response.ok) {
          const data = await response.json();
          setMensajeUsuario(data.mensaje || "Área eliminada exitosamente");
          await handleListarAreas();
        } else {
          const data = await response.json();
          setMensajeUsuario(data.mensaje || "Error al eliminar el área");
        }
      } catch (error) {
        setMensajeUsuario("Error de conexión");
        console.error("Error:", error);
      }
    }
  };

  // Función para filtrar áreas por nombre
  const handleFiltroAreasChange = (e) => {
    const { name, value } = e.target;
    setFiltrosAreas({
      ...filtrosAreas,
      [name]: value,
    });

    // Aplicar filtro
    aplicarFiltrosAreas();
  };

  // Función para aplicar filtros a la lista de áreas
  const aplicarFiltrosAreas = () => {
    let areasFiltradas = [...listaAreas];

    // Filtrar por nombre
    if (filtrosAreas.nombre) {
      areasFiltradas = areasFiltradas.filter((area) =>
        area.nombre.toLowerCase().includes(filtrosAreas.nombre.toLowerCase()),
      );
    }

    setListaAreasFiltrada(areasFiltradas);
  };

  // Función para limpiar filtros de áreas
  const limpiarFiltrosAreas = () => {
    setFiltrosAreas({
      nombre: "",
    });
    setListaAreasFiltrada([...listaAreas]);
  };

  // Efecto para aplicar filtros cuando cambian
  useEffect(() => {
    aplicarFiltrosAreas();
  }, [listaAreas, filtrosAreas]);

  // Función para renderizar la lista de áreas
  const renderListaAreas = () => {
    return (
      <div className="director-users-list-container">
        <div className="director-search-form">
          <h3>Filtrar Áreas</h3>
          <div className="director-search-fields">
            <div className="director-form-group">
              <label htmlFor="filtroNombreArea">Nombre:</label>
              <div className="director-search-input">
                <input
                  type="text"
                  id="filtroNombreArea"
                  name="nombre"
                  value={filtrosAreas.nombre}
                  onChange={handleFiltroAreasChange}
                  placeholder="Buscar por nombre"
                />
                <Search size={20} className="director-search-icon" />
              </div>
            </div>
            <div className="director-form-group">
              <button
                type="button"
                className="director-clear-filter"
                onClick={limpiarFiltrosAreas}
              >
                Limpiar Filtros
              </button>
            </div>
          </div>
        </div>

        <div className="director-users-table-container">
          <p>Total de áreas mostradas: {listaAreasFiltrada.length}</p>
          <table className="director-users-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Nombre</th>
                <th>Asignaturas</th>
                <th>Docentes</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {listaAreasFiltrada.length > 0 ? (
                listaAreasFiltrada.map((area) => (
                  <tr key={area.id}>
                    <td>{area.id}</td>
                    <td>{area.nombre}</td>
                    <td>{area.num_asignaturas} asignatura(s)</td>
                    <td>
                      {area.docentes && area.docentes.length > 0 ? (
                        <div className="grupo-estudiantes-cell">
                          <span className="grupo-estudiantes-contador">
                            {area.docentes.length} docente
                            {area.docentes.length !== 1 ? "s" : ""}
                          </span>
                          <div className="grupo-chips-container">
                            {area.docentes.map((docente, idx) => (
                              <span
                                key={idx}
                                className="grupo-chip grupo-chip-readonly"
                              >
                                {docente.nombre_usuario || docente.correo}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="alerta-docentes">
                          Los docentes fueron cambiados de rol o eliminados, por
                          eso ya no aparecen en esta área. Se recomienda asignar
                          nuevos docentes.
                        </p>
                      )}
                    </td>
                    <td>
                      <div className="director-table-actions">
                        <button
                          className="director-edit-button"
                          onClick={() => handleEditarArea(area)}
                          title="Editar Área"
                        >
                          ✏️
                        </button>
                        <button
                          className="director-delete-button"
                          onClick={() => handleEliminarArea(area)}
                          title="Eliminar Área"
                          disabled={area.num_asignaturas > 0}
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="director-no-results">
                    No se encontraron áreas con los filtros aplicados
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // Función para cargar docentes
  const cargarDocentes = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/listar-docentes/",
        {
          method: "GET",
          credentials: "include",
        },
      );

      if (response.ok) {
        const data = await response.json();
        setListaDocentes(data);
      } else {
        console.error("Error al cargar docentes");
      }
    } catch (error) {
      console.error("Error de conexión:", error);
    }
  };

  // Función modificada para crear asignatura
  const handleCrearAsignatura = async (e) => {
    e.preventDefault();

    // PREVENIR MÚLTIPLES PETICIONES
    if (creandoAsignatura) {
      return;
    }

    setCreandoAsignatura(true);
    setMensajeUsuario("");

    await cargarAreas();

    // Determinar si se usarán los docentes del área
    const usar_docentes_area = true; // Por defecto usamos los docentes del área

    const asignaturaData = {
      nombre: nuevaAsignatura.nombre,
      area:
        nuevaAsignatura.area === "nueva"
          ? nuevaAreaNombre
          : nuevaAsignatura.area,
      semestre: nuevaAsignatura.semestre,
      usar_docentes_area: usar_docentes_area,
      // No necesitamos enviar los docentes si usar_docentes_area es true
    };

    try {
      const response = await fetch(
        "https://api.academicadvising.online/gestionar-asignatura/",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(asignaturaData),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setMensajeUsuario(
          `Asignatura ${nuevaAsignatura.nombre} creada exitosamente`,
        );
        setNuevaAsignatura({
          nombre: "",
          area: "",
          semestre: "",
          docentes: [],
        });
        setNuevaAreaNombre("");
        // Actualizar la lista de asignaturas en segundo plano
        handleListarAsignaturas();
      } else {
        setMensajeUsuario(data.mensaje || "Error al crear asignatura");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    } finally {
      setCreandoAsignatura(false);
    }
  };

  const handleCrearArea = async (e) => {
    e.preventDefault();

    // PREVENIR MÚLTIPLES PETICIONES
    if (creandoArea) {
      return;
    }

    setCreandoArea(true);
    setMensajeUsuario("");

    console.log("Datos a enviar:", {
      nombre: nuevaArea.nombre,
      docentes: nuevaArea.docentes,
    });

    try {
      const response = await fetch(
        "https://api.academicadvising.online/gestionar-area/",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            nombre: nuevaArea.nombre,
            docentes: nuevaArea.docentes,
          }),
        },
      );

      const data = await response.json();
      console.log("Respuesta del servidor:", data);

      if (response.ok) {
        let mensaje = `Área ${nuevaArea.nombre} creada exitosamente`;

        // Si hay docentes encontrados, mencionarlos
        if (data.docentes_encontrados && data.docentes_encontrados.length > 0) {
          mensaje += `. Docentes asignados: ${data.docentes_encontrados.join(
            ", ",
          )}`;
        }

        // Si hay una advertencia sobre docentes no encontrados, agregarla al mensaje
        if (data.advertencia) {
          mensaje += `. ${data.advertencia}`;
        }

        setMensajeUsuario(mensaje);
        setNuevaArea({
          nombre: "",
          docentes: [],
        });

        // Actualizar la lista de áreas en segundo plano
        handleListarAreas();
      } else {
        setMensajeUsuario(data.mensaje || "Error al crear área");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    } finally {
      setCreandoArea(false);
    }
  };

  // Función para cargar docentes del subtipo correspondiente
  const cargarDocentesPorSubtipo = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/listar-docentes-por-subtipo/",
        {
          method: "GET",
          credentials: "include",
        },
      );

      if (response.ok) {
        const data = await response.json();
        setListaDocentes(data);
      } else {
        console.error("Error al cargar docentes por subtipo");
      }
    } catch (error) {
      console.error("Error de conexión:", error);
    }
  };

  // Modificar el componente de formulario de Añadir Asignatura para eliminar la selección de docentes
  // ya que ahora se tomarán automáticamente del área
  const formAñadirAsignatura = (
    <form onSubmit={handleCrearAsignatura} className="director-user-form">
      <div className="director-form-group">
        <label htmlFor="nombre">Nombre de la Asignatura</label>
        <input
          type="text"
          id="nombre"
          value={nuevaAsignatura.nombre}
          onChange={(e) =>
            setNuevaAsignatura({
              ...nuevaAsignatura,
              nombre: e.target.value,
            })
          }
          required
        />
      </div>
      <div className="director-form-group">
        <label htmlFor="area">Área</label>
        <select
          id="area"
          value={nuevaAsignatura.area}
          onChange={(e) => {
            const valor = e.target.value;
            if (valor === "nueva") {
              // Redirigir al formulario de añadir área
              setModoGestionAsignaturas("añadir-area");
              cargarDocentes();
            } else {
              setNuevaAsignatura({ ...nuevaAsignatura, area: valor });
            }
          }}
          required
        >
          <option value="" disabled>
            Seleccione un área
          </option>
          {listaAreas.map((area) => (
            <option key={area.id} value={area.nombre}>
              {area.nombre} ({area.docentes.length} docentes)
            </option>
          ))}
          <option value="nueva">+ Crear Nueva Área</option>
        </select>
      </div>

      <div className="director-form-group">
        <label htmlFor="semestre">Semestre</label>
        <select
          id="semestre"
          value={nuevaAsignatura.semestre}
          onChange={(e) =>
            setNuevaAsignatura({
              ...nuevaAsignatura,
              semestre: e.target.value,
            })
          }
          required
        >
          <option value="" disabled>
            Seleccione un semestre
          </option>
          <option value="1">Primero</option>
          <option value="2">Segundo</option>
          <option value="3">Tercero</option>
          <option value="4">Cuarto</option>
          <option value="5">Quinto</option>
          <option value="6">Sexto</option>
          <option value="7">Séptimo</option>
          <option value="8">Octavo</option>
          <option value="9">Noveno</option>
          <option value="10">Décimo</option>
        </select>
      </div>

      {/* Eliminamos la selección de docentes ya que se tomarán del área */}

      <div className="director-form-info">
        <p>
          Los docentes se asignarán automáticamente según el área seleccionada.
        </p>
        {nuevaAsignatura.area && nuevaAsignatura.area !== "nueva" && (
          <div>
            <p>Docentes que se asignarán a esta asignatura:</p>
            <ul className="docentes-preview-list">
              {listaAreas
                .find((a) => a.nombre === nuevaAsignatura.area)
                ?.docentes.map((docente, idx) => (
                  <li key={idx}>
                    {docente.nombre_usuario || docente.correo} (
                    {docente.subtipo_docente})
                  </li>
                ))}
            </ul>
          </div>
        )}
      </div>

      <button
        type="submit"
        className="director-submit-button"
        disabled={creandoAsignatura}
      >
        {creandoAsignatura ? "Creando..." : "Crear Asignatura"}
      </button>
    </form>
  );

  // Función para agregar un formulario de creación de áreas
  const formAñadirArea = (
    <form onSubmit={handleCrearArea} className="director-user-form">
      <div className="director-form-group">
        <label htmlFor="nombreArea">Nombre del Área</label>
        <input
          type="text"
          id="nombreArea"
          value={nuevaArea.nombre}
          onChange={(e) =>
            setNuevaArea({
              ...nuevaArea,
              nombre: e.target.value,
            })
          }
          required
        />
      </div>
      <div className="director-form-group">
        <label>Docentes Asignados</label>
        <div className="director-docentes-checkbox-container">
          {listaDocentes
            .filter((d) => d.is_active !== false)
            .map((docente) => (
              <div key={docente.id} className="director-docente-checkbox-item">
                <input
                  type="checkbox"
                  id={`docente-area-new-${docente.id}`}
                  value={docente.correo}
                  checked={nuevaArea.docentes.includes(docente.correo)}
                  onChange={(e) => {
                    const correo = e.target.value;
                    const isChecked = e.target.checked;

                    setNuevaArea((prev) => {
                      const docentes = isChecked
                        ? [...prev.docentes, correo]
                        : prev.docentes.filter((d) => d !== correo);
                      return { ...prev, docentes };
                    });
                  }}
                />
                <label
                  htmlFor={`docente-area-new-${docente.id}`}
                  className="director-docente-label"
                >
                  <span className="director-docente-info">
                    <span className="director-docente-correo">
                      {docente.nombre_usuario}
                    </span>
                    <span className="director-docente-tipo">
                      {docente.subtipo_docente}
                    </span>
                  </span>
                </label>
              </div>
            ))}
        </div>
      </div>
      <button
        type="submit"
        className="director-submit-button"
        disabled={creandoArea}
      >
        {creandoArea ? "Creando..." : "Crear Área"}
      </button>
    </form>
  );

  // Función para listar asignaturas
  const handleListarAsignaturas = async () => {
    cargarAreas();
    try {
      const response = await fetch(
        "https://api.academicadvising.online/gestionar-asignatura/",
        {
          method: "GET",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (response.ok) {
        setListaAsignaturas(data.asignaturas);
        setListaAsignaturasFiltrada(data.asignaturas);
        setModoGestionAsignaturas("listar");
      } else {
        setMensajeUsuario("Error al obtener la lista de asignaturas");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    }
  };

  // Función para editar asignatura
  const handleEditarAsignatura = async (asignatura) => {
    cargarAreas();
    try {
      const response = await fetch(
        `https://api.academicadvising.online/detalle-asignatura/${asignatura.id}/`,
        {
          method: "GET",
          credentials: "include",
        },
      );

      if (response.ok) {
        const detalleAsignatura = await response.json();
        const areaDocentes =
          listaAreas.find(
            (area) => area.nombre === detalleAsignatura.area.nombre,
          )?.docentes || [];

        setAsignaturaEdicion({
          id: detalleAsignatura.id,
          nombre: detalleAsignatura.nombre,
          area: detalleAsignatura.area.nombre,
          semestre: detalleAsignatura.semestre,
          docentes: areaDocentes.map((docente) => ({
            correo: docente.correo,
            nombre_usuario: docente.nombre_usuario,
            subtipo_docente: docente.subtipo_docente,
          })),
        });
        setModoGestionAsignaturas("editar");
      } else {
        setMensajeUsuario("Error al obtener detalles de la asignatura");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    }
  };

  // Función para guardar cambios en la edición
  const handleSubmitEdicionAsignatura = async (e) => {
    e.preventDefault();

    // PREVENIR MÚLTIPLES PETICIONES
    if (editandoAsignatura) {
      return;
    }

    setEditandoAsignatura(true);
    setMensajeUsuario("");

    try {
      const response = await fetch(
        `https://api.academicadvising.online/detalle-asignatura/${asignaturaEdicion.id}/`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            nombre: asignaturaEdicion.nombre,
            area:
              asignaturaEdicion.area === "nueva"
                ? asignaturaEdicion.nuevaArea
                : asignaturaEdicion.area,
            semestre: asignaturaEdicion.semestre,
            docentes: asignaturaEdicion.docentes,
          }),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setMensajeUsuario("Asignatura actualizada exitosamente");
        await handleListarAsignaturas();
        setModoGestionAsignaturas("listar");
        setAsignaturaEdicion(null);
      } else {
        setMensajeUsuario(data.mensaje || "Error al actualizar asignatura");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
    } finally {
      setEditandoAsignatura(false);
    }
  };

  // Función para eliminar asignatura
  const handleEliminarAsignatura = async (asignatura) => {
    const confirmacion = window.confirm(
      `¿Estás seguro de eliminar la asignatura ${asignatura.nombre}?`,
    );

    if (confirmacion) {
      try {
        const response = await fetch(
          `https://api.academicadvising.online/detalle-asignatura/${asignatura.id}/`,
          {
            method: "DELETE",
            credentials: "include",
          },
        );

        const data = await response.json();

        if (response.ok) {
          setMensajeUsuario("Asignatura eliminada exitosamente");
          await handleListarAsignaturas();
        } else {
          setMensajeUsuario(data.mensaje || "Error al eliminar asignatura");
        }
      } catch (error) {
        setMensajeUsuario("Error de conexión");
        console.error("Error:", error);
      }
    }
  };

  // Funciones para filtrado de asignaturas
  const aplicarFiltrosAsignaturas = () => {
    let asignaturasFiltradas = [...listaAsignaturas];

    // Filtrar por nombre
    if (filtrosAsignaturas.nombre) {
      asignaturasFiltradas = asignaturasFiltradas.filter((asignatura) =>
        asignatura.nombre
          .toLowerCase()
          .includes(filtrosAsignaturas.nombre.toLowerCase()),
      );
    }

    // Filtrar por área
    if (filtrosAsignaturas.area) {
      asignaturasFiltradas = asignaturasFiltradas.filter((asignatura) =>
        asignatura.area.nombre
          .toLowerCase()
          .includes(filtrosAsignaturas.area.toLowerCase()),
      );
    }

    // Filtrar por semestre
    if (filtrosAsignaturas.semestre) {
      asignaturasFiltradas = asignaturasFiltradas.filter(
        (asignatura) => asignatura.semestre === filtrosAsignaturas.semestre,
      );
    }

    setListaAsignaturasFiltrada(asignaturasFiltradas);
  };

  const handleFiltroAsignaturaChange = (e) => {
    const { name, value } = e.target;
    setFiltrosAsignaturas({
      ...filtrosAsignaturas,
      [name]: value,
    });
  };

  const limpiarFiltrosAsignaturas = () => {
    setFiltrosAsignaturas({
      nombre: "",
      area: "",
      semestre: "",
    });
  };

  // Effect para aplicar filtros cuando cambian
  useEffect(() => {
    aplicarFiltrosAsignaturas();
  }, [filtrosAsignaturas, listaAsignaturas]);

  // Effect para cargar áreas y docentes cuando se accede a la sección
  useEffect(() => {
    if (activeSection === "gestion-asignaturas") {
      cargarAreas();
      cargarDocentes();
    }
  }, [activeSection]);

  // Componente para renderizar la lista de asignaturas
  const renderListaAsignaturas = () => {
    return (
      <div className="director-users-list-container">
        <div className="director-search-form">
          <h3>Filtrar Asignaturas</h3>
          <div className="director-search-fields">
            <div className="director-form-group">
              <label htmlFor="filtroNombre">Nombre:</label>
              <div className="director-search-input">
                <input
                  type="text"
                  id="filtroNombre"
                  name="nombre"
                  value={filtrosAsignaturas.nombre}
                  onChange={handleFiltroAsignaturaChange}
                  placeholder="Buscar por nombre"
                />
                <Search size={20} className="director-search-icon" />
              </div>
            </div>
            <div className="director-form-group">
              <label htmlFor="filtroArea">Área:</label>
              <select
                id="filtroArea"
                name="area"
                value={filtrosAsignaturas.area}
                onChange={handleFiltroAsignaturaChange}
              >
                <option value="">Todas las áreas</option>
                {/* Usamos la misma lista actualizada de áreas */}
                {listaAreas.map((area) => (
                  <option key={area.id} value={area.nombre}>
                    {area.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="director-form-group">
              <label htmlFor="filtroSemestre">Semestre:</label>
              <select
                id="filtroSemestre"
                name="semestre"
                value={filtrosAsignaturas.semestre}
                onChange={handleFiltroAsignaturaChange}
              >
                <option value="">Todos los semestres</option>
                <option value="1">Primero</option>
                <option value="2">Segundo</option>
                <option value="3">Tercero</option>
                <option value="4">Cuarto</option>
                <option value="5">Quinto</option>
                <option value="6">Sexto</option>
                <option value="7">Séptimo</option>
                <option value="8">Octavo</option>
                <option value="9">Noveno</option>
                <option value="10">Décimo</option>
              </select>
            </div>
            <div className="director-form-group">
              <button
                type="button"
                className="director-clear-filter"
                onClick={limpiarFiltrosAsignaturas}
              >
                Limpiar Filtros
              </button>
            </div>
          </div>
        </div>

        <div className="director-users-table-container">
          <p>
            Total de asignaturas mostradas: {listaAsignaturasFiltrada.length}
          </p>
          <table className="director-users-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Nombre</th>
                <th>Área</th>
                <th>Semestre</th>
                <th>Docentes</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {listaAsignaturasFiltrada.length > 0 ? (
                listaAsignaturasFiltrada.map((asignatura) => (
                  <tr key={asignatura.id}>
                    <td>{asignatura.id}</td>
                    <td>{asignatura.nombre}</td>
                    <td>{asignatura.area.nombre}</td>
                    <td>{asignatura.semestre_display}</td>
                    <td>
                      {asignatura.docentes && asignatura.docentes.length > 0 ? (
                        <div className="grupo-estudiantes-cell">
                          <span className="grupo-estudiantes-contador">
                            {asignatura.docentes.length} docente
                            {asignatura.docentes.length !== 1 ? "s" : ""}
                          </span>
                          <div className="grupo-chips-container">
                            {asignatura.docentes.map((docente, index) => (
                              <span
                                key={index}
                                className="grupo-chip grupo-chip-readonly"
                              >
                                {docente.nombre_usuario || docente.correo}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="alerta-docentes">
                          No hay docentes asignados en el área de esta
                          asignatura. Se recomienda asignar docentes nuevos.
                        </p>
                      )}
                    </td>

                    <td>
                      <div className="director-table-actions">
                        <button
                          className="director-edit-button"
                          onClick={() => handleEditarAsignatura(asignatura)}
                          title="Editar Asignatura"
                        >
                          ✏️
                        </button>
                        <button
                          className="director-delete-button"
                          onClick={() => handleEliminarAsignatura(asignatura)}
                          title="Eliminar Asignatura"
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="director-no-results">
                    No se encontraron asignaturas con los filtros aplicados
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // MODIFICAR la sección de gestión de asignaturas para incluir la verificación de periodo
  const gestionAsignaturasButtons = (
    <div className="director-user-management-buttons">
      <button
        onClick={() => setModoGestionAsignaturas("añadir")}
        className={
          modoGestionAsignaturas === "añadir" ? "director-active-button" : ""
        }
        disabled={!directorEnPeriodoActivo}
        title={
          !directorEnPeriodoActivo
            ? "No disponible fuera del periodo activo"
            : ""
        }
      >
        Añadir Asignatura
      </button>
      <button
        onClick={handleListarAsignaturas}
        className={
          modoGestionAsignaturas === "listar" ? "director-active-button" : ""
        }
        disabled={!directorEnPeriodoActivo}
        title={
          !directorEnPeriodoActivo
            ? "No disponible fuera del periodo activo"
            : ""
        }
      >
        Listar Asignaturas
      </button>
      <button
        onClick={handleListarAreas}
        className={
          modoGestionAsignaturas === "listar-areas"
            ? "director-active-button"
            : ""
        }
        disabled={!directorEnPeriodoActivo}
        title={
          !directorEnPeriodoActivo
            ? "No disponible fuera del periodo activo"
            : ""
        }
      >
        Listar Áreas
      </button>
      <button
        onClick={() => {
          cargarDocentes(); // Llama a la función cargarDocentes
          setModoGestionAsignaturas("añadir-area"); // Cambia el modo de gestión
        }}
        className={
          modoGestionAsignaturas === "añadir-area"
            ? "director-active-button"
            : ""
        }
        disabled={!directorEnPeriodoActivo}
        title={
          !directorEnPeriodoActivo
            ? "No disponible fuera del periodo activo"
            : ""
        }
      >
        Añadir Área
      </button>
    </div>
  );

  // Contenido para la sección "gestion-asignaturas"
  const gestionAsignaturasContent = (
    <div className="director-section-content">
      <h2>Gestión de Asignaturas</h2>
      {gestionAsignaturasButtons}
      {modoGestionAsignaturas === "añadir" && formAñadirAsignatura}
      {modoGestionAsignaturas === "añadir-area" && formAñadirArea}
      {modoGestionAsignaturas === "listar" && renderListaAsignaturas()}
      {modoGestionAsignaturas === "listar-areas" && renderListaAreas()}
      {modoGestionAsignaturas === "editar" && asignaturaEdicion && (
        <form
          onSubmit={handleSubmitEdicionAsignatura}
          className="director-user-form"
        >
          <div className="director-form-group">
            <label htmlFor="nombreEdit">Nombre de la Asignatura</label>
            <input
              type="text"
              id="nombreEdit"
              value={asignaturaEdicion.nombre}
              onChange={(e) =>
                setAsignaturaEdicion({
                  ...asignaturaEdicion,
                  nombre: e.target.value,
                })
              }
              required
            />
          </div>
          <div className="director-form-group">
            <label htmlFor="areaEdit">Área</label>
            <select
              id="areaEdit"
              value={asignaturaEdicion.area}
              onChange={(e) => {
                const valor = e.target.value;
                if (valor === "nueva") {
                  setModoGestionAsignaturas("añadir-area");
                  cargarDocentes();
                  setAsignaturaEdicion(null);
                } else {
                  const areaDocentes =
                    listaAreas.find((area) => area.nombre === valor)
                      ?.docentes || [];
                  setAsignaturaEdicion({
                    ...asignaturaEdicion,
                    area: valor,
                    docentes: areaDocentes.map((docente) => ({
                      correo: docente.correo,
                      subtipo_docente: docente.subtipo_docente,
                    })),
                  });
                }
              }}
              required
            >
              {listaAreas.map((area) => (
                <option key={area.id} value={area.nombre}>
                  {area.nombre}
                </option>
              ))}
              <option value="nueva">+ Crear Nueva Área</option>
            </select>
          </div>
          <div className="director-form-group">
            <label htmlFor="semestreEdit">Semestre</label>
            <select
              id="semestreEdit"
              value={asignaturaEdicion.semestre}
              onChange={(e) =>
                setAsignaturaEdicion({
                  ...asignaturaEdicion,
                  semestre: e.target.value,
                })
              }
              required
            >
              <option value="1">Primero</option>
              <option value="2">Segundo</option>
              <option value="3">Tercero</option>
              <option value="4">Cuarto</option>
              <option value="5">Quinto</option>
              <option value="6">Sexto</option>
              <option value="7">Séptimo</option>
              <option value="8">Octavo</option>
              <option value="9">Noveno</option>
              <option value="10">Décimo</option>
            </select>
          </div>
          <div className="director-form-group">
            <label>Docentes Asignados A Esta Asignatura</label>
            <div className="director-docentes-checkbox-container">
              {asignaturaEdicion.docentes.map((docente, index) => (
                <div key={index} className="director-docente-checkbox-item">
                  <input
                    type="checkbox"
                    id={`docente-edit-${index}`}
                    value={docente.correo}
                    checked={true}
                    disabled={true}
                  />
                  <label
                    htmlFor={`docente-edit-${index}`}
                    className="director-docente-label"
                  >
                    <span className="director-docente-info">
                      <span className="director-docente-correo">
                        {docente.nombre_usuario || docente.correo}
                      </span>
                      <span className="director-docente-subtipo">
                        {docente.subtipo_docente}
                      </span>
                    </span>
                  </label>
                </div>
              ))}
            </div>
          </div>
          <div className="director-form-buttons">
            <button
              type="submit"
              className="director-guardar-cambios-button"
              disabled={editandoAsignatura}
            >
              {editandoAsignatura ? "Guardando..." : "Guardar Cambios"}
            </button>
            <button
              type="button"
              className="director-cancel-button"
              onClick={() => {
                setModoGestionAsignaturas("listar");
                setAsignaturaEdicion(null);
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
      {modoGestionAsignaturas === "editar-area" && areaEdicion && (
        <form onSubmit={handleSubmitEdicionArea} className="director-user-form">
          <div className="director-form-group">
            <label htmlFor="nombreAreaEdit">Nombre del Área</label>
            <input
              type="text"
              id="nombreAreaEdit"
              value={areaEdicion.nombre}
              onChange={(e) =>
                setAreaEdicion({
                  ...areaEdicion,
                  nombre: e.target.value,
                })
              }
              required
            />
          </div>
          <div className="director-form-group">
            <label>Docentes Asignados al Área</label>
            <div className="director-docentes-checkbox-container">
              {listaDocentes
                .filter(
                  (d) =>
                    d.is_active !== false ||
                    areaEdicion.docentes.includes(d.correo),
                )
                .map((docente) => (
                  <div
                    key={docente.id}
                    className="director-docente-checkbox-item"
                    style={{ opacity: docente.is_active === false ? 0.55 : 1 }}
                  >
                    <input
                      type="checkbox"
                      id={`docente-area-${docente.id}`}
                      value={docente.correo}
                      checked={areaEdicion.docentes.includes(docente.correo)}
                      disabled={docente.is_active === false}
                      onChange={(e) => {
                        const correo = e.target.value;
                        const isChecked = e.target.checked;

                        setAreaEdicion((prev) => {
                          const docentes = isChecked
                            ? [...prev.docentes, correo]
                            : prev.docentes.filter((d) => d !== correo);
                          return { ...prev, docentes };
                        });
                      }}
                    />
                    <label
                      htmlFor={`docente-area-${docente.id}`}
                      className="director-docente-label"
                    >
                      <span className="director-docente-info">
                        <span className="director-docente-correo">
                          {docente.nombre_usuario}
                          {docente.is_active === false && (
                            <span
                              style={{
                                marginLeft: "6px",
                                fontSize: "0.75rem",
                                color: "#d32f2f",
                              }}
                            >
                              (Inactivo)
                            </span>
                          )}
                        </span>
                        <span className="director-docente-tipo">
                          {docente.subtipo_docente}
                        </span>
                      </span>
                    </label>
                  </div>
                ))}
            </div>
          </div>
          <div className="director-form-info">
            <p>Asignaturas asociadas: {areaEdicion.num_asignaturas}</p>
            {areaEdicion.asignaturas && areaEdicion.asignaturas.length > 0 && (
              <div className="director-area-asignaturas">
                <p>Asignaturas en esta área:</p>
                <ul>
                  {areaEdicion.asignaturas.map((asignatura) => (
                    <li key={asignatura.id}>
                      {asignatura.nombre} (Semestre {asignatura.semestre})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="director-form-buttons">
            <button
              type="submit"
              className="director-guardar-cambios-button"
              disabled={editandoArea}
            >
              {editandoArea ? "Guardando..." : "Guardar Cambios"}
            </button>
            <button
              type="button"
              className="director-cancel-button"
              onClick={() => {
                setModoGestionAsignaturas("listar-areas");
                setAreaEdicion(null);
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
      {mensajeUsuario && (
        <div
          className={`director-mensaje ${
            mensajeUsuario.includes("exitosamente")
              ? "director-mensaje-exito"
              : "director-mensaje-error"
          }`}
        >
          {mensajeUsuario}
        </div>
      )}
    </div>
  );

  // Añadir este efecto para cargar los docentes del subtipo correspondiente
  useEffect(() => {
    cargarDocentesPorSubtipo();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showUserMenu) {
        setShowUserMenu(false);
        setShowPerfil(false);
        setShowCambiarClave(false);
        setActiveSection("");
      }
      // Cierra el menú móvil si se hace clic fuera de él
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

  // FUNCIÓN PARA RENDERIZAR LAS OPCIONES DE NAVEGACIÓN
  const renderNavOptions = () => {
    return options.map((option) => {
      const habilitado = botonHabilitado(option.id);
      const isActive = activeSection === option.id;

      return (
        <li key={option.id}>
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              if (habilitado) {
                handleSectionClick(option.id);
              }
            }}
            className={`${isActive ? "director-active" : ""} ${
              !habilitado ? "director-disabled-option" : ""
            }`}
            style={!habilitado ? { opacity: 0.5, cursor: "not-allowed" } : {}}
            title={!habilitado ? "No disponible fuera del periodo activo" : ""}
          >
            {option.icon && <option.icon size={18} />}
            <span>{option.label}</span>
          </a>
        </li>
      );
    });
  };

  // MODIFICAR la sección de gestión de estudiantes
  const gestionEstudiantesButtons = (
    <div className="director-user-management-buttons">
      <button
        onClick={() => setModoGestionEstudiantes("añadir")}
        className={
          modoGestionEstudiantes === "añadir" ? "director-active-button" : ""
        }
        disabled={!hayPeriodoActivo || !directorEnPeriodoActivo}
        title={
          !directorEnPeriodoActivo
            ? "No disponible fuera del periodo activo"
            : ""
        }
      >
        Añadir Estudiante
      </button>
      <button
        onClick={() => setModoGestionEstudiantes("importar")}
        className={
          modoGestionEstudiantes === "importar" ? "director-active-button" : ""
        }
        disabled={!hayPeriodoActivo || !directorEnPeriodoActivo}
        title={
          !directorEnPeriodoActivo
            ? "No disponible fuera del periodo activo"
            : ""
        }
      >
        Importar Estudiantes
      </button>
      <button
        onClick={handleListarEstudiantes}
        className={
          modoGestionEstudiantes === "listar" ? "director-active-button" : ""
        }
        disabled={!hayPeriodoActivo || !directorEnPeriodoActivo}
        title={
          !directorEnPeriodoActivo
            ? "No disponible fuera del periodo activo"
            : ""
        }
      >
        Listar Estudiantes
      </button>
    </div>
  );

  // MODIFICAR la sección de gestión de docentes
  const gestionDocentesButtons = (
    <div className="director-user-management-buttons">
      <button
        onClick={() => setModoGestionDocentes("añadir")}
        className={
          modoGestionDocentes === "añadir" ? "director-active-button" : ""
        }
        disabled={!hayPeriodoActivo || !directorEnPeriodoActivo}
        title={
          !directorEnPeriodoActivo
            ? "No disponible fuera del periodo activo"
            : ""
        }
      >
        Añadir Docente
      </button>
      <button
        onClick={handleListarDocentes}
        className={
          modoGestionDocentes === "listar" ? "director-active-button" : ""
        }
        disabled={!hayPeriodoActivo || !directorEnPeriodoActivo}
        title={
          !directorEnPeriodoActivo
            ? "No disponible fuera del periodo activo"
            : ""
        }
      >
        Listar Docentes
      </button>
    </div>
  );

  // ── GRUPOS DE INVESTIGACIÓN ──────────────────────────────────────────────────

  /** Carga asignaturas del área de investigación del periodo activo */
  const cargarAsignaturasInvestigacion = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/gestionar-asignatura/",
        { method: "GET", credentials: "include" },
      );
      if (response.ok) {
        const data = await response.json();
        const soloInvestigacion = (data.asignaturas || []).filter((a) =>
          a.area?.nombre?.toLowerCase().includes("investigaci"),
        );
        setListaAsignaturasInvestigacion(soloInvestigacion);
      }
    } catch (error) {
      console.error("Error cargando asignaturas de investigación:", error);
    }
  };

  const cargarDocentesParaGrupo = async (areaId = null) => {
    try {
      if (areaId) {
        // Carga solo los docentes del área vinculada a la asignatura seleccionada
        const response = await fetch(
          `https://api.academicadvising.online/detalle-area/${areaId}/`,
          { method: "GET", credentials: "include" },
        );
        if (response.ok) {
          const data = await response.json();
          // detalle-area devuelve { docentes: [{correo, nombre_usuario, subtipo_docente}] }
          const docentes = (data.docentes || []).map((d) => ({
            id: d.id,
            nombre: d.nombre_usuario,
            correo: d.correo,
            subtipo_docente: d.subtipo_docente,
            is_active: d.is_active,
          }));
          setListaDocentesGrupo(docentes);
        }
      } else {
        // Sin asignatura seleccionada: limpiar la lista
        setListaDocentesGrupo([]);
      }
    } catch (error) {
      console.error("Error cargando docentes para grupo:", error);
      setListaDocentesGrupo([]);
    }
  };

  /** Carga estudiantes del periodo activo para el selector */
  const cargarEstudiantesParaGrupo = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/listar-estudiantes/",
        { method: "GET", credentials: "include" },
      );
      if (response.ok) {
        const data = await response.json();
        setListaEstudiantesGrupo(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error("Error cargando estudiantes para grupo:", error);
    }
  };

  const handleListarGrupos = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/gestionar-grupos-investigacion/",
        { method: "GET", credentials: "include" },
      );
      const data = await response.json();
      if (response.ok) {
        setListaGrupos(data.grupos || []);
        setListaGruposFiltrada(data.grupos || []);
        setModoGestionGrupos("listar");
      } else {
        setMensajeUsuario(data.mensaje || "Error al listar grupos");
      }
    } catch {
      setMensajeUsuario("Error de conexión");
    }
  };

  const handleCrearGrupo = async (e) => {
    e.preventDefault();
    if (creandoGrupo) return;
    setCreandoGrupo(true);
    setMensajeUsuario("");
    try {
      const response = await fetch(
        "https://api.academicadvising.online/gestionar-grupos-investigacion/",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            nombre_proyecto: nuevoGrupo.nombre_proyecto || null,
            asignatura_id: parseInt(nuevoGrupo.asignatura_id),
            docente_id: parseInt(nuevoGrupo.docente_id),
            estudiantes_ids: nuevoGrupo.estudiantes_ids.map(Number),
            estado: "Activo",
          }),
        },
      );
      const data = await response.json();
      if (response.ok) {
        setMensajeUsuario("Grupo de investigación creado exitosamente");
        setNuevoGrupo({
          nombre_proyecto: "",
          asignatura_id: "",
          docente_id: "",
          estudiantes_ids: [],
          estado: "Activo",
        });
        await handleListarGrupos();
        setModoGestionGrupos("listar");
      } else {
        const errores = data.errores ? ` — ${data.errores.join(", ")}` : "";
        setMensajeUsuario((data.mensaje || "Error al crear grupo") + errores);
      }
    } catch {
      setMensajeUsuario("Error de conexión");
    } finally {
      setCreandoGrupo(false);
    }
  };

  const handleEditarGrupo = async (grupo) => {
    if (["Finalizado", "Cancelado"].includes(grupo.estado)) {
      const etiqueta = grupo.estado.toLowerCase();
      setMensajeUsuario(
        `Este grupo se encuentra ${etiqueta} y no puede ser modificado. ` +
          `Si necesitas realizar cambios, utiliza la opción de clonar grupo.`,
      );
      return;
    }
    try {
      const response = await fetch(
        `https://api.academicadvising.online/detalle-grupo-investigacion/${grupo.id}/`,
        { method: "GET", credentials: "include" },
      );
      if (response.ok) {
        const detalle = await response.json();
        const estadoGuardado = detalle.estado || "Activo";
        setGrupoEdicion({
          id: detalle.id,
          nombre_proyecto: detalle.nombre_proyecto || "",
          asignatura_id: detalle.asignatura?.id || "",
          docente_id: detalle.docente?.id || "",
          estudiantes_ids: (detalle.estudiantes || []).map((e) =>
            e.id.toString(),
          ),
          estado: estadoGuardado,
          es_clon: detalle.es_clon || false,
          docente_nombre: detalle.docente?.nombre_usuario || "",
          estudiantes_detalle: detalle.estudiantes || [],
        });
        setGrupoEdicionEstadoOriginal(estadoGuardado);
        await cargarAsignaturasInvestigacion();
        // Cargar docentes del área de la asignatura del grupo
        if (detalle.asignatura?.id) {
          // Buscar el areaId: el detalle del grupo trae asignatura.area como string,
          // necesitamos el id. Lo buscamos en la lista cargada o hacemos fetch al detalle de asignatura.
          const respAsig = await fetch(
            `https://api.academicadvising.online/detalle-asignatura/${detalle.asignatura.id}/`,
            { method: "GET", credentials: "include" },
          );
          if (respAsig.ok) {
            const dataAsig = await respAsig.json();
            await cargarDocentesParaGrupo(dataAsig.area?.id || null);
          } else {
            await cargarDocentesParaGrupo(null);
          }
        } else {
          await cargarDocentesParaGrupo(null);
        }
        await cargarEstudiantesParaGrupo();
        setModoGestionGrupos("editar");
      } else {
        setMensajeUsuario("Error al cargar el grupo");
      }
    } catch {
      setMensajeUsuario("Error de conexión");
    }
  };

  const handleSubmitEdicionGrupo = async (e) => {
    e.preventDefault();
    if (editandoGrupo) return;
    setEditandoGrupo(true);
    setMensajeUsuario("");
    try {
      const response = await fetch(
        `https://api.academicadvising.online/detalle-grupo-investigacion/${grupoEdicion.id}/`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(
            grupoEdicion.es_clon
              ? {
                  nombre_proyecto: grupoEdicion.nombre_proyecto || null,
                  estado: grupoEdicion.estado,
                }
              : {
                  nombre_proyecto: grupoEdicion.nombre_proyecto || null,
                  docente_id: parseInt(grupoEdicion.docente_id),
                  estudiantes_ids: grupoEdicion.estudiantes_ids.map(Number),
                  estado: grupoEdicion.estado,
                },
          ),
        },
      );
      const data = await response.json();
      if (response.ok) {
        setMensajeUsuario("Grupo actualizado exitosamente");
        await handleListarGrupos();
        setModoGestionGrupos("listar");
        setGrupoEdicion(null);
        setGrupoEdicionEstadoOriginal(null);
      } else {
        const errores = data.errores ? ` — ${data.errores.join(", ")}` : "";
        setMensajeUsuario(
          (data.mensaje || "Error al actualizar grupo") + errores,
        );
      }
    } catch {
      setMensajeUsuario("Error de conexión");
    } finally {
      setEditandoGrupo(false);
    }
  };

  const handleEliminarGrupo = async (grupo) => {
    const confirmar = window.confirm(
      `¿Eliminar el grupo "${grupo.nombre_proyecto || "sin nombre"}"?`,
    );
    if (!confirmar) return;
    try {
      const response = await fetch(
        `https://api.academicadvising.online/detalle-grupo-investigacion/${grupo.id}/`,
        {
          method: "DELETE",
          credentials: "include",
        },
      );
      if (response.ok) {
        setMensajeUsuario("Grupo eliminado exitosamente");
        await handleListarGrupos();
      } else {
        const data = await response.json();
        setMensajeUsuario(data.mensaje || "Error al eliminar grupo");
      }
    } catch {
      setMensajeUsuario("Error de conexión");
    }
  };

  const handleCambiarEstadoGrupo = async (grupo, nuevoEstado) => {
    const etiqueta = nuevoEstado === "Finalizado" ? "finalizar" : "cancelar";
    const confirmar = window.confirm(
      `¿Deseas ${etiqueta} el grupo "${grupo.nombre_proyecto || "sin nombre"}"?\nEsta acción no se puede revertir.`,
    );
    if (!confirmar) return;
    try {
      const response = await fetch(
        `https://api.academicadvising.online/detalle-grupo-investigacion/${grupo.id}/`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ estado: nuevoEstado }),
        },
      );
      const data = await response.json();
      if (response.ok) {
        setMensajeUsuario(
          `Grupo ${nuevoEstado === "Finalizado" ? "finalizado" : "cancelado"} exitosamente`,
        );
        await handleListarGrupos();
      } else {
        setMensajeUsuario(data.mensaje || `Error al ${etiqueta} grupo`);
      }
    } catch {
      setMensajeUsuario("Error de conexión");
    }
  };

  /** Abre el formulario de clonación precargado con los datos del grupo */
  const abrirFormularioClonacion = async (grupo) => {
    setGrupoAClonar(grupo);
    // Precargar datos del original
    setDatosClonacion({
      nombre_proyecto: grupo.nombre_proyecto || "",
      docente_id: grupo.docente?.id?.toString() || "",
      estudiantes_ids: (grupo.estudiantes || []).map((e) => e.id.toString()),
    });
    // Cargar listas auxiliares
    await cargarAsignaturasInvestigacion();
    await cargarEstudiantesParaGrupo();
    // Cargar docentes del área de la asignatura del grupo original
    if (grupo.asignatura?.id) {
      const respAsig = await fetch(
        `https://api.academicadvising.online/detalle-asignatura/${grupo.asignatura.id}/`,
        { method: "GET", credentials: "include" },
      );
      if (respAsig.ok) {
        const dataAsig = await respAsig.json();
        await cargarDocentesParaGrupo(dataAsig.area?.id || null);
      }
    }
    setModoGestionGrupos("clonar");
  };

  const handleClonarGrupo = async (e) => {
    e.preventDefault();
    if (clonandoGrupo) return;
    setClonandoGrupo(true);
    setMensajeUsuario("");
    try {
      const response = await fetch(
        `https://api.academicadvising.online/clonar-grupo-investigacion/${grupoAClonar.id}/`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            nombre_proyecto: datosClonacion.nombre_proyecto || null,
            docente_id: parseInt(datosClonacion.docente_id),
            estudiantes_ids: datosClonacion.estudiantes_ids.map(Number),
          }),
        },
      );
      const data = await response.json();
      if (response.ok) {
        setMensajeUsuario(`Grupo clonado exitosamente.`);
        setGrupoAClonar(null);
        setDatosClonacion({
          nombre_proyecto: "",
          docente_id: "",
          estudiantes_ids: [],
        });
        await handleListarGrupos();
        setModoGestionGrupos("listar");
      } else {
        const errores = data.errores ? ` — ${data.errores.join(", ")}` : "";
        setMensajeUsuario((data.mensaje || "Error al clonar grupo") + errores);
      }
    } catch {
      setMensajeUsuario("Error de conexión");
    } finally {
      setClonandoGrupo(false);
    }
  };

  const aplicarFiltrosGrupos = () => {
    let filtrados = [...listaGrupos];
    if (filtrosGrupos.nombre_proyecto) {
      filtrados = filtrados.filter((g) =>
        (g.nombre_proyecto || "")
          .toLowerCase()
          .includes(filtrosGrupos.nombre_proyecto.toLowerCase()),
      );
    }
    if (filtrosGrupos.asignatura) {
      filtrados = filtrados.filter((g) =>
        g.asignatura?.nombre
          ?.toLowerCase()
          .includes(filtrosGrupos.asignatura.toLowerCase()),
      );
    }
    if (filtrosGrupos.estado) {
      filtrados = filtrados.filter((g) => g.estado === filtrosGrupos.estado);
    }
    setListaGruposFiltrada(filtrados);
  };

  useEffect(() => {
    aplicarFiltrosGrupos();
  }, [filtrosGrupos, listaGrupos]);

  const renderListaGrupos = () => (
    <div className="director-users-list-container">
      {/* Filtros */}
      <div className="director-search-form">
        <h3>Filtrar Grupos de Investigación</h3>
        <div className="director-search-fields">
          <div className="director-form-group">
            <label>Nombre del Proyecto:</label>
            <div className="director-search-input">
              <input
                type="text"
                value={filtrosGrupos.nombre_proyecto}
                onChange={(e) =>
                  setFiltrosGrupos({
                    ...filtrosGrupos,
                    nombre_proyecto: e.target.value,
                  })
                }
                placeholder="Buscar por proyecto"
              />
              <Search size={20} className="director-search-icon" />
            </div>
          </div>
          <div className="director-form-group">
            <label>Asignatura:</label>
            <div className="director-search-input">
              <input
                type="text"
                value={filtrosGrupos.asignatura}
                onChange={(e) =>
                  setFiltrosGrupos({
                    ...filtrosGrupos,
                    asignatura: e.target.value,
                  })
                }
                placeholder="Buscar por asignatura"
              />
              <Search size={20} className="director-search-icon" />
            </div>
          </div>
          <div className="director-form-group">
            <label>Estado:</label>
            <select
              value={filtrosGrupos.estado}
              onChange={(e) =>
                setFiltrosGrupos({ ...filtrosGrupos, estado: e.target.value })
              }
            >
              <option value="">Todos</option>
              <option value="Activo">Activo</option>
              <option value="Finalizado">Finalizado</option>
              <option value="Cancelado">Cancelado</option>
            </select>
          </div>
          <div className="director-form-group">
            <button
              type="button"
              className="director-clear-filter"
              onClick={() =>
                setFiltrosGrupos({
                  nombre_proyecto: "",
                  asignatura: "",
                  estado: "",
                })
              }
            >
              Limpiar Filtros
            </button>
          </div>
        </div>
      </div>

      {/* Tabla */}
      <div className="director-users-table-container">
        <p>Total de grupos: {listaGruposFiltrada.length}</p>
        <table className="director-users-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Proyecto</th>
              <th>Asignatura</th>
              <th>Docente</th>
              <th>Estudiantes</th>
              <th>Estado</th>
              <th>Asesorías</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {listaGruposFiltrada.length > 0 ? (
              listaGruposFiltrada.map((grupo) => (
                <tr key={grupo.id}>
                  <td>{grupo.id}</td>
                  <td>{grupo.nombre_proyecto || <em>Sin nombre</em>}</td>
                  <td>{grupo.asignatura?.nombre}</td>
                  <td>{grupo.docente?.nombre_usuario}</td>
                  <td>
                    <div className="grupo-estudiantes-cell">
                      <span className="grupo-estudiantes-contador">
                        {(grupo.estudiantes || []).length} estudiante
                        {(grupo.estudiantes || []).length !== 1 ? "s" : ""}
                      </span>
                      <div className="grupo-chips-container">
                        {(grupo.estudiantes || []).map((est) => (
                          <span
                            key={est.id}
                            className="grupo-chip grupo-chip-readonly"
                          >
                            {est.nombre_usuario}
                          </span>
                        ))}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span
                      className={
                        grupo.estado === "Activo"
                          ? "director-status-activo"
                          : "director-status-inactivo"
                      }
                    >
                      {grupo.estado}
                    </span>
                    {grupo.es_clon && (
                      <span
                        className="director-badge-derivado"
                        title="Este grupo es continuación de otro (derivado por clonación)"
                      >
                        Continuación
                      </span>
                    )}
                  </td>
                  <td style={{ textAlign: "center" }}>
                    {grupo.total_asesorias ?? 0}
                  </td>
                  <td>
                    <div className="director-table-actions">
                      {/* Editar — bloqueado si el grupo está en estado terminal */}
                      <button
                        className="director-edit-button"
                        onClick={() => handleEditarGrupo(grupo)}
                        title={
                          ["Finalizado", "Cancelado"].includes(grupo.estado)
                            ? `Grupo ${grupo.estado.toLowerCase()}: no se puede editar`
                            : "Editar grupo"
                        }
                        disabled={["Finalizado", "Cancelado"].includes(
                          grupo.estado,
                        )}
                      >
                        ✏️
                      </button>

                      {/* Clonar — visible solo en estados terminales */}
                      {["Finalizado", "Cancelado"].includes(grupo.estado) && (
                        <button
                          className="director-edit-button director-clonar-button"
                          onClick={() => abrirFormularioClonacion(grupo)}
                          title="Crear nuevo grupo basado en este"
                        >
                          📋
                        </button>
                      )}

                      {/* Eliminar — solo si el grupo nunca tuvo asesorías */}
                      {(grupo.total_asesorias ?? 0) === 0 && (
                        <button
                          className="director-delete-button"
                          onClick={() => handleEliminarGrupo(grupo)}
                          title="Eliminar grupo"
                        >
                          🗑️
                        </button>
                      )}

                      {/* Finalizar / Cancelar — cuando tiene asesorías y sigue Activo */}
                      {(grupo.total_asesorias ?? 0) > 0 &&
                        grupo.estado === "Activo" && (
                          <>
                            <button
                              className="director-edit-button"
                              onClick={() =>
                                handleCambiarEstadoGrupo(grupo, "Finalizado")
                              }
                              title={
                                (grupo.asesorias_activas ?? 0) > 0
                                  ? "No se puede finalizar: tiene asesorías en curso o aprobadas"
                                  : "Finalizar grupo"
                              }
                              disabled={(grupo.asesorias_activas ?? 0) > 0}
                            >
                              ✅
                            </button>
                            <button
                              className="director-delete-button"
                              onClick={() =>
                                handleCambiarEstadoGrupo(grupo, "Cancelado")
                              }
                              title={
                                (grupo.asesorias_activas ?? 0) > 0
                                  ? "No se puede cancelar: tiene asesorías en curso o aprobadas"
                                  : "Cancelar grupo"
                              }
                              disabled={(grupo.asesorias_activas ?? 0) > 0}
                            >
                              🚫
                            </button>
                          </>
                        )}
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="8" className="director-no-results">
                  No se encontraron grupos con los filtros aplicados
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const formCrearGrupo = (
    <form onSubmit={handleCrearGrupo} className="director-user-form">
      <div className="director-form-group">
        <label>Nombre del Proyecto</label>
        <input
          type="text"
          value={nuevoGrupo.nombre_proyecto}
          onChange={(e) =>
            setNuevoGrupo({ ...nuevoGrupo, nombre_proyecto: e.target.value })
          }
          placeholder="Ej: Sistema de gestión académica"
        />
      </div>

      <div className="director-form-group">
        <label>Asignatura de Investigación *</label>
        <select
          value={nuevoGrupo.asignatura_id}
          onChange={(e) => {
            const asigId = e.target.value;
            const asigSeleccionada = listaAsignaturasInvestigacion.find(
              (a) => a.id.toString() === asigId,
            );
            setNuevoGrupo({
              ...nuevoGrupo,
              asignatura_id: asigId,
              docente_id: "", // Resetear docente al cambiar asignatura
            });
            // Cargar docentes del área de la asignatura seleccionada
            if (asigSeleccionada?.area?.id) {
              cargarDocentesParaGrupo(asigSeleccionada.area.id);
            } else {
              setListaDocentesGrupo([]);
            }
          }}
          required
        >
          <option value="">Seleccione una asignatura</option>
          {listaAsignaturasInvestigacion.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombre} — {a.area?.nombre} (Sem. {a.semestre})
            </option>
          ))}
        </select>
        {listaAsignaturasInvestigacion.length === 0 && (
          <small
            style={{
              color: "rgba(255,255,255,0.65)",
              marginTop: "6px",
              display: "block",
            }}
          >
            No hay asignaturas del área de investigación registradas.
          </small>
        )}
      </div>

      <div className="director-form-group">
        <label>Docente Asesor *</label>
        <select
          value={nuevoGrupo.docente_id}
          onChange={(e) =>
            setNuevoGrupo({ ...nuevoGrupo, docente_id: e.target.value })
          }
          required
          disabled={!nuevoGrupo.asignatura_id}
        >
          <option value="">
            {nuevoGrupo.asignatura_id
              ? "Seleccione un docente"
              : "Primero seleccione una asignatura"}
          </option>
          {listaDocentesGrupo
            .filter((d) => d.is_active !== false)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre} — {d.subtipo_docente}
              </option>
            ))}
        </select>
        {nuevoGrupo.asignatura_id &&
          listaDocentesGrupo.filter((d) => d.is_active !== false).length ===
            0 && (
            <small
              style={{
                color: "rgba(255,255,255,0.65)",
                marginTop: "6px",
                display: "block",
              }}
            >
              El área de esta asignatura no tiene docentes asignados.
            </small>
          )}
      </div>

      {/* ── Selección de estudiantes con búsqueda ── */}
      <div className="director-form-group">
        <label>
          Estudiantes (1 a 3) *
          <span
            style={{
              fontWeight: 400,
              marginLeft: "8px",
              fontSize: "0.85rem",
              opacity: 0.85,
            }}
          >
            Seleccionados: {nuevoGrupo.estudiantes_ids.length}/3
          </span>
        </label>

        {/* Chips de seleccionados */}
        {nuevoGrupo.estudiantes_ids.length > 0 && (
          <div className="grupo-chips-container">
            {nuevoGrupo.estudiantes_ids.map((id) => {
              const est = listaEstudiantesGrupo.find(
                (e) => e.id.toString() === id,
              );
              return est ? (
                <span key={id} className="grupo-chip">
                  {est.nombre_usuario}
                  <button
                    type="button"
                    className="grupo-chip-remove"
                    onClick={() =>
                      setNuevoGrupo({
                        ...nuevoGrupo,
                        estudiantes_ids: nuevoGrupo.estudiantes_ids.filter(
                          (s) => s !== id,
                        ),
                      })
                    }
                  >
                    ×
                  </button>
                </span>
              ) : null;
            })}
          </div>
        )}

        {/* Buscador */}
        <div className="director-search-input grupo-buscador">
          <input
            type="text"
            placeholder="Buscar por nombre o correo..."
            value={busquedaEstudianteNuevo}
            onChange={(e) => setBusquedaEstudianteNuevo(e.target.value)}
          />
          <Search size={18} className="director-search-icon" />
          {busquedaEstudianteNuevo && (
            <button
              type="button"
              className="grupo-clear-btn"
              onClick={() => setBusquedaEstudianteNuevo("")}
            >
              ×
            </button>
          )}
        </div>

        {/* Resultados: solo aparecen si hay texto */}
        {busquedaEstudianteNuevo.trim() && (
          <div className="director-docentes-checkbox-container grupo-resultados">
            {estudiantesFiltradosNuevo.length > 0 ? (
              estudiantesFiltradosNuevo.map((est) => {
                const seleccionado = nuevoGrupo.estudiantes_ids.includes(
                  est.id.toString(),
                );
                const lleno =
                  nuevoGrupo.estudiantes_ids.length >= 3 && !seleccionado;
                return (
                  <div
                    key={est.id}
                    className="director-docente-checkbox-item"
                    style={{ opacity: lleno ? 0.45 : 1 }}
                  >
                    <input
                      type="checkbox"
                      id={`est-nuevo-${est.id}`}
                      value={est.id.toString()}
                      checked={seleccionado}
                      disabled={lleno}
                      onChange={(e) => {
                        const id = e.target.value;
                        setNuevoGrupo({
                          ...nuevoGrupo,
                          estudiantes_ids: e.target.checked
                            ? [...nuevoGrupo.estudiantes_ids, id]
                            : nuevoGrupo.estudiantes_ids.filter(
                                (s) => s !== id,
                              ),
                        });
                      }}
                    />
                    <label
                      htmlFor={`est-nuevo-${est.id}`}
                      className="director-docente-label"
                    >
                      <span className="director-docente-info">
                        <span className="director-docente-correo">
                          {est.nombre_usuario}
                        </span>
                        <span className="director-docente-tipo">
                          {est.correo} · Sem. {est.semestre} — Grupo {est.grupo}
                        </span>
                      </span>
                    </label>
                  </div>
                );
              })
            ) : (
              <p className="grupo-sin-resultados">
                No se encontraron estudiantes con ese criterio.
              </p>
            )}
          </div>
        )}

        {!busquedaEstudianteNuevo.trim() && (
          <p className="grupo-hint">
            Escribe al menos un carácter para buscar estudiantes.
          </p>
        )}
      </div>

      <button
        type="submit"
        className="director-submit-button"
        disabled={creandoGrupo}
      >
        {creandoGrupo ? "Creando..." : "Crear Grupo"}
      </button>
    </form>
  );

  const formClonarGrupo = grupoAClonar && (
    <form onSubmit={handleClonarGrupo} className="director-user-form">
      {/* Aviso de contexto */}
      <div className="grupo-clonar-aviso">
        <p>
          📋 Continuando el proceso de{" "}
          <strong>{grupoAClonar.nombre_proyecto}</strong>. El docente y los
          estudiantes se mantienen para garantizar la continuidad. Solo puedes
          cambiar el nombre del proyecto.
        </p>
      </div>

      {/* Nombre del proyecto — único campo editable */}
      <div className="director-form-group">
        <label>Nombre del Proyecto</label>
        <input
          type="text"
          value={datosClonacion.nombre_proyecto}
          onChange={(e) =>
            setDatosClonacion({
              ...datosClonacion,
              nombre_proyecto: e.target.value,
            })
          }
          placeholder="Ej: Fortalecimiento en Desarrollo de Software – Fase 2"
          required
        />
      </div>

      {/* Asignatura — solo informativa */}
      <div className="director-form-group">
        <label>Asignatura de Investigación</label>
        <input
          type="text"
          value={grupoAClonar.asignatura?.nombre || ""}
          disabled
          style={{ cursor: "not-allowed", opacity: 0.7 }}
        />
        <small className="grupo-campo-descripcion">
          Se copia del grupo original.
        </small>
      </div>

      {/* Docente — solo informativo */}
      <div className="director-form-group">
        <label>Docente Asesor</label>
        <input
          type="text"
          value={grupoAClonar.docente?.nombre_usuario || ""}
          disabled
          style={{ cursor: "not-allowed", opacity: 0.7 }}
        />
        <small className="grupo-campo-descripcion">
          El docente se mantiene para garantizar la continuidad del proceso.
        </small>
      </div>

      {/* Estudiantes — solo informativos */}
      <div className="director-form-group">
        <label>Estudiantes</label>
        <div className="grupo-chips-container">
          {(grupoAClonar.estudiantes || []).map((est) => (
            <span key={est.id} className="grupo-chip">
              {est.nombre_usuario}
            </span>
          ))}
        </div>
        <small className="grupo-campo-descripcion">
          Los estudiantes se mantienen del grupo original. Para un grupo con
          diferentes integrantes, utiliza la opción &quot;Crear grupo&quot;.
        </small>
      </div>

      <div className="director-form-buttons">
        <button
          type="submit"
          className="director-submit-button"
          disabled={clonandoGrupo}
        >
          {clonandoGrupo ? "Creando..." : "Crear Grupo (Clonar)"}
        </button>
        <button
          type="button"
          className="director-cancel-button"
          onClick={() => {
            setModoGestionGrupos("listar");
            setGrupoAClonar(null);
            setDatosClonacion({
              nombre_proyecto: "",
              docente_id: "",
              estudiantes_ids: [],
            });
          }}
        >
          Cancelar
        </button>
      </div>
    </form>
  );

  const esEstadoTerminal = grupoEdicionEstadoOriginal
    ? ["Finalizado", "Cancelado"].includes(grupoEdicionEstadoOriginal)
    : false;

  const formEditarGrupo = grupoEdicion && (
    <form onSubmit={handleSubmitEdicionGrupo} className="director-user-form">
      {/* Nombre del proyecto — siempre editable */}
      <div className="director-form-group">
        <label>Nombre del Proyecto</label>
        <input
          type="text"
          value={grupoEdicion.nombre_proyecto}
          onChange={(e) =>
            setGrupoEdicion({
              ...grupoEdicion,
              nombre_proyecto: e.target.value,
            })
          }
          placeholder="Ej: Sistema de gestión académica"
        />
      </div>

      {/* Asignatura — nunca editable */}
      <div className="director-form-group">
        <label>Asignatura de Investigación</label>
        <input
          type="text"
          value={
            listaAsignaturasInvestigacion.find(
              (a) => a.id === parseInt(grupoEdicion.asignatura_id),
            )?.nombre || `ID ${grupoEdicion.asignatura_id}`
          }
          disabled
        />
        <small className="grupo-campo-descripcion">
          La asignatura no puede modificarse.
        </small>
      </div>

      {/* Docente */}
      <div className="director-form-group">
        <label>Docente Asesor {!grupoEdicion.es_clon && "*"}</label>
        {grupoEdicion.es_clon ? (
          <>
            <input
              type="text"
              value={grupoEdicion.docente_nombre}
              disabled
              style={{ cursor: "not-allowed", opacity: 0.7 }}
            />
            <small className="grupo-campo-descripcion">
              El docente se mantiene para garantizar la continuidad del proceso.
            </small>
          </>
        ) : (
          <>
            <select
              value={grupoEdicion.docente_id}
              onChange={(e) =>
                setGrupoEdicion({ ...grupoEdicion, docente_id: e.target.value })
              }
              required
            >
              <option value="">Seleccione un docente</option>
              {listaDocentesGrupo
                .filter(
                  (d) =>
                    d.is_active !== false ||
                    String(d.id) === String(grupoEdicion.docente_id),
                )
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nombre} — {d.subtipo_docente}
                    {d.is_active === false ? " (Inactivo)" : ""}
                  </option>
                ))}
            </select>
            {listaDocentesGrupo.find(
              (d) =>
                String(d.id) === String(grupoEdicion.docente_id) &&
                d.is_active === false,
            ) && (
              <small
                style={{
                  color: "#d32f2f",
                  marginTop: "4px",
                  display: "block",
                  fontWeight: 600,
                }}
              >
                ⚠️ El docente asignado está inactivo. Se recomienda reasignar a
                un docente activo.
              </small>
            )}
          </>
        )}
      </div>

      {/* Estudiantes */}
      <div className="director-form-group">
        {grupoEdicion.es_clon ? (
          <>
            <label>Estudiantes</label>
            <div className="grupo-chips-container">
              {grupoEdicion.estudiantes_detalle.map((est) => (
                <span key={est.id} className="grupo-chip">
                  {est.nombre_usuario}
                </span>
              ))}
            </div>
            <small className="grupo-campo-descripcion">
              Los estudiantes se mantienen para garantizar la continuidad del
              proceso.
            </small>
          </>
        ) : (
          <>
            <label>
              Estudiantes (1 a 3) *
              <span className="grupo-label-contador">
                Seleccionados: {grupoEdicion.estudiantes_ids.length}/3
              </span>
            </label>

            {grupoEdicion.estudiantes_ids.length > 0 && (
              <div className="grupo-chips-container">
                {grupoEdicion.estudiantes_ids.map((id) => {
                  const est = listaEstudiantesGrupo.find(
                    (e) => e.id.toString() === id,
                  );
                  return est ? (
                    <span key={id} className="grupo-chip">
                      {est.nombre_usuario}
                      <button
                        type="button"
                        className="grupo-chip-remove"
                        onClick={() =>
                          setGrupoEdicion({
                            ...grupoEdicion,
                            estudiantes_ids:
                              grupoEdicion.estudiantes_ids.filter(
                                (s) => s !== id,
                              ),
                          })
                        }
                      >
                        ×
                      </button>
                    </span>
                  ) : null;
                })}
              </div>
            )}

            <div className="director-search-input grupo-buscador">
              <input
                type="text"
                placeholder="Buscar por nombre o correo..."
                value={busquedaEstudianteEdicion}
                onChange={(e) => setBusquedaEstudianteEdicion(e.target.value)}
              />
              <Search size={18} className="director-search-icon" />
              {busquedaEstudianteEdicion && (
                <button
                  type="button"
                  className="grupo-clear-btn"
                  onClick={() => setBusquedaEstudianteEdicion("")}
                >
                  ×
                </button>
              )}
            </div>

            {busquedaEstudianteEdicion.trim() && (
              <div className="director-docentes-checkbox-container grupo-resultados">
                {estudiantesFiltradosEdicion.length > 0 ? (
                  estudiantesFiltradosEdicion.map((est) => {
                    const seleccionado = grupoEdicion.estudiantes_ids.includes(
                      est.id.toString(),
                    );
                    const lleno =
                      grupoEdicion.estudiantes_ids.length >= 3 && !seleccionado;
                    return (
                      <div
                        key={est.id}
                        className="director-docente-checkbox-item"
                        style={{ opacity: lleno ? 0.45 : 1 }}
                      >
                        <input
                          type="checkbox"
                          id={`est-edit-${est.id}`}
                          value={est.id.toString()}
                          checked={seleccionado}
                          disabled={lleno}
                          onChange={(e) => {
                            const id = e.target.value;
                            setGrupoEdicion({
                              ...grupoEdicion,
                              estudiantes_ids: e.target.checked
                                ? [...grupoEdicion.estudiantes_ids, id]
                                : grupoEdicion.estudiantes_ids.filter(
                                    (s) => s !== id,
                                  ),
                            });
                          }}
                        />
                        <label
                          htmlFor={`est-edit-${est.id}`}
                          className="director-docente-label"
                        >
                          <span className="director-docente-info">
                            <span className="director-docente-correo">
                              {est.nombre_usuario}
                            </span>
                            <span className="director-docente-tipo">
                              {est.correo} · Sem. {est.semestre} — Grupo{" "}
                              {est.grupo}
                            </span>
                          </span>
                        </label>
                      </div>
                    );
                  })
                ) : (
                  <p className="grupo-sin-resultados">
                    No se encontraron estudiantes con ese criterio.
                  </p>
                )}
              </div>
            )}

            {!busquedaEstudianteEdicion.trim() && (
              <p className="grupo-hint">
                Escribe al menos un carácter para buscar estudiantes.
              </p>
            )}
          </>
        )}
      </div>

      {/* Estado — BLOQUEADO si es terminal, editable si es Activo */}
      <div className="director-form-group">
        <label>Estado</label>
        {esEstadoTerminal ? (
          <>
            <input
              type="text"
              value={grupoEdicion.estado}
              disabled
              style={{
                background: "rgba(255,255,255,0.15)",
                cursor: "not-allowed",
                color: "rgba(255,255,255,0.6)",
              }}
            />
            <small className="grupo-campo-descripcion">
              No se puede cambiar el estado porque el grupo se encuentra en un
              estado final.
            </small>
          </>
        ) : (
          <select
            value={grupoEdicion.estado}
            onChange={(e) =>
              setGrupoEdicion({ ...grupoEdicion, estado: e.target.value })
            }
          >
            <option value="Activo">Activo</option>
            <option value="Finalizado">Finalizado</option>
            <option value="Cancelado">Cancelado</option>
          </select>
        )}
      </div>

      <div className="director-form-buttons">
        <button
          type="submit"
          className="director-guardar-cambios-button"
          disabled={editandoGrupo}
        >
          {editandoGrupo ? "Guardando..." : "Guardar Cambios"}
        </button>
        <button
          type="button"
          className="director-cancel-button"
          onClick={() => {
            setModoGestionGrupos("listar");
            setGrupoEdicion(null);
            setGrupoEdicionEstadoOriginal(null);
            setBusquedaEstudianteEdicion("");
          }}
        >
          Cancelar
        </button>
      </div>
    </form>
  );

  // MODIFICAR la función renderSectionContent para mostrar mensaje cuando el director no pertenece al periodo
  const renderSectionContent = () => {
    // Mostrar mensaje si el director no pertenece al periodo activo y está intentando acceder a una sección no permitida
    if (
      !directorEnPeriodoActivo &&
      activeSection &&
      activeSection !== "reportes-programa" &&
      activeSection !== "reportes"
    ) {
      return (
        <div className="director-section-content">
          <div
            className="director-mensaje director-mensaje-advertencia"
            style={{
              backgroundColor: "#fff3cd",
              color: "#856404",
              border: "1px solid #ffeeba",
              padding: "20px",
              borderRadius: "8px",
              marginBottom: "20px",
              textAlign: "center",
            }}
          >
            <h3>⚠️ Acceso Restringido</h3>
            <p>
              {!hayPeriodoActivo
                ? "No hay un período académico activo actualmente."
                : "No estás vinculado al período académico activo."}
            </p>
            <p>
              La gestión académica se encuentra deshabilitada. Solo es posible
              consultar reportes.
            </p>
            {hayPeriodoActivo && <p>Comunícate con el administrador.</p>}
          </div>
        </div>
      );
    }

    if (showPerfil) {
      return <Perfil />;
    }
    if (showCambiarClave) {
      return <CambiarClave />;
    }

    // Función para obtener los horarios de los docentes
    const obtenerHorariosDocentes = async () => {
      setCargandoHorarios(true);
      setMensajeHorarios("");
      try {
        const [responseHorarios, responseDocentes] = await Promise.all([
          fetch(
            "https://api.academicadvising.online/obtener-horarios-docentes/",
            {
              method: "GET",
              credentials: "include",
            },
          ),
          fetch("https://api.academicadvising.online/listar-docentes/", {
            method: "GET",
            credentials: "include",
          }),
        ]);

        if (!responseHorarios.ok) {
          throw new Error("Error al obtener los horarios");
        }

        const dataHorarios = await responseHorarios.json();

        // Enriquecer cada docente_horario con su is_active desde listar-docentes
        if (responseDocentes.ok) {
          const dataDocentes = await responseDocentes.json();
          setListaDocentes(dataDocentes);
          const activoMap = {};
          dataDocentes.forEach((d) => {
            activoMap[d.id] = d.is_active;
          });
          const enriquecidos = (dataHorarios.docentes_horarios || []).map(
            (dh) => ({ ...dh, is_active: activoMap[dh.docente_id] ?? true }),
          );
          setHorariosDocentes(enriquecidos);
        } else {
          setHorariosDocentes(dataHorarios.docentes_horarios);
        }

        setPeticionRealizada(true);
      } catch (error) {
        setMensajeHorarios(`Error: ${error.message}`);
        setPeticionRealizada(true);
      } finally {
        setCargandoHorarios(false);
      }
    };

    const actualizarPermisosCreacionHorario = async (
      docenteId,
      puedeCrearHorarios,
    ) => {
      try {
        setActualizandoPermisos(true);
        const response = await fetch(
          "https://api.academicadvising.online/actualizar-permisos-docente/",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              docente_id: docenteId,
              puede_crear_horarios: puedeCrearHorarios,
            }),
            credentials: "include",
          },
        );

        const data = await response.json();

        if (response.ok) {
          // Actualizar el estado local para reflejar el cambio
          setHorariosDocentes((prevDocentes) =>
            prevDocentes.map((docente) =>
              docente.docente_id === docenteId
                ? { ...docente, puede_crear_horarios: puedeCrearHorarios }
                : docente,
            ),
          );
          setMensajeHorarios("Permisos de creación actualizados correctamente");
        } else {
          setMensajeHorarios(`Error: ${data.mensaje}`);
        }
      } catch (error) {
        console.error("Error al actualizar permisos:", error);
        setMensajeHorarios("Error al actualizar permisos");
      } finally {
        setActualizandoPermisos(false);
      }
    };

    // Función para actualizar los permisos de un horario
    const actualizarPermisosHorario = async (
      horarioId,
      puedeEditar,
      puedeEliminar,
    ) => {
      try {
        const response = await fetch(
          "https://api.academicadvising.online/actualizar-permisos-horario/",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify({
              horario_id: horarioId,
              puede_editar: puedeEditar,
              puede_eliminar: puedeEliminar,
            }),
          },
        );

        if (!response.ok) {
          throw new Error("Error al actualizar los permisos");
        }

        // Actualizar localmente los permisos
        const data = await response.json();

        // Actualizar el estado local
        setHorariosDocentes((prevState) => {
          return prevState.map((docente) => {
            return {
              ...docente,
              horarios: docente.horarios.map((horario) => {
                if (horario.id === horarioId) {
                  return {
                    ...horario,
                    puede_editar: puedeEditar,
                    puede_eliminar: puedeEliminar,
                  };
                }
                return horario;
              }),
            };
          });
        });

        setMensajeHorarios("Permisos actualizados correctamente");
      } catch (error) {
        setMensajeHorarios(`Error: ${error.message}`);
      }
    };

    // Función para renderizar los horarios de los docentes
    const renderHorariosDocentes = () => {
      if (cargandoHorarios) {
        return (
          <div className="director-gestion-horarios-cargando">
            Cargando horarios...
          </div>
        );
      }

      if (horariosDocentes.length === 0 && peticionRealizada) {
        return (
          <div className="director-gestion-horarios-sin-horarios">
            <p>No hay horarios registrados para los docentes a su cargo.</p>
            <button
              onClick={obtenerHorariosDocentes}
              className="director-gestion-horarios-refresh-button"
            >
              Actualizar
            </button>
          </div>
        );
      }

      // Si no hay horarios pero tampoco se ha hecho una petición aún, mostrar solo el botón
      if (horariosDocentes.length === 0 && !peticionRealizada) {
        return (
          <div className="director-gestion-horarios-sin-horarios">
            <p>Actualiza los horarios de los docentes a su cargo.</p>
            <button
              onClick={obtenerHorariosDocentes}
              className="director-gestion-horarios-refresh-button"
            >
              Actualizar
            </button>
          </div>
        );
      }

      // Filtrar los docentes por nombre
      const docentesFiltrados = filtroCorreoHorarios
        ? horariosDocentes.filter(
            (docente) =>
              docente.nombre_usuario
                ?.toLowerCase()
                .includes(filtroCorreoHorarios.toLowerCase()) ||
              docente.correo
                ?.toLowerCase()
                .includes(filtroCorreoHorarios.toLowerCase()),
          )
        : horariosDocentes;

      const toggleExpansionDocente = (docenteId) => {
        setDocentesExpandidos((prev) => ({
          ...prev,
          [docenteId]: !prev[docenteId],
        }));
      };

      const toggleVistaExpandida = () => {
        setVistaExpandida(!vistaExpandida);
        // Si cambiamos a vista colapsada, resetear expansiones individuales
        if (vistaExpandida) {
          setDocentesExpandidos({});
        } else {
          // Si expandimos todo, marcar todos como expandidos
          const todosExpandidos = {};
          horariosDocentes.forEach((docente) => {
            todosExpandidos[docente.docente_id] = true;
          });
          setDocentesExpandidos(todosExpandidos);
        }
      };

      return (
        <div className="director-gestion-horarios-container">
          <div className="director-gestion-horarios-filtros">
            <div className="director-gestion-horarios-buscador-container">
              <Search
                size={18}
                className="director-gestion-horarios-search-icon"
              />
              <input
                type="text"
                placeholder="Buscar docente por nombre o correo..."
                value={filtroCorreoHorarios}
                onChange={(e) => setFiltroCorreoHorarios(e.target.value)}
                className="director-gestion-horarios-buscador-input"
              />
              {filtroCorreoHorarios && (
                <button
                  onClick={() => setFiltroCorreoHorarios("")}
                  className="director-gestion-horarios-clear-search"
                >
                  ×
                </button>
              )}
            </div>

            <button
              onClick={toggleVistaExpandida}
              className={`director-gestion-horarios-vista-toggle ${
                vistaExpandida ? "director-gestion-horarios-activa" : ""
              }`}
            >
              {vistaExpandida ? "Colapsar Todos" : "Expandir Todos"}
            </button>
          </div>

          {docentesFiltrados.length === 0 ? (
            <div className="director-gestion-horarios-sin-resultados">
              <p>No se encontraron docentes con ese criterio de búsqueda.</p>
            </div>
          ) : (
            <div className="director-gestion-horarios-docentes-list">
              {docentesFiltrados.map((docente) => {
                const isExpanded =
                  docentesExpandidos[docente.docente_id] || vistaExpandida;

                return (
                  <div
                    key={docente.docente_id}
                    className="director-gestion-horarios-docente-card"
                  >
                    <div
                      className="director-gestion-horarios-docente-header"
                      onClick={() => toggleExpansionDocente(docente.docente_id)}
                    >
                      <div className="director-gestion-horarios-docente-info">
                        <div className="director-gestion-horarios-docente-nombre-container">
                          <h3>{docente.nombre_usuario}</h3>
                          <span className="director-gestion-horarios-docente-correo-secundario">
                            {docente.correo}
                          </span>
                        </div>
                        <span className="director-gestion-horarios-subtipo-badge">
                          {docente.subtipo_docente}
                        </span>
                      </div>
                      <div className="director-gestion-horarios-permisos-globales">
                        {docente.is_active === false ? (
                          <span
                            style={{
                              fontSize: "0.78rem",
                              color: "#fff",
                              fontStyle: "italic",
                              padding: "4px 10px",
                              background: "#c62828",
                              borderRadius: "4px",
                              border: "1px solid #b71c1c",
                              fontWeight: 600,
                            }}
                          >
                            🔴 Docente inactivo — permisos bloqueados
                          </span>
                        ) : (
                          <label className="director-gestion-horarios-permiso-creacion">
                            <input
                              type="checkbox"
                              checked={docente.puede_crear_horarios || false}
                              onChange={(e) => {
                                e.stopPropagation();
                                actualizarPermisosCreacionHorario(
                                  docente.docente_id,
                                  e.target.checked,
                                );
                              }}
                              onClick={(e) => e.stopPropagation()}
                            />
                            <CalendarPlus
                              size={16}
                              style={{ marginRight: "4px" }}
                            />
                            Puede Crear Horarios
                          </label>
                        )}
                      </div>
                      <button className="director-gestion-horarios-toggle-button">
                        {isExpanded ? "▼" : "►"}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="director-gestion-horarios-horarios-container">
                        <h4>Horarios Registrados</h4>
                        {docente.horarios.length > 0 ? (
                          <table className="director-gestion-horarios-table">
                            <thead>
                              <tr>
                                <th>Día</th>
                                <th>Fecha</th>
                                <th>Hora Inicio</th>
                                <th>Hora Fin</th>
                                <th>Permisos</th>
                              </tr>
                            </thead>
                            <tbody>
                              {docente.horarios.map((horario) => (
                                <tr key={horario.id}>
                                  <td>{horario.dia}</td>
                                  <td>{formatFecha(horario.fecha)}</td>
                                  <td>{formatearHora(horario.hora_inicio)}</td>
                                  <td>{formatearHora(horario.hora_fin)}</td>
                                  <td className="director-gestion-horarios-permisos-cell">
                                    <div className="director-gestion-horarios-permisos-container">
                                      <div className="director-gestion-horarios-permiso-item">
                                        <label
                                          style={{
                                            opacity:
                                              docente.is_active === false
                                                ? 0.4
                                                : 1,
                                          }}
                                        >
                                          <input
                                            type="checkbox"
                                            checked={horario.puede_editar}
                                            disabled={
                                              docente.is_active === false
                                            }
                                            onChange={(e) =>
                                              actualizarPermisosHorario(
                                                horario.id,
                                                e.target.checked,
                                                horario.puede_eliminar,
                                              )
                                            }
                                          />
                                          <Pencil
                                            size={16}
                                            style={{ marginRight: "4px" }}
                                          />
                                          Puede Editar
                                        </label>
                                      </div>
                                      <div className="director-gestion-horarios-permiso-item">
                                        <label
                                          style={{
                                            opacity:
                                              docente.is_active === false
                                                ? 0.4
                                                : 1,
                                          }}
                                        >
                                          <input
                                            type="checkbox"
                                            checked={horario.puede_eliminar}
                                            disabled={
                                              docente.is_active === false
                                            }
                                            onChange={(e) =>
                                              actualizarPermisosHorario(
                                                horario.id,
                                                horario.puede_editar,
                                                e.target.checked,
                                              )
                                            }
                                          />
                                          <Trash2
                                            size={16}
                                            style={{ marginRight: "4px" }}
                                          />
                                          Puede Eliminar
                                        </label>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                          <p className="director-gestion-horarios-sin-horarios-docente">
                            ⚠️ Este docente no tiene horarios registrados.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {mensajeHorarios && (
            <div
              className={`director-mensaje ${
                mensajeHorarios.includes("Error")
                  ? "director-mensaje-error"
                  : "director-mensaje-exito"
              }`}
            >
              {mensajeHorarios}
            </div>
          )}

          <button
            onClick={obtenerHorariosDocentes}
            className="director-gestion-horarios-refresh-button-main"
            disabled={actualizandoPermisos}
          >
            {actualizandoPermisos ? "Actualizando..." : "Actualizar Horarios"}
          </button>
        </div>
      );
    };

    // Contenido específico para cada sección
    const sectionContents = {
      "gestion-estudiantes": (
        <div className="director-section-content">
          <h2>Gestión de Estudiantes</h2>
          {gestionEstudiantesButtons}

          {!hayPeriodoActivo && (
            <div className="director-mensaje director-mensaje-error">
              {mensajePeriodo}
            </div>
          )}

          {modoGestionEstudiantes === "añadir" && (
            <form
              onSubmit={handleCrearEstudiante}
              className="director-user-form"
            >
              <div className="director-form-group">
                <label htmlFor="correo">Correo Electrónico</label>
                <input
                  type="email"
                  id="correo"
                  value={nuevoUsuario.correo}
                  onChange={(e) =>
                    setNuevoUsuario({ ...nuevoUsuario, correo: e.target.value })
                  }
                  required
                />
              </div>
              <div className="director-form-group">
                <label htmlFor="nombre_usuario">Nombre y Apellido</label>
                <input
                  type="text"
                  id="nombre_usuario"
                  value={nuevoUsuario.nombre_usuario}
                  onChange={(e) =>
                    setNuevoUsuario({
                      ...nuevoUsuario,
                      nombre_usuario: e.target.value,
                    })
                  }
                  required
                />
              </div>
              <div className="director-form-group">
                <label htmlFor="rol">Rol</label>
                <select
                  id="rol"
                  value={nuevoUsuario.rol}
                  onChange={handleRolChange}
                >
                  <option value="Estudiante">Estudiante</option>
                </select>
              </div>
              <div className="director-form-group">
                <label htmlFor="semestre">Semestre</label>
                <select
                  id="semestre"
                  value={nuevoUsuario.semestre}
                  onChange={(e) =>
                    setNuevoUsuario({
                      ...nuevoUsuario,
                      semestre: e.target.value,
                    })
                  }
                  required
                >
                  <option value="">Seleccione un semestre</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <option key={num} value={num.toString()}>
                      {num}
                    </option>
                  ))}
                </select>
              </div>
              <div className="director-form-group">
                <label htmlFor="grupo">Grupo</label>
                <select
                  id="grupo"
                  value={nuevoUsuario.grupo}
                  onChange={(e) =>
                    setNuevoUsuario({ ...nuevoUsuario, grupo: e.target.value })
                  }
                  required
                >
                  <option value="">Seleccione un grupo</option>
                  {["A", "B", "C", "D", "E"].map((letra) => (
                    <option key={letra} value={letra}>
                      {letra}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="director-submit-button"
                disabled={creandoEstudiante}
              >
                {creandoEstudiante ? "Creando..." : "Crear Estudiante"}
              </button>
            </form>
          )}
          {modoGestionEstudiantes === "importar" && (
            <div className="admin-import-section">
              <div className="admin-import-info">
                <h3>Importar Estudiantes desde Excel</h3>
                <p>
                  Seleccione un archivo Excel (.xlsx o .xls) con los datos de
                  los estudiantes.
                </p>

                <div className="admin-format-info">
                  <button
                    type="button"
                    className="admin-format-help-button"
                    onClick={handleObtenerFormatoExcel}
                  >
                    📋 Ver Formato Requerido
                  </button>
                  <a
                    href="/PLANTILLA-IMPORTAR-TRANSFERIR.xlsx"
                    download="PLANTILLA-IMPORTAR-TRANSFERIR.xlsx"
                    className="admin-download-template-button"
                  >
                    ⬇️ Descargar Plantilla Excel
                  </a>
                </div>
              </div>

              <form
                onSubmit={handleImportarEstudiantes}
                className="admin-import-form"
              >
                <div className="admin-form-group">
                  <label htmlFor="archivoExcel">Archivo Excel:</label>
                  <input
                    type="file"
                    id="archivoExcel"
                    accept=".xlsx,.xls"
                    onChange={handleArchivoExcelChange}
                    required
                    disabled={importandoEstudiantes}
                  />
                  {archivoExcel && (
                    <div className="admin-file-info">
                      <span>Archivo seleccionado: {archivoExcel.name}</span>
                      <span>
                        Tamaño: {(archivoExcel.size / 1024).toFixed(2)} KB
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="admin-submit-button"
                  disabled={!archivoExcel || importandoEstudiantes}
                >
                  {importandoEstudiantes
                    ? "Importando..."
                    : "Importar Estudiantes"}
                </button>
              </form>

              <div className="admin-import-instructions">
                <h4>Instrucciones:</h4>
                <ul>
                  <li>
                    El archivo debe contener los datos en las columnas
                    específicas (C, H, M)
                  </li>
                  <li>Columna C: Código semestre-grupo (ej: "1-A-M")</li>
                  <li>Columna H: Nombre completo del estudiante</li>
                  <li>Columna M: Correo electrónico institucional</li>
                  <li>
                    Se generará automáticamente una contraseña para cada
                    estudiante
                  </li>
                  <li>
                    Los estudiantes recibirán sus credenciales por correo
                    electrónico
                  </li>
                </ul>
              </div>
            </div>
          )}
          {modoGestionEstudiantes === "editar" && estudianteEdicion && (
            <form onSubmit={handleSubmitEdicion} className="director-user-form">
              <div className="director-form-group">
                <label htmlFor="correo">Correo Institucional</label>
                <input
                  type="email"
                  id="correo"
                  value={estudianteEdicion.correo}
                  onChange={(e) =>
                    setEstudianteEdicion({
                      ...estudianteEdicion,
                      correo: e.target.value,
                    })
                  }
                  required
                />
              </div>
              <div className="director-form-group">
                <label htmlFor="nombre_usuario">Nombre y Apellido</label>
                <input
                  type="text"
                  id="nombre_usuario"
                  value={estudianteEdicion.nombre_usuario}
                  onChange={(e) =>
                    setEstudianteEdicion({
                      ...estudianteEdicion,
                      nombre_usuario: e.target.value,
                    })
                  }
                  required
                />
              </div>
              <div className="director-form-group">
                <label htmlFor="password">Contraseña</label>
                <div className="director-input-wrapper">
                  <input
                    type={showPassword ? "text" : "password"}
                    id="password"
                    value={estudianteEdicion.password}
                    onChange={(e) =>
                      setEstudianteEdicion({
                        ...estudianteEdicion,
                        password: e.target.value,
                      })
                    }
                  />
                  <button
                    type="button"
                    className="director-toggle-password-visibility"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {!showPassword ? <EyeOff /> : <Eye />}
                  </button>
                </div>
              </div>

              <div className="director-form-group">
                <label htmlFor="semestre">Semestre</label>
                <select
                  id="semestre"
                  value={estudianteEdicion.semestre}
                  onChange={(e) =>
                    setEstudianteEdicion({
                      ...estudianteEdicion,
                      semestre: e.target.value,
                    })
                  }
                  required
                >
                  <option value="">Seleccione un semestre</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <option key={num} value={num.toString()}>
                      {num}
                    </option>
                  ))}
                </select>
              </div>
              <div className="director-form-group">
                <label htmlFor="grupo">Grupo</label>
                <select
                  id="grupo"
                  value={estudianteEdicion.grupo}
                  onChange={(e) =>
                    setEstudianteEdicion({
                      ...estudianteEdicion,
                      grupo: e.target.value,
                    })
                  }
                  required
                >
                  <option value="">Seleccione un grupo</option>
                  {["A", "B", "C", "D", "E"].map((letra) => (
                    <option key={letra} value={letra}>
                      {letra}
                    </option>
                  ))}
                </select>
              </div>
              <div className="director-form-group">
                <div style={{ display: "flex", alignItems: "center" }}>
                  <input
                    type="checkbox"
                    id="cuenta-activa"
                    checked={estudianteEdicion.is_active}
                    onChange={(e) =>
                      setEstudianteEdicion({
                        ...estudianteEdicion,
                        is_active: e.target.checked,
                      })
                    }
                  />
                  <label
                    htmlFor="cuenta-activa"
                    style={{
                      marginBottom: 0,
                      marginLeft: "8px",
                      cursor: "pointer",
                    }}
                  >
                    Cuenta Activa
                  </label>
                </div>
              </div>
              <div className="director-form-buttons">
                <button
                  type="submit"
                  className="director-guardar-cambios-button"
                  disabled={editandoEstudiante}
                >
                  {editandoEstudiante ? "Guardando..." : "Guardar Cambios"}
                </button>
                <button
                  type="button"
                  className="director-cancel-button"
                  onClick={() => {
                    setModoGestionEstudiantes("listar");
                    setEstudianteEdicion(null);
                  }}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
          {modoGestionEstudiantes === "listar" && renderListaEstudiantes()}

          {mensajeUsuario && (
            <div
              className={`director-mensaje ${
                mensajeUsuario.includes("exitosamente")
                  ? "director-mensaje-exito"
                  : "director-mensaje-error"
              }`}
            >
              {mensajeUsuario}
            </div>
          )}
          {mostrarResultadoImportacion && renderResultadoImportacion()}
        </div>
      ),
      "gestion-docentes": (
        <div className="director-section-content">
          <h2>Gestión de Docentes</h2>
          {gestionDocentesButtons}

          {!hayPeriodoActivo && (
            <div className="director-mensaje director-mensaje-error">
              {mensajePeriodo}
            </div>
          )}

          {modoGestionDocentes === "añadir" && (
            <form onSubmit={handleCrearDocente} className="director-user-form">
              <div className="director-form-group">
                <label htmlFor="correoDocente">Correo Electrónico</label>
                <input
                  type="email"
                  id="correoDocente"
                  value={nuevoDocente.correo}
                  onChange={(e) =>
                    setNuevoDocente({ ...nuevoDocente, correo: e.target.value })
                  }
                  required
                />
              </div>
              <div className="director-form-group">
                <label htmlFor="nombre_usuario">Nombre y Apellido</label>
                <input
                  type="text"
                  id="nombre_usuario"
                  value={nuevoDocente.nombre_usuario}
                  onChange={(e) =>
                    setNuevoDocente({
                      ...nuevoDocente,
                      nombre_usuario: e.target.value,
                    })
                  }
                  required
                />
              </div>
              <div className="director-form-group">
                <label htmlFor="subtipoDocente">Tipo de Docente</label>
                <select
                  id="subtipoDocente"
                  value={nuevoDocente.subtipo_docente}
                  onChange={(e) =>
                    setNuevoDocente({
                      ...nuevoDocente,
                      subtipo_docente: e.target.value,
                    })
                  }
                  required
                >
                  <option value="" disabled>
                    Seleccione un subtipo
                  </option>
                  <option value="Docente de Ing.Sistemas">
                    Docente de Ing.Sistemas
                  </option>
                  <option value="Docente de Ing.Electrónica">
                    Docente de Ing.Electrónica
                  </option>
                  <option value="Docente de Humanidades">
                    Docente de Humanidades
                  </option>
                  <option value="Docente de Idiomas">Docente de Idiomas</option>
                  <option value="Docente de Ciencias Básicas">
                    Docente de Ciencias Básicas
                  </option>
                </select>
              </div>
              <button
                type="submit"
                className="director-submit-button"
                disabled={creandoDocente}
              >
                {creandoDocente ? "Creando..." : "Crear Docente"}
              </button>
            </form>
          )}

          {modoGestionDocentes === "editar" && docenteEdicion && (
            <form
              onSubmit={handleSubmitEdicionDocente}
              className="director-user-form"
            >
              <div className="director-form-group">
                <label htmlFor="correoDocenteEdit">Correo Institucional</label>
                <input
                  type="email"
                  id="correoDocenteEdit"
                  value={docenteEdicion.correo}
                  onChange={(e) =>
                    setDocenteEdicion({
                      ...docenteEdicion,
                      correo: e.target.value,
                    })
                  }
                  required
                />
              </div>
              <div className="director-form-group">
                <label htmlFor="nombre_usuarioEdit">Nombre y Apellido</label>
                <input
                  type="text"
                  id="nombre_usuarioEdit"
                  value={docenteEdicion.nombre_usuario}
                  onChange={(e) =>
                    setDocenteEdicion({
                      ...docenteEdicion,
                      nombre_usuario: e.target.value,
                    })
                  }
                  required
                />
              </div>
              <div className="director-form-group">
                <label htmlFor="subtipo">Tipo de Docente</label>
                <input
                  type="text"
                  id="subtipo"
                  value={docenteEdicion.subtipo_docente}
                  disabled
                />
              </div>
              <div className="director-form-group">
                <label htmlFor="passwordDocente">Contraseña</label>
                <div className="director-input-wrapper">
                  <input
                    type={showPassword ? "text" : "password"}
                    id="passwordDocente"
                    value={docenteEdicion.password}
                    onChange={(e) =>
                      setDocenteEdicion({
                        ...docenteEdicion,
                        password: e.target.value,
                      })
                    }
                  />
                  <button
                    type="button"
                    className="director-toggle-password-visibility"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {!showPassword ? <EyeOff /> : <Eye />}
                  </button>
                </div>
              </div>
              <div className="director-form-group">
                <label>
                  <input
                    type="checkbox"
                    checked={docenteEdicion.is_active}
                    onChange={(e) =>
                      setDocenteEdicion({
                        ...docenteEdicion,
                        is_active: e.target.checked,
                      })
                    }
                  />
                  Cuenta Activa
                </label>
              </div>
              <div className="director-form-buttons">
                <button
                  type="submit"
                  className="director-guardar-cambios-button"
                  disabled={editandoDocente}
                >
                  {editandoDocente ? "Guardando..." : "Guardar Cambios"}
                </button>
                <button
                  type="button"
                  className="director-cancel-button"
                  onClick={() => {
                    setModoGestionDocentes("listar");
                    setDocenteEdicion(null);
                  }}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {modoGestionDocentes === "listar" && renderListaDocentes()}

          {mensajeUsuario && (
            <div
              className={`director-mensaje ${
                mensajeUsuario.includes("exitosamente")
                  ? "director-mensaje-exito"
                  : "director-mensaje-error"
              }`}
            >
              {mensajeUsuario}
            </div>
          )}
        </div>
      ),
      "gestion-horarios": (
        <div className="director-section-content">
          <h2>Gestión de Horarios de Docentes</h2>
          <div className="director-horarios-container">
            {renderHorariosDocentes()}
          </div>
        </div>
      ),
      "gestion-asignaturas": gestionAsignaturasContent,
      "gestion-grupos-investigacion": (
        <div className="director-section-content">
          <h2>Grupos de Investigación</h2>

          {/* Botones de acción */}
          <div className="director-user-management-buttons">
            <button
              onClick={async () => {
                await cargarAsignaturasInvestigacion();
                await cargarDocentesParaGrupo();
                await cargarEstudiantesParaGrupo();
                setNuevoGrupo({
                  nombre_proyecto: "",
                  asignatura_id: "",
                  docente_id: "",
                  estudiantes_ids: [],
                  estado: "Activo",
                });
                setBusquedaEstudianteNuevo("");
                setModoGestionGrupos("crear");
              }}
              className={
                modoGestionGrupos === "crear" ? "director-active-button" : ""
              }
            >
              Crear Grupo
            </button>
            <button
              onClick={handleListarGrupos}
              className={
                modoGestionGrupos === "listar" ? "director-active-button" : ""
              }
            >
              Listar Grupos
            </button>
          </div>

          {modoGestionGrupos === "crear" && formCrearGrupo}
          {modoGestionGrupos === "listar" && renderListaGrupos()}
          {modoGestionGrupos === "editar" && grupoEdicion && formEditarGrupo}
          {modoGestionGrupos === "clonar" && grupoAClonar && formClonarGrupo}

          {mensajeUsuario && (
            <div
              className={`director-mensaje ${
                mensajeUsuario.includes("exitosamente")
                  ? "director-mensaje-exito"
                  : "director-mensaje-error"
              }`}
            >
              {mensajeUsuario}
            </div>
          )}
        </div>
      ),
      "reportes-programa": <ReportesPrograma />,
      reportes: <ReportesPrograma />,
    };

    // Mostrar el contenido de la sección seleccionada o el contenido de bienvenida
    return activeSection && sectionContents[activeSection] ? (
      sectionContents[activeSection]
    ) : (
      <div className="director-welcome-content">
        <Carousel />
      </div>
    );
  };

  return (
    <div className="estudiante-background-image">
      {showPeriodoModal && (
        <div className="director-periodo-modal-overlay">
          <div className="director-periodo-modal-container">
            <div className="director-periodo-modal-icono">⚠️</div>
            <h3 className="director-periodo-modal-titulo">
              {!hayPeriodoActivo
                ? "No hay un período académico activo actualmente."
                : "No estás vinculado al período académico activo."}
            </h3>
            <p className="director-periodo-modal-texto">
              La gestión académica se encuentra deshabilitada. Solo es posible
              consultar reportes.
            </p>
            {hayPeriodoActivo && (
              <p className="director-periodo-modal-texto">
                Comunícate con el administrador.
              </p>
            )}
            <button
              className="director-periodo-modal-boton"
              onClick={() => setShowPeriodoModal(false)}
            >
              Entendido
            </button>
          </div>
        </div>
      )}
      <div className="estudiante-container">
        {/* Barra de navegación unificada con nueva estructura */}
        <nav
          ref={navbarRef}
          className="estudiante-navbar-unified"
          style={{ position: "relative" }}
        >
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
            <h1 className="estudiante-welcome-text">{welcomeText}</h1>
          </div>

          {/* ── Opciones escritorio + acciones + hamburguesa ── */}
          <div className="estudiante-nav-right-combined">
            {/* Lista horizontal — oculta si desborda o pantalla ≤ 1366px */}
            <ul
              ref={navOptionsRef}
              className="estudiante-nav-options-right"
              style={navOverflows ? { display: "none" } : {}}
            >
              {renderNavOptions()}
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

            {/* Botón hamburguesa — visible en ≤ 1366px O cuando las opciones desbordan */}
            <button
              className={`estudiante-hamburger-btn${showMobileMenu ? " open" : ""}`}
              style={navOverflows ? { display: "flex" } : {}}
              onClick={(e) => {
                e.stopPropagation();
                setShowUserMenu(false);
                setShowMobileMenu((prev) => !prev);
              }}
              aria-label="Abrir menú de navegación"
            >
              <span />
              <span />
              <span />
            </button>
          </div>

          {/* ── Menú desplegable móvil ── */}
          {showMobileMenu && (
            <div className="estudiante-mobile-menu open">
              {/* Opciones de navegación principales */}
              {options.map((option) => {
                const habilitado = botonHabilitado(option.id);
                const isActive = activeSection === option.id;
                return (
                  <button
                    key={option.id}
                    className={`estudiante-mobile-menu-item${isActive ? " estudiante-active" : ""}${!habilitado ? " docente-disabled" : ""}`}
                    onClick={() => {
                      if (!habilitado) return;
                      setShowMobileMenu(false);
                      handleSectionClick(option.id);
                    }}
                    disabled={!habilitado}
                    title={
                      !habilitado
                        ? "No disponible fuera del periodo activo"
                        : ""
                    }
                  >
                    {option.icon && <option.icon size={18} />}
                    {option.label}
                    {!habilitado && " 🔒"}
                  </button>
                );
              })}

              <div className="estudiante-mobile-menu-divider" />

              {/* Perfil */}
              <button
                className="estudiante-mobile-menu-item"
                onClick={() => {
                  setShowMobileMenu(false);
                  setShowPerfil(true);
                  setShowCambiarClave(false);
                  setActiveSection("");
                }}
              >
                <UserCircle size={18} />
                Mi Perfil
              </button>

              {/* Cambiar Clave */}
              <button
                className="estudiante-mobile-menu-item"
                onClick={() => {
                  setShowMobileMenu(false);
                  setShowCambiarClave(true);
                  setShowPerfil(false);
                  setActiveSection("");
                }}
              >
                <Lock size={18} />
                Cambiar Clave
              </button>

              {/* Cerrar Sesión */}
              <button
                className="estudiante-mobile-menu-item danger"
                onClick={() => {
                  setShowMobileMenu(false);
                  confirmLogout();
                }}
              >
                <LogOut size={18} />
                Cerrar Sesión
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

        <div className="director-content-area">{renderSectionContent()}</div>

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

export default Director;
