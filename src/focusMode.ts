import { useEffect, useState } from "react";

// Focus mode trims the site down to the work: Home leads with to-dos, and
// decoration and taglines step aside. It's saved under Home's old layout key,
// so anyone who already picked Home's Focus layout stays in focus mode.
const FOCUS_MODE_KEY = "semplan:home-layout";

export function loadFocusMode(): boolean {
    try {
        return localStorage.getItem(FOCUS_MODE_KEY) === "focus";
    } catch {
        return false;
    }
}

export function useFocusMode() {
    const [focusMode, setFocusMode] = useState(loadFocusMode);
    useEffect(() => {
        try {
            localStorage.setItem(
                FOCUS_MODE_KEY,
                focusMode ? "focus" : "classic",
            );
        } catch {
            // Focus mode still works for this visit.
        }
    }, [focusMode]);
    return [focusMode, setFocusMode] as const;
}
