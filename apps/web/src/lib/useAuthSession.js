import { useCallback, useState } from "react";
import { signInAccount, signUpAccount } from "@/lib/api";
import { clearAuthSession, loadAuthSession, saveAuthSession } from "@/lib/authStorage";

export function useAuthSession(onResetData) {
  const [session, setSession] = useState(() => loadAuthSession());
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [authInfo, setAuthInfo] = useState(null);

  const handleSignOut = useCallback(() => {
    clearAuthSession();
    setSession(null);
    onResetData?.();
  }, [onResetData]);

  async function handleAuthSubmit(mode, email, password) {
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      const res =
        mode === "signup"
          ? await signUpAccount(email, password)
          : await signInAccount(email, password);
      if (res.requiresEmailConfirmation || !res.accessToken) {
        setAuthInfo("Account created. Confirm your email if required, then sign in.");
        return;
      }
      saveAuthSession(res);
      setSession(res);
    } catch (err) {
      setAuthError(err?.message || "Authentication failed.");
    } finally {
      setAuthBusy(false);
    }
  }

  return {
    session,
    authBusy,
    authError,
    authInfo,
    handleSignOut,
    handleAuthSubmit
  };
}
