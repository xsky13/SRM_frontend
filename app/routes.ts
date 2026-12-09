import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
	index("routes/home.tsx"),
	route("login", "routes/login.tsx"),
	route("forgot-password", "routes/forgot-password.tsx"),
	route("register", "routes/register.tsx"),
	route("cuenta/editar", "routes/cuenta.editar.tsx"),
	route("logout", "routes/logout.tsx"),
	route("reservas/:id", "routes/reserva.tsx"),
	route("reservas/:id/modificar", "routes/mis-reservas-modificar.tsx"),
	route("reservas", "routes/mis-reservas.tsx"),
	route("departamento/:id", "routes/departamento.tsx"),
	route("test", "routes/test.tsx"),
	// NUEVO: Layout protegido de administración y su página inicial de departamentos.
	route("admin", "routes/admin.tsx", [
		route("departamentos", "routes/admin.departamentos.tsx"),
		route("departamentos/nuevo", "routes/admin.departamentos.nuevo.tsx"),
		route("departamentos/:id/editar", "routes/admin.departamentos.editar.tsx"),
		route("reservas/nueva", "routes/admin.reservas.nueva.tsx"),
		route("reservas", "routes/admin.reservas.tsx"),
		route("usuarios", "routes/admin.usuarios.tsx"),
		route("auditoria", "routes/admin.auditoria.tsx"),
		route("usuarios/:userId/detalle", "routes/admin.usuarios.$userId.reservas.tsx"),
	])
] satisfies RouteConfig;
