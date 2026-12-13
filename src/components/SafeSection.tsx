import { Component, type ReactNode } from 'react';

/**
 * Keeps one broken widget from taking down the whole page: if a section throws while rendering, only that section
 * is hidden (or shows `fallback`) and the rest of the page keeps working.
 */
export class SafeSection extends Component<{ name: string; children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: unknown) {
    console.error(`[section:${this.props.name}]`, error);
  }
  override render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
