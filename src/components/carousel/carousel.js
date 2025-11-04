"use client";
import React from "react";
import Slider from "react-slick";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
import "./carousel.css";

const images = [
  { id: 1, src: "/images/1.png" },
  { id: 2, src: "/images/2.png" },
  { id: 3, src: "/images/3.png" },
  { id: 4, src: "/images/4.png" },
  { id: 5, src: "/images/5.png" },
  { id: 6, src: "/images/6.png" },
];

// Información de asesoría académica
const academicInfo = [
  {
    id: 1,
    title: "Asesoría Académica en Ingeniería de Sistemas",
    description:
      "La asesoría académica en el programa de Ingeniería de Sistemas de la Universidad CESMAG es fundamental para fortalecer el proceso formativo de los estudiantes. A través de un acompañamiento cercano, se orienta en la comprensión de conceptos clave, el desarrollo de proyectos y la resolución de dificultades académicas, favoreciendo el rendimiento y la permanencia estudiantil.",
    image: "/images/asesoria3.png", // Reemplaza con tu imagen
  },
  {
    id: 2,
    title: "Importancia del Acompañamiento Académico",
    description:
      "En Ingeniería de Sistemas, las asesorías permiten consolidar conocimientos prácticos y teóricos, impulsando la participación en proyectos de innovación tecnológica y el desarrollo de competencias profesionales. Este espacio garantiza que los estudiantes cuenten con apoyo constante, mejorando su desempeño académico y su preparación para los retos del sector tecnológico.",
    image: "/images/asesoria4.png", // Reemplaza con tu imagen
  },
];


function Carousel() {
  const settings = {
    dots: true,
    infinite: true,
    speed: 800,
    slidesToShow: 1,
    slidesToScroll: 1,
    autoplay: true,
    autoplaySpeed: 4000,
    fade: true,
    cssEase: "cubic-bezier(0.4, 0, 0.2, 1)",
    pauseOnHover: true,
    pauseOnFocus: true,
    accessibility: true,
  };

  return (
    <div className="carousel-wrapper">
      {/* Carousel principal */}
      <div className="carousel-container">
        <Slider {...settings}>
          {images.map((image) => (
            <div key={image.id} className="carousel-slide">
              <img
                src={image.src}
                alt={`Slide ${image.id}`}
                className="carousel-image"
                loading="lazy"
              />
            </div>
          ))}
        </Slider>
      </div>

      {/* Sección de información académica */}
      <div className="info-section">
        <h2 className="section-title">Asesoría Académica</h2>
        <p className="section-subtitle">
          Descubre cómo nuestros servicios pueden transformar tu experiencia
          educativa
        </p>

        <div className="info-grid">
          {academicInfo.map((info, index) => (
            <div
              key={info.id}
              className={`info-card ${
                index % 2 === 0 ? "layout-image-first" : "layout-text-first"
              }`}
            >
              {/* Si es par → primero imagen, luego texto */}
              {index % 2 === 0 ? (
                <>
                  <img
                    src={info.image}
                    alt={info.title}
                    className="info-image"
                    loading="lazy"
                  />
                  <div className="info-content">
                    <h3 className="info-title">{info.title}</h3>
                    <p className="info-description">{info.description}</p>
                  </div>
                </>
              ) : (
                <>
                  <div className="info-content">
                    <h3 className="info-title">{info.title}</h3>
                    <p className="info-description">{info.description}</p>
                  </div>
                  <img
                    src={info.image}
                    alt={info.title}
                    className="info-image"
                    loading="lazy"
                  />
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default Carousel;