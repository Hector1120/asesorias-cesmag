// src/__tests__/Administracion.test.jsx
import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import Administracion from "../pages/Administracion";
import { useAuth } from "../context/AuthContext";

// Mock del contexto de autenticación
jest.mock("../context/AuthContext", () => ({
  useAuth: jest.fn(),
}));

// Mock de react-router-dom
jest.mock("react-router-dom", () => ({
  useNavigate: jest.fn(),
}));

// Mock de los componentes que se importan - CORREGIDO LAS RUTAS
jest.mock("../components/carousel/carousel", () => () => <div>Carousel Component</div>);
jest.mock("../pages/Perfil", () => () => <div data-testid="perfil-component">Perfil Component</div>);
jest.mock("../pages/CambiarClave", () => () => <div data-testid="cambiar-clave-component">CambiarClave Component</div>);

// Mock de Lucide React icons
jest.mock("lucide-react", () => ({
  Eye: () => "EyeIcon",
  EyeOff: () => "EyeOffIcon",
  Search: () => "SearchIcon",
  Calendar: () => "CalendarIcon",
  User: () => "UserIcon",
  UserCircle: () => "UserCircleIcon",
  Lock: () => "LockIcon",
  UserCog: () => "UserCogIcon",
  CalendarClock: () => "CalendarClockIcon",
  LogOut: () => "LogOutIcon",
}));

// Mock de fetch global
global.fetch = jest.fn();

// Mock de window.scrollTo para evitar errores en JSDOM
Object.defineProperty(window, 'scrollTo', {
  value: jest.fn(),
  writable: true
});

// Mock de addEventListener y removeEventListener para controlar mejor los eventos
const mockAddEventListener = jest.fn();
const mockRemoveEventListener = jest.fn();
Object.defineProperty(document, 'addEventListener', {
  value: mockAddEventListener,
  writable: true
});
Object.defineProperty(document, 'removeEventListener', {
  value: mockRemoveEventListener,
  writable: true
});

