import { useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import LoadingState from "~/components/LoadingState";
import api from "~/utils/api";
import { ApiError } from "~/types/ApiError";
import type { User } from "~/types/User";

export function meta() {
	return [{ title: "Cerrar sesión | Reservas Moreno" }];
}

export default function LogoutRoute() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const logoutStarted = useRef(false);
	const mutation = useMutation({
		mutationFn: () => api.post("/api/user/logout"),
		meta: { silent: true },
		onMutate: async () => {
			await queryClient.cancelQueries({ queryKey: ["auth-user"] });
			const previousUser = queryClient.getQueryData<User | null>(["auth-user"]);
			queryClient.setQueryData<User | null>(["auth-user"], null);
			return previousUser;
		},
		onSuccess: async () => {
			await queryClient.cancelQueries({ queryKey: ["auth-user"] });
			queryClient.setQueryData(["auth-user"], null);
			toast.success("Sesión cerrada");
			navigate("/");
		},
		onError: (error, _variables, previousUser) => {
			if (error instanceof ApiError && error.status === 401) {
				queryClient.setQueryData(["auth-user"], null);
				toast.success("Sesión cerrada");
				navigate("/");
				return;
			}
			if (previousUser !== undefined) {
				queryClient.setQueryData(["auth-user"], previousUser);
			} else {
				void queryClient.invalidateQueries({ queryKey: ["auth-user"] });
			}
			toast.error("No se pudo cerrar la sesión");
			navigate("/");
		},
	});

	useEffect(() => {
		if (logoutStarted.current) return;
		logoutStarted.current = true;
		mutation.mutate();
	}, []);

	return <LoadingState label="Cerrando sesión..." />;
}