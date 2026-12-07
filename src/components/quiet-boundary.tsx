'use client';
import { Component, type ReactNode } from 'react';

/**
 * A part of a page that may fail on its own (WI-156, ARCH-1 and ARCH-4): when it throws, the
 * part shows its fallback (nothing by default) and the rest of the page stays. The header's
 * streak and Rumi's brief render nothing; a section of Progress shows one quiet line. Put a
 * `<Suspense>` inside it, so the server renders the rest while the part streams in.
 */
export class QuietBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode; name: string },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error(
      `${this.props.name} failed`,
      error instanceof Error ? error.name : 'Unknown',
    );
  }
  render() {
    return this.state.failed
      ? (this.props.fallback ?? null)
      : this.props.children;
  }
}
