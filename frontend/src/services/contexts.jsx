import { useCallback, useEffect, useState } from "react";
import { getStoredToken, getUserDetails } from "./api";
import { UserContext } from "./userContext";

export const UserContextProvider = ({ children }) => {
    const [user, setUser] = useState(null);

    const refreshProfile = useCallback(async () => {
        const item = getStoredToken();
        if (!item || (item.expiration - Date.now()) <= 0) {
            localStorage.removeItem("token");
            setUser(null);
            return null;
        }
        const data = await getUserDetails(item.key);
        setUser(data);
        return data;
    }, []);

    useEffect(() => {
        const item = getStoredToken();
        if (!item) return;
        let cancelled = false;
        (async () => {
            if ((item.expiration - Date.now()) <= 0) {
                localStorage.removeItem("token");
                return;
            }
            const data = await getUserDetails(item.key);
            if (!cancelled) setUser(data);
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const logout = useCallback(() => {
        localStorage.removeItem("token");
        setUser(null);
    }, []);

    return (
        <UserContext.Provider value={{ user, setUser, logout, refreshProfile }}>
            {children}
        </UserContext.Provider>
    );
};
