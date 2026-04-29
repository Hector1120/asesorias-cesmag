import React, { useState, useEffect } from "react";
import "../styles/VisualizeHorario.css";
import ReactDOM from "react-dom";
import { AlarmClockPlus, AlarmClock } from "lucide-react";

const VisualizarHorario = () => {
  const [bloques, setBloques] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [view, setView] = useState("week");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [horarioSeleccionado, setHorarioSeleccionado] = useState(null);
  const [modoEdicion, setModoEdicion] = useState(false);
  const [permisoEditar, setPermisoEditar] = useState(false);
  const [permisoEliminar, setPermisoEliminar] = useState(false);
  const [scrollPosition, setScrollPosition] = useState(0);
  const [periodo, setPeriodo] = useState("");
  const [fechaInicioPeriodo, setFechaInicioPeriodo] = useState("");
  const [fechaFinPeriodo, setFechaFinPeriodo] = useState("");
  const [lugar, setLugar] = useState("");
  const [horariosAdicionales, setHorariosAdicionales] = useState([]);
  const [motivo, setMotivo] = useState("");
  const [tipoHorario, setTipoHorario] = useState("");
  const [dia, setDia] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFin, setHoraFin] = useState("");
  const [fecha, setFecha] = useState("");
  const [isModalClosing, setIsModalClosing] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Detectar si es dispositivo móvil
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const fetchHorarios = async () => {
    try {
      setLoading(true);

      const responseRegulares = await fetch(
        "https://api.academicadvising.online/obtener-horarios/",
        {
          method: "GET",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
        }
      );

      const responseAdicionales = await fetch(
        "https://api.academicadvising.online/obtener-horarios-adicionales/",
        {
          method: "GET",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
        }
      );

      if (!responseRegulares.ok && !responseAdicionales.ok) {
        throw new Error("Error al cargar los horarios");
      }

      let bloquesRegulares = [];
      let bloquesAdicionales = [];

      if (responseRegulares.ok) {
        const dataRegulares = await responseRegulares.json();
        bloquesRegulares = (dataRegulares.bloques || []).map((bloque) => ({
          ...bloque,
          tipo: "regular",
        }));
      }

      if (responseAdicionales.ok) {
        const dataAdicionales = await responseAdicionales.json();
        bloquesAdicionales = (dataAdicionales.horarios_adicionales || []).map(
          (bloque) => ({
            horario_id: bloque.horario_id,
            bloque_id: bloque.bloque_id,
            dia: bloque.dia,
            fecha: bloque.fecha,
            hora_inicio: bloque.hora_inicio,
            hora_fin: bloque.hora_fin,
            lugar: bloque.lugar,
            motivo: bloque.motivo,
            tipo: "adicional",
          })
        );
      }

      const todosBloques = [...bloquesRegulares, ...bloquesAdicionales];
      setBloques(todosBloques);
      setLoading(false);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  const showSuccessNotification = (message) => {
    const successNotification = document.createElement("div");
    successNotification.className =
      "docente-visualizar-horario-success-notification";
    successNotification.textContent = `✓ ${message}`;
    document.body.appendChild(successNotification);
    setTimeout(() => {
      if (document.body.contains(successNotification)) {
        document.body.removeChild(successNotification);
      }
    }, 3000);
  };

  const handleEditarHorarioAdicional = async (e) => {
    e.preventDefault();

    if (!validateTimeInterval(horaInicio, horaFin)) {
      alert(
        "El intervalo de tiempo debe ser múltiplo de 15 minutos y mínimo 15 minutos"
      );
      return;
    }

    if (!fecha) {
      alert("Debe seleccionar una fecha");
      return;
    }

    if (!lugar.trim()) {
      alert("El lugar de encuentro es obligatorio");
      return;
    }

    const hoy = new Date();
    const [anioF, mesF, diaF] = fecha.split("-").map(Number);
    const esHoy =
      anioF === hoy.getFullYear() &&
      mesF === hoy.getMonth() + 1 &&
      diaF === hoy.getDate();
    if (esHoy && horaInicio) {
      const [hiH, hiM] = horaInicio.split(":").map(Number);
      const inicioEnMinutos = hiH * 60 + hiM;
      const ahoraEnMinutos = hoy.getHours() * 60 + hoy.getMinutes();
      if (inicioEnMinutos <= ahoraEnMinutos) {
        alert(
          "No puedes editar el horario con una hora de inicio que ya pasó en el día de hoy."
        );
        return;
      }
    }

    try {
      const response = await fetch(
        "https://api.academicadvising.online/editar-horario-adicional/",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            horario_id: horarioSeleccionado.horario_id,
            dia,
            fecha,
            hora_inicio: horaInicio,
            hora_fin: horaFin,
            lugar: lugar.trim(),
            motivo: motivo.trim(),
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.mensaje || "Error al editar el horario adicional"
        );
      }

      closeModalWithAnimation();
      fetchHorarios();
      showSuccessNotification("Horario adicional editado con éxito");
    } catch (error) {
      alert(error.message);
    }
  };

  const handleEliminarHorarioAdicional = async (horarioId) => {
    if (
      !window.confirm("¿Está seguro que desea eliminar este horario adicional?")
    )
      return;

    try {
      const response = await fetch(
        "https://api.academicadvising.online/eliminar-horario-adicional/",
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ horario_id: horarioId }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.mensaje || "Error al eliminar el horario adicional"
        );
      }

      closeModalWithAnimation();
      fetchHorarios();
      showSuccessNotification("Horario adicional eliminado con éxito");
    } catch (error) {
      alert(error.message);
    }
  };

  useEffect(() => {
    fetchHorarios();
    return () => {
      enableScroll();
    };
  }, []);

  const disableScroll = () => {
    setScrollPosition(window.pageYOffset);
    document.body.classList.add("no-scroll");
    document.body.style.position = "fixed";
    document.body.style.top = `-${window.pageYOffset}px`;
    document.body.style.width = "100%";
  };

  const enableScroll = () => {
    document.body.classList.remove("no-scroll");
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.width = "";
    window.scrollTo(0, scrollPosition);
  };

  const obtenerPeriodoVigente = async () => {
    try {
      const response = await fetch("https://api.academicadvising.online/periodo-vigente/", {
        credentials: "include",
      });
      if (!response.ok)
        throw new Error("No se pudo obtener el periodo vigente");
      const data = await response.json();
      setPeriodo(data.codigo);
      setFechaInicioPeriodo(data.fecha_inicio);
      setFechaFinPeriodo(data.fecha_fin);
    } catch (error) {
      console.error("Error al obtener el periodo vigente:", error);
    }
  };

  useEffect(() => {
    obtenerPeriodoVigente();
  }, []);

  const validateTimeInterval = (start, end) => {
    if (!start || !end) return true;
    const [startHour, startMinute] = start.split(":").map(Number);
    const [endHour, endMinute] = end.split(":").map(Number);
    const startMinutes = startHour * 60 + startMinute;
    const endMinutes = endHour * 60 + endMinute;
    const diffMinutes = endMinutes - startMinutes;
    return diffMinutes >= 15 && diffMinutes % 15 === 0;
  };

  const verificarPermisosHorario = async (horarioId) => {
    try {
      const response = await fetch(
        `https://api.academicadvising.online/verificar-permisos-horario/${horarioId}/`,
        { method: "GET", credentials: "include" }
      );
      if (!response.ok) throw new Error("Error al verificar permisos");
      const data = await response.json();
      setPermisoEditar(data.puede_editar);
      setPermisoEliminar(data.puede_eliminar);
    } catch (error) {
      console.error("Error al verificar permisos:", error);
      setPermisoEditar(false);
      setPermisoEliminar(false);
    }
  };

  const closeModalWithAnimation = () => {
    setIsModalClosing(true);
    setTimeout(() => {
      setModoEdicion(false);
      setHorarioSeleccionado(null);
      setIsModalClosing(false);
      document.body.style.overflow = "";
    }, 300);
  };

  const handleEditarHorario = async (e) => {
    e.preventDefault();

    if (permisoEditar) {
      if (!validateTimeInterval(horaInicio, horaFin)) {
        alert(
          "El intervalo de tiempo debe ser múltiplo de 15 minutos y mínimo 15 minutos"
        );
        return;
      }
      if (!fecha) {
        alert("Debe seleccionar una fecha");
        return;
      }
      const hoy = new Date();
      const [anioF, mesF, diaF] = fecha.split("-").map(Number);
      const esHoy =
        anioF === hoy.getFullYear() &&
        mesF === hoy.getMonth() + 1 &&
        diaF === hoy.getDate();
      if (esHoy && horaInicio) {
        const [hiH, hiM] = horaInicio.split(":").map(Number);
        const inicioEnMinutos = hiH * 60 + hiM;
        const ahoraEnMinutos = hoy.getHours() * 60 + hoy.getMinutes();
        if (inicioEnMinutos <= ahoraEnMinutos) {
          alert(
            "No puedes editar el horario con una hora de inicio que ya pasó en el día de hoy."
          );
          return;
        }
      }
    }

    if (!lugar.trim()) {
      alert("El lugar de encuentro es obligatorio");
      return;
    }

    try {
      const response = await fetch("https://api.academicadvising.online/editar-horario/", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          horario_id: horarioSeleccionado.horario_id,
          dia,
          fecha,
          hora_inicio: horaInicio,
          hora_fin: horaFin,
          lugar: lugar.trim(),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.mensaje || "Error al editar el horario");
      }

      closeModalWithAnimation();
      fetchHorarios();
      showSuccessNotification("Horario editado con éxito");
    } catch (error) {
      alert(error.message);
    }
  };

  const handleEliminarHorario = async (horarioId) => {
    if (!window.confirm("¿Está seguro que desea eliminar este horario?"))
      return;

    try {
      const response = await fetch("https://api.academicadvising.online/eliminar-horario/", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ horario_id: horarioId }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.mensaje || "Error al eliminar el horario");
      }

      closeModalWithAnimation();
      fetchHorarios();
      showSuccessNotification("Horario eliminado con éxito");
    } catch (error) {
      alert(error.message);
    }
  };

  const getColorClass = (id, tipo) => {
    const colorIndex = parseInt(id) % 7;
    return `bloque-color-${colorIndex} ${tipo === "adicional" ? "bloque-adicional" : "bloque-regular"}`;
  };

  const abrirEdicion = (bloque) => {
    const navbarHeight = 60;
    if (window.scrollY < navbarHeight) {
      window.scrollTo({ top: navbarHeight, behavior: "instant" });
    }

    setTimeout(() => {
      const bloquesDelHorario = bloques.filter(
        (b) => b.horario_id === bloque.horario_id && b.tipo === bloque.tipo
      );

      const horaInicioCompleta = bloquesDelHorario.reduce(
        (min, b) => (b.hora_inicio < min ? b.hora_inicio : min),
        bloquesDelHorario[0].hora_inicio
      );

      const horaFinCompleta = bloquesDelHorario.reduce(
        (max, b) => (b.hora_fin > max ? b.hora_fin : max),
        bloquesDelHorario[0].hora_fin
      );

      setHorarioSeleccionado(bloque);
      setDia(bloque.dia);
      setHoraInicio(horaInicioCompleta.substring(0, 5));
      setHoraFin(horaFinCompleta.substring(0, 5));
      setFecha(bloque.fecha);
      setLugar(bloque.lugar);
      setTipoHorario(bloque.tipo);

      if (bloque.tipo === "adicional") {
        setMotivo(bloque.motivo || "");
      } else {
        setMotivo("");
        verificarPermisosHorario(bloque.horario_id);
      }

      setModoEdicion(true);
      document.body.style.overflow = "hidden";
    }, 10);
  };

  const cancelarEdicion = () => {
    closeModalWithAnimation();
  };

  const getWeekDays = () => {
    const days = [];
    const startOfWeek = new Date(currentDate);
    const day = startOfWeek.getDay();
    const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1);
    startOfWeek.setDate(diff);

    for (let i = 0; i < 5; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      days.push(d);
    }
    return days;
  };

  const getHours = () => {
    const hours = [];
    for (let hour = 7; hour <= 20; hour++) {
      hours.push(`${hour.toString().padStart(2, "0")}:00`);
      if (hour < 20) {
        hours.push(`${hour.toString().padStart(2, "0")}:30`);
      }
    }
    return hours;
  };

  const formatDate = (date) => {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const day = date.getDate().toString().padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const formatDayMonth = (date) => {
    const options = { day: "numeric", month: "short" };
    return date.toLocaleDateString("es-ES", options);
  };

  const getDayName = (date) => {
    const days = [
      "Domingo",
      "Lunes",
      "Martes",
      "Miércoles",
      "Jueves",
      "Viernes",
      "Sábado",
    ];
    return days[date.getDay()];
  };

  const calculateBlockHeightStyle = (bloque) => {
    const [bloqueHoraInicioH, bloqueHoraInicioM] = bloque.hora_inicio
      .split(":")
      .map(Number);
    const [bloqueHoraFinH, bloqueHoraFinM] = bloque.hora_fin
      .split(":")
      .map(Number);
    const bloqueInicioMinutos = bloqueHoraInicioH * 60 + bloqueHoraInicioM;
    const bloqueFinMinutos = bloqueHoraFinH * 60 + bloqueHoraFinM;
    const duracionMinutos = bloqueFinMinutos - bloqueInicioMinutos;
    const PX_PER_MIN = 6;
    const height = duracionMinutos * PX_PER_MIN;
    return { height: `${height}px`, minHeight: `${height}px` };
  };

  const getBloqueEnHora = (date, hour) => {
    const formattedDate = formatDate(date);
    const [hourPart, minutePart] = hour.split(":").map(Number);
    const cellTimeMinutes = hourPart * 60 + minutePart;
    const cellEndTimeMinutes = cellTimeMinutes + 30;

    const bloquesRegulares = [];
    const bloquesAdicionales = [];

    bloques.forEach((bloque) => {
      if (bloque.fecha !== formattedDate) return;
      const [bloqueHoraInicioH, bloqueHoraInicioM] = bloque.hora_inicio
        .split(":")
        .map(Number);
      const bloqueInicioMinutos = bloqueHoraInicioH * 60 + bloqueHoraInicioM;
      const comienzaEnEstaCelda =
        bloqueInicioMinutos >= cellTimeMinutes &&
        bloqueInicioMinutos < cellEndTimeMinutes;
      if (!comienzaEnEstaCelda) return;

      if (bloque.tipo === "adicional") {
        bloquesAdicionales.push(bloque);
      } else {
        bloquesRegulares.push(bloque);
      }
    });

    if (bloquesAdicionales.length > 0) {
      const bloquesRegularesSinConflicto = bloquesRegulares.filter(
        (regular) => {
          const [rIH, rIM] = regular.hora_inicio.split(":").map(Number);
          const [rFH, rFM] = regular.hora_fin.split(":").map(Number);
          const regularInicio = rIH * 60 + rIM;
          const regularFin = rFH * 60 + rFM;

          return !bloquesAdicionales.some((adicional) => {
            const [aIH, aIM] = adicional.hora_inicio.split(":").map(Number);
            const [aFH, aFM] = adicional.hora_fin.split(":").map(Number);
            const adicionalInicio = aIH * 60 + aIM;
            const adicionalFin = aFH * 60 + aFM;
            return regularInicio < adicionalFin && regularFin > adicionalInicio;
          });
        }
      );

      return [...bloquesRegularesSinConflicto, ...bloquesAdicionales];
    }

    return bloquesRegulares;
  };

  const prevWeek = () => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() - 7);
    setCurrentDate(newDate);
  };

  const nextWeek = () => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + 7);
    setCurrentDate(newDate);
  };

  const goToToday = () => {
    setCurrentDate(new Date());
  };

  useEffect(() => {
    const handleKeydown = (event) => {
      if (event.key === "ArrowLeft") prevWeek();
      else if (event.key === "ArrowRight") nextWeek();
    };
    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [currentDate]);

  const getDayOfWeekFromDate = (dateString) => {
    const [year, month, day] = dateString.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getDay();
  };

  const formatearHora = (hora) => {
    if (!hora) return "";
    const [horaStr, minutosStr] = hora.split(":");
    let horas = parseInt(horaStr, 10);
    const minutos = minutosStr || "00";
    const ampm = horas >= 12 ? "pm" : "am";
    horas = horas % 12;
    horas = horas ? horas : 12;
    return `${horas}:${minutos} ${ampm}`;
  };

  const handleFechaChange = async (e) => {
  const newFecha = e.target.value;
  if (!newFecha) return;

  // Validar fin de semana
  const diaSemana = new Date(newFecha + "T00:00:00").getDay();
  if (diaSemana === 0 || diaSemana === 6) {
    alert("Solo se pueden seleccionar fechas de lunes a viernes.");
    return;
  }

  // Validar festivo
  const año = parseInt(newFecha.split("-")[0], 10);
  const festivos = await obtenerFestivosColombiaFrontend(año);
  if (festivos.has(newFecha)) {
    const [y, m, d] = newFecha.split("-");
    alert(`El ${d}/${m}/${y} es día festivo en Colombia. No se pueden editar horarios en días festivos.`);
    return;
  }

  setFecha(newFecha);
  const dayIndex = getDayOfWeekFromDate(newFecha);
  const days = ["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];
  setDia(days[dayIndex]);
};

  const obtenerFestivosColombiaFrontend = async (año) => {
  try {
    const res = await fetch(
      `https://date.nager.at/api/v3/PublicHolidays/${año}/CO`
    );
    if (!res.ok) return new Set();
    const data = await res.json();
    return new Set(data.map((f) => f.date));
  } catch {
    return new Set();
  }
};

  // ============================================================
  // VISTA DE LISTA PARA MÓVILES
  // ============================================================
  const renderMobileListView = () => {
    const weekDays = getWeekDays();
    
    // Agrupar bloques por día
    const bloquesPorDia = weekDays.map((day) => {
      const fechaFormateada = formatDate(day);
      const bloquesDelDia = bloques.filter(b => b.fecha === fechaFormateada);
      // Ordenar por hora de inicio
      bloquesDelDia.sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
      return {
        fecha: day,
        fechaStr: fechaFormateada,
        bloques: bloquesDelDia
      };
    });

    return (
      <div className="docente-visualizar-horario-mobile-list">
        {bloquesPorDia.map((dia, idx) => (
          <div key={idx} className="docente-visualizar-horario-mobile-day-card">
            <div className="docente-visualizar-horario-mobile-day-header">
              <div className="docente-visualizar-horario-mobile-day-name">
                {getDayName(dia.fecha)}
              </div>
              <div className="docente-visualizar-horario-mobile-day-date">
                {formatDayMonth(dia.fecha)}
              </div>
              <div className="docente-visualizar-horario-mobile-day-count">
                {dia.bloques.length} bloque(s)
              </div>
            </div>
            <div className="docente-visualizar-horario-mobile-day-content">
              {dia.bloques.length > 0 ? (
                dia.bloques.map((bloque, bloqueIdx) => {
                  const colorClass = getColorClass(bloque.horario_id, bloque.tipo);
                  return (
                    <div
                      key={bloqueIdx}
                      className={`docente-visualizar-horario-mobile-bloque ${colorClass}`}
                      onClick={() => abrirEdicion(bloque)}
                    >
                      <div className="docente-visualizar-horario-mobile-bloque-time">
                        {formatearHora(bloque.hora_inicio.substring(0, 5))} - {formatearHora(bloque.hora_fin.substring(0, 5))}
                        {bloque.tipo === "adicional" ? (
                          <AlarmClockPlus size={14} className="adicional-icon" />
                        ) : (
                          <AlarmClock size={14} className="regular-icon" />
                        )}
                      </div>
                      <div className="docente-visualizar-horario-mobile-bloque-periodo">
                        {periodo}
                      </div>
                      {bloque.lugar && (
                        <div className="docente-visualizar-horario-mobile-bloque-lugar">
                          📍 {bloque.lugar}
                        </div>
                      )}
                      {bloque.tipo === "adicional" && bloque.motivo && (
                        <div className="docente-visualizar-horario-mobile-bloque-motivo">
                          💡 {bloque.motivo}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="docente-visualizar-horario-mobile-empty">
                  Sin horarios registrados
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  };

  // ============================================================
  // VISTA DE CALENDARIO PARA ESCRITORIO (original con wrapper)
  // ============================================================
  const renderWeekView = () => {
    const weekDays = getWeekDays();
    const hours = getHours();

    return (
      <div className="docente-visualizar-horario-calendario-wrapper">
        <div className="docente-visualizar-horario-calendario-container">
          <div className="docente-visualizar-horario-calendario-header">
            <div className="docente-visualizar-horario-calendario-hora-cell"></div>
            {weekDays.map((day, index) => (
              <div
                key={index}
                className="docente-visualizar-horario-calendario-day-header"
              >
                <div className="docente-visualizar-horario-day-name">
                  {getDayName(day)}
                </div>
                <div className="docente-visualizar-horario-day-date">
                  {formatDayMonth(day)}
                </div>
              </div>
            ))}
          </div>
          <div className="docente-visualizar-horario-calendario-body">
            {hours.map((hour, hourIndex) => (
              <div
                key={hourIndex}
                className="docente-visualizar-horario-calendario-row"
              >
                <div className="docente-visualizar-horario-calendario-hora-cell">
                  {formatearHora(hour)}
                </div>
                {weekDays.map((day, dayIndex) => {
                  const bloquesEnHora = getBloqueEnHora(day, hour);
                  return (
                    <div
                      key={dayIndex}
                      className="docente-visualizar-horario-calendario-cell"
                    >
                      {bloquesEnHora.map((bloque, bloqueIndex) => {
                        const heightStyle = calculateBlockHeightStyle(bloque);
                        const colorClass = getColorClass(
                          bloque.horario_id,
                          bloque.tipo
                        );
                        return (
                          <div
                            key={bloqueIndex}
                            className={`docente-visualizar-horario-bloque-horario ${colorClass}`}
                            style={heightStyle}
                            onClick={() => abrirEdicion(bloque)}
                          >
                            <div className="docente-visualizar-horario-bloque-content">
                              <div className="docente-visualizar-horario-bloque-header">
                                <span className="docente-visualizar-horario-bloque-hora">
                                  {formatearHora(
                                    bloque.hora_inicio.substring(0, 5)
                                  )}{" "}
                                  -{" "}
                                  {formatearHora(bloque.hora_fin.substring(0, 5))}
                                </span>
                                {bloque.tipo === "adicional" ? (
                                  <AlarmClockPlus
                                    className="docente-visualizar-horario-bloque-tipo-icon adicional-icon"
                                    size={16}
                                    strokeWidth={2.2}
                                    title="Horario adicional"
                                  />
                                ) : (
                                  <AlarmClock
                                    className="docente-visualizar-horario-bloque-tipo-icon regular-icon"
                                    size={16}
                                    strokeWidth={2.2}
                                    title="Horario regular obligatorio"
                                  />
                                )}
                              </div>
                              <span className="docente-visualizar-horario-bloque-periodo">
                                {periodo}
                              </span>
                              {bloque.lugar && (
                                <span className="docente-visualizar-horario-bloque-lugar">
                                  📍 {bloque.lugar}
                                </span>
                              )}
                              {bloque.tipo === "adicional" && bloque.motivo && (
                                <span className="docente-visualizar-horario-bloque-motivo">
                                  💡 {bloque.motivo.substring(0, 20)}...
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderFormularioEdicion = () => {
    if (!horarioSeleccionado) return null;

    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, "0");
    const diaActual = String(hoy.getDate()).padStart(2, "0");
    const fechaMinima = `${anio}-${mes}-${diaActual}`;
    const fechaMaxima = fechaFinPeriodo;

    const esHorarioAdicional = tipoHorario === "adicional";
    const soloLugarEditable = !esHorarioAdicional && !permisoEditar;

    return ReactDOM.createPortal(
      <div className="docente-visualizar-horario-modal-overlay">
        <div
          className={`docente-visualizar-horario-modal-content ${
            isModalClosing ? "docente-visualizar-horario-modal-closing" : ""
          }`}
        >
          <h3>Editar Horario {esHorarioAdicional ? "Adicional" : "Regular"}</h3>

          <form
            onSubmit={
              esHorarioAdicional
                ? handleEditarHorarioAdicional
                : handleEditarHorario
            }
          >
            {soloLugarEditable && (
              <p className="docente-visualizar-horario-permiso-mensaje">
                No tiene permisos para modificar el horario (fecha y hora). Solo puede actualizar el lugar de encuentro.
              </p>
            )}

            <div className="docente-visualizar-horario-form-group">
              <label>Fecha:</label>
              <input
                type="date"
                value={fecha}
                onChange={handleFechaChange}
                disabled={soloLugarEditable}
                min={fechaMinima}
                max={fechaMaxima}
              />
            </div>

            <div className="docente-visualizar-horario-form-group">
              <label>Día de la semana:</label>
              <input
                type="text"
                value={dia}
                readOnly
                disabled={true}
                className="docente-visualizar-horario-readonly-field"
              />
              <small className="docente-visualizar-horario-form-hint">
                El día se establece automáticamente según la fecha seleccionada
              </small>
            </div>

            <div className="docente-visualizar-horario-form-time-row">
              <div className="docente-visualizar-horario-form-group">
                <label>Hora Inicio:</label>
                <input
                  type="time"
                  value={horaInicio}
                  onChange={(e) => setHoraInicio(e.target.value)}
                  min="07:00"
                  max="20:00"
                  step="900"
                  disabled={soloLugarEditable}
                />
                <small className="docente-visualizar-horario-form-hint">
                  Formato: HH:MM (intervalos de 15 minutos)
                </small>
              </div>

              <div className="docente-visualizar-horario-form-group">
                <label>Hora Fin:</label>
                <input
                  type="time"
                  value={horaFin}
                  onChange={(e) => setHoraFin(e.target.value)}
                  min="07:15"
                  max="20:00"
                  step="900"
                  disabled={soloLugarEditable}
                />
                <small className="docente-visualizar-horario-form-hint">
                  Formato: HH:MM (intervalos de 15 minutos)
                </small>
              </div>
            </div>

            <div className="docente-visualizar-horario-form-group">
              <label>Lugar:</label>
              <input
                type="text"
                value={lugar}
                onChange={(e) => setLugar(e.target.value)}
                placeholder="Ej: Oficina 301, Bloque C"
                required
              />
              <small className="docente-visualizar-horario-form-hint">
                Este campo siempre se puede editar si no hay asesorías registradas
              </small>
            </div>

            {esHorarioAdicional && (
              <div className="docente-visualizar-horario-form-group">
                <label>Motivo (Opcional):</label>
                <textarea
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Ej: Asesoría adicional por examen final"
                  rows={3}
                  className="docente-visualizar-horario-textarea"
                />
                <small className="docente-visualizar-horario-form-hint">
                  Puedes agregar una descripción del motivo de este horario
                  adicional
                </small>
              </div>
            )}

            <div className="docente-visualizar-horario-form-actions">
              <button
                type="submit"
                className="docente-visualizar-horario-btn-primary"
                title={
                  soloLugarEditable
                    ? "Solo se guardará el lugar de encuentro"
                    : "Guardar todos los cambios"
                }
              >
                {soloLugarEditable ? "Guardar Lugar" : "Guardar Cambios"}
              </button>

              {(esHorarioAdicional || permisoEliminar) && (
                <button
                  type="button"
                  className="docente-visualizar-horario-btn-danger"
                  onClick={() =>
                    esHorarioAdicional
                      ? handleEliminarHorarioAdicional(
                          horarioSeleccionado.horario_id
                        )
                      : handleEliminarHorario(horarioSeleccionado.horario_id)
                  }
                >
                  Eliminar Horario
                </button>
              )}

              <button
                type="button"
                className="docente-visualizar-horario-btn-secondary"
                onClick={cancelarEdicion}
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      </div>,
      document.body
    );
  };

  return (
    <div className="docente-visualizar-horario-visualizar-horario-container">
      <div className="docente-visualizar-horario-horario-controles">
        <div className="docente-visualizar-horario-horario-title">
          <h2>Visualizar Horario</h2>
          <div className="docente-visualizar-horario-periodo-badge">
            {periodo || "Cargando..."}
          </div>
          <p>
            <span className="docente-visualizar-horario-fechas-label">
              Fechas:
            </span>{" "}
            <span className="docente-visualizar-horario-periodo-dates">
              {fechaInicioPeriodo && fechaFinPeriodo
                ? `${new Date(fechaInicioPeriodo).toLocaleDateString("es-ES", { timeZone: "UTC" })} - ${new Date(fechaFinPeriodo).toLocaleDateString("es-ES", { timeZone: "UTC" })}`
                : "Cargando fechas..."}
            </span>
          </p>
        </div>
        <div className="docente-visualizar-horario-horario-navegacion">
          <button
            onClick={prevWeek}
            className="docente-visualizar-horario-nav-button"
          >
            <span>&#10094;</span> Semana Anterior
          </button>
          <button
            onClick={goToToday}
            className="docente-visualizar-horario-nav-button today-button"
          >
            Hoy
          </button>
          <button
            onClick={nextWeek}
            className="docente-visualizar-horario-nav-button"
          >
            Semana Siguiente <span>&#10095;</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="docente-visualizar-horario-loading-container">
          <div className="docente-visualizar-horario-loading-spinner"></div>
          <p>Cargando horarios...</p>
        </div>
      ) : error ? (
        <div className="docente-visualizar-horario-error-message">
          <p>{error}</p>
          <p>Por favor intenta de nuevo más tarde.</p>
        </div>
      ) : bloques.length === 0 ? (
        <div className="docente-visualizar-horario-no-horarios-message">
          <p>No se encontraron horarios registrados para este periodo.</p>
          <p>
            Puedes registrar nuevos horarios en la sección "Registrar Horario".
          </p>
        </div>
      ) : isMobile ? (
        renderMobileListView()
      ) : (
        renderWeekView()
      )}

      {modoEdicion && renderFormularioEdicion()}
    </div>
  );
};

export default VisualizarHorario;