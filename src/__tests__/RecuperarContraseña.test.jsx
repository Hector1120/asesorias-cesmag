// src/__tests__/RecuperarContraseña.test.jsx
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import RecuperarContraseña from "../pages/RecuperarContraseña";

// ✅ Mock del contexto de autenticación
jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    autenticado: false,
    usuario: null,
    cargando: false,
  }),
}));

// ✅ Mock global de react-router-dom (idéntico al del test de Login)
jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn(),
}));

describe("Página de Recuperar Contraseña", () => {
  test("debe renderizar el campo de correo", () => {
    render(<RecuperarContraseña />);
    const correoInput = screen.getByPlaceholderText(
      "Ingresa tu correo institucional"
    );
    expect(correoInput).toBeInTheDocument();
  });

  test("debe permitir escribir en el campo de correo", () => {
    render(<RecuperarContraseña />);
    const correoInput = screen.getByPlaceholderText(
      "Ingresa tu correo institucional"
    );

    fireEvent.change(correoInput, { target: { value: "test@cesmag.edu.co" } });
    expect(correoInput.value).toBe("test@cesmag.edu.co");
  });

  test("debe mostrar el botón de Recuperar Contraseña", () => {
    render(<RecuperarContraseña />);
    expect(
      screen.getByRole("button", { name: /recuperar contraseña/i })
    ).toBeInTheDocument();
  });
});
