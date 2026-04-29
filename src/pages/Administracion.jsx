import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "../styles/PageAdmin.css";
import logoImage from "../assets/logo_cesmag.png";
import centreLogo from "../assets/logo2.png";
import Carousel from "../components/carousel/carousel";
import { Eye, EyeOff, Search, Calendar } from "lucide-react";
import {
  User,
  UserCircle,
  Lock,
  UserCog,
  CalendarClock,
  LogOut,
} from "lucide-react";
import Perfil from "./Perfil";
import CambiarClave from "./CambiarClave";

let _bannerPeriodoDismissed = false;

const Administracion = () => {
  const navigate = useNavigate();
  const { logout, usuario } = useAuth();
  const [activeSection, setActiveSection] = useState("");
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showPerfil, setShowPerfil] = useState(false);
  const [showCambiarClave, setShowCambiarClave] = useState(false);
  const [archivoExcel, setArchivoExcel] = useState(null);
  const [importandoEstudiantes, setImportandoEstudiantes] = useState(false);
  const [resultadoImportacion, setResultadoImportacion] = useState(null);
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  const [mostrarResultadoImportacion, setMostrarResultadoImportacion] =
    useState(false);
  const [gruposDisponibles, setGruposDisponibles] = useState([
    "A",
    "B",
    "C",
    "D",
    "E",
  ]);
  const [filtrosPeriodo, setFiltrosPeriodo] = useState({
    codigo: "",
    estado: "",
  });
  const [listaPeriodosFiltrada, setListaPeriodosFiltrada] = useState([]);

  const [nuevoUsuario, setNuevoUsuario] = useState({
    nombre_usuario: "",
    correo: "",
    rol: "Estudiante",
    subtipo_director: "",
    subtipo_docente: "",
    semestre: "",
    grupo: "",
  });
  const [mensajeUsuario, setMensajeUsuario] = useState("");
  const [listaUsuarios, setListaUsuarios] = useState([]);
  const [listaUsuariosFiltrada, setListaUsuariosFiltrada] = useState([]);
  const [modoGestionUsuarios, setModoGestionUsuarios] = useState("");
  const [usuarioEdicion, setUsuarioEdicion] = useState(null);
  const [filtros, setFiltros] = useState({
    correo: "",
    nombre_usuario: "",
    rol: "",
    semestre: "",
    grupo: "",
    periodo: "",
  });

  const [modoGestionPeriodos, setModoGestionPeriodos] = useState("");
  const [listaPeriodos, setListaPeriodos] = useState([]);
  const [nuevoPeriodo, setNuevoPeriodo] = useState({
    codigo: "",
    fecha_inicio: "",
    fecha_fin: "",
    activo: true,
  });
  const [periodoEdicion, setPeriodoEdicion] = useState(null);
  const [periodoOriginal, setPeriodoOriginal] = useState(null);
  const [mensajePeriodo, setMensajePeriodo] = useState("");

  const [creandoUsuario, setCreandoUsuario] = useState(false);
  const [creandoPeriodo, setCreandoPeriodo] = useState(false);
  const [editandoUsuario, setEditandoUsuario] = useState(false);
  const [editandoPeriodo, setEditandoPeriodo] = useState(false);

  const subtiposDirector = [
    "Director de Ing.Sistemas",
    "Director de Ing.Electrónica",
    "Director de Humanidades",
    "Director de Idiomas",
    "Director de Ciencias Básicas",
  ];

  const subtiposDocente = [
    "Docente de Ing.Sistemas",
    "Docente de Ing.Electrónica",
    "Docente de Humanidades",
    "Docente de Idiomas",
    "Docente de Ciencias Básicas",
  ];

  const [subtiposUsados, setSubtiposUsados] = useState({});

  const [mostrarTransferencia, setMostrarTransferencia] = useState(false);
  const [periodoOrigenTransferencia, setPeriodoOrigenTransferencia] =
    useState("");
  const [periodoDestinoTransferencia, setPeriodoDestinoTransferencia] =
    useState("");
  const [
    usuariosSeleccionadosTransferencia,
    setUsuariosSeleccionadosTransferencia,
  ] = useState([]);
  const [resultadoTransferencia, setResultadoTransferencia] = useState(null);
  const [mostrarHistorialPeriodos, setMostrarHistorialPeriodos] =
    useState(false);
  const [usuarioHistorialSeleccionado, setUsuarioHistorialSeleccionado] =
    useState(null);
  const [historialPeriodosData, setHistorialPeriodosData] = useState(null);
  const [
    usuariosDisponiblesTransferencia,
    setUsuariosDisponiblesTransferencia,
  ] = useState([]);
  const [usuariosEnPeriodoDestino, setUsuariosEnPeriodoDestino] = useState([]);

  const [filtrosTransferencia, setFiltrosTransferencia] = useState({
    rol: "",
    subtipo_docente: "",
    semestre: "",
    grupo: "",
  });

  const [actualizacionesEstudiantes, setActualizacionesEstudiantes] = useState(
    {},
  );
  const [busquedaTransferencia, setBusquedaTransferencia] = useState("");

  const [periodoActivo, setPeriodoActivo] = useState(null);
  const [cargandoPeriodo, setCargandoPeriodo] = useState(true);
  const [bannerPeriodoDismissed, setBannerPeriodoDismissed] = useState(() => _bannerPeriodoDismissed);

  useEffect(() => {
    const cargarSubtiposUsadosEnPeriodoActivo = async () => {
      if (!periodoActivo) {
        setSubtiposUsados({});
        return;
      }

      try {
        const response = await fetch(
          `https://api.academicadvising.online/listar-usuarios-por-periodo/${periodoActivo.id}/`,
          {
            method: "GET",
            credentials: "include",
          },
        );

        const data = await response.json();

        if (response.ok) {
          const usados = {};
          Object.values(data.usuarios_por_rol).forEach((rolData) => {
            rolData.usuarios.forEach((usuario) => {
              if (
                usuario.rol === "Director" &&
                usuario.subtipo_director &&
                usuario.is_active
              ) {
                usados[usuario.subtipo_director] = true;
              }
            });
          });
          setSubtiposUsados(usados);
        }
      } catch (error) {
        console.error("Error al cargar subtipos usados:", error);
      }
    };

    cargarSubtiposUsadosEnPeriodoActivo();
  }, [periodoActivo]);

  useEffect(() => {
    const cargarPeriodos = async () => {
      try {
        const response = await fetch(
          "https://api.academicadvising.online/listar-periodos/",
          {
            method: "GET",
            credentials: "include",
          },
        );

        const data = await response.json();

        if (response.ok) {
          setListaPeriodos(data);
          setListaPeriodosFiltrada(data);
        }
      } catch (error) {
        console.error("Error al cargar periodos:", error);
      }
    };

    cargarPeriodos();
  }, []);

  useEffect(() => {
    const cargarPeriodoActivo = async () => {
      try {
        const response = await fetch(
          "https://api.academicadvising.online/listar-periodos/",
          {
            method: "GET",
            credentials: "include",
          },
        );

        const data = await response.json();

        if (response.ok) {
          const activo = data.find((p) => p.activo);
          setPeriodoActivo(activo || null);
        }
      } catch (error) {
        console.error("Error al cargar periodo activo:", error);
      } finally {
        setCargandoPeriodo(false);
      }
    };

    cargarPeriodoActivo();
  }, []);

  useEffect(() => {
    if (periodoActivo) {
      setPeriodoDestinoTransferencia(String(periodoActivo.id));
    }
  }, [periodoActivo]);

  const handleEditarUsuario = (usuario) => {
    setUsuarioEdicion({ ...usuario, password: "" });
    setModoGestionUsuarios("editar");
    setShowPassword(false);
  };

  const handleSubmitEdicion = async (e) => {
    e.preventDefault();

    if (editandoUsuario) {
      return;
    }

    if (usuarioEdicion.rol === "Director" && !usuarioEdicion.subtipo_director) {
      setMensajeUsuario("Debe seleccionar un tipo de director");
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
      return;
    }

    if (usuarioEdicion.rol === "Docente" && !usuarioEdicion.subtipo_docente) {
      setMensajeUsuario("Debe seleccionar un tipo de docente");
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
      return;
    }

    setEditandoUsuario(true);

    const requestBody = {
      correo: usuarioEdicion.correo,
      nombre_usuario: usuarioEdicion.nombre_usuario,
      rol: usuarioEdicion.rol,
      is_active: usuarioEdicion.is_active,
      password: usuarioEdicion.password,
      subtipo_director: usuarioEdicion.subtipo_director || "",
      subtipo_docente: usuarioEdicion.subtipo_docente || "",
    };

    if (usuarioEdicion.rol === "Estudiante") {
      requestBody.semestre = usuarioEdicion.semestre || "";
      requestBody.grupo = usuarioEdicion.grupo || "";
    }

    try {
      const response = await fetch(
        `https://api.academicadvising.online/usuarios/${usuarioEdicion.id}/`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(requestBody),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setMensajeUsuario(
          periodoActivo
            ? `Usuario actualizado exitosamente en el periodo ${periodoActivo.codigo}`
            : "Usuario actualizado exitosamente",
        );
        await handleListarUsuarios();
        await recargarSubtiposUsados();
        setModoGestionUsuarios("listar");
        setUsuarioEdicion(null);
      } else {
        setMensajeUsuario(data.mensaje || "Error al actualizar usuario");
      }

      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
    } finally {
      setEditandoUsuario(false);
    }
  };

  const recargarSubtiposUsados = async () => {
    if (!periodoActivo) return;

    try {
      const response = await fetch(
        `https://api.academicadvising.online/listar-usuarios-por-periodo/${periodoActivo.id}/`,
        {
          method: "GET",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (response.ok) {
        const usados = {};
        Object.values(data.usuarios_por_rol).forEach((rolData) => {
          rolData.usuarios.forEach((usuario) => {
            if (
              usuario.rol === "Director" &&
              usuario.subtipo_director &&
              usuario.is_active
            ) {
              usados[usuario.subtipo_director] = true;
            }
          });
        });
        setSubtiposUsados(usados);
      }
    } catch (error) {
      console.error("Error al recargar subtipos usados:", error);
    }
  };

  const handleEliminarUsuario = async (usuarioAEliminar) => {
    if (usuarioAEliminar.correo === usuario?.correo) {
      setMensajeUsuario("No puedes desactivar tu propia cuenta.");
      setTimeout(() => setMensajeUsuario(""), 4000);
      return;
    }

    const confirmacion = window.confirm(
      `¿Estás seguro de desactivar al usuario ${usuarioAEliminar.correo}?\n\nEl usuario quedará inactivo pero se conservarán todas sus relaciones y su historial.`,
    );

    if (confirmacion) {
      try {
        const requestBody = {
          correo: usuarioAEliminar.correo,
          nombre_usuario: usuarioAEliminar.nombre_usuario,
          rol: usuarioAEliminar.rol,
          is_active: false,
          password: "",
          subtipo_director: usuarioAEliminar.subtipo_director || "",
          subtipo_docente: usuarioAEliminar.subtipo_docente || "",
        };

        if (usuarioAEliminar.rol === "Estudiante") {
          requestBody.semestre = usuarioAEliminar.semestre || "";
          requestBody.grupo = usuarioAEliminar.grupo || "";
        }

        const response = await fetch(
          `https://api.academicadvising.online/usuarios/${usuarioAEliminar.id}/`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(requestBody),
          },
        );

        const data = await response.json();

        if (response.ok) {
          setMensajeUsuario(data.mensaje || "Usuario desactivado exitosamente");
          await handleListarUsuarios();
        } else {
          setMensajeUsuario(data.mensaje || "Error al desactivar usuario");
        }

        setTimeout(() => setMensajeUsuario(""), 3000);
      } catch (error) {
        setMensajeUsuario("Error de conexión");
        console.error("Error:", error);
        setTimeout(() => setMensajeUsuario(""), 3000);
      }
    }
  };

  const handleFiltroChange = (e) => {
    const { name, value } = e.target;
    setFiltros({
      ...filtros,
      [name]: value,
    });
  };
  const handleFiltroPeriodoChange = (e) => {
    const { name, value } = e.target;
    setFiltrosPeriodo({
      ...filtrosPeriodo,
      [name]: value,
    });
  };

  const cargarUsuariosPeriodo = async (
    periodoOrigenId,
    periodoDestinoId = null,
  ) => {
    try {
      const responseOrigen = await fetch(
        `https://api.academicadvising.online/listar-usuarios-por-periodo/${periodoOrigenId}/`,
        { method: "GET", credentials: "include" },
      );
      const dataOrigen = await responseOrigen.json();

      if (!responseOrigen.ok) {
        setMensajePeriodo("Error al cargar usuarios del periodo");
        setUsuariosDisponiblesTransferencia([]);
        setTimeout(() => setMensajePeriodo(""), 3000);
        return;
      }

      let usuariosOrigen = [];
      Object.values(dataOrigen.usuarios_por_rol).forEach((rolData) => {
        usuariosOrigen = [...usuariosOrigen, ...rolData.usuarios];
      });

      if (periodoDestinoId) {
        const responseDestino = await fetch(
          `https://api.academicadvising.online/listar-usuarios-por-periodo/${periodoDestinoId}/`,
          { method: "GET", credentials: "include" },
        );
        const dataDestino = await responseDestino.json();

        if (responseDestino.ok) {
          let idsEnDestino = new Set();
          Object.values(dataDestino.usuarios_por_rol).forEach((rolData) => {
            rolData.usuarios.forEach((u) => idsEnDestino.add(u.id));
          });
          setUsuariosEnPeriodoDestino([...idsEnDestino]);
          usuariosOrigen = usuariosOrigen.filter(
            (u) => !idsEnDestino.has(u.id),
          );
        }
      } else {
        setUsuariosEnPeriodoDestino([]);
      }

      setUsuariosDisponiblesTransferencia(usuariosOrigen);
    } catch (error) {
      setMensajePeriodo("Error de conexión");
      console.error("Error:", error);
      setUsuariosDisponiblesTransferencia([]);
      setTimeout(() => setMensajePeriodo(""), 3000);
    }
  };

  const aplicarFiltros = async () => {
    if (filtros.periodo) {
      try {
        const response = await fetch(
          `https://api.academicadvising.online/listar-usuarios-por-periodo/${filtros.periodo}/`,
          {
            method: "GET",
            credentials: "include",
          },
        );

        const data = await response.json();

        if (response.ok) {
          let todosLosUsuarios = [];
          Object.values(data.usuarios_por_rol).forEach((rolData) => {
            todosLosUsuarios = [...todosLosUsuarios, ...rolData.usuarios];
          });

          let usuariosFiltrados = [...todosLosUsuarios];

          if (filtros.correo) {
            usuariosFiltrados = usuariosFiltrados.filter((usuario) =>
              usuario.correo
                .toLowerCase()
                .includes(filtros.correo.toLowerCase()),
            );
          }
          if (filtros.nombre_usuario) {
            usuariosFiltrados = usuariosFiltrados.filter((usuario) =>
              usuario.nombre_usuario
                .toLowerCase()
                .includes(filtros.nombre_usuario.toLowerCase()),
            );
          }
          if (filtros.rol) {
            usuariosFiltrados = usuariosFiltrados.filter(
              (usuario) => usuario.rol === filtros.rol,
            );
          }
          if (filtros.semestre) {
            usuariosFiltrados = usuariosFiltrados.filter(
              (usuario) => usuario.semestre === filtros.semestre,
            );
          }
          if (filtros.grupo) {
            usuariosFiltrados = usuariosFiltrados.filter(
              (usuario) => usuario.grupo === filtros.grupo,
            );
          }

          setListaUsuariosFiltrada(usuariosFiltrados);
        } else {
          setMensajeUsuario(
            data.mensaje || "Error al obtener usuarios del periodo",
          );
          setTimeout(() => setMensajeUsuario(""), 3000);
        }
      } catch (error) {
        setMensajeUsuario("Error de conexión");
        console.error("Error:", error);
        setTimeout(() => setMensajeUsuario(""), 3000);
      }
    } else {
      let usuariosFiltrados = [...listaUsuarios];

      if (filtros.correo) {
        usuariosFiltrados = usuariosFiltrados.filter((usuario) =>
          usuario.correo.toLowerCase().includes(filtros.correo.toLowerCase()),
        );
      }
      if (filtros.nombre_usuario) {
        usuariosFiltrados = usuariosFiltrados.filter((usuario) =>
          usuario.nombre_usuario
            .toLowerCase()
            .includes(filtros.nombre_usuario.toLowerCase()),
        );
      }
      if (filtros.rol) {
        usuariosFiltrados = usuariosFiltrados.filter(
          (usuario) => usuario.rol === filtros.rol,
        );
      }
      if (filtros.semestre) {
        usuariosFiltrados = usuariosFiltrados.filter(
          (usuario) => usuario.semestre === filtros.semestre,
        );
      }
      if (filtros.grupo) {
        usuariosFiltrados = usuariosFiltrados.filter(
          (usuario) => usuario.grupo === filtros.grupo,
        );
      }

      setListaUsuariosFiltrada(usuariosFiltrados);
    }
  };

  const aplicarFiltrosTransferencia = () => {
    if (
      !periodoOrigenTransferencia ||
      usuariosDisponiblesTransferencia.length === 0
    ) {
      return usuariosDisponiblesTransferencia;
    }

    let usuariosFiltrados = [...usuariosDisponiblesTransferencia];

    if (filtrosTransferencia.rol) {
      usuariosFiltrados = usuariosFiltrados.filter(
        (usuario) => usuario.rol === filtrosTransferencia.rol,
      );
    }

    if (filtrosTransferencia.subtipo_docente) {
      usuariosFiltrados = usuariosFiltrados.filter(
        (usuario) =>
          usuario.subtipo_docente === filtrosTransferencia.subtipo_docente,
      );
    }

    if (filtrosTransferencia.semestre) {
      usuariosFiltrados = usuariosFiltrados.filter(
        (usuario) => usuario.semestre === filtrosTransferencia.semestre,
      );
    }

    if (filtrosTransferencia.grupo) {
      usuariosFiltrados = usuariosFiltrados.filter(
        (usuario) => usuario.grupo === filtrosTransferencia.grupo,
      );
    }

    if (busquedaTransferencia.trim()) {
      const termino = busquedaTransferencia.toLowerCase();
      usuariosFiltrados = usuariosFiltrados.filter(
        (usuario) =>
          usuario.nombre_usuario?.toLowerCase().includes(termino) ||
          usuario.correo?.toLowerCase().includes(termino),
      );
    }

    return usuariosFiltrados;
  };

  const aplicarFiltrosPeriodo = () => {
    let periodosFiltrados = [...listaPeriodos];

    if (filtrosPeriodo.codigo) {
      periodosFiltrados = periodosFiltrados.filter((periodo) =>
        periodo.codigo
          .toLowerCase()
          .includes(filtrosPeriodo.codigo.toLowerCase()),
      );
    }

    if (filtrosPeriodo.estado !== "") {
      const activo = filtrosPeriodo.estado === "activo";
      periodosFiltrados = periodosFiltrados.filter(
        (periodo) => periodo.activo === activo,
      );
    }

    setListaPeriodosFiltrada(periodosFiltrados);
  };

  useEffect(() => {
    aplicarFiltrosPeriodo();
  }, [filtrosPeriodo, listaPeriodos]);

  useEffect(() => {
    aplicarFiltros();
  }, [filtros, listaUsuarios]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        showUserMenu &&
        !event.target.closest(".estudiante-user-menu-button") &&
        !event.target.closest(".estudiante-user-menu-dropdown")
      ) {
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
    return () => document.removeEventListener("click", handleClickOutside);
  }, [showUserMenu, showMobileMenu]);

  const limpiarFiltros = () => {
    setFiltros({
      correo: "",
      nombre_usuario: "",
      rol: "",
      semestre: "",
      grupo: "",
      periodo: "",
    });
  };
  const limpiarFiltrosPeriodo = () => {
    setFiltrosPeriodo({
      codigo: "",
      estado: "",
    });
  };

  function formatearFecha(fechaISO) {
    const fecha = new Date(fechaISO);
    return fecha.toLocaleDateString("es-ES", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  const renderListaUsuarios = () => {
    return (
      <div className="admin-users-list-container">
        <div className="admin-search-form">
          <h3>Filtrar Usuarios</h3>
          <div className="admin-search-fields">
            <div className="admin-form-group">
              <label htmlFor="filtroPeriodo">Periodo:</label>
              <select
                id="filtroPeriodo"
                name="periodo"
                value={filtros.periodo}
                onChange={handleFiltroChange}
              >
                <option value="">Todos los periodos</option>
                {listaPeriodos.map((periodo) => (
                  <option key={periodo.id} value={periodo.id}>
                    {periodo.codigo} - {periodo.activo ? "Activo" : "Inactivo"}
                  </option>
                ))}
              </select>
            </div>
            <div className="admin-form-group">
              <label htmlFor="filtroCorreo">Correo:</label>
              <div className="admin-search-input">
                <input
                  type="text"
                  id="filtroCorreo"
                  name="correo"
                  value={filtros.correo}
                  onChange={handleFiltroChange}
                  placeholder="Buscar por correo"
                />
                <Search size={20} className="admin-search-icon" />
              </div>
            </div>
            <div className="admin-form-group">
              <label htmlFor="filtroNombre">Nombre:</label>
              <div className="admin-search-input">
                <input
                  type="text"
                  id="filtroNombre"
                  name="nombre_usuario"
                  value={filtros.nombre_usuario}
                  onChange={handleFiltroChange}
                  placeholder="Buscar por nombre"
                />
                <Search size={20} className="admin-search-icon" />
              </div>
            </div>
            <div className="admin-form-group">
              <label htmlFor="filtroRol">Rol:</label>
              <select
                id="filtroRol"
                name="rol"
                value={filtros.rol}
                onChange={handleFiltroChange}
              >
                <option value="">Todos los roles</option>
                <option value="Estudiante">Estudiante</option>
                <option value="Docente">Docente</option>
                <option value="Administrador">Administrador</option>
                <option value="Director">Director</option>
              </select>
            </div>
            <div className="admin-form-group">
              <label htmlFor="filtroSemestre">Semestre:</label>
              <select
                id="filtroSemestre"
                name="semestre"
                value={filtros.semestre}
                onChange={handleFiltroChange}
              >
                <option value="">Todos los semestres</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                  <option key={num} value={num.toString()}>
                    {num}
                  </option>
                ))}
              </select>
            </div>
            <div className="admin-form-group">
              <label htmlFor="filtroGrupo">Grupo:</label>
              <select
                id="filtroGrupo"
                name="grupo"
                value={filtros.grupo}
                onChange={handleFiltroChange}
              >
                <option value="">Todos los grupos</option>
                {gruposDisponibles.map((grupo) => (
                  <option key={grupo} value={grupo}>
                    {grupo}
                  </option>
                ))}
              </select>
            </div>
            <div className="admin-form-group">
              <button
                type="button"
                className="admin-clear-filter"
                onClick={limpiarFiltros}
              >
                Limpiar Filtros
              </button>
            </div>
          </div>
        </div>

        <div className="admin-users-table-container">
          <p>Total de usuarios mostrados: {listaUsuariosFiltrada.length}</p>
          <div className="admin-table-responsive">
            <table className="admin-users-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Correo</th>
                  <th>Nombre</th>
                  <th>Rol</th>
                  <th>Tipo Director</th>
                  <th>Tipo Docente</th>
                  <th>Semestre</th>
                  <th>Grupo</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {listaUsuariosFiltrada.length > 0 ? (
                  listaUsuariosFiltrada.map((usuarioItem) => (
                    <tr key={usuarioItem.id}>
                      <td>{usuarioItem.id}</td>
                      <td>{usuarioItem.correo}</td>
                      <td>{usuarioItem.nombre_usuario}</td>
                      <td>{usuarioItem.rol}</td>
                      <td>{usuarioItem.subtipo_director || "-"}</td>
                      <td>{usuarioItem.subtipo_docente || "-"}</td>
                      <td>
                        {usuarioItem.rol === "Estudiante"
                          ? usuarioItem.semestre || "-"
                          : "-"}
                      </td>
                      <td>
                        {usuarioItem.rol === "Estudiante"
                          ? usuarioItem.grupo || "-"
                          : "-"}
                      </td>
                      <td>
                        <span
                          className={`${
                            usuarioItem.is_active
                              ? "admin-status-activo"
                              : "admin-status-inactivo"
                          }`}
                        >
                          {usuarioItem.is_active ? "Activo" : "Inactivo"}
                        </span>
                      </td>
                      <td>
                        <div className="admin-table-actions">
                          <button
                            className="admin-edit-button"
                            onClick={() => handleEditarUsuario(usuarioItem)}
                            title="Editar Usuario"
                          >
                            ✏️
                          </button>
                          <button
                            className="admin-history-button"
                            onClick={() =>
                              handleVerHistorialPeriodos(usuarioItem)
                            }
                            title="Ver Historial de Periodos"
                          >
                            📅
                          </button>
                          <button
                            className="admin-delete-button"
                            onClick={() => handleEliminarUsuario(usuarioItem)}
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
                    <td colSpan="10" className="admin-no-results">
                      No se encontraron usuarios con los filtros aplicados
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const handleCrearPeriodo = async (e) => {
    e.preventDefault();

    if (creandoPeriodo) {
      return;
    }

    setMensajePeriodo("");

    if (!nuevoPeriodo.fecha_inicio || !nuevoPeriodo.fecha_fin) {
      setMensajePeriodo("Todos los campos son obligatorios");
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
      return;
    }

    if (
      new Date(nuevoPeriodo.fecha_fin) <= new Date(nuevoPeriodo.fecha_inicio)
    ) {
      setMensajePeriodo(
        "La fecha de fin debe ser posterior a la fecha de inicio",
      );
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
      return;
    }

    const fechaInicio = new Date(nuevoPeriodo.fecha_inicio);
    const fechaFin = new Date(nuevoPeriodo.fecha_fin);

    if (fechaInicio.getFullYear() !== fechaFin.getFullYear()) {
      setMensajePeriodo(
        "Las fechas de inicio y fin deben pertenecer al mismo año académico",
      );
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
      return;
    }

    const añoFecha = fechaInicio.getFullYear();
    const semestre =
      fechaInicio.getMonth() < 6 && fechaFin.getMonth() < 6 ? 1 : 2;
    const codigoGenerado = `${añoFecha}-${semestre}`;

    if (nuevoPeriodo.codigo && nuevoPeriodo.codigo !== codigoGenerado) {
      setMensajePeriodo(
        `El código debe ser ${codigoGenerado} basado en las fechas proporcionadas`,
      );
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
      return;
    }

    const periodoData = {
      ...nuevoPeriodo,
      codigo: nuevoPeriodo.codigo || codigoGenerado,
    };

    setCreandoPeriodo(true);

    try {
      const response = await fetch(
        "https://api.academicadvising.online/crear-periodo/",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(periodoData),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setMensajePeriodo("Periodo creado exitosamente");
        setNuevoPeriodo({
          codigo: "",
          fecha_inicio: "",
          fecha_fin: "",
          activo: true,
        });
        await handleListarPeriodos();
        await recargarPeriodoActivo();
      } else {
        setMensajePeriodo(data.mensaje || "Error al crear periodo");
      }

      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
    } catch (error) {
      setMensajePeriodo("Error de conexión");
      console.error("Error:", error);
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
    } finally {
      setCreandoPeriodo(false);
    }
  };

  const recargarPeriodoActivo = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/listar-periodos/",
        {
          method: "GET",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (response.ok) {
        const activo = data.find((p) => p.activo);
        setPeriodoActivo(activo);
      }
    } catch (error) {
      console.error("Error al recargar periodo activo:", error);
    }
  };

  const handleListarPeriodos = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/listar-periodos/",
        {
          method: "GET",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (response.ok) {
        setListaPeriodos(data);
        setListaPeriodosFiltrada(data);
        setModoGestionPeriodos("listar");
      } else {
        setMensajePeriodo("Error al obtener la lista de periodos");
        setTimeout(() => {
          setMensajePeriodo("");
        }, 3000);
      }
    } catch (error) {
      setMensajePeriodo("Error de conexión");
      console.error("Error:", error);
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
    }
  };

  const handleEditarPeriodo = (periodo) => {
    setPeriodoEdicion({ ...periodo });
    setPeriodoOriginal({ ...periodo });
    setModoGestionPeriodos("editar");
  };

  const handleSubmitEdicionPeriodo = async (e) => {
    e.preventDefault();

    if (editandoPeriodo) {
      return;
    }

    setMensajePeriodo("");

    if (
      !periodoEdicion.codigo ||
      !periodoEdicion.fecha_inicio ||
      !periodoEdicion.fecha_fin
    ) {
      setMensajePeriodo("Todos los campos son obligatorios");
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
      return;
    }

    const fechasModificadas =
      periodoEdicion.fecha_inicio !== periodoOriginal?.fecha_inicio ||
      periodoEdicion.fecha_fin !== periodoOriginal?.fecha_fin;

    if (fechasModificadas) {
      if (
        new Date(periodoEdicion.fecha_fin) <=
        new Date(periodoEdicion.fecha_inicio)
      ) {
        setMensajePeriodo(
          "La fecha de fin debe ser posterior a la fecha de inicio",
        );
        setTimeout(() => {
          setMensajePeriodo("");
        }, 3000);
        return;
      }

      const fechaInicio = new Date(periodoEdicion.fecha_inicio);
      const fechaFin = new Date(periodoEdicion.fecha_fin);

      if (fechaInicio.getFullYear() !== fechaFin.getFullYear()) {
        setMensajePeriodo(
          "Las fechas de inicio y fin deben pertenecer al mismo año académico",
        );
        setTimeout(() => {
          setMensajePeriodo("");
        }, 3000);
        return;
      }

      const añoFecha = fechaInicio.getFullYear();
      const semestre =
        fechaInicio.getMonth() < 6 && fechaFin.getMonth() < 6 ? 1 : 2;
      const codigoGenerado = `${añoFecha}-${semestre}`;

      if (periodoEdicion.codigo !== codigoGenerado) {
        setMensajePeriodo(
          `El código debe ser ${codigoGenerado} basado en las fechas proporcionadas`,
        );
        setTimeout(() => {
          setMensajePeriodo("");
        }, 3000);
        return;
      }
    }

    setEditandoPeriodo(true);

    try {
      const response = await fetch(
        `https://api.academicadvising.online/detalle-periodo/${periodoEdicion.id}/`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(periodoEdicion),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setMensajePeriodo("Periodo actualizado exitosamente");
        await handleListarPeriodos();
        await recargarPeriodoActivo();
        setModoGestionPeriodos("listar");
        setPeriodoEdicion(null);
      } else {
        setMensajePeriodo(data.mensaje || "Error al actualizar periodo");
      }

      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
    } catch (error) {
      setMensajePeriodo("Error de conexión");
      console.error("Error:", error);
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
    } finally {
      setEditandoPeriodo(false);
    }
  };

  const handleToggleActivoPeriodo = async (periodo) => {
    const accion = periodo.activo ? "desactivar" : "activar";
    const confirmacion = window.confirm(
      `¿Estás seguro de ${accion} el periodo ${periodo.codigo}? El historial se conservará.`,
    );

    if (!confirmacion) return;

    try {
      const response = await fetch(
        `https://api.academicadvising.online/detalle-periodo/${periodo.id}/`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ activo: !periodo.activo }),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setMensajePeriodo(
          `Periodo ${periodo.activo ? "desactivado" : "activado"} exitosamente`,
        );
        await handleListarPeriodos();
        await recargarPeriodoActivo();
      } else {
        setMensajePeriodo(data.mensaje || `Error al ${accion} periodo`);
      }

      setTimeout(() => setMensajePeriodo(""), 3000);
    } catch (error) {
      setMensajePeriodo("Error de conexión");
      console.error("Error:", error);
      setTimeout(() => setMensajePeriodo(""), 3000);
    }
  };

  const handleTransferirUsuarios = async () => {
    if (!periodoOrigenTransferencia || !periodoDestinoTransferencia) {
      setMensajePeriodo("Debe seleccionar periodo origen y destino");
      setTimeout(() => setMensajePeriodo(""), 3000);
      return;
    }

    if (periodoOrigenTransferencia === periodoDestinoTransferencia) {
      setMensajePeriodo("El periodo origen y destino no pueden ser iguales");
      setTimeout(() => setMensajePeriodo(""), 3000);
      return;
    }

    const periodoOrigen = listaPeriodos.find(
      (p) => p.id === parseInt(periodoOrigenTransferencia),
    );
    const periodoDestino = listaPeriodos.find(
      (p) => p.id === parseInt(periodoDestinoTransferencia),
    );

    if (periodoOrigen && periodoDestino) {
      const [anioOrigen, semestreOrigen] = periodoOrigen.codigo
        .split("-")
        .map(Number);
      const [anioDestino, semestreDestino] = periodoDestino.codigo
        .split("-")
        .map(Number);

      if (
        anioDestino < anioOrigen ||
        (anioDestino === anioOrigen && semestreDestino <= semestreOrigen)
      ) {
        setMensajePeriodo(
          `Error: El periodo destino (${periodoDestino.codigo}) debe ser posterior al periodo origen (${periodoOrigen.codigo})`,
        );
        setTimeout(() => setMensajePeriodo(""), 5000);
        return;
      }
    }

    if (usuariosSeleccionadosTransferencia.length === 0) {
      setMensajePeriodo("Debe seleccionar al menos un usuario para transferir");
      setTimeout(() => setMensajePeriodo(""), 3000);
      return;
    }

    const estudiantesSeleccionados = usuariosDisponiblesTransferencia.filter(
      (u) =>
        usuariosSeleccionadosTransferencia.includes(u.id) &&
        u.rol === "Estudiante",
    );

    for (const estudiante of estudiantesSeleccionados) {
      const actualizacion = actualizacionesEstudiantes[estudiante.id];
      if (!actualizacion || !actualizacion.semestre || !actualizacion.grupo) {
        setMensajePeriodo(
          `Debe especificar semestre y grupo para el estudiante: ${estudiante.nombre_usuario}`,
        );
        setTimeout(() => setMensajePeriodo(""), 5000);
        return;
      }
    }

    try {
      const requestBody = {
        periodo_origen_id: periodoOrigenTransferencia,
        periodo_destino_id: periodoDestinoTransferencia,
        usuario_ids: usuariosSeleccionadosTransferencia,
        actualizaciones_estudiantes: actualizacionesEstudiantes,
      };

      const response = await fetch(
        "https://api.academicadvising.online/transferir-usuarios-a-periodo/",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(requestBody),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setResultadoTransferencia(data.resultados);
        setMostrarTransferencia(true);

        setUsuariosSeleccionadosTransferencia([]);
        setUsuariosDisponiblesTransferencia([]);
        setActualizacionesEstudiantes({});
        setBusquedaTransferencia("");
        setFiltrosTransferencia({
          rol: "",
          subtipo_docente: "",
          semestre: "",
          grupo: "",
        });
      } else {
        setMensajePeriodo(data.mensaje || "Error al transferir usuarios");
        setTimeout(() => {
          setMensajePeriodo("");
        }, 5000);
      }
    } catch (error) {
      setMensajePeriodo("Error de conexión");
      console.error("Error:", error);
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
    }
  };

  const handleImportarExcelTransferencia = async (e) => {
    e.preventDefault();

    if (!archivoExcel) {
      setMensajePeriodo("Por favor seleccione un archivo Excel");
      setTimeout(() => setMensajePeriodo(""), 3000);
      return;
    }

    if (archivoExcel.size === 0) {
      setMensajePeriodo("El archivo seleccionado está vacío o no es válido");
      setArchivoExcel(null);
      const fileInput = document.getElementById("archivoExcelTransfer");
      if (fileInput) fileInput.value = "";
      setTimeout(() => setMensajePeriodo(""), 3000);
      return;
    }

    setImportandoEstudiantes(true);
    setMensajePeriodo("");

    const formData = new FormData();
    formData.append("archivo", archivoExcel);

    try {
      const response = await fetch(
        "https://api.academicadvising.online/importar-estudiantes-excel-actualizar/",
        {
          method: "POST",
          credentials: "include",
          body: formData,
        },
      );

      const contentType = response.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        throw new Error("La respuesta del servidor no es JSON válido");
      }

      const data = await response.json();

      if (response.ok) {
        const resultadosNormalizados = {
          ...data.resultados,
          estudiantes_creados: data.resultados.estudiantes_procesados || [],
        };

        setResultadoImportacion(resultadosNormalizados);
        setMostrarResultadoImportacion(true);

        setArchivoExcel(null);
        const fileInput = document.getElementById("archivoExcelTransfer");
        if (fileInput) fileInput.value = "";
      } else {
        setMensajePeriodo(data.mensaje || "Error al procesar archivo");

        setArchivoExcel(null);
        const fileInput = document.getElementById("archivoExcelTransfer");
        if (fileInput) fileInput.value = "";

        setTimeout(() => {
          setMensajePeriodo("");
        }, 5000);
      }
    } catch (error) {
      console.error("Error completo:", error);

      if (error.message.includes("Failed to fetch")) {
        setMensajePeriodo(
          "Error: El archivo pudo haber sido modificado o eliminado. Por favor, selecciónelo nuevamente.",
        );
      } else if (error.message.includes("JSON")) {
        setMensajePeriodo("Error: Respuesta inválida del servidor");
      } else {
        setMensajePeriodo(`Error de conexión: ${error.message}`);
      }

      setArchivoExcel(null);
      const fileInput = document.getElementById("archivoExcelTransfer");
      if (fileInput) fileInput.value = "";

      setTimeout(() => {
        setMensajePeriodo("");
      }, 5000);
    } finally {
      setImportandoEstudiantes(false);
    }
  };

  const handleVerHistorialPeriodos = async (usuario) => {
    try {
      const response = await fetch(
        `https://api.academicadvising.online/historial-periodos-usuario/${usuario.id}/`,
        {
          method: "GET",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (response.ok) {
        setHistorialPeriodosData(data);
        setUsuarioHistorialSeleccionado(usuario);
        setMostrarHistorialPeriodos(true);
      } else {
        setMensajeUsuario(data.mensaje || "Error al obtener historial");
        setTimeout(() => setMensajeUsuario(""), 3000);
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
    }
  };

  const cerrarResultadoTransferencia = () => {
    setMostrarTransferencia(false);
    setResultadoTransferencia(null);
    setPeriodoOrigenTransferencia("");
    setPeriodoDestinoTransferencia("");
    setUsuariosSeleccionadosTransferencia([]);
    setUsuariosDisponiblesTransferencia([]);
    setUsuariosEnPeriodoDestino([]);
  };

  const cerrarHistorialPeriodos = () => {
    setMostrarHistorialPeriodos(false);
    setHistorialPeriodosData(null);
    setUsuarioHistorialSeleccionado(null);
  };

  const renderListaPeriodos = () => {
    return (
      <div className="admin-users-list-container">
        <div className="admin-search-form">
          <h3>Filtrar Periodos</h3>
          <div className="admin-search-fields">
            <div className="admin-form-group">
              <label htmlFor="filtroCodigo">Código:</label>
              <div className="admin-search-input">
                <input
                  type="text"
                  id="filtroCodigo"
                  name="codigo"
                  value={filtrosPeriodo.codigo}
                  onChange={handleFiltroPeriodoChange}
                  placeholder="Buscar por código"
                />
                <Search size={20} className="admin-search-icon" />
              </div>
            </div>
            <div className="admin-form-group">
              <label htmlFor="filtroEstadoPeriodo">Estado:</label>
              <select
                id="filtroEstadoPeriodo"
                name="estado"
                value={filtrosPeriodo.estado}
                onChange={handleFiltroPeriodoChange}
              >
                <option value="">Todos</option>
                <option value="activo">Activo</option>
                <option value="inactivo">Inactivo</option>
              </select>
            </div>
            <div className="admin-form-group">
              <button
                type="button"
                className="admin-clear-filter"
                onClick={limpiarFiltrosPeriodo}
              >
                Limpiar Filtros
              </button>
            </div>
          </div>
        </div>

        <div className="admin-users-table-container">
          <p>Total de periodos mostrados: {listaPeriodosFiltrada.length}</p>
          <div className="admin-table-responsive">
            <table className="admin-users-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Código</th>
                  <th>Fecha Inicio</th>
                  <th>Fecha Fin</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {listaPeriodosFiltrada.length > 0 ? (
                  listaPeriodosFiltrada.map((periodoItem) => (
                    <tr key={periodoItem.id}>
                      <td>{periodoItem.id}</td>
                      <td>{periodoItem.codigo}</td>
                      <td>{formatearFecha(periodoItem.fecha_inicio)}</td>
                      <td>{formatearFecha(periodoItem.fecha_fin)}</td>
                      <td>
                        <span
                          className={`${
                            periodoItem.activo
                              ? "admin-status-activo"
                              : "admin-status-inactivo"
                          }`}
                        >
                          {periodoItem.activo ? "Activo" : "Inactivo"}
                        </span>
                      </td>
                      <td>
                        <div className="admin-table-actions">
                          <button
                            className="admin-edit-button"
                            onClick={() => handleEditarPeriodo(periodoItem)}
                            title="Editar Periodo"
                          >
                            ✏️
                          </button>
                          <button
                            className={periodoItem.activo ? "admin-delete-button" : "admin-edit-button"}
                            onClick={() => handleToggleActivoPeriodo(periodoItem)}
                            title={periodoItem.activo ? "Desactivar Periodo" : "Activar Periodo"}
                          >
                            {periodoItem.activo ? "🔴" : "🟢"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="admin-no-results">
                      No se encontraron periodos con los filtros aplicados
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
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

  const handleSectionClick = (section) => {
    setModoGestionUsuarios("");
    setModoGestionPeriodos("");
    setActiveSection(activeSection === section ? "" : section);
    setShowPerfil(false);
    setShowCambiarClave(false);
    window.scrollTo(0, 0);
  };

  const toggleUserMenu = (e) => {
    e.stopPropagation();
    setShowUserMenu(!showUserMenu);
    setShowMobileMenu(false);
  };

  const handleCrearUsuario = async (e) => {
    e.preventDefault();

    if (creandoUsuario) {
      return;
    }

    setMensajeUsuario("");

    if (!periodoActivo) {
      setMensajeUsuario(
        "Error: No hay un periodo activo. No se pueden crear usuarios.",
      );
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
      return;
    }

    if (nuevoUsuario.rol === "Director" && !nuevoUsuario.subtipo_director) {
      setMensajeUsuario("Debe seleccionar un tipo de director");
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
      return;
    }

    if (nuevoUsuario.rol === "Docente" && !nuevoUsuario.subtipo_docente) {
      setMensajeUsuario("Debe seleccionar un tipo de docente");
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
      return;
    }

    setCreandoUsuario(true);

    try {
      const response = await fetch(
        "https://api.academicadvising.online/crear-usuario/",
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
          `Usuario creado exitosamente en el periodo ${periodoActivo.codigo}. Contraseña enviada a ${nuevoUsuario.correo}`,
        );
        await recargarSubtiposUsados();
        setNuevoUsuario({
          correo: "",
          nombre_usuario: "",
          rol: "Estudiante",
          subtipo_director: "",
          subtipo_docente: "",
          semestre: "",
          grupo: "",
        });
        fetch("https://api.academicadvising.online/usuarios/", {
          method: "GET",
          credentials: "include",
        })
          .then((response) => response.json())
          .then((data) => {
            if (response.ok) {
              setListaUsuarios(data);
              setListaUsuariosFiltrada(data);
            }
          })
          .catch((error) => console.error("Error actualizando lista:", error));

        setTimeout(() => {
          setMensajeUsuario("");
        }, 3000);
      } else {
        setMensajeUsuario(data.mensaje || "Error al crear usuario");
        setTimeout(() => {
          setMensajeUsuario("");
        }, 3000);
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
    } finally {
      setCreandoUsuario(false);
    }
  };

  const handleListarUsuarios = async () => {
    try {
      const response = await fetch(
        "https://api.academicadvising.online/usuarios/",
        {
          method: "GET",
          credentials: "include",
        },
      );

      const data = await response.json();

      if (response.ok) {
        const usuariosCompletos = data.map((usuario) => ({
          ...usuario,
          subtipo_director: usuario.subtipo_director || "",
          subtipo_docente: usuario.subtipo_docente || "",
        }));

        setListaUsuarios(usuariosCompletos);
        setListaUsuariosFiltrada(usuariosCompletos);
        setModoGestionUsuarios("listar");
      } else {
        setMensajeUsuario("Error al obtener la lista de usuarios");
        setTimeout(() => {
          setMensajeUsuario("");
        }, 3000);
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
    }
  };

  const handleRolChange = (e) => {
    const nuevoRol = e.target.value;
    setNuevoUsuario({
      ...nuevoUsuario,
      rol: nuevoRol,
      subtipo_director:
        nuevoRol !== "Director" ? "" : nuevoUsuario.subtipo_director,
      subtipo_docente:
        nuevoRol !== "Docente" ? "" : nuevoUsuario.subtipo_docente,
    });
  };

  const handleSubtipoDirectorChange = (e) => {
    setNuevoUsuario({
      ...nuevoUsuario,
      subtipo_director: e.target.value,
    });
  };

  const handleSubtipoDocenteChange = (e) => {
    setNuevoUsuario({
      ...nuevoUsuario,
      subtipo_docente: e.target.value,
    });
  };

  const handleUsuarioEdicionRolChange = (e) => {
    const nuevoRol = e.target.value;
    setUsuarioEdicion({
      ...usuarioEdicion,
      rol: nuevoRol,
      subtipo_director:
        nuevoRol !== "Director" ? "" : usuarioEdicion.subtipo_director,
      subtipo_docente:
        nuevoRol !== "Docente" ? "" : usuarioEdicion.subtipo_docente,
    });
  };

  const handleUsuarioEdicionSubtipoDirectorChange = (e) => {
    setUsuarioEdicion({
      ...usuarioEdicion,
      subtipo_director: e.target.value,
    });
  };

  const handleUsuarioEdicionSubtipoDocenteChange = (e) => {
    setUsuarioEdicion({
      ...usuarioEdicion,
      subtipo_docente: e.target.value,
    });
  };

  const handleArchivoExcelChange = (e) => {
    const archivo = e.target.files[0];
    if (archivo) {
      if (archivo.name.endsWith(".xlsx") || archivo.name.endsWith(".xls")) {
        const reader = new FileReader();
        reader.onload = function (event) {
          const blob = new Blob([event.target.result], { type: archivo.type });
          const archivoClonado = new File([blob], archivo.name, {
            type: archivo.type,
            lastModified: archivo.lastModified,
          });
          setArchivoExcel(archivoClonado);
          setMensajeUsuario("");
        };
        reader.readAsArrayBuffer(archivo);
      } else {
        setMensajeUsuario(
          "Por favor seleccione un archivo Excel (.xlsx o .xls)",
        );
        setArchivoExcel(null);
        setTimeout(() => {
          setMensajeUsuario("");
        }, 3000);
      }
    }
  };

  const handleImportarEstudiantes = async (e) => {
    e.preventDefault();

    if (!archivoExcel) {
      setMensajeUsuario("Por favor seleccione un archivo Excel");
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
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
        const fileInput = document.getElementById("archivoExcel");
        if (fileInput) fileInput.value = "";

        if (modoGestionUsuarios === "listar") {
          await handleListarUsuarios();
        }
      } else {
        if (data.detalles) {
          const mensajeDetallado = `
${data.mensaje}

Detalles:
• Periodo en Excel: ${data.detalles.periodo_excel || "No encontrado"}
• Periodo activo: ${data.detalles.periodo_activo}
• Acción requerida: ${data.detalles.accion_requerida}
          `.trim();

          setMensajeUsuario(mensajeDetallado);
        } else {
          setMensajeUsuario(data.mensaje || "Error al importar estudiantes");
        }

        setArchivoExcel(null);
        const fileInput = document.getElementById("archivoExcel");
        if (fileInput) fileInput.value = "";
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión al importar estudiantes");
      console.error("Error:", error);

      setArchivoExcel(null);
      const fileInput = document.getElementById("archivoExcel");
      if (fileInput) fileInput.value = "";
    } finally {
      setImportandoEstudiantes(false);
      setTimeout(() => {
        setMensajeUsuario("");
      }, 8000);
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
        const formatoInfo = `
FORMATO REQUERIDO PARA IMPORTAR ESTUDIANTES:

Columnas necesarias en el archivo Excel:
• Columna A: Periodo (formato: 2025-1, 2025-2, etc.)
• Columna C: Código semestre-grupo (formato: 1-A-M, 2-B-T, etc.)
• Columna H: Nombre completo del estudiante
• Columna M: Correo electrónico institucional

Semestres válidos: 1 al 10
Grupos válidos: A, B, C, D, E

Notas importantes:
• El archivo debe ser formato Excel (.xlsx o .xls)
• Se generará automáticamente una contraseña para cada estudiante
• Se enviará un correo con las credenciales a cada estudiante
• Si no existe el periodo, devuelve un error informativo
• Si no se encuentra el periodo en la columna A usa el periodo activo
      `;

        alert(formatoInfo);
      } else {
        setMensajeUsuario("Error al obtener información del formato");
        setTimeout(() => {
          setMensajeUsuario("");
        }, 3000);
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión");
      console.error("Error:", error);
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
    }
  };

  const cerrarResultadoImportacion = () => {
    setMostrarResultadoImportacion(false);
    setResultadoImportacion(null);
  };

  const renderResultadoImportacion = () => {
    if (!resultadoImportacion) return null;

    const esActualizacion = resultadoImportacion.actualizados !== undefined;
    const estudiantes =
      resultadoImportacion.estudiantes_creados ||
      resultadoImportacion.estudiantes_procesados ||
      [];

    return (
      <div className="admin-importacion-resultado-overlay">
        <div className="admin-importacion-resultado-modal">
          <div className="admin-importacion-resultado-header">
            <h3>
              {esActualizacion
                ? `Resultado de Actualización - Periodo ${resultadoImportacion.periodo || ""}`
                : "Resultado de la Importación"}
            </h3>
            <button
              className="admin-close-button"
              onClick={cerrarResultadoImportacion}
            >
              ×
            </button>
          </div>

          <div className="admin-importacion-resultado-summary">
            {esActualizacion && resultadoImportacion.creados !== undefined && (
              <div className="admin-resultado-stat">
                <span className="admin-stat-number success">
                  {resultadoImportacion.creados}
                </span>
                <span className="admin-stat-label">Estudiantes creados</span>
              </div>
            )}

            {esActualizacion &&
              resultadoImportacion.actualizados !== undefined && (
                <div className="admin-resultado-stat">
                  <span className="admin-stat-number info">
                    {resultadoImportacion.actualizados}
                  </span>
                  <span className="admin-stat-label">
                    Estudiantes actualizados
                  </span>
                </div>
              )}

            {!esActualizacion && (
              <div className="admin-resultado-stat">
                <span className="admin-stat-number success">
                  {resultadoImportacion.exitosos}
                </span>
                <span className="admin-stat-label">Estudiantes creados</span>
              </div>
            )}

            <div className="admin-resultado-stat">
              <span className="admin-stat-number error">
                {resultadoImportacion.errores}
              </span>
              <span className="admin-stat-label">Errores encontrados</span>
            </div>
          </div>

          {estudiantes.length > 0 && (
            <div className="admin-estudiantes-creados">
              <h4>
                {esActualizacion
                  ? "Estudiantes procesados exitosamente:"
                  : "Estudiantes creados exitosamente:"}
              </h4>
              <div className="admin-estudiantes-lista">
                {estudiantes.map((estudiante, index) => (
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

                    {estudiante.accion && (
                      <span
                        className={`admin-accion-badge ${estudiante.accion}`}
                      >
                        {estudiante.accion === "creado"
                          ? "✓ Creado"
                          : "↻ Actualizado"}
                      </span>
                    )}

                    {estudiante.agregado_a_periodo !== undefined && (
                      <span
                        className={`admin-periodo-badge ${estudiante.agregado_a_periodo ? "nuevo" : "existente"}`}
                      >
                        {estudiante.agregado_a_periodo
                          ? "+ Agregado al periodo"
                          : "Ya en el periodo"}
                      </span>
                    )}

                    {estudiante.correo_enviado !== undefined && (
                      <span
                        className={`admin-correo-status ${
                          estudiante.correo_enviado ? "success" : "error"
                        }`}
                      >
                        {estudiante.correo_enviado
                          ? "✓ Correo enviado"
                          : "✗ Error en correo"}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {resultadoImportacion.detalles_errores &&
            resultadoImportacion.detalles_errores.length > 0 && (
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

  const renderResultadoTransferencia = () => {
    if (!resultadoTransferencia) return null;

    return (
      <div className="admin-importacion-resultado-overlay">
        <div className="admin-importacion-resultado-modal">
          <div className="admin-importacion-resultado-header">
            <h3>Resultado de la Transferencia</h3>
            <button
              className="admin-close-button"
              onClick={cerrarResultadoTransferencia}
            >
              ×
            </button>
          </div>

          <div className="admin-importacion-resultado-summary">
            <div className="admin-resultado-stat">
              <span className="admin-stat-number success">
                {resultadoTransferencia.usuarios_transferidos}
              </span>
              <span className="admin-stat-label">Usuarios transferidos</span>
            </div>
            <div className="admin-resultado-stat">
              <span className="admin-stat-number error">
                {resultadoTransferencia.usuarios_ya_existentes}
              </span>
              <span className="admin-stat-label">Ya existentes</span>
            </div>
          </div>

          <div className="admin-errores-detalle">
            <h4>Detalles de la transferencia:</h4>
            <div className="admin-errores-lista">
              {resultadoTransferencia.detalles.map((detalle, index) => (
                <div
                  key={index}
                  className={`admin-error-item ${
                    detalle.accion === "transferido" ? "success" : "warning"
                  }`}
                >
                  <strong>{detalle.usuario}</strong>: {detalle.mensaje}
                </div>
              ))}
            </div>
          </div>

          <div className="admin-importacion-resultado-actions">
            <button
              className="admin-submit-button"
              onClick={cerrarResultadoTransferencia}
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderHistorialPeriodos = () => {
    if (!historialPeriodosData || !usuarioHistorialSeleccionado) return null;

    return (
      <div className="admin-importacion-resultado-overlay">
        <div className="admin-importacion-resultado-modal">
          <div className="admin-importacion-resultado-header">
            <h3>
              Historial de Periodos -{" "}
              {usuarioHistorialSeleccionado.nombre_usuario}
            </h3>
            <button
              className="admin-close-button"
              onClick={cerrarHistorialPeriodos}
            >
              ×
            </button>
          </div>

          <div className="admin-historial-content">
            <p>
              <strong>Correo:</strong> {historialPeriodosData.usuario.correo}
            </p>
            <p>
              <strong>Rol:</strong> {historialPeriodosData.usuario.rol}
            </p>
            <p>
              <strong>Total de periodos:</strong>{" "}
              {historialPeriodosData.total_periodos}
            </p>

            {historialPeriodosData.periodo_actual && (
              <div className="admin-periodo-actual">
                <h4>Periodo Actual:</h4>
                <div className="admin-periodo-card activo">
                  <p>
                    <strong>Código:</strong>{" "}
                    {historialPeriodosData.periodo_actual.codigo}
                  </p>
                  <p>
                    <strong>Inicio:</strong>{" "}
                    {formatearFecha(
                      historialPeriodosData.periodo_actual.fecha_inicio,
                    )}
                  </p>
                  <p>
                    <strong>Fin:</strong>{" "}
                    {formatearFecha(
                      historialPeriodosData.periodo_actual.fecha_fin,
                    )}
                  </p>
                </div>
              </div>
            )}

            {historialPeriodosData.periodos_historicos.length > 0 && (
              <div className="admin-periodos-historicos">
                <h4>Periodos Históricos:</h4>
                {historialPeriodosData.periodos_historicos.map((periodo) => (
                  <div
                    key={periodo.id}
                    className="admin-periodo-card historico"
                  >
                    <p>
                      <strong>Código:</strong> {periodo.codigo}
                    </p>
                    <p>
                      <strong>Inicio:</strong>{" "}
                      {formatearFecha(periodo.fecha_inicio)}
                    </p>
                    <p>
                      <strong>Fin:</strong> {formatearFecha(periodo.fecha_fin)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admin-importacion-resultado-actions">
            <button
              className="admin-submit-button"
              onClick={cerrarHistorialPeriodos}
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderSectionContent = () => {
    if (showPerfil) {
      return <Perfil />;
    }
    if (showCambiarClave) {
      return <CambiarClave />;
    }
    switch (activeSection) {
      case "gestion-usuarios":
        return (
          <div className="admin-section-content">
            <h2>Gestión de Usuarios</h2>
            <div className="admin-user-management-buttons">
              <button
                onClick={() => setModoGestionUsuarios("añadir")}
                className={
                  modoGestionUsuarios === "añadir" ? "admin-active-button" : ""
                }
                disabled={!periodoActivo}
              >
                Añadir Usuario
              </button>
              <button
                onClick={() => setModoGestionUsuarios("importar")}
                className={
                  modoGestionUsuarios === "importar"
                    ? "admin-active-button"
                    : ""
                }
                disabled={!periodoActivo}
              >
                Importar Estudiantes
              </button>
              <button
                onClick={handleListarUsuarios}
                className={
                  modoGestionUsuarios === "listar" ? "admin-active-button" : ""
                }
              >
                Listar Usuarios
              </button>
            </div>
            {modoGestionUsuarios === "añadir" && (
              <form onSubmit={handleCrearUsuario} className="admin-user-form">
                <div className="admin-form-group">
                  <label htmlFor="correo">Correo Institucional</label>
                  <input
                    type="email"
                    id="correo"
                    value={nuevoUsuario.correo}
                    onChange={(e) =>
                      setNuevoUsuario({
                        ...nuevoUsuario,
                        correo: e.target.value,
                      })
                    }
                    required
                  />
                </div>
                <div className="admin-form-group">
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
                <div className="admin-form-group">
                  <label htmlFor="rol">Rol</label>
                  <select
                    id="rol"
                    value={nuevoUsuario.rol}
                    onChange={handleRolChange}
                  >
                    <option value="Estudiante">Estudiante</option>
                    <option value="Docente">Docente</option>
                    <option value="Administrador">Administrador</option>
                    <option value="Director">Director</option>
                  </select>
                </div>

                {nuevoUsuario.rol === "Director" && (
                  <div className="admin-form-group">
                    <label htmlFor="subtipo_director">Tipo de Director</label>
                    <select
                      id="subtipo_director"
                      value={nuevoUsuario.subtipo_director}
                      onChange={handleSubtipoDirectorChange}
                      required
                    >
                      <option value="">Seleccione un tipo</option>
                      {subtiposDirector.map((subtipo) => (
                        <option
                          key={subtipo}
                          value={subtipo}
                          disabled={subtiposUsados[subtipo]}
                        >
                          {subtipo}{" "}
                          {subtiposUsados[subtipo] ? "(Ya asignado)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {nuevoUsuario.rol === "Docente" && (
                  <div className="admin-form-group">
                    <label htmlFor="subtipo_docente">Tipo de Docente</label>
                    <select
                      id="subtipo_docente"
                      value={nuevoUsuario.subtipo_docente}
                      onChange={handleSubtipoDocenteChange}
                      required
                    >
                      <option value="">Seleccione un tipo</option>
                      {subtiposDocente.map((subtipo) => (
                        <option key={subtipo} value={subtipo}>
                          {subtipo}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {nuevoUsuario.rol === "Estudiante" && (
                  <>
                    <div className="admin-form-group">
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
                    <div className="admin-form-group">
                      <label htmlFor="grupo">Grupo</label>
                      <select
                        id="grupo"
                        value={nuevoUsuario.grupo}
                        onChange={(e) =>
                          setNuevoUsuario({
                            ...nuevoUsuario,
                            grupo: e.target.value,
                          })
                        }
                        required
                      >
                        <option value="">Seleccione un grupo</option>
                        {gruposDisponibles.map((grupo) => (
                          <option key={grupo} value={grupo}>
                            {grupo}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  className="admin-submit-button"
                  disabled={creandoUsuario}
                >
                  {creandoUsuario ? "Creando..." : "Crear Usuario"}
                </button>
              </form>
            )}

            {modoGestionUsuarios === "importar" && (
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
                      específicas (A, C, H, M)
                    </li>
                    <li>Columna A: Periodo (ej: "2025-1")</li>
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

            {modoGestionUsuarios === "editar" && usuarioEdicion && (
              <form onSubmit={handleSubmitEdicion} className="admin-user-form">
                <div className="admin-form-group">
                  <label htmlFor="correo">Correo Electrónico</label>
                  <input
                    type="email"
                    id="correo"
                    value={usuarioEdicion.correo}
                    onChange={(e) =>
                      setUsuarioEdicion({
                        ...usuarioEdicion,
                        correo: e.target.value,
                      })
                    }
                    required
                  />
                </div>
                <div className="admin-form-group">
                  <label htmlFor="nombre_usuario">Nombre y Apellido</label>
                  <input
                    type="text"
                    id="nombre_usuario"
                    value={usuarioEdicion.nombre_usuario}
                    onChange={(e) =>
                      setUsuarioEdicion({
                        ...usuarioEdicion,
                        nombre_usuario: e.target.value,
                      })
                    }
                    required
                  />
                </div>
                <div className="admin-form-group">
                  <label htmlFor="password">Contraseña</label>
                  <div className="admin-input-wrapper">
                    <input
                      type={showPassword ? "text" : "password"}
                      id="password"
                      value={usuarioEdicion.password}
                      onChange={(e) =>
                        setUsuarioEdicion({
                          ...usuarioEdicion,
                          password: e.target.value,
                        })
                      }
                    />
                    <button
                      type="button"
                      className="toggle-password-visibility"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {!showPassword ? <EyeOff /> : <Eye />}
                    </button>
                  </div>
                </div>
                <div className="admin-form-group">
                  <label htmlFor="rol">Rol</label>
                  <select
                    id="rol"
                    value={usuarioEdicion.rol}
                    onChange={handleUsuarioEdicionRolChange}
                  >
                    <option value="Estudiante">Estudiante</option>
                    <option value="Docente">Docente</option>
                    <option value="Administrador">Administrador</option>
                    <option value="Director">Director</option>
                  </select>
                </div>

                {usuarioEdicion.rol === "Director" && (
                  <div className="admin-form-group">
                    <label htmlFor="subtipo_director_edicion">
                      Tipo de Director
                    </label>
                    <select
                      id="subtipo_director_edicion"
                      value={usuarioEdicion.subtipo_director || ""}
                      onChange={handleUsuarioEdicionSubtipoDirectorChange}
                      required
                    >
                      <option value="">Seleccione un tipo</option>
                      {subtiposDirector.map((subtipo) => (
                        <option
                          key={subtipo}
                          value={subtipo}
                          disabled={
                            subtiposUsados[subtipo] &&
                            usuarioEdicion.subtipo_director !== subtipo
                          }
                        >
                          {subtipo}{" "}
                          {subtiposUsados[subtipo] &&
                          usuarioEdicion.subtipo_director !== subtipo
                            ? "(Ya asignado)"
                            : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {usuarioEdicion.rol === "Docente" && (
                  <div className="admin-form-group">
                    <label htmlFor="subtipo_docente_edicion">
                      Tipo de Docente
                    </label>
                    <select
                      id="subtipo_docente_edicion"
                      value={usuarioEdicion.subtipo_docente || ""}
                      onChange={handleUsuarioEdicionSubtipoDocenteChange}
                      required
                    >
                      <option value="">Seleccione un tipo</option>
                      {subtiposDocente.map((subtipo) => (
                        <option key={subtipo} value={subtipo}>
                          {subtipo}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {usuarioEdicion && usuarioEdicion.rol === "Estudiante" && (
                  <>
                    <div className="admin-form-group">
                      <label htmlFor="semestre_edicion">Semestre</label>
                      <select
                        id="semestre_edicion"
                        value={usuarioEdicion.semestre || ""}
                        onChange={(e) =>
                          setUsuarioEdicion({
                            ...usuarioEdicion,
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
                    <div className="admin-form-group">
                      <label htmlFor="grupo_edicion">Grupo</label>
                      <select
                        id="grupo_edicion"
                        value={usuarioEdicion.grupo || ""}
                        onChange={(e) =>
                          setUsuarioEdicion({
                            ...usuarioEdicion,
                            grupo: e.target.value,
                          })
                        }
                        required
                      >
                        <option value="">Seleccione un grupo</option>
                        {gruposDisponibles.map((grupo) => (
                          <option key={grupo} value={grupo}>
                            {grupo}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="admin-form-group">
                  <label>
                    <input
                      type="checkbox"
                      checked={usuarioEdicion.is_active}
                      onChange={(e) =>
                        setUsuarioEdicion({
                          ...usuarioEdicion,
                          is_active: e.target.checked,
                        })
                      }
                    />
                    Cuenta Activa
                  </label>
                </div>
                <div className="admin-form-buttons">
                  <button
                    type="submit"
                    className="admin-guardar-cambios-button"
                    disabled={editandoUsuario}
                  >
                    {editandoUsuario ? "Guardando..." : "Guardar Cambios"}
                  </button>
                  <button
                    type="button"
                    className="admin-cancel-button"
                    onClick={() => {
                      setModoGestionUsuarios("listar");
                      setUsuarioEdicion(null);
                    }}
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            )}

            {modoGestionUsuarios === "listar" && renderListaUsuarios()}

          </div>
        );
      case "gestion-periodos":
        return (
          <div className="admin-section-content">
            <h2>Gestión de Periodos</h2>
            <div className="admin-user-management-buttons">
              <button
                onClick={() => setModoGestionPeriodos("añadir")}
                className={
                  modoGestionPeriodos === "añadir" ? "admin-active-button" : ""
                }
              >
                Añadir Periodo
              </button>
              <button
                onClick={handleListarPeriodos}
                className={
                  modoGestionPeriodos === "listar" ? "admin-active-button" : ""
                }
              >
                Listar Periodos
              </button>
              <button
                onClick={() => setModoGestionPeriodos("transferir")}
                className={
                  modoGestionPeriodos === "transferir"
                    ? "admin-active-button"
                    : ""
                }
              >
                Transferir Usuarios
              </button>
            </div>
            {modoGestionPeriodos === "añadir" && (
              <form onSubmit={handleCrearPeriodo} className="admin-user-form">
                <div className="admin-form-group">
                  <label htmlFor="codigo">
                    Código de Periodo(formato: AAAA-S)
                  </label>
                  <input
                    type="text"
                    id="codigo"
                    value={nuevoPeriodo.codigo}
                    onChange={(e) =>
                      setNuevoPeriodo({
                        ...nuevoPeriodo,
                        codigo: e.target.value,
                      })
                    }
                    placeholder="Ejemplo: 2025-1"
                    required
                  />
                </div>
                <div className="admin-form-group">
                  <label htmlFor="fecha_inicio">
                    Fecha de Inicio
                    <Calendar size={20} className="admin-calendar-icon" />
                  </label>
                  <div className="admin-date-input">
                    <input
                      type="date"
                      id="fecha_inicio"
                      value={nuevoPeriodo.fecha_inicio}
                      onChange={(e) =>
                        setNuevoPeriodo({
                          ...nuevoPeriodo,
                          fecha_inicio: e.target.value,
                        })
                      }
                      required
                    />
                  </div>
                </div>
                <div className="admin-form-group">
                  <label htmlFor="fecha_fin">
                    Fecha de Fin
                    <Calendar size={20} className="admin-calendar-icon" />
                  </label>
                  <div className="admin-date-input">
                    <input
                      type="date"
                      id="fecha_fin"
                      value={nuevoPeriodo.fecha_fin}
                      onChange={(e) =>
                        setNuevoPeriodo({
                          ...nuevoPeriodo,
                          fecha_fin: e.target.value,
                        })
                      }
                      required
                    />
                  </div>
                </div>
                <div className="admin-form-group">
                  <label>
                    <input
                      type="checkbox"
                      checked={nuevoPeriodo.activo}
                      onChange={(e) =>
                        setNuevoPeriodo({
                          ...nuevoPeriodo,
                          activo: e.target.checked,
                        })
                      }
                    />
                    Periodo Activo
                  </label>
                </div>
                <button
                  type="submit"
                  className="admin-submit-button"
                  disabled={creandoPeriodo}
                >
                  {creandoPeriodo ? "Creando..." : "Crear Periodo"}
                </button>
              </form>
            )}

            {modoGestionPeriodos === "editar" && periodoEdicion && (
              <form
                onSubmit={handleSubmitEdicionPeriodo}
                className="admin-user-form"
              >
                <div className="admin-form-group">
                  <label htmlFor="codigo">
                    Código de Periodo (formato: AAAA-S)
                  </label>
                  <input
                    type="text"
                    id="codigo"
                    value={periodoEdicion.codigo}
                    onChange={(e) =>
                      setPeriodoEdicion({
                        ...periodoEdicion,
                        codigo: e.target.value,
                      })
                    }
                    placeholder="Ejemplo: 2025-1"
                    required
                  />
                </div>
                <div className="admin-form-group">
                  <label htmlFor="fecha_inicio_edicion">
                    Fecha de Inicio
                    <Calendar size={20} className="admin-calendar-icon" />
                  </label>
                  <div className="admin-date-input">
                    <input
                      type="date"
                      id="fecha_inicio_edicion"
                      value={periodoEdicion.fecha_inicio}
                      onChange={(e) =>
                        setPeriodoEdicion({
                          ...periodoEdicion,
                          fecha_inicio: e.target.value,
                        })
                      }
                      required
                    />
                  </div>
                </div>
                <div className="admin-form-group">
                  <label htmlFor="fecha_fin_edicion">
                    Fecha de Fin
                    <Calendar size={20} className="admin-calendar-icon" />
                  </label>
                  <div className="admin-date-input">
                    <input
                      type="date"
                      id="fecha_fin_edicion"
                      value={periodoEdicion.fecha_fin}
                      onChange={(e) =>
                        setPeriodoEdicion({
                          ...periodoEdicion,
                          fecha_fin: e.target.value,
                        })
                      }
                      required
                    />
                  </div>
                </div>
                <div className="admin-form-group">
                  <label>
                    <input
                      type="checkbox"
                      checked={periodoEdicion.activo}
                      onChange={(e) =>
                        setPeriodoEdicion({
                          ...periodoEdicion,
                          activo: e.target.checked,
                        })
                      }
                    />
                    Periodo Activo
                  </label>
                </div>
                <div className="admin-form-buttons">
                  <button
                    type="submit"
                    className="admin-guardar-cambios-button"
                    disabled={editandoPeriodo}
                  >
                    {editandoPeriodo ? "Guardando..." : "Guardar Cambios"}
                  </button>
                  <button
                    type="button"
                    className="admin-cancel-button"
                    onClick={() => {
                      setModoGestionPeriodos("listar");
                      setPeriodoEdicion(null);
                    }}
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            )}

            {modoGestionPeriodos === "transferir" && (
              <div className="admin-transferencia-section">
                <h3>Transferir Usuarios entre Periodos</h3>

                <div className="admin-transfer-method-selector">
                  <button
                    type="button"
                    className={`admin-method-button ${
                      modoGestionPeriodos === "transferir" ? "active" : ""
                    }`}
                    onClick={() => setModoGestionPeriodos("transferir")}
                  >
                    Transferencia Manual
                  </button>
                  <button
                    type="button"
                    className={`admin-method-button ${
                      modoGestionPeriodos === "transferir-excel" ? "active" : ""
                    }`}
                    onClick={() => setModoGestionPeriodos("transferir-excel")}
                  >
                    Transferencia por Excel (Estudiantes)
                  </button>
                </div>

                <div className="admin-user-form">
                  <div className="admin-form-group">
                    <label htmlFor="periodoOrigen">Periodo Origen:</label>
                    <select
                      id="periodoOrigen"
                      value={periodoOrigenTransferencia}
                      onChange={async (e) => {
                        setPeriodoOrigenTransferencia(e.target.value);
                        setUsuariosSeleccionadosTransferencia([]);
                        setActualizacionesEstudiantes({});
                        if (e.target.value) {
                          await cargarUsuariosPeriodo(
                            e.target.value,
                            periodoDestinoTransferencia || null,
                          );
                        } else {
                          setUsuariosDisponiblesTransferencia([]);
                          setUsuariosEnPeriodoDestino([]);
                        }
                      }}
                      required
                    >
                      <option value="">Seleccione periodo origen</option>
                      {listaPeriodos.map((periodo) => (
                        <option key={periodo.id} value={periodo.id}>
                          {periodo.codigo} -{" "}
                          {periodo.activo ? "Activo" : "Inactivo"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="admin-form-group">
                    <label htmlFor="periodoDestino">Periodo Destino:</label>
                    {periodoActivo ? (
                      <input
                        id="periodoDestino"
                        type="text"
                        value={`${periodoActivo.codigo} - Activo`}
                        readOnly
                        style={{ backgroundColor: "#f0f0f0", cursor: "not-allowed" }}
                      />
                    ) : (
                      <p className="admin-mensaje admin-mensaje-error" style={{ margin: 0 }}>
                        No hay un periodo activo. No se pueden transferir usuarios.
                      </p>
                    )}
                  </div>

                  {periodoOrigenTransferencia &&
                    usuariosDisponiblesTransferencia.length > 0 && (
                      <>
                        <div className="admin-form-group">
                          <label>Filtrar usuarios a transferir:</label>
                          <div className="admin-transfer-filters">
                            <div className="admin-filter-item">
                              <label htmlFor="filtroRolTransfer">Rol:</label>

                              <select
                                id="filtroRolTransfer"
                                value={filtrosTransferencia.rol}
                                onChange={(e) =>
                                  setFiltrosTransferencia({
                                    ...filtrosTransferencia,
                                    rol: e.target.value,
                                    subtipo_docente:
                                      e.target.value !== "Docente"
                                        ? ""
                                        : filtrosTransferencia.subtipo_docente,
                                    semestre:
                                      e.target.value !== "Estudiante"
                                        ? ""
                                        : filtrosTransferencia.semestre,
                                    grupo:
                                      e.target.value !== "Estudiante"
                                        ? ""
                                        : filtrosTransferencia.grupo,
                                  })
                                }
                              >
                                <option value="">Todos los roles</option>
                                <option value="Estudiante">Estudiante</option>
                                <option value="Docente">Docente</option>
                                <option value="Administrador">
                                  Administrador
                                </option>
                                <option value="Director">Director</option>
                              </select>
                            </div>

                            {filtrosTransferencia.rol === "Docente" && (
                              <div className="admin-filter-item">
                                <label htmlFor="filtroSubtipoDocente">
                                  Tipo de Docente:
                                </label>
                                <select
                                  id="filtroSubtipoDocente"
                                  value={filtrosTransferencia.subtipo_docente}
                                  onChange={(e) =>
                                    setFiltrosTransferencia({
                                      ...filtrosTransferencia,
                                      subtipo_docente: e.target.value,
                                    })
                                  }
                                >
                                  <option value="">Todos los tipos</option>
                                  {subtiposDocente.map((subtipo) => (
                                    <option key={subtipo} value={subtipo}>
                                      {subtipo}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {filtrosTransferencia.rol === "Estudiante" && (
                              <>
                                <div className="admin-filter-item">
                                  <label htmlFor="filtroSemestreTransfer">
                                    Semestre:
                                  </label>
                                  <select
                                    id="filtroSemestreTransfer"
                                    value={filtrosTransferencia.semestre}
                                    onChange={(e) =>
                                      setFiltrosTransferencia({
                                        ...filtrosTransferencia,
                                        semestre: e.target.value,
                                      })
                                    }
                                  >
                                    <option value="">
                                      Todos los semestres
                                    </option>
                                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(
                                      (num) => (
                                        <option
                                          key={num}
                                          value={num.toString()}
                                        >
                                          {num}
                                        </option>
                                      ),
                                    )}
                                  </select>
                                </div>
                                <div className="admin-filter-item">
                                  <label htmlFor="filtroGrupoTransfer">
                                    Grupo:
                                  </label>
                                  <select
                                    id="filtroGrupoTransfer"
                                    value={filtrosTransferencia.grupo}
                                    onChange={(e) =>
                                      setFiltrosTransferencia({
                                        ...filtrosTransferencia,
                                        grupo: e.target.value,
                                      })
                                    }
                                  >
                                    <option value="">Todos los grupos</option>
                                    {gruposDisponibles.map((grupo) => (
                                      <option key={grupo} value={grupo}>
                                        {grupo}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </>
                            )}

                            <button
                              type="button"
                              className="admin-clear-filter"
                              onClick={() =>
                                setFiltrosTransferencia({
                                  rol: "",
                                  subtipo_docente: "",
                                  semestre: "",
                                  grupo: "",
                                })
                              }
                            >
                              Limpiar Filtros
                            </button>
                          </div>
                        </div>

                        <div className="admin-form-group">
                          <label>Buscar usuario:</label>
                          <div className="admin-search-input">
                            <input
                              type="text"
                              placeholder="Buscar por nombre o correo..."
                              value={busquedaTransferencia}
                              onChange={(e) => setBusquedaTransferencia(e.target.value)}
                            />
                            <Search size={20} className="admin-search-icon" />
                          </div>
                        </div>

                        <div className="admin-form-group">
                          <label>Seleccionar Usuarios a Transferir:</label>
                          <div className="admin-transfer-user-selection">
                            <div className="admin-select-all-container">
                              <label>
                                <input
                                  type="checkbox"
                                  checked={
                                    aplicarFiltrosTransferencia().length > 0 &&
                                    usuariosSeleccionadosTransferencia.length ===
                                      aplicarFiltrosTransferencia().length
                                  }
                                  onChange={(e) => {
                                    const usuariosFiltrados =
                                      aplicarFiltrosTransferencia();
                                    if (e.target.checked) {
                                      setUsuariosSeleccionadosTransferencia(
                                        usuariosFiltrados.map((u) => u.id),
                                      );
                                      const nuevasActualizaciones = {};
                                      usuariosFiltrados.forEach((usuario) => {
                                        if (usuario.rol === "Estudiante") {
                                          nuevasActualizaciones[usuario.id] = {
                                            semestre: usuario.semestre || "",
                                            grupo: usuario.grupo || "",
                                          };
                                        }
                                      });
                                      setActualizacionesEstudiantes(
                                        nuevasActualizaciones,
                                      );
                                    } else {
                                      setUsuariosSeleccionadosTransferencia([]);
                                      setActualizacionesEstudiantes({});
                                    }
                                  }}
                                />
                                <strong>
                                  Seleccionar todos (
                                  {aplicarFiltrosTransferencia().length})
                                </strong>
                              </label>
                            </div>

                            <div className="admin-user-checkboxes">
                              {aplicarFiltrosTransferencia().map((usuario) => (
                                <div
                                  key={usuario.id}
                                  className="admin-user-checkbox-item"
                                >
                                  <label>
                                    <input
                                      type="checkbox"
                                      checked={usuariosSeleccionadosTransferencia.includes(
                                        usuario.id,
                                      )}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setUsuariosSeleccionadosTransferencia(
                                            [
                                              ...usuariosSeleccionadosTransferencia,
                                              usuario.id,
                                            ],
                                          );
                                          if (usuario.rol === "Estudiante") {
                                            setActualizacionesEstudiantes({
                                              ...actualizacionesEstudiantes,
                                              [usuario.id]: {
                                                semestre:
                                                  usuario.semestre || "",
                                                grupo: usuario.grupo || "",
                                              },
                                            });
                                          }
                                        } else {
                                          setUsuariosSeleccionadosTransferencia(
                                            usuariosSeleccionadosTransferencia.filter(
                                              (id) => id !== usuario.id,
                                            ),
                                          );
                                          const nuevasActualizaciones = {
                                            ...actualizacionesEstudiantes,
                                          };
                                          delete nuevasActualizaciones[
                                            usuario.id
                                          ];
                                          setActualizacionesEstudiantes(
                                            nuevasActualizaciones,
                                          );
                                        }
                                      }}
                                    />
                                    <span className="admin-user-info">
                                      <strong>{usuario.nombre_usuario}</strong>
                                      <span className="admin-user-email">
                                        {usuario.correo}
                                      </span>
                                      <span className="admin-user-role">
                                        {usuario.rol}
                                        {usuario.rol === "Director" &&
                                          usuario.subtipo_director &&
                                          ` - ${usuario.subtipo_director}`}
                                        {usuario.rol === "Docente" &&
                                          usuario.subtipo_docente &&
                                          ` - ${usuario.subtipo_docente}`}
                                        {usuario.rol === "Estudiante" &&
                                          ` - Sem: ${usuario.semestre}, Grupo: ${usuario.grupo}`}
                                      </span>
                                    </span>
                                  </label>

                                  {usuario.rol === "Estudiante" &&
                                    usuariosSeleccionadosTransferencia.includes(
                                      usuario.id,
                                    ) && (
                                      <div className="admin-student-update-fields">
                                        <div className="admin-update-field">
                                          <label>Nuevo Semestre:</label>
                                          <select
                                            value={
                                              actualizacionesEstudiantes[
                                                usuario.id
                                              ]?.semestre || ""
                                            }
                                            onChange={(e) =>
                                              setActualizacionesEstudiantes({
                                                ...actualizacionesEstudiantes,
                                                [usuario.id]: {
                                                  ...actualizacionesEstudiantes[
                                                    usuario.id
                                                  ],
                                                  semestre: e.target.value,
                                                },
                                              })
                                            }
                                            required
                                          >
                                            <option value="">
                                              Seleccione semestre
                                            </option>
                                            {[
                                              1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
                                            ].map((num) => (
                                              <option
                                                key={num}
                                                value={num.toString()}
                                              >
                                                {num}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                        <div className="admin-update-field">
                                          <label>Nuevo Grupo:</label>
                                          <select
                                            value={
                                              actualizacionesEstudiantes[
                                                usuario.id
                                              ]?.grupo || ""
                                            }
                                            onChange={(e) =>
                                              setActualizacionesEstudiantes({
                                                ...actualizacionesEstudiantes,
                                                [usuario.id]: {
                                                  ...actualizacionesEstudiantes[
                                                    usuario.id
                                                  ],
                                                  grupo: e.target.value,
                                                },
                                              })
                                            }
                                            required
                                          >
                                            <option value="">
                                              Seleccione grupo
                                            </option>
                                            {gruposDisponibles.map((grupo) => (
                                              <option key={grupo} value={grupo}>
                                                {grupo}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                      </div>
                                    )}
                                </div>
                              ))}
                            </div>
                          </div>

                          <p className="admin-selection-count">
                            {usuariosSeleccionadosTransferencia.length}{" "}
                            usuario(s) seleccionado(s)
                          </p>
                        </div>
                      </>
                    )}

                  {periodoOrigenTransferencia &&
                    usuariosDisponiblesTransferencia.length === 0 && (
                      <div className="admin-form-group">
                        <p className="admin-info-text warning">
                          ⚠️ No hay usuarios en el periodo seleccionado
                        </p>
                      </div>
                    )}

                  <button
                    type="button"
                    className="admin-submit-button"
                    onClick={handleTransferirUsuarios}
                    disabled={
                      !periodoOrigenTransferencia ||
                      !periodoDestinoTransferencia ||
                      usuariosSeleccionadosTransferencia.length === 0
                    }
                  >
                    Transferir {usuariosSeleccionadosTransferencia.length}{" "}
                    Usuario(s)
                  </button>
                </div>
              </div>
            )}

            {modoGestionPeriodos === "transferir-excel" && (
              <div className="admin-transferencia-section">
                <h3>Transferir/Actualizar Estudiantes con Excel</h3>

                <div className="admin-import-info">
                  <p>
                    Esta opción permite transferir múltiples estudiantes y
                    actualizar su periodo, semestre y grupo usando un archivo
                    Excel.
                  </p>
                  <ul>
                    <li>
                      ✓ Los estudiantes existentes se actualizarán con los
                      nuevos datos
                    </li>
                    <li>✓ Los estudiantes nuevos se crearán automáticamente</li>
                    <li>✓ Se agregará el nuevo periodo a cada estudiante</li>
                    <li>✓ Se actualizará el semestre y grupo según el Excel</li>
                  </ul>
                  <div className="admin-format-info">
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
                  onSubmit={handleImportarExcelTransferencia}
                  className="admin-import-form"
                >
                  <div className="admin-form-group">
                    <label htmlFor="archivoExcelTransfer">Archivo Excel:</label>
                    <input
                      type="file"
                      id="archivoExcelTransfer"
                      accept=".xlsx,.xls"
                      onChange={handleArchivoExcelChange}
                      required
                      disabled={importandoEstudiantes}
                    />
                    {archivoExcel && (
                      <div className="admin-file-info">
                        <span>Archivo: {archivoExcel.name}</span>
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
                      ? "Procesando..."
                      : "Importar y Actualizar"}
                  </button>
                </form>

                <div className="admin-import-instructions">
                  <h4>Formato del Excel:</h4>
                  <ul>
                    <li>
                      <strong>Columna A:</strong> Código del periodo destino
                      (ej: 2025-2)
                    </li>
                    <li>
                      <strong>Columna C:</strong> Código Semestre-Grupo (ej:
                      2-A-M para semestre 2, grupo A)
                    </li>
                    <li>
                      <strong>Columna H:</strong> Nombre completo del estudiante
                    </li>
                    <li>
                      <strong>Columna M:</strong> Correo electrónico
                      institucional
                    </li>
                  </ul>
                  <p className="admin-info-text">
                    ℹ️ El periodo en la columna A debe coincidir con el periodo
                    activo del sistema.
                  </p>
                </div>
              </div>
            )}

            {modoGestionPeriodos === "listar" && renderListaPeriodos()}

          </div>
        );
      default:
        return (
          <div className="admin-welcome-content">
            <Carousel />
          </div>
        );
    }
  };

  return (
    <div className="estudiante-background-image">
      <div className="estudiante-container">
        <nav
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
            <h1 className="estudiante-welcome-text">
              Bienvenido Administrador
            </h1>
          </div>

          {/* ── Opciones escritorio + acciones + hamburguesa ── */}
          <div className="estudiante-nav-right-combined">
            {/* Lista horizontal — visible solo en pantallas > 1366px */}
            <ul className="estudiante-nav-options-right">
              <li>
                <a
                  href="#"
                  onClick={() => handleSectionClick("gestion-usuarios")}
                  className={
                    activeSection === "gestion-usuarios" ? "admin-active" : ""
                  }
                >
                  <UserCog size={18} />
                  Gestión de Usuarios
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={() => handleSectionClick("gestion-periodos")}
                  className={
                    activeSection === "gestion-periodos" ? "admin-active" : ""
                  }
                >
                  <CalendarClock size={18} />
                  Gestión de Periodos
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

            {/* Botón hamburguesa — visible solo en pantallas pequeñas */}
            <button
              className={`estudiante-hamburger-btn${showMobileMenu ? " open" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                setShowMobileMenu((prev) => !prev);
                setShowUserMenu(false); // ← solo cierra el dropdown de usuario
              }}
              aria-label="Abrir menú de navegación"
            >
              <span />
              <span />
              <span />
            </button>
          </div>

          {/* ── Menú desplegable móvil — SOLO opciones de navegación ── */}
          {showMobileMenu && (
            <div className="estudiante-mobile-menu open">
              {/* Gestión de Usuarios */}
              <button
                className={`estudiante-mobile-menu-item${activeSection === "gestion-usuarios" ? " estudiante-active" : ""}`}
                onClick={() => {
                  setShowMobileMenu(false);
                  handleSectionClick("gestion-usuarios");
                }}
              >
                <UserCog size={18} />
                Gestión de Usuarios
              </button>

              {/* Gestión de Periodos */}
              <button
                className={`estudiante-mobile-menu-item${activeSection === "gestion-periodos" ? " estudiante-active" : ""}`}
                onClick={() => {
                  setShowMobileMenu(false);
                  handleSectionClick("gestion-periodos");
                }}
              >
                <CalendarClock size={18} />
                Gestión de Periodos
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

        <div className="admin-content-area">{renderSectionContent()}</div>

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

        {mostrarHistorialPeriodos && renderHistorialPeriodos()}
        {mostrarResultadoImportacion && renderResultadoImportacion()}
        {mostrarTransferencia && renderResultadoTransferencia()}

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


      {!cargandoPeriodo && !periodoActivo && !bannerPeriodoDismissed && (
        <div className="admin-periodo-modal-overlay">
          <div className="admin-periodo-modal-container">
            <div className="admin-periodo-modal-icono">⚠️</div>
            <h3 className="admin-periodo-modal-titulo">
              No hay un periodo académico activo
            </h3>
            <p className="admin-periodo-modal-texto">
              No se pueden crear usuarios nuevos ni importar estudiantes hasta
              que se active un periodo. Puede listar, activar/desactivar y
              editar usuarios existentes.
            </p>
            <button
              className="admin-periodo-modal-boton"
              onClick={() => { _bannerPeriodoDismissed = true; setBannerPeriodoDismissed(true); }}
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {(mensajeUsuario || mensajePeriodo) && (() => {
        const msg = mensajeUsuario || mensajePeriodo;
        const esExito =
          msg.includes("exitosamente") ||
          msg.includes("completada") ||
          msg.includes("completado");
        return (
          <div
            className={`admin-mensaje ${esExito ? "admin-mensaje-exito" : "admin-mensaje-error"}`}
          >
            {msg}
          </div>
        );
      })()}
    </div>
  );
};

export default Administracion;
