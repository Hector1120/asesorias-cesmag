import React from "react";
import "./HeroInicio.css";
import {
  Clock,
  BookOpen,
  Star,
  UserCheck,
  CalendarCheck,
  TrendingUp,
} from "lucide-react";
import logoCesmag from "../../assets/logo_cesmag2.png";

const beneficios = [
  {
    icono: <CalendarCheck size={36} strokeWidth={1.8} />,
    titulo: "Agendamiento flexible",
    descripcion:
      "Solicita asesorías en el horario que prefieras según la disponibilidad del docente. Puedes elegir el momento que mejor se adapte a tu tiempo.",
  },
  {
    icono: <Clock size={36} strokeWidth={1.8} />,
    titulo: "Bloques de asesoría",
    descripcion:
      "Las asesorías se organizan en bloques de 15 minutos. Puedes seleccionar uno o varios bloques consecutivos según el tiempo que necesites.",
  },
  {
    icono: <BookOpen size={36} strokeWidth={1.8} />,
    titulo: "Asesorías personalizadas",
    descripcion:
      "Elige el docente que desees y selecciona cualquier asignatura, incluso de otros semestres. Consulta y gestiona tus asesorías en cualquier momento.",
  },
];


const HeroInicio = ({
  onSolicitarAsesoria,
  perteneceAlPeriodo,
  mensajePeriodo,
  setMensajeError,
}) => {
  const handleClick = () => {
    if (perteneceAlPeriodo) {
      onSolicitarAsesoria();
    } else {
      setMensajeError(
        mensajePeriodo ||
          "No puedes solicitar asesorías porque no estás inscrito en el periodo académico activo."
      );
    }
  };

  return (
    <div className="hero-wrapper">
      {/* ── Sección imagen ── */}
      <div className="hero-container">
        <img
          src="/images/imagen_principal.png"
          alt="Fondo principal"
          className="hero-imagen"
        />
        <div className="hero-overlay"></div>
        {/* Logo del lado derecho centrado */}
        <div className="hero-logo-container">
          <img 
            src={logoCesmag}
            alt="Logo CESMAG"
            className="hero-logo"
          />
        </div>
        <div className="hero-contenido">
          <h1 className="hero-titulo">
            Agenda tu<br />
            asesoría<br />
            académica<br />
            en línea
          </h1>
          <p className="hero-subtitulo">
            Programa tu sesión de forma rápida y sencilla.
          </p>
          <button
            className={`hero-boton ${
              !perteneceAlPeriodo ? "hero-boton-disabled" : ""
            }`}
            onClick={handleClick}
          >
            Solicitar Asesoría
          </button>
        </div>
      </div>

      {/* ── Sección beneficios ── */}
      <div className="hero-beneficios-section">
        <div className="hero-beneficios-grid">
          {beneficios.map((b, i) => (
            <div key={i} className="hero-beneficio-card">
              <div className="hero-beneficio-icono">{b.icono}</div>
              <h3 className="hero-beneficio-titulo">{b.titulo}</h3>
              <p className="hero-beneficio-desc">{b.descripcion}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default HeroInicio;