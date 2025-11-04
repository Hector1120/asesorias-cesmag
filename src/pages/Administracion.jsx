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
  const [mostrarResultadoImportacion, setMostrarResultadoImportacion] =
    useState(false);
  const [gruposDisponibles, setGruposDisponibles] = useState([
    "A",
    "B",
    "C",
    "D",
    "E",
  ]); // Puedes inicializar con los grupos que ya existen
  // Estados para filtros de periodos
  const [filtrosPeriodo, setFiltrosPeriodo] = useState({
    codigo: "",
  });
  const [listaPeriodosFiltrada, setListaPeriodosFiltrada] = useState([]);

  // Estados para usuarios
  const [nuevoUsuario, setNuevoUsuario] = useState({
    nombre_usuario: "",
    correo: "",
    rol: "Estudiante",
    subtipo_director: "",
    subtipo_docente: "",
    semestre: "", // Nuevo campo
    grupo: "", // Nuevo campo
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
  });

  // Estados para periodos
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

  // Lista de subtipos de directores
  const subtiposDirector = [
    "Director de Ing.Sistemas",
    "Director de Ing.Electrónica",
    "Director de Humanidades",
    "Director de Idiomas",
    "Director de Ciencias Básicas",
  ];

  // Lista de subtipos de docentes
  const subtiposDocente = [
    "Docente de Ing.Sistemas",
    "Docente de Ing.Electrónica",
    "Docente de Humanidades",
    "Docente de Idiomas",
    "Docente de Ciencias Básicas",
  ];

  // Estado para controlar qué subtipos ya están en uso
  const [subtiposUsados, setSubtiposUsados] = useState({});

  // Obtener los subtipos de directores ya utilizados al cargar la página
  useEffect(() => {
    if (listaUsuarios.length > 0) {
      const usados = {};
      listaUsuarios.forEach((usuario) => {
        if (usuario.rol === "Director" && usuario.subtipo_director) {
          usados[usuario.subtipo_director] = true;
        }
      });
      setSubtiposUsados(usados);
    }
  }, [listaUsuarios]);

  // Funciones para gestión de usuarios
  const handleEditarUsuario = async (usuario) => {
    setUsuarioEdicion({ ...usuario, password: "" }); // Add password field
    setModoGestionUsuarios("editar");
    setShowPassword(false);
  };

  const handleSubmitEdicion = async (e) => {
    e.preventDefault();

    // Validate director type if role is Director
    if (usuarioEdicion.rol === "Director" && !usuarioEdicion.subtipo_director) {
      setMensajeUsuario("Debe seleccionar un tipo de director");
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
      return;
    }

    // Validate docente type if role is Docente
    if (usuarioEdicion.rol === "Docente" && !usuarioEdicion.subtipo_docente) {
      setMensajeUsuario("Debe seleccionar un tipo de docente");
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
      return;
    }

    // Prepara el cuerpo de la solicitud
    const requestBody = {
      correo: usuarioEdicion.correo,
      nombre_usuario: usuarioEdicion.nombre_usuario,
      rol: usuarioEdicion.rol,
      is_active: usuarioEdicion.is_active,
      password: usuarioEdicion.password,
      subtipo_director: usuarioEdicion.subtipo_director || "",
      subtipo_docente: usuarioEdicion.subtipo_docente || "",
    };

    // Si es estudiante, incluir semestre y grupo
    if (usuarioEdicion.rol === "Estudiante") {
      requestBody.semestre = usuarioEdicion.semestre || "";
      requestBody.grupo = usuarioEdicion.grupo || "";
    }

    try {
      const response = await fetch(
        `http://localhost:8000/usuarios/${usuarioEdicion.id}/`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(requestBody),
        }
      );

      const data = await response.json();

      if (response.ok) {
        setMensajeUsuario("Usuario actualizado exitosamente");
        await handleListarUsuarios();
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
    }
  };

  const handleEliminarUsuario = async (usuario) => {
    const confirmacion = window.confirm(
      `¿Estás seguro de eliminar el usuario ${usuario.correo}?`
    );

    if (confirmacion) {
      try {
        const response = await fetch(
          `http://localhost:8000/usuarios/${usuario.id}/`,
          {
            method: "DELETE",
            credentials: "include",
          }
        );

        const data = await response.json();

        if (response.ok) {
          setMensajeUsuario("Usuario eliminado exitosamente");
          await handleListarUsuarios();
        } else {
          setMensajeUsuario(data.mensaje || "Error al eliminar usuario");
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
  const aplicarFiltros = () => {
    let usuariosFiltrados = [...listaUsuarios];

    // Filtrar por correo
    if (filtros.correo) {
      usuariosFiltrados = usuariosFiltrados.filter((usuario) =>
        usuario.correo.toLowerCase().includes(filtros.correo.toLowerCase())
      );
    }
    // Filtrar por nombre
    if (filtros.nombre_usuario) {
      usuariosFiltrados = usuariosFiltrados.filter((usuario) =>
        usuario.nombre_usuario
          .toLowerCase()
          .includes(filtros.nombre_usuario.toLowerCase())
      );
    }

    // Filtrar por rol
    if (filtros.rol) {
      usuariosFiltrados = usuariosFiltrados.filter(
        (usuario) => usuario.rol === filtros.rol
      );
    }
    // Filtrar por semestre
    if (filtros.semestre) {
      usuariosFiltrados = usuariosFiltrados.filter(
        (usuario) => usuario.semestre === filtros.semestre
      );
    }
    // Filtrar por grupo
    if (filtros.grupo) {
      usuariosFiltrados = usuariosFiltrados.filter(
        (usuario) => usuario.grupo === filtros.grupo
      );
    }

    setListaUsuariosFiltrada(usuariosFiltrados);
  };
  const aplicarFiltrosPeriodo = () => {
    let periodosFiltrados = [...listaPeriodos];

    // Filtrar por código
    if (filtrosPeriodo.codigo) {
      periodosFiltrados = periodosFiltrados.filter((periodo) =>
        periodo.codigo
          .toLowerCase()
          .includes(filtrosPeriodo.codigo.toLowerCase())
      );
    }

    setListaPeriodosFiltrada(periodosFiltrados);
  };

  useEffect(() => {
    aplicarFiltrosPeriodo();
  }, [filtrosPeriodo, listaPeriodos]);

  // Aplicar filtros cada vez que cambian los filtros o la lista de usuarios
  useEffect(() => {
    aplicarFiltros();
  }, [filtros, listaUsuarios]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      // Si el menú está abierto y se da click en cualquier lado
      if (showUserMenu) {
        setShowUserMenu(false); // Cerrar el menú
        setShowPerfil(false); // Cerrar perfil
        setShowCambiarClave(false); // Cerrar cambiar clave
        setActiveSection(""); // Volver a mostrar el Carousel
      }
    };

    document.addEventListener("click", handleClickOutside);

    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, [showUserMenu]);

  const limpiarFiltros = () => {
    setFiltros({
      correo: "",
      nombre_usuario: "",
      rol: "",
      semestre: "",
      grupo: "",
    });
  };
  const limpiarFiltrosPeriodo = () => {
    setFiltrosPeriodo({
      codigo: "",
    });
  };

  function formatearFecha(fechaISO) {
  const fecha = new Date(fechaISO);
  return fecha.toLocaleDateString("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  });
}

  const renderListaUsuarios = () => {
    return (
      <div className="admin-users-list-container">
        <div className="admin-search-form">
          <h3>Filtrar Usuarios</h3>
          <div className="admin-search-fields">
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
          <table className="admin-users-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Correo</th>
                <th>Nombre</th>
                <th>Rol</th>
                <th>Tipo Director</th>
                <th>Tipo Docente</th>
                <th>Semestre</th> {/* Nueva columna */}
                <th>Grupo</th> {/* Nueva columna */}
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
                    {" "}
                    {/* Actualizar el colSpan a 10 */}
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

  // Funciones para periodos
  const handleCrearPeriodo = async (e) => {
    e.preventDefault();
    setMensajePeriodo("");

    // Validaciones básicas
    if (!nuevoPeriodo.fecha_inicio || !nuevoPeriodo.fecha_fin) {
      setMensajePeriodo("Todos los campos son obligatorios");
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
      return;
    }

    // Validar que la fecha de fin sea posterior a la fecha de inicio
    if (
      new Date(nuevoPeriodo.fecha_fin) <= new Date(nuevoPeriodo.fecha_inicio)
    ) {
      setMensajePeriodo(
        "La fecha de fin debe ser posterior a la fecha de inicio"
      );
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
      return;
    }

    // Obtener objetos de fecha para trabajar con ellos
    const fechaInicio = new Date(nuevoPeriodo.fecha_inicio);
    const fechaFin = new Date(nuevoPeriodo.fecha_fin);

    // Validar que ambas fechas pertenezcan al mismo año
    if (fechaInicio.getFullYear() !== fechaFin.getFullYear()) {
      setMensajePeriodo(
        "Las fechas de inicio y fin deben pertenecer al mismo año académico"
      );
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
      return;
    }

    // Obtener año de la fecha de inicio (no el año actual)
    const añoFecha = fechaInicio.getFullYear();

    // Determinar semestre basado en las fechas
    const semestre =
      fechaInicio.getMonth() < 6 && fechaFin.getMonth() < 6 ? 1 : 2;

    // Generar código automáticamente basado en el año de las fechas
    const codigoGenerado = `${añoFecha}-${semestre}`;

    // Verificar si el código proporcionado coincide con la lógica
    if (nuevoPeriodo.codigo && nuevoPeriodo.codigo !== codigoGenerado) {
      setMensajePeriodo(
        `El código debe ser ${codigoGenerado} basado en las fechas proporcionadas`
      );
      setTimeout(() => {
        setMensajePeriodo("");
      }, 3000);
      return;
    }

    // Usar el código generado si no se proporcionó uno
    const periodoData = {
      ...nuevoPeriodo,
      codigo: nuevoPeriodo.codigo || codigoGenerado,
    };

    try {
      const response = await fetch("http://localhost:8000/crear-periodo/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(periodoData),
      });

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
    }
  };

  const handleListarPeriodos = async () => {
    try {
      const response = await fetch("http://localhost:8000/listar-periodos/", {
        method: "GET",
        credentials: "include",
      });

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
    setMensajePeriodo("");

    // Validaciones básicas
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

    // Solo realizar las validaciones de fecha si estas se están modificando
    // comparando con las fechas originales del periodo
    const fechasModificadas =
      periodoEdicion.fecha_inicio !== periodoOriginal?.fecha_inicio ||
      periodoEdicion.fecha_fin !== periodoOriginal?.fecha_fin;

    if (fechasModificadas) {
      // Validar que la fecha de fin sea posterior a la fecha de inicio
      if (
        new Date(periodoEdicion.fecha_fin) <=
        new Date(periodoEdicion.fecha_inicio)
      ) {
        setMensajePeriodo(
          "La fecha de fin debe ser posterior a la fecha de inicio"
        );
        setTimeout(() => {
          setMensajePeriodo("");
        }, 3000);
        return;
      }

      // Obtener objetos de fecha para trabajar con ellos
      const fechaInicio = new Date(periodoEdicion.fecha_inicio);
      const fechaFin = new Date(periodoEdicion.fecha_fin);

      // Validar que ambas fechas pertenezcan al mismo año
      if (fechaInicio.getFullYear() !== fechaFin.getFullYear()) {
        setMensajePeriodo(
          "Las fechas de inicio y fin deben pertenecer al mismo año académico"
        );
        setTimeout(() => {
          setMensajePeriodo("");
        }, 3000);
        return;
      }

      // Obtener año de la fecha de inicio
      const añoFecha = fechaInicio.getFullYear();

      // Determinar semestre basado en las fechas
      const semestre =
        fechaInicio.getMonth() < 6 && fechaFin.getMonth() < 6 ? 1 : 2;

      // Generar código que debería tener basado en las fechas
      const codigoGenerado = `${añoFecha}-${semestre}`;

      // Validar código contra el generado según las fechas
      if (periodoEdicion.codigo !== codigoGenerado) {
        setMensajePeriodo(
          `El código debe ser ${codigoGenerado} basado en las fechas proporcionadas`
        );
        setTimeout(() => {
          setMensajePeriodo("");
        }, 3000);
        return;
      }
    }

    try {
      const response = await fetch(
        `http://localhost:8000/detalle-periodo/${periodoEdicion.id}/`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(periodoEdicion),
        }
      );

      const data = await response.json();

      if (response.ok) {
        setMensajePeriodo("Periodo actualizado exitosamente");
        await handleListarPeriodos();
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
    }
  };

  const handleEliminarPeriodo = async (periodo) => {
    const confirmacion = window.confirm(
      `¿Estás seguro de eliminar el periodo ${periodo.codigo} ?`
    );

    if (confirmacion) {
      try {
        const response = await fetch(
          `http://localhost:8000/detalle-periodo/${periodo.id}/`,
          {
            method: "DELETE",
            credentials: "include",
          }
        );

        const data = await response.json();

        if (response.ok) {
          setMensajePeriodo("Periodo eliminado exitosamente");
          await handleListarPeriodos();
        } else {
          setMensajePeriodo(data.mensaje || "Error al eliminar periodo");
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
      }
    }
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
                          className="admin-delete-button"
                          onClick={() => handleEliminarPeriodo(periodoItem)}
                          title="Eliminar Periodo"
                        >
                          🗑️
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
    );
  };

  // Funciones generales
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
    e.stopPropagation(); // Evita que el click cierre el menú inmediatamente
    setShowUserMenu(!showUserMenu);
  };

  const handleCrearUsuario = async (e) => {
    e.preventDefault();
    setMensajeUsuario("");

    // Validar si el usuario seleccionó un subtipo de director cuando es requerido
    if (nuevoUsuario.rol === "Director" && !nuevoUsuario.subtipo_director) {
      setMensajeUsuario("Debe seleccionar un tipo de director");
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
      return;
    }

    // Validar si el usuario seleccionó un subtipo de docente cuando es requerido
    if (nuevoUsuario.rol === "Docente" && !nuevoUsuario.subtipo_docente) {
      setMensajeUsuario("Debe seleccionar un tipo de docente");
      setTimeout(() => {
        setMensajeUsuario("");
      }, 3000);
      return;
    }

    try {
      const response = await fetch("http://localhost:8000/crear-usuario/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(nuevoUsuario),
      });

      const data = await response.json();

      if (response.ok) {
        setMensajeUsuario(
          `Usuario creado exitosamente. Contraseña enviada a ${nuevoUsuario.correo}`
        );
        setNuevoUsuario({
          correo: "",
          nombre_usuario: "",
          rol: "Estudiante",
          subtipo_director: "",
          subtipo_docente: "",
        });
        // Actualizar la lista de usuarios en segundo plano, pero NO cambiar el modo
        fetch("http://localhost:8000/usuarios/", {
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
    }
  };

  const handleListarUsuarios = async () => {
    try {
      const response = await fetch("http://localhost:8000/usuarios/", {
        method: "GET",
        credentials: "include",
      });

      const data = await response.json();

      if (response.ok) {
        // Asegurarse de que cada usuario tenga las propiedades subtipo_director y subtipo_docente
        const usuariosCompletos = data.map((usuario) => ({
          ...usuario,
          subtipo_director: usuario.subtipo_director || "", // Asegura que siempre exista la propiedad
          subtipo_docente: usuario.subtipo_docente || "", // Asegura que siempre exista la propiedad
        }));

        setListaUsuarios(usuariosCompletos);
        setListaUsuariosFiltrada(usuariosCompletos);
        setModoGestionUsuarios("listar");

        // Actualizar los subtipos de directores ya utilizados
        const usados = {};
        usuariosCompletos.forEach((usuario) => {
          if (usuario.rol === "Director" && usuario.subtipo_director) {
            usados[usuario.subtipo_director] = true;
          }
        });
        setSubtiposUsados(usados);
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
      // Validar que sea un archivo Excel
      if (archivo.name.endsWith(".xlsx") || archivo.name.endsWith(".xls")) {
        setArchivoExcel(archivo);
        setMensajeUsuario("");
      } else {
        setMensajeUsuario(
          "Por favor seleccione un archivo Excel (.xlsx o .xls)"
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
        "http://localhost:8000/importar-estudiantes-excel/",
        {
          method: "POST",
          credentials: "include",
          body: formData,
        }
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
        if (modoGestionUsuarios === "listar") {
          await handleListarUsuarios();
        }
      } else {
        setMensajeUsuario(data.mensaje || "Error al importar estudiantes");
      }
    } catch (error) {
      setMensajeUsuario("Error de conexión al importar estudiantes");
      console.error("Error:", error);
    } finally {
      setImportandoEstudiantes(false);
      setTimeout(() => {
        setMensajeUsuario("");
      }, 5000);
    }
  };

  const handleObtenerFormatoExcel = async () => {
    try {
      const response = await fetch(
        "http://localhost:8000/obtener-plantilla-estudiantes/",
        {
          method: "GET",
          credentials: "include",
        }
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
                  )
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

                <button type="submit" className="admin-submit-button">
                  Crear Usuario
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
                  >
                    Guardar Cambios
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

            {mensajeUsuario && (
              <div
                className={`admin-mensaje ${
                  mensajeUsuario.includes("exitosamente")
                    ? "admin-mensaje-exito"
                    : "admin-mensaje-error"
                }`}
              >
                {mensajeUsuario}
              </div>
            )}
            {mostrarResultadoImportacion && renderResultadoImportacion()}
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
                <button type="submit" className="admin-submit-button">
                  Crear Periodo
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
                  >
                    Guardar Cambios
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

            {modoGestionPeriodos === "listar" && renderListaPeriodos()}

            {mensajePeriodo && (
              <div
                className={`admin-mensaje ${
                  mensajePeriodo.includes("exitosamente")
                    ? "admin-mensaje-exito"
                    : "admin-mensaje-error"
                }`}
              >
                {mensajePeriodo}
              </div>
            )}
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
        {/* Barra de navegación unificada con nueva estructura */}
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
            <h1 className="estudiante-welcome-text">
              Bienvenido Administrador
            </h1>
          </div>

          <div className="estudiante-nav-right-combined">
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
              {/* Aquí puedes agregar más opciones de menú según necesites */}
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
          </div>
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

        <div className="admin-footer-bar">
          <img
            src={logoImage}
            alt="Logo Cesmag"
            className="admin-footer-logo"
          />
          <span className="admin-footer-text">
            Todos los derechos son reservados © {new Date().getFullYear()}
          </span>
          <img
            src={centreLogo}
            alt="Logo Central"
            className="admin-footer-logo"
          />
        </div>
      </div>
    </div>
  );
};

export default Administracion;
