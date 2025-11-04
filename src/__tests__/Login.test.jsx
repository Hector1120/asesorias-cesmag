// src/__tests__/Login.test.jsx
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import Login from "../pages/login";

// Mock del contexto de autenticación
jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    login: jest.fn(() => Promise.resolve({ success: true, rol: "Estudiante" })),
    autenticado: false,
    usuario: null,
    cargando: false,
  }),
}));

// ⚡ Mock global de react-router-dom (usa el mock que creamos en __mocks__)
jest.mock("react-router-dom");

describe("Página de Login", () => {
  test("debe renderizar correctamente los campos de correo y contraseña", () => {
    render(<Login />);
    expect(
      screen.getByPlaceholderText("Ingresa tu correo institucional")
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Ingresa tu contraseña")
    ).toBeInTheDocument();
  });

  test("debe permitir escribir en los campos de texto", () => {
    render(<Login />);
    const correoInput = screen.getByPlaceholderText(
      "Ingresa tu correo institucional"
    );
    const contraseñaInput = screen.getByPlaceholderText(
      "Ingresa tu contraseña"
    );

    fireEvent.change(correoInput, { target: { value: "test@cesmag.edu.co" } });
    fireEvent.change(contraseñaInput, { target: { value: "123456" } });

    expect(correoInput.value).toBe("test@cesmag.edu.co");
    expect(contraseñaInput.value).toBe("123456");
  });

  test("debe mostrar botón de iniciar sesión", () => {
    render(<Login />);
    expect(
      screen.getByRole("button", { name: /iniciar sesión/i })
    ).toBeInTheDocument();
  });
});
