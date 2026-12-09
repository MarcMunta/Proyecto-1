import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';

interface RouteChoice {
  href: string;
  name: string;
  detail: string;
}

export function RoutePicker({ label, icon: Icon, options, value, selectedDetail }: {
  label: string;
  icon: LucideIcon;
  options: RouteChoice[];
  value: string;
  selectedDetail?: string;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const current = options.find(({ href }) => href === value) ?? options[0];
  const detail = selectedDetail ?? current.detail;

  useEffect(() => {
    panel.current?.hidePopover();
  }, [value]);

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const links = Array.from(event.currentTarget.querySelectorAll('a'));
    const index = links.indexOf(event.target as HTMLAnchorElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? links.length - 1
      : index === -1 ? (step > 0 ? 0 : links.length - 1)
      : (index + step + links.length) % links.length;
    event.preventDefault();
    links[next]?.focus();
  }

  if (!('popover' in HTMLElement.prototype)) {
    return (
      <label className="map-select route-picker">
        <Icon size={17} aria-hidden="true" />
        <span className="sr-only">{label}</span>
        <select value={current.href} onChange={(event) => { window.location.hash = event.target.value; }}>
          {options.map(({ href, name, detail }) => <option key={href} value={href}>{name} · {detail}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </label>
    );
  }

  return (
    <>
      <button type="button" className="route-picker route-picker-trigger" popoverTarget={id}
        aria-label={`${label}. ${current.name}, ${detail}`}>
        <span className="route-picker-icon"><Icon size={17} aria-hidden="true" /></span>
        <span className="route-picker-copy"><strong>{current.name}</strong><small>{detail}</small></span>
        <ChevronDown className="route-picker-chevron" size={16} aria-hidden="true" />
      </button>
      <div id={id} ref={panel} popover="auto" className="route-picker-panel" onKeyDown={moveFocus}
        onToggle={(event) => {
          if (event.newState === 'open') event.currentTarget.querySelector<HTMLAnchorElement>('[aria-current]')?.focus();
        }}>
        <div className="route-picker-heading"><Icon size={16} aria-hidden="true" /><strong id={`${id}-label`}>{label}</strong></div>
        <ul aria-labelledby={`${id}-label`}>
          {options.map(({ href, name, detail }) => (
            <li key={href}>
              <a href={href} aria-current={href === current.href ? 'page' : undefined} onClick={(event) => {
                if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) panel.current?.hidePopover();
              }}>
                <span className="route-picker-copy"><strong>{name}</strong><small>{detail}</small></span>
                {href === current.href && <Check size={17} aria-hidden="true" />}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
