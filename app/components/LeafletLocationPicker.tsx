import { useEffect, useRef, useState } from "react";
import { LatLng } from "leaflet";
import {
	MapContainer,
	Marker,
	TileLayer,
	useMap,
	useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import type { Coordinates, LocationPickerProps } from "~/components/LocationPicker";

type NominatimResult = {
	coordinates: Coordinates;
	address: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function parseNominatimResult(value: unknown): NominatimResult | undefined {
	if (
		!isRecord(value) ||
		typeof value.display_name !== "string" ||
		!value.display_name.trim()
	) {
		return undefined;
	}
	const latitude = Number(value.lat);
	const longitude = Number(value.lon);
	if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return undefined;

	return {
		coordinates: { latitude, longitude },
		address: value.display_name,
	};
}

function MapClickHandler({
	onClick,
}: {
	onClick: (coordinates: Coordinates) => void;
}) {
	useMapEvents({
		click(event) {
			onClick({
				latitude: event.latlng.lat,
				longitude: event.latlng.lng,
			});
		},
	});

	return null;
}

function InitialPositionHandler({
	initialPosition,
	disabled,
}: {
	initialPosition?: Coordinates;
	disabled: boolean;
}) {
	const map = useMap();

	useEffect(() => {
		if (!initialPosition || disabled) return;
		map.setView([initialPosition.latitude, initialPosition.longitude], map.getZoom());
	}, [disabled, initialPosition, map]);

	return null;
}

function SearchPositionHandler({ position }: { position?: Coordinates }) {
	const map = useMap();

	useEffect(() => {
		if (!position) return;
		map.setView([position.latitude, position.longitude], Math.max(map.getZoom(), 15));
	}, [map, position]);

	return null;
}

export default function LeafletLocationPicker({
	location,
	onChange,
	onAddressChange,
	initialPosition,
}: LocationPickerProps) {
	const defaultPosition = {
		latitude: -34.6037,
		longitude: -58.3816,
	};
	const [position, setPosition] = useState<LatLng | null>(
		() =>
			initialPosition
				? new LatLng(initialPosition.latitude, initialPosition.longitude)
				: null,
	);
	const [searchPosition, setSearchPosition] = useState<Coordinates>();
	const [hasSelectedPosition, setHasSelectedPosition] = useState(false);
	const [geocodingError, setGeocodingError] = useState<string | null>(null);
	const locationRef = useRef(location);
	const lastObservedLocationRef = useRef(location);
	const skipNextSearchRef = useRef(false);
	const callbacksRef = useRef({ onChange, onAddressChange });
	const reverseRequestRef = useRef<AbortController | null>(null);
	const reverseRequestIdRef = useRef(0);

	locationRef.current = location;
	callbacksRef.current = { onChange, onAddressChange };

	useEffect(() => {
		if (skipNextSearchRef.current) {
			skipNextSearchRef.current = false;
			lastObservedLocationRef.current = location;
			return;
		}
		if (lastObservedLocationRef.current === location) return;
		lastObservedLocationRef.current = location;
		reverseRequestRef.current?.abort();
		setGeocodingError(null);

		const query = location.trim();
		if (!query) return;

		const controller = new AbortController();
		const timeoutId = window.setTimeout(async () => {
			try {
				const params = new URLSearchParams({
					q: query,
					format: "json",
					limit: "1",
					"accept-language": "es",
				});
				const response = await fetch(
					`https://nominatim.openstreetmap.org/search?${params}`,
					{ signal: controller.signal },
				);
				if (!response.ok) throw new Error("La búsqueda de dirección falló.");

				const results: unknown = await response.json();
				if (controller.signal.aborted || locationRef.current.trim() !== query) return;
				if (!Array.isArray(results) || results.length === 0) {
					setGeocodingError("No se encontró esa dirección.");
					return;
				}
				const result = parseNominatimResult(results[0]);
				if (!result) throw new Error("La respuesta de geocodificación no es válida.");
				if (controller.signal.aborted || locationRef.current.trim() !== query) return;

				setGeocodingError(null);
				setHasSelectedPosition(true);
				setPosition(new LatLng(
					result.coordinates.latitude,
					result.coordinates.longitude,
				));
				setSearchPosition(result.coordinates);
				callbacksRef.current.onChange(result.coordinates);
				if (result.address !== locationRef.current) {
					skipNextSearchRef.current = true;
					locationRef.current = result.address;
					callbacksRef.current.onAddressChange(result.address);
				}
			} catch {
				if (!controller.signal.aborted) {
					setGeocodingError("No se pudo buscar la dirección. Intentá nuevamente.");
				}
			}
		}, 500);

		return () => {
			window.clearTimeout(timeoutId);
			controller.abort();
		};
	}, [location]);

	useEffect(() => {
		return () => reverseRequestRef.current?.abort();
	}, []);

	useEffect(() => {
		if (!initialPosition || hasSelectedPosition) return;
		setPosition(new LatLng(initialPosition.latitude, initialPosition.longitude));
		callbacksRef.current.onChange({
			latitude: initialPosition.latitude,
			longitude: initialPosition.longitude,
		});
	}, [hasSelectedPosition, initialPosition]);

	function handleMapClick(coordinates: Coordinates) {
		setHasSelectedPosition(true);
		setSearchPosition(undefined);
		setPosition(new LatLng(coordinates.latitude, coordinates.longitude));
		setGeocodingError(null);
		callbacksRef.current.onChange(coordinates);

		reverseRequestRef.current?.abort();
		const controller = new AbortController();
		reverseRequestRef.current = controller;
		const requestId = ++reverseRequestIdRef.current;
		const currentAddress = locationRef.current;
		const params = new URLSearchParams({
			lat: String(coordinates.latitude),
			lon: String(coordinates.longitude),
			format: "json",
			"accept-language": "es",
		});

		void fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, {
			signal: controller.signal,
		})
			.then(async (response) => {
				if (!response.ok) throw new Error("La geocodificación inversa falló.");
				return response.json() as Promise<unknown>;
			})
			.then((data) => {
				if (
					controller.signal.aborted ||
					requestId !== reverseRequestIdRef.current ||
					locationRef.current !== currentAddress
				) {
					return;
				}

				const result = parseNominatimResult(data);
				if (!result) {
					setGeocodingError("No se encontró una dirección para este punto.");
					return;
				}

				setGeocodingError(null);
				if (result.address !== locationRef.current) {
					skipNextSearchRef.current = true;
					locationRef.current = result.address;
					callbacksRef.current.onAddressChange(result.address);
				}
			})
			.catch(() => {
				if (!controller.signal.aborted) {
					setGeocodingError("No se pudo obtener la dirección para este punto.");
				}
			});
	}

	return (
		<div>
			<MapContainer
				center={[
					(initialPosition ?? defaultPosition).latitude,
					(initialPosition ?? defaultPosition).longitude,
				]}
				zoom={13}
				style={{ height: 400, width: "100%" }}
			>
				<InitialPositionHandler
					initialPosition={initialPosition}
					disabled={hasSelectedPosition}
				/>
				<SearchPositionHandler position={searchPosition} />
				<TileLayer
					attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
					url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
				/>
				<MapClickHandler onClick={handleMapClick} />
				{position && <Marker position={position} />}
			</MapContainer>
			{geocodingError && (
				<p role="alert" className="mt-2 text-sm text-[#b74f3d]">
					{geocodingError}
				</p>
			)}
		</div>
	);
}
