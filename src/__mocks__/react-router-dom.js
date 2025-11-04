export const useNavigate = () => jest.fn();

export const Link = ({ children, to }) => (
  <a href={to} data-testid={`link-${to}`}>
    {children}
  </a>
);

export const MemoryRouter = ({ children }) => <div>{children}</div>;

// Exportar lo demás de React Router si se necesita
export default {
  useNavigate,
  Link,
  MemoryRouter,
};