describe("Página de Administración", () => {
  const mockNavigate = jest.fn();
  const mockLogout = jest.fn();

  beforeEach(() => {
    // Configuración inicial del mock de autenticación
    useAuth.mockReturnValue({
      logout: mockLogout,
      usuario: {
        nombre_usuario: "Admin Test",
        correo: "admin@cesmag.edu.co",
        rol: "Administrador"
      },
    });

    // Mock de useNavigate
    require("react-router-dom").useNavigate.mockReturnValue(mockNavigate);

    // Mock de fetch por defecto
    fetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    });

    // Limpiar mocks antes de cada test
    jest.clearAllMocks();
    mockAddEventListener.mockClear();
    mockRemoveEventListener.mockClear();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  test("debe renderizar correctamente el componente principal", () => {
    render(<Administracion />);
    
    expect(screen.getByText("Bienvenido Administrador")).toBeInTheDocument();
    // Usar regex para ignorar el texto del icono
    expect(screen.getByText(/Gestión de Usuarios/)).toBeInTheDocument();
    expect(screen.getByText(/Gestión de Periodos/)).toBeInTheDocument();
  });

  test("debe mostrar el carousel por defecto", () => {
    render(<Administracion />);
    
    expect(screen.getByText("Carousel Component")).toBeInTheDocument();
  });

  test("debe mostrar la sección de gestión de usuarios al hacer click", () => {
    render(<Administracion />);
    
    const gestionUsuariosButton = screen.getByText(/Gestión de Usuarios/);
    fireEvent.click(gestionUsuariosButton);
    
    // Verificar que se muestra el contenido de gestión de usuarios
    expect(screen.getByText("Gestión de Usuarios")).toBeInTheDocument();
    expect(screen.getByText("Añadir Usuario")).toBeInTheDocument();
    expect(screen.getByText("Importar Estudiantes")).toBeInTheDocument();
    expect(screen.getByText("Listar Usuarios")).toBeInTheDocument();
  });

  test("debe mostrar la sección de gestión de periodos al hacer click", () => {
    render(<Administracion />);
    
    const gestionPeriodosButton = screen.getByText(/Gestión de Periodos/);
    fireEvent.click(gestionPeriodosButton);
    
    // Verificar que se muestra el contenido de gestión de periodos
    expect(screen.getByText("Gestión de Periodos")).toBeInTheDocument();
    expect(screen.getByText("Añadir Periodo")).toBeInTheDocument();
    expect(screen.getByText("Listar Periodos")).toBeInTheDocument();
  });

  test("debe mostrar el formulario de añadir usuario", () => {
    render(<Administracion />);
    
    // Ir a gestión de usuarios
    fireEvent.click(screen.getByText(/Gestión de Usuarios/));
    // Hacer click en Añadir Usuario
    fireEvent.click(screen.getByText("Añadir Usuario"));
    
    // Buscar por placeholder o label
    expect(screen.getByLabelText(/correo institucional/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/nombre y apellido/i)).toBeInTheDocument();
    expect(screen.getByText("Crear Usuario")).toBeInTheDocument();
  });

  test("debe permitir escribir en los campos del formulario de usuario", () => {
    render(<Administracion />);
    
    fireEvent.click(screen.getByText(/Gestión de Usuarios/));
    fireEvent.click(screen.getByText("Añadir Usuario"));
    
    const correoInput = screen.getByLabelText(/correo institucional/i);
    const nombreInput = screen.getByLabelText(/nombre y apellido/i);
    
    fireEvent.change(correoInput, { target: { value: "test@cesmag.edu.co" } });
    fireEvent.change(nombreInput, { target: { value: "Juan Pérez" } });
    
    expect(correoInput.value).toBe("test@cesmag.edu.co");
    expect(nombreInput.value).toBe("Juan Pérez");
  });

  test("debe mostrar el formulario de importar estudiantes", () => {
    render(<Administracion />);
    
    fireEvent.click(screen.getByText(/Gestión de Usuarios/));
    fireEvent.click(screen.getByText("Importar Estudiantes"));
    
    expect(screen.getByText("Importar Estudiantes desde Excel")).toBeInTheDocument();
    // Usar regex para encontrar el botón con el emoji
    expect(screen.getByText(/📋 Ver Formato Requerido/)).toBeInTheDocument();
    expect(screen.getByLabelText(/archivo excel/i)).toBeInTheDocument();
  });

  test("debe mostrar el botón de listar usuarios y cargar la lista", async () => {
    const mockUsuarios = [
      {
        id: 1,
        correo: "usuario1@cesmag.edu.co",
        nombre_usuario: "Usuario Uno",
        rol: "Estudiante",
        subtipo_director: "",
        subtipo_docente: "",
        semestre: "1",
        grupo: "A",
        is_active: true
      }
    ];

    fetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(mockUsuarios),
    });

    render(<Administracion />);
    
    fireEvent.click(screen.getByText(/Gestión de Usuarios/));
    fireEvent.click(screen.getByText("Listar Usuarios"));
    
    await waitFor(() => {
      expect(screen.getByText("Filtrar Usuarios")).toBeInTheDocument();
    });
  });

  test("debe mostrar el formulario de añadir periodo", () => {
    render(<Administracion />);
    
    fireEvent.click(screen.getByText(/Gestión de Periodos/));
    fireEvent.click(screen.getByText("Añadir Periodo"));
    
    expect(screen.getByLabelText(/código de periodo/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/fecha de inicio/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/fecha de fin/i)).toBeInTheDocument();
    expect(screen.getByText("Crear Periodo")).toBeInTheDocument();
  });

  test("debe permitir escribir en los campos del formulario de periodo", () => {
    render(<Administracion />);
    
    fireEvent.click(screen.getByText(/Gestión de Periodos/));
    fireEvent.click(screen.getByText("Añadir Periodo"));
    
    const codigoInput = screen.getByLabelText(/código de periodo/i);
    
    fireEvent.change(codigoInput, { target: { value: "2024-1" } });
    
    expect(codigoInput.value).toBe("2024-1");
  });

  test("debe mostrar el menú de usuario al hacer click en el botón", () => {
    render(<Administracion />);
    
    const userMenuButton = screen.getByTitle("Menú de usuario");
    fireEvent.click(userMenuButton);
    
    expect(screen.getByText("Perfil")).toBeInTheDocument();
    expect(screen.getByText("Cambiar Clave")).toBeInTheDocument();
  });

  test("debe mostrar la confirmación de logout al hacer click en cerrar sesión", () => {
    render(<Administracion />);
    
    const logoutButton = screen.getByTitle("Cerrar sesión");
    fireEvent.click(logoutButton);
    
    expect(screen.getByText("¿Estás seguro que quieres cerrar sesión?")).toBeInTheDocument();
    expect(screen.getByText("Sí")).toBeInTheDocument();
    expect(screen.getByText("No")).toBeInTheDocument();
  });

  test("debe cambiar entre secciones correctamente", () => {
    render(<Administracion />);
    
    // Ir a gestión de usuarios
    fireEvent.click(screen.getByText(/Gestión de Usuarios/));
    expect(screen.getByText("Gestión de Usuarios")).toBeInTheDocument();
    
    // Ir a gestión de periodos
    fireEvent.click(screen.getByText(/Gestión de Periodos/));
    expect(screen.getByText("Gestión de Periodos")).toBeInTheDocument();
    
    // Volver a gestión de usuarios
    fireEvent.click(screen.getByText(/Gestión de Usuarios/));
    expect(screen.getByText("Gestión de Usuarios")).toBeInTheDocument();
  });

  test("debe manejar el cambio de rol en el formulario de usuario", () => {
    render(<Administracion />);
    
    fireEvent.click(screen.getByText(/Gestión de Usuarios/));
    fireEvent.click(screen.getByText("Añadir Usuario"));
    
    // Buscar el select de rol de manera más específica
    const rolSelect = screen.getByLabelText(/rol/i);
    
    // Cambiar a Director
    fireEvent.change(rolSelect, { target: { value: "Director" } });
    expect(rolSelect.value).toBe("Director");
    
    // Cambiar a Docente
    fireEvent.change(rolSelect, { target: { value: "Docente" } });
    expect(rolSelect.value).toBe("Docente");
    
    // Cambiar a Estudiante
    fireEvent.change(rolSelect, { target: { value: "Estudiante" } });
    expect(rolSelect.value).toBe("Estudiante");
  });

  test("debe mostrar los filtros en la lista de usuarios", async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve([]),
    });

    render(<Administracion />);
    
    fireEvent.click(screen.getByText(/Gestión de Usuarios/));
    fireEvent.click(screen.getByText("Listar Usuarios"));
    
    await waitFor(() => {
      expect(screen.getByPlaceholderText("Buscar por correo")).toBeInTheDocument();
      expect(screen.getByPlaceholderText("Buscar por nombre")).toBeInTheDocument();
      expect(screen.getByText("Todos los roles")).toBeInTheDocument();
      expect(screen.getByText("Limpiar Filtros")).toBeInTheDocument();
    });
  });

  test("debe mostrar Perfil al hacer click en la opción del menú", async () => {
    // Mock del event listener para evitar que cierre el menú automáticamente
    let clickHandler;
    mockAddEventListener.mockImplementation((event, handler) => {
      if (event === 'click') {
        clickHandler = handler;
      }
    });

    render(<Administracion />);
    
    // Abrir menú de usuario
    const userMenuButton = screen.getByTitle("Menú de usuario");
    await act(async () => {
      fireEvent.click(userMenuButton);
    });
    
    // Hacer click en Perfil - prevenir que el event listener cierre el menú
    const perfilOption = screen.getByText("Perfil");
    await act(async () => {
      // Simular que el click no debería cerrar el menú
      const mockEvent = { 
        stopPropagation: jest.fn(),
        target: perfilOption
      };
      if (clickHandler) {
        clickHandler(mockEvent);
      }
      fireEvent.click(perfilOption);
    });
    
    // Verificar que se muestra el componente Perfil
    await waitFor(() => {
      expect(screen.getByTestId("perfil-component")).toBeInTheDocument();
    });
  });

  test("debe mostrar CambiarClave al hacer click en la opción del menú", async () => {
    // Mock del event listener para evitar que cierre el menú automáticamente
    let clickHandler;
    mockAddEventListener.mockImplementation((event, handler) => {
      if (event === 'click') {
        clickHandler = handler;
      }
    });

    render(<Administracion />);
    
    // Abrir menú de usuario
    const userMenuButton = screen.getByTitle("Menú de usuario");
    await act(async () => {
      fireEvent.click(userMenuButton);
    });
    
    // Hacer click en Cambiar Clave - prevenir que el event listener cierre el menú
    const cambiarClaveOption = screen.getByText("Cambiar Clave");
    await act(async () => {
      // Simular que el click no debería cerrar el menú
      const mockEvent = { 
        stopPropagation: jest.fn(),
        target: cambiarClaveOption
      };
      if (clickHandler) {
        clickHandler(mockEvent);
      }
      fireEvent.click(cambiarClaveOption);
    });
    
    // Verificar que se muestra el componente CambiarClave
    await waitFor(() => {
      expect(screen.getByTestId("cambiar-clave-component")).toBeInTheDocument();
    });
  });

  // Pruebas adicionales para mejor cobertura
  test("debe limpiar filtros correctamente", async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve([]),
    });

    render(<Administracion />);
    
    fireEvent.click(screen.getByText(/Gestión de Usuarios/));
    fireEvent.click(screen.getByText("Listar Usuarios"));
    
    await waitFor(() => {
      const limpiarButton = screen.getByText("Limpiar Filtros");
      fireEvent.click(limpiarButton);
      expect(screen.getByText("Limpiar Filtros")).toBeInTheDocument();
    });
  });

  test("debe mostrar el footer correctamente", () => {
    render(<Administracion />);
    
    expect(screen.getByText(/Todos los derechos son reservados/)).toBeInTheDocument();
  });

  // Prueba para verificar que el logout funciona correctamente
  test("debe llamar a logout cuando se confirma", async () => {
    render(<Administracion />);
    
    const logoutButton = screen.getByTitle("Cerrar sesión");
    fireEvent.click(logoutButton);
    
    const confirmButton = screen.getByText("Sí");
    await act(async () => {
      fireEvent.click(confirmButton);
    });
    
    expect(mockLogout).toHaveBeenCalled();
  });

  // Prueba para verificar que se cancela el logout
  test("debe cancelar el logout cuando se hace click en No", async () => {
    render(<Administracion />);
    
    const logoutButton = screen.getByTitle("Cerrar sesión");
    fireEvent.click(logoutButton);
    
    const cancelButton = screen.getByText("No");
    await act(async () => {
      fireEvent.click(cancelButton);
    });
    
    // La confirmación debería desaparecer
    expect(screen.queryByText("¿Estás seguro que quieres cerrar sesión?")).not.toBeInTheDocument();
  });
});