import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Fuel, LocateFixed, Maximize, Minus, Moon, Pause, Plus, Warehouse } from 'lucide-react';
import type { Trip } from '../data/trips';
import type { ComparisonOverlay, MapControls, MapProvider, NavigationPosition } from './markers';
import { textos, useTextos } from '../i18n';

const T = textos({
  es: {
    providers: { loading: 'Cargando mapa', mapbox: 'Mapbox', local: 'Mapa local', osm: 'OpenStreetMap', none: 'Mapa no disponible' } satisfies Record<MapProvider, string>,
    mapOfRoute: (name: string) => `Mapa de la ruta ${name}`,
    controls: 'Controles del mapa',
    zoomIn: 'Acercar', zoomInMap: 'Acercar mapa',
    zoomOut: 'Alejar', zoomOutMap: 'Alejar mapa',
    fit: 'Ver recorrido completo',
    center: 'Centrar en el camión',
    view3d: 'Vista 3D', to2d: 'Pasar a vista 2D', to3d: 'Pasar a vista 3D', only3dMapbox: 'Vista 3D disponible con Mapbox',
    legend: 'Leyenda', simulatedTruck: 'Camión simulado', base: 'Base', delivery: 'Entrega', emptyReturn: 'Vuelta en vacío',
    pause: 'Pausa', refuel: 'Repostaje', rest: 'Descanso',
  },
  en: {
    providers: { loading: 'Loading map', mapbox: 'Mapbox', local: 'Local map', osm: 'OpenStreetMap', none: 'Map unavailable' },
    mapOfRoute: (name: string) => `Map of route ${name}`,
    controls: 'Map controls',
    zoomIn: 'Zoom in', zoomInMap: 'Zoom in on the map',
    zoomOut: 'Zoom out', zoomOutMap: 'Zoom out of the map',
    fit: 'View the full route',
    center: 'Centre on the truck',
    view3d: '3D view', to2d: 'Switch to 2D view', to3d: 'Switch to 3D view', only3dMapbox: '3D view is available with Mapbox',
    legend: 'Legend', simulatedTruck: 'Simulated truck', base: 'Depot', delivery: 'Delivery', emptyReturn: 'Empty return leg',
    pause: 'Break', refuel: 'Refuelling', rest: 'Rest stop',
  },
  ca: {
    providers: { loading: 'Carregant el mapa', mapbox: 'Mapbox', local: 'Mapa local', osm: 'OpenStreetMap', none: 'Mapa no disponible' },
    mapOfRoute: (name: string) => `Mapa de la ruta ${name}`,
    controls: 'Controls del mapa',
    zoomIn: 'Apropa', zoomInMap: 'Apropa el mapa',
    zoomOut: 'Allunya', zoomOutMap: 'Allunya el mapa',
    fit: 'Veure el recorregut complet',
    center: 'Centra al camió',
    view3d: 'Vista 3D', to2d: 'Passa a la vista 2D', to3d: 'Passa a la vista 3D', only3dMapbox: 'Vista 3D disponible amb Mapbox',
    legend: 'Llegenda', simulatedTruck: 'Camió simulat', base: 'Base', delivery: 'Lliurament', emptyReturn: 'Tornada en buit',
    pause: 'Pausa', refuel: 'Repostatge', rest: 'Descans',
  },
});

const mapboxToken = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN?.trim();
const hasMapbox = typeof mapboxToken === 'string' && mapboxToken.startsWith('pk.');

export interface RouteMapHandle {
  moveVehicle: (position: NavigationPosition, center?: boolean) => void | Promise<void>;
}

export function RouteMap({ trip, selected, onSelect, navigation, immersive = false, onReady, comparison = null, children, ref }: {
  trip: Trip;
  /** Otra forma de hacer la ruta, dibujada encima para compararla. */
  comparison?: ComparisonOverlay | null;
  selected: string;
  onSelect: (id: string) => void;
  navigation?: NavigationPosition;
  immersive?: boolean;
  onReady?: (ready: boolean) => void;
  children?: ReactNode;
  ref?: Ref<RouteMapHandle>;
}) {
  const t = useTextos(T);
  const container = useRef<HTMLDivElement>(null);
  const controls = useRef<MapControls | null>(null);
  const route = useRef({ trip, selected, onSelect });
  const overlay = useRef(comparison);
  const currentNavigation = useRef(navigation);
  const following = useRef(false);
  const isDriving = Boolean(navigation);
  const [provider, setProvider] = useState<MapProvider>('loading');
  const [perspective, setPerspective] = useState(immersive);
  useEffect(() => { onReady?.(provider !== 'loading'); }, [onReady, provider]);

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

  useEffect(() => {
    overlay.current = comparison;
    controls.current?.setComparison(comparison);
  }, [comparison]);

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
      controls.current?.setComparison(overlay.current);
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
        if (active) setProvider('none');
      });
    };

    if (hasMapbox) {
      import('./mapbox-map').then(({ createMapboxMap }) => {
        if (!active) return;
        controls.current = createMapboxMap(element, mapboxToken, route.current.trip, select, () => setProvider('mapbox'), showLocal, presentation);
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
        <div className="map-engine" ref={container} aria-label={t.mapOfRoute(trip.name)} />
        {children}
        <div className="map-tools" aria-label={t.controls} role="group">
          <button type="button" data-tip={t.zoomIn} data-tip-side="left" aria-label={t.zoomInMap} onClick={() => {
            following.current = false;
            controls.current?.zoom(1);
          }}><Plus size={17} /></button>
          <button type="button" data-tip={t.zoomOut} data-tip-side="left" aria-label={t.zoomOutMap} onClick={() => {
            following.current = false;
            controls.current?.zoom(-1);
          }}><Minus size={17} /></button>
          <button type="button" data-tip={t.fit} data-tip-side="left" aria-label={t.fit} onClick={() => {
            following.current = false;
            controls.current?.fit();
          }}><Maximize size={17} /></button>
          {navigation && <button type="button" data-tip={t.center} data-tip-side="left" aria-label={t.center} onClick={() => {
            following.current = true;
            if (currentNavigation.current) controls.current?.setNavigation({ ...currentNavigation.current, follow: true }, true);
          }}><LocateFixed size={17} /></button>}
          <button type="button" className="map-perspective" aria-label={t.view3d} aria-pressed={perspective && provider === 'mapbox'} data-tip={provider === 'mapbox' ? (perspective ? t.to2d : t.to3d) : t.only3dMapbox} data-tip-side="left" disabled={provider !== 'mapbox'}
            onClick={() => {
              controls.current?.setPerspective?.(!perspective);
              setPerspective(!perspective);
            }}>{perspective && provider === 'mapbox' ? '3D' : '2D'}</button>
        </div>
      </div>
      <div className={immersive ? 'sr-only' : 'map-footer'}>
        <div className="map-legend" aria-label={t.legend}>
          {navigation && <span><i className="vehicle-legend" /> {t.simulatedTruck}</span>}
          <span><Warehouse size={14} /> {t.base}</span>
          <span><i className="legend-dot" /> {t.delivery}</span>
          {!navigation && <span><i className="legend-return" /> {t.emptyReturn}</span>}
          <span><Pause size={14} /> {t.pause}</span>
          <span><Fuel size={14} /> {t.refuel}</span>
          <span><Moon size={14} /> {t.rest}</span>
        </div>
        <span className="map-provider">{t.providers[provider]}</span>
      </div>
    </>
  );
}
