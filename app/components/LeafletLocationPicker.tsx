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

type NominatimSuggestion = {
	display_name: string;
	lat: string;
	lon: string;
};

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

function getAddressPart(address: Record<string, unknown>, ...keys: string[]): string | undefined {
	for (const key of keys) {
		const value = address[key];
		if (typeof value === "string" && value.trim()) return value.trim();
	}

	return undefined;
}

function formatNominatimAddress(address: unknown, fallback: string): string {
	if (!isRecord(address)) return fallback;

	const street = getAddressPart(address, "road", "street", "pedestrian", "residential");
	const houseNumber = getAddressPart(address, "house_number");
	const town = getAddressPart(address, "city", "town", "village", "municipality");
	const province = getAddressPart(address, "province", "state");
	const country = getAddressPart(address, "country");
	const streetAddress = [street, houseNumber].filter(Boolean).join(" ");
	const townAndProvince = [town, province].filter(Boolean).join(" - ");
	const location = [townAndProvince || province || town, country].filter(Boolean).join(", ");
	const formattedAddress = [streetAddress, location].filter(Boolean).join(", ");

	return formattedAddress || fallback;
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
	addressError,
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
	const [suggestions, setSuggestions] = useState<NominatimSuggestion[]>([]);
	const [searchStatus, setSearchStatus] = useState<"idle" | "loading" | "empty" | "error">("idle");
	const [isSuggestionsOpen, setIsSuggestionsOpen] = useState(false);
	const [hasSelectedPosition, setHasSelectedPosition] = useState(false);
	const [geocodingError, setGeocodingError] = useState<string | null>(null);
	const pickerRef = useRef<HTMLDivElement>(null);
	const searchRequestRef = useRef<AbortController | null>(null);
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
			setSuggestions([]);
			setSearchStatus("idle");
			return;
		}
		if (lastObservedLocationRef.current === location) return;
		lastObservedLocationRef.current = location;
		reverseRequestRef.current?.abort();
		setGeocodingError(null);
		setSuggestions([]);

		const query = location.trim();
		if (!query) {
			setSearchStatus("idle");
			return;
		}

		const controller = new AbortController();
		searchRequestRef.current = controller;
		setSearchStatus("loading");
		const timeoutId = window.setTimeout(async () => {
			try {
				const params = new URLSearchParams({
					q: query,
					format: "json",
					limit: "5",
					addressdetails: "1",
					"accept-language": "es",
				});
				const response = await fetch(
					`https://nominatim.openstreetmap.org/search?${params}`,
					{ signal: controller.signal },
				);
				if (!response.ok) throw new Error("La búsqueda de dirección falló.");

				const results: unknown = await response.json();
				if (controller.signal.aborted || locationRef.current.trim() !== query) return;
				const matches = Array.isArray(results)
					? results.flatMap((item): NominatimSuggestion[] => {
						const result = parseNominatimResult(item);
						if (!result || !isRecord(item)) return [];
						return [{
							display_name: formatNominatimAddress(item.address, result.address),
							lat: String(item.lat),
							lon: String(item.lon),
						}];
					})
					: [];
				setSuggestions(matches.slice(0, 5));
				setSearchStatus(matches.length > 0 ? "idle" : "empty");
				setIsSuggestionsOpen(true);
			} catch {
				if (!controller.signal.aborted) {
					setSearchStatus("error");
				}
			}
		}, 500);

		return () => {
			window.clearTimeout(timeoutId);
			controller.abort();
		};
	}, [location]);

	useEffect(() => {
		function handleOutsideClick(event: MouseEvent) {
			if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) {
				setIsSuggestionsOpen(false);
			}
		}

		document.addEventListener("mousedown", handleOutsideClick);
		return () => {
			document.removeEventListener("mousedown", handleOutsideClick);
			searchRequestRef.current?.abort();
			reverseRequestRef.current?.abort();
		};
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
		setIsSuggestionsOpen(false);
		setSuggestions([]);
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
			addressdetails: "1",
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

				const formattedAddress = formatNominatimAddress(
					isRecord(data) ? data.address : undefined,
					result.address,
				);
				setGeocodingError(null);
				if (formattedAddress !== locationRef.current) {
					skipNextSearchRef.current = true;
					locationRef.current = formattedAddress;
					callbacksRef.current.onAddressChange(formattedAddress);
				}
			})
			.catch(() => {
				if (!controller.signal.aborted) {
					setGeocodingError("No se pudo obtener la dirección para este punto.");
				}
			});
	}

	function selectSuggestion(suggestion: NominatimSuggestion) {
		const coordinates = {
			latitude: Number.parseFloat(suggestion.lat),
			longitude: Number.parseFloat(suggestion.lon),
		};
		if (!Number.isFinite(coordinates.latitude) || !Number.isFinite(coordinates.longitude)) {
			setSearchStatus("error");
			return;
		}

		searchRequestRef.current?.abort();
		setIsSuggestionsOpen(false);
		setSuggestions([]);
		setSearchStatus("idle");
		setGeocodingError(null);
		setHasSelectedPosition(true);
		setPosition(new LatLng(coordinates.latitude, coordinates.longitude));
		setSearchPosition(coordinates);
		callbacksRef.current.onChange(coordinates);
		if (suggestion.display_name !== locationRef.current) {
			skipNextSearchRef.current = true;
			locationRef.current = suggestion.display_name;
			callbacksRef.current.onAddressChange(suggestion.display_name);
		}
	}

	return (
		<div ref={pickerRef}>
			<div className="mb-1.5 block">
				<label className="text-sm mb-0.6 font-semibold text-[#385347]" htmlFor="location">
					Ingresá una dirección y elegí una opción del listado
				</label>
				<p className="text-xs text-muted-foreground">Formato: calle numero, ciudad - provincia, pais</p>
			</div>
			<div className="mb-5">
				<div className="relative z-[1499]">
					<input
						id="location"
						name="location"
						type="text"
						value={location}
						onChange={(event) => {
							locationRef.current = event.target.value;
							setIsSuggestionsOpen(true);
							onAddressChange(event.target.value);
						}}
						aria-invalid={Boolean(addressError)}
						aria-describedby={addressError ? "location-error" : undefined}
						aria-expanded={isSuggestionsOpen}
						aria-controls="location-suggestions"
						autoComplete="off"
						className={`w-full rounded-md border bg-[#fffdf9] px-3 py-2.5 text-[#202722] outline-none transition focus:border-[#e28b68] ${addressError ? "border-[#b74f3d] focus:border-[#b74f3d]" : "border-[#e5e7eb]"
							}`}
					/>
					{isSuggestionsOpen && (suggestions.length > 0 || searchStatus !== "idle") && (
						<ul
							id="location-suggestions"
							aria-label="Sugerencias de dirección"
							className="absolute inset-x-0 top-full z-[1000] mt-1 max-h-60 overflow-y-auto rounded-md border border-[#e0ded5] bg-[#fffdf9] py-1 shadow-lg"
						>
							{searchStatus === "loading" && (
								<li className="px-3 py-2 text-sm text-[#68716a]" role="status">
									Buscando...
								</li>
							)}
							{suggestions.map((suggestion) => (
								<li key={`${suggestion.lat},${suggestion.lon},${suggestion.display_name}`}>
									<button
										type="button"
										onClick={() => selectSuggestion(suggestion)}
										className="w-full px-3 py-2 text-left text-sm text-[#202722] hover:bg-[#edf2e8] focus:bg-[#edf2e8] focus:outline-none"
									>
										{suggestion.display_name}
									</button>
								</li>
							))}
							{searchStatus === "empty" && (
								<li className="px-3 py-2 text-sm text-[#68716a]">
									No se encontraron resultados
								</li>
							)}
							{searchStatus === "error" && (
								<li className="px-3 py-2 text-sm text-[#b74f3d]" role="alert">
									No se pudieron cargar las sugerencias.
								</li>
							)}
						</ul>
					)}
				</div>
				{addressError && (
					<span id="location-error" className="mt-1 block text-xs text-[#b74f3d]">
						{addressError}
					</span>
				)}
			</div>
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
