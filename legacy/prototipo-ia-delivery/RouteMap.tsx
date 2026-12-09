import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Fuel, LocateFixed, Maximize, Minus, Pause, Plus, Warehouse } from 'lucide-react';
import type { Trip } from '../data/trips';
import type { MapControls, NavigationPosition } from './markers';

const mapboxToken = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN?.trim();
const hasMapbox = typeof mapboxToken === 'string' && mapboxToken.startsWith('pk.');

export interface RouteMapHandle {
  moveVehicle: (position: NavigationPosition, center?: boolean) => void | Promise<void>;
}

export function RouteMap({ trip, selected, onSelect, navigation, immersive = false, onReady, children, ref }: {
  trip: Trip;
  selected: string;
  onSelect: (id: string) => void;
  navigation?: NavigationPosition;
  immersive?: boolean;
  onReady?: (ready: boolean) => void;
  children?: ReactNode;
  ref?: Ref<RouteMapHandle>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const controls = useRef<MapControls | null>(null);
  const route = useRef({ trip, selected, onSelect });
  const currentNavigation = useRef(navigation);
  const following = useRef(false);
  const isDriving = Boolean(navigation);
  const [provider, setProvider] = useState('Cargando mapa');
  const [perspective, setPerspective] = useState(immersive);
  useEffect(() => { onReady?.(provider !== 'Cargando mapa'); }, [onReady, provider]);

  useLayoutEffect(() => {
    const previous = route.current;
    route.current = { trip, selected, onSelect };
    if (trip !== previous.trip) {
      following.current = false;
      currentNavigation.current = navigation;
      controls.current?.setTrip(trip, selected);
      if (navigation) controls.current?.setNavigation({ ...navigation, follow: false });
    } else if (selected !== previous.selected) {
      controls.current?.select(selected);
    }
  }, [trip, selected, onSelect, navigation]);

  useImperativeHandle(ref, () => ({
    moveVehicle: (position, center = false) => {
      currentNavigation.current = position;
      if (center) following.current = true;
      return controls.current?.setNavigation({ ...position, follow: following.current }, center);
    },
  }), []);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let active = true;
    let fallbackStarted = false;

    const syncMap = () => {
      controls.current?.select(route.current.selected);
      if (currentNavigation.current) controls.current?.setNavigation({ ...currentNavigation.current, follow: following.current });
    };
    const explore = () => { following.current = false; };
    const select = (id: string) => route.current.onSelect(id);
    const presentation = { driving: isDriving, immersive, explore };

    const showLocal = () => {
      if (!active || fallbackStarted) return;
      fallbackStarted = true;
      import('./local-map').then(({ createLocalMap }) => {
        if (!active) return;
        controls.current?.remove();
        controls.current = createLocalMap(element, route.current.trip, select, setProvider, presentation);
        syncMap();
      }).catch(() => {
        if (active) setProvider('Mapa no disponible');
      });
    };

    if (hasMapbox) {
      import('./mapbox-map').then(({ createMapboxMap }) => {
        if (!active) return;
        controls.current = createMapboxMap(element, mapboxToken, route.current.trip, select, () => setProvider('Mapbox'), showLocal, presentation);
        syncMap();
      }).catch(showLocal);
    } else {
      showLocal();
    }

    return () => {
      active = false;
      controls.current?.remove();
      controls.current = null;
    };
  }, [isDriving, immersive]);

  return (
    <>
      <div className={`map-canvas ${immersive ? 'map-canvas--immersive' : 'map-canvas--summary'}`}>
        <div className="map-engine" ref={container} aria-label={`Mapa de la ruta ${trip.name}`} />
        {children}
        <div className="map-tools" aria-label="Controles del mapa" role="group">
          <button type="button" title="Acercar" aria-label="Acercar mapa" onClick={() => {
            following.current = false;
            controls.current?.zoom(1);
          }}><Plus size={17} /></button>
          <button type="button" title="Alejar" aria-label="Alejar mapa" onClick={() => {
            following.current = false;
            controls.current?.zoom(-1);
          }}><Minus size={17} /></button>
          <button type="button" title="Ver recorrido completo" aria-label="Ver recorrido completo" onClick={() => {
            following.current = false;
            controls.current?.fit();
          }}><Maximize size={17} /></button>
          {navigation && <button type="button" title="Centrar en el camión" aria-label="Centrar en el camión" onClick={() => {
            following.current = true;
            if (currentNavigation.current) controls.current?.setNavigation({ ...currentNavigation.current, follow: true }, true);
          }}><LocateFixed size={17} /></button>}
          <button type="button" className="map-perspective" aria-label="Vista 3D" aria-pressed={perspective && provider === 'Mapbox'} title={provider === 'Mapbox' ? 'Cambiar entre 2D y 3D' : 'Vista 3D disponible con Mapbox'} disabled={provider !== 'Mapbox'}
            onClick={() => {
              controls.current?.setPerspective?.(!perspective);
              setPerspective(!perspective);
            }}>{perspective && provider === 'Mapbox' ? '3D' : '2D'}</button>
        </div>
      </div>
      <div className={immersive ? 'sr-only' : 'map-footer'}>
        <div className="map-legend" aria-label="Leyenda">
          {navigation && <span><i className="vehicle-legend" /> Camión simulado</span>}
          <span><Warehouse size={14} /> Base</span>
          <span><i className="legend-dot" /> Entrega</span>
          <span><Pause size={14} /> Pausa</span>
          <span><Fuel size={14} /> Repostaje</span>
        </div>
        <span className="map-provider">{provider}</span>
      </div>
    </>
  );
}
