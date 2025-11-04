import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import CambiarClave from "../pages/CambiarClave";

beforeEach(() => {
  jest.clearAllMocks();
});

describe("Página Cambiar Contraseña", () => {
  test("debe renderizar los campos de contraseña actual, nueva y confirmación", () => {
    render(<CambiarClave />);
    expect(screen.getByPlaceholderText("Ingresa tu contraseña actual")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Ingresa tu nueva contraseña")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Confirma tu nueva contraseña")).toBeInTheDocument();
  });

  test("debe permitir escribir en los campos", () => {
    render(<CambiarClave />);
    const actualInput = screen.getByPlaceholderText("Ingresa tu contraseña actual");
    const nuevaInput = screen.getByPlaceholderText("Ingresa tu nueva contraseña");
    const confirmarInput = screen.getByPlaceholderText("Confirma tu nueva contraseña");

    fireEvent.change(actualInput, { target: { value: "Antigua123" } });
    fireEvent.change(nuevaInput, { target: { value: "Nueva1234" } });
    fireEvent.change(confirmarInput, { target: { value: "Nueva1234" } });

    expect(actualInput.value).toBe("Antigua123");
    expect(nuevaInput.value).toBe("Nueva1234");
    expect(confirmarInput.value).toBe("Nueva1234");
  });

  test("debe mostrar error si los campos están vacíos", async () => {
    render(<CambiarClave />);
    fireEvent.click(screen.getByRole("button", { name: /Actualizar Contraseña/i }));
    expect(await screen.findByText(/Todos los campos son obligatorios/i)).toBeInTheDocument();
  });

  test("debe mostrar error si las contraseñas no coinciden", async () => {
    render(<CambiarClave />);
    fireEvent.change(screen.getByPlaceholderText("Ingresa tu contraseña actual"), { target: { value: "Antigua123" } });
    fireEvent.change(screen.getByPlaceholderText("Ingresa tu nueva contraseña"), { target: { value: "Nueva1234" } });
    fireEvent.change(screen.getByPlaceholderText("Confirma tu nueva contraseña"), { target: { value: "Diferente123" } });
    fireEvent.click(screen.getByRole("button", { name: /Actualizar Contraseña/i }));
    expect(await screen.findByText("Las contraseñas nuevas no coinciden")).toBeInTheDocument();
  });

  test("debe mostrar mensaje de éxito si el cambio es correcto", async () => {
    // Simular fetch exitoso
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ mensaje: "Contraseña actualizada con éxito" }),
      })
    );

    render(<CambiarClave />);

    fireEvent.change(screen.getByPlaceholderText("Ingresa tu contraseña actual"), { target: { value: "Antigua123" } });
    fireEvent.change(screen.getByPlaceholderText("Ingresa tu nueva contraseña"), { target: { value: "Nueva1234" } });
    fireEvent.change(screen.getByPlaceholderText("Confirma tu nueva contraseña"), { target: { value: "Nueva1234" } });
    fireEvent.click(screen.getByRole("button", { name: /Actualizar Contraseña/i }));

    expect(await screen.findByText(/Contraseña actualizada con éxito/i)).toBeInTheDocument();
  });

  test("debe mostrar error si el servidor falla", async () => {
    // Simular fetch con error
    global.fetch = jest.fn(() =>
      Promise.reject(new Error("Error de conexión al servidor"))
    );

    render(<CambiarClave />);

    fireEvent.change(screen.getByPlaceholderText("Ingresa tu contraseña actual"), { target: { value: "Antigua123" } });
    fireEvent.change(screen.getByPlaceholderText("Ingresa tu nueva contraseña"), { target: { value: "Nueva1234" } });
    fireEvent.change(screen.getByPlaceholderText("Confirma tu nueva contraseña"), { target: { value: "Nueva1234" } });
    fireEvent.click(screen.getByRole("button", { name: /Actualizar Contraseña/i }));

    expect(await screen.findByText(/Error de conexión al servidor/i)).toBeInTheDocument();
  });
});
