import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { Link, useLocation } from "react-router";
import api from "~/utils/api";
import LoadingState from "~/components/LoadingState";
import { ApiError } from "~/types/ApiError";
import { UserType, type User } from "~/types/User";
import { ChevronDown, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

async function checkAuthentication(): Promise<User | null> {
  try {
    const response = await api.get("/api/user/me");
    return response.data;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      return null;
    }
    throw error;
  }
}

export function useAuthentication(): UseQueryResult<NoInfer<User | null>, Error> {
  return useQuery({
    queryKey: ["auth-user"],
    queryFn: checkAuthentication,
    meta: { silent: true },
    staleTime: 0,
  });
}

export default function NavegacionUsuario() {
  const authQuery = useAuthentication();
  const location = useLocation();
  const user = authQuery.data;
  const isAdmin = user?.usertype === UserType.Admin;
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isMenuOpen) return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMenuOpen(false);
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isMenuOpen]);

  const navigationLinks = (
    <>
      <a href="/#contacto" className="ui-link" onClick={() => setIsMenuOpen(false)}>
        Contacto
      </a>
      {authQuery.isPending ? (
        <LoadingState variant="inline" label="Verificando sesión..." />
      ) : user ? (
        <>
          <Link to="/reservas" className="ui-link" onClick={() => setIsMenuOpen(false)}>
            Mis reservas
          </Link>
          <Link to="/cuenta/editar" className="ui-link" onClick={() => setIsMenuOpen(false)}>
            Configuración
          </Link>
          {isAdmin && (
            <Link to="/admin/departamentos" className="ui-link" onClick={() => setIsMenuOpen(false)}>
              Panel de Admin
            </Link>
          )}
          <Link to="/logout" className="ui-button ui-button-sm" onClick={() => setIsMenuOpen(false)}>
            Cerrar sesión
          </Link>
        </>
      ) : (
        <>
          <Link
            to="/register"
            state={{ returnTo: location.pathname }}
            className="ui-link"
            onClick={() => setIsMenuOpen(false)}
          >
            Crear cuenta
          </Link>
          <Link
            to="/login"
            state={{ returnTo: location.pathname }}
            className="ui-button ui-button-sm"
            onClick={() => setIsMenuOpen(false)}
          >
            Iniciar sesión
          </Link>
        </>
      )}
    </>
  );

  return (
    <header className="border-b border-[#e0ded5] bg-[#fffdf9] text-[#385347]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 md:px-8">
        <Link
          to="/"
          className="font-serif text-[23px] font-bold tracking-[-0.04em]"
          aria-label="Reservas Moreno - inicio"
        >
          reservas<span className="text-[#e28b68]">moreno</span>
        </Link>
        <nav
          aria-label="Navegación principal"
          className="relative"
          ref={menuRef}
        >
          <button
            type="button"
            className="ui-button ui-button-sm gap-2 sm:hidden"
            aria-expanded={isMenuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            {isMenuOpen ? (
              <X size={16} />
            ) : (
              <ChevronDown size={16} className="transition-transform" />
            )}
            Menú
          </button>

          <div
            id="mobile-navigation"
            className={`header-menu absolute right-0 top-[calc(100%+12px)] z-[1600] w-[min(280px,calc(100vw-40px))] origin-top-right flex-col gap-1 rounded-md border border-[#d8d5cb] bg-[#fffdf9] p-2 shadow-[0_16px_40px_rgba(47,73,61,0.14)] sm:hidden ${
              isMenuOpen ? "flex header-menu--open" : "hidden"
            }`}
          >
            <div className="flex flex-col items-stretch gap-1 [&>*]:flex [&>*]:min-h-11 [&>*]:items-center [&>*]:rounded-sm [&>*]:px-3 [&>*]:text-left [&>*]:justify-start">
              {navigationLinks}
            </div>
          </div>

          <div className="hidden flex-wrap items-center justify-end gap-6 text-sm sm:flex">
            {navigationLinks}
          </div>
        </nav>
      </div>
    </header>
  );
}
