import { Fragment, jsx as originalJsx, jsxs as originalJsxs } from 'react/jsx-runtime';
import { jsxDEV as originalDev } from 'react/jsx-dev-runtime';
import { createContext, useContext, type ElementType, type ReactNode } from 'react';
import { translateText, useLanguage, type Language } from './language';
import { resolveText, useTextOverrides } from './text-overrides';
import type { TextOverrides } from './text-overrides-schema';

const PreserveText = createContext(false);
type Props = Record<string, unknown> & { children?: ReactNode; translate?: string };
const wrappers = new Map<ElementType, ElementType>();

/** Admin edits win over the built-in text; hidden texts render nothing. */
function displayText(value: string, language: Language, map: TextOverrides): string | null {
  const resolved = resolveText(value, map);
  if (resolved.hidden) return null;
  return resolved.text ?? translateText(value, language);
}

function onlyHiddenText(value: ReactNode, map: TextOverrides): boolean {
  if (typeof value === 'string') return resolveText(value, map).hidden;
  if (Array.isArray(value)) return value.length > 0 && value.every(item => typeof item === 'string' && resolveText(item, map).hidden);
  return false;
}

function LocalizedText({ value }: { value: string }) {
  const language = useLanguage();
  const map = useTextOverrides();
  const preserve = useContext(PreserveText);
  return preserve ? value : displayText(value, language, map);
}
function componentProps(props: Props): Props {
  const child = (value: ReactNode, key?: number): ReactNode => typeof value === 'string' ? originalJsx(LocalizedText, { value }, key) : Array.isArray(value) ? value.map(child) : value;
  return props.translate === 'no' ? props : { ...props, children: child(props.children) };
}
function localized(type: ElementType): ElementType {
  // Preserve component identity for Radix portals, slots, providers and routers.
  if (typeof type !== 'string') return type;
  const existing = wrappers.get(type);
  if (existing) return existing;
  function LocalizedElement(props: Props) {
    const language = useLanguage();
    const map = useTextOverrides();
    const inherited = useContext(PreserveText);
    const preserve = inherited || props.translate === 'no';
    const next = { ...props };
    if (!preserve) {
      // An element whose whole label the admin deleted (button, option, heading) is removed entirely.
      if (onlyHiddenText(props.children, map)) return null;
      const text = (value: ReactNode): ReactNode => typeof value === 'string' ? displayText(value, language, map) : Array.isArray(value) ? value.map(text) : value;
      next.children = text(props.children);
      for (const name of ['placeholder', 'title', 'aria-label', 'alt']) {
        if (typeof props[name] === 'string') next[name] = displayText(props[name], language, map) ?? '';
      }
    }
    const element = originalJsx(type, next);
    return preserve && !inherited ? originalJsx(PreserveText.Provider, { value: true, children: element }) : element;
  }
  wrappers.set(type, LocalizedElement);
  return LocalizedElement;
}
export { Fragment };
export function jsx(type: ElementType, props: Props, key?: string) { return originalJsx(localized(type), typeof type === 'string' ? props : componentProps(props), key); }
export function jsxs(type: ElementType, props: Props, key?: string) { return originalJsxs(localized(type), typeof type === 'string' ? props : componentProps(props), key); }
export function jsxDEV(type: ElementType, props: Props, key: string | undefined, staticChildren: boolean, source: unknown, self: unknown) {
  return originalDev(localized(type), typeof type === 'string' ? props : componentProps(props), key, staticChildren, source as Parameters<typeof originalDev>[4], self);
}
