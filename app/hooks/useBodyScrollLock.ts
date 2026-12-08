import { useEffect } from "react";

let activeLocks = 0;
let originalOverflow: { body: string; documentElement: string } | null = null;

export function useBodyScrollLock(isLocked: boolean): void {
	useEffect(() => {
		if (!isLocked) return;

		const { body, documentElement } = document;
		if (activeLocks === 0) {
			originalOverflow = {
				body: body.style.overflow,
				documentElement: documentElement.style.overflow,
			};
			body.style.overflow = "hidden";
			documentElement.style.overflow = "hidden";
		}
		activeLocks += 1;

		return () => {
			activeLocks -= 1;
			if (activeLocks === 0 && originalOverflow) {
				body.style.overflow = originalOverflow.body;
				documentElement.style.overflow = originalOverflow.documentElement;
				originalOverflow = null;
			}
		};
	}, [isLocked]);
}
