import { useCallback, useEffect, useRef, useState } from "react";
export function useApiCall(apiFn) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const mounted = useRef(false);
  const revision = useRef(0);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; revision.current++; }; }, []);
  const run = useCallback(async (...args) => {
    if (!mounted.current) return undefined;
    const current = ++revision.current;
    setLoading(true); setError(null); setData(null);
    try {
      const result = await apiFn(...args);
      if (mounted.current && revision.current === current) { setData(result); return result; }
      return undefined;
    } catch (err) {
      if (mounted.current && revision.current === current) { setError(err); throw err; }
      return undefined;
    } finally { if (mounted.current && revision.current === current) setLoading(false); }
  }, [apiFn]);
  const reset = useCallback(() => { revision.current++; setData(null); setError(null); setLoading(false); }, []);
  return { data, error, loading, run, reset };
}
