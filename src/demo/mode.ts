// Only an explicit build-time opt-in can instantiate a real backend client.
export const isDemoMode = import.meta.env.VITE_APP_MODE !== "supabase";
