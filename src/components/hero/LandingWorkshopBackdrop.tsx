import React, { useCallback, useSyncExternalStore } from 'react';
import { useIdleAfterLoad } from '../../hooks/useIdleAfterLoad';
import { WorkshopLight } from './WorkshopLight';

const useMediaQuery = (query: string): boolean => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query]
  );

  return useSyncExternalStore(
    subscribe,
    () =>
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia(query).matches
        : false,
    () => false
  );
};

/**
 * Fondo atmosférico WebGL2 fijo y continuo para toda la portada (activePage === 'inicio').
 * Mantiene el haz de luz cian #0ea5e9 y polvo sutil acompañando el scroll,
 * mientras las vistas internas/autenticadas conservan NeuralAtmosphereBackground.
 */
export const LandingWorkshopBackdrop: React.FC = () => {
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)');

  // Se arma tras el primer paint: mientras tanto se ve el degradado CSS sobre el mismo fondo carbón.
  const armed = useIdleAfterLoad();

  if (!armed) {
    return (
      <div aria-hidden="true" className="fg-light-layer fg-light-layer--fixed">
        <div className="fg-light-fallback" />
      </div>
    );
  }

  return <WorkshopLight reduceMotion={reduceMotion} finePointer={finePointer} fixed />;
};

export default LandingWorkshopBackdrop;
