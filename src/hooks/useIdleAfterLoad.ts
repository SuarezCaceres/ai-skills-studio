import { useEffect, useState } from 'react';

/**
 * Devuelve `true` cuando la página ya terminó de cargar (`load`) y el navegador está ocioso.
 *
 * Sirve para posponer trabajo decorativo o situado bajo el pliegue (fondo WebGL, banda del pie)
 * hasta después del primer paint, para que no compita con el hilo principal justo cuando se
 * miden FCP, LCP y TBT. Si el navegador no tiene `requestIdleCallback` usa un temporizador corto.
 */
export function useIdleAfterLoad(): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let idleHandle = 0;
    let timer = 0;
    const arm = () => {
      if (!cancelled) setReady(true);
    };
    const whenIdle = () => {
      if (typeof window.requestIdleCallback === 'function') {
        idleHandle = window.requestIdleCallback(arm, { timeout: 2500 });
      } else {
        timer = window.setTimeout(arm, 1200);
      }
    };
    if (document.readyState === 'complete') whenIdle();
    else window.addEventListener('load', whenIdle, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener('load', whenIdle);
      if (idleHandle && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      }
      window.clearTimeout(timer);
    };
  }, []);

  return ready;
}
