import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import Countdown from './Countdown.jsx';

describe('Countdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing when the phase has no timer', () => {
    const { container } = render(
      <Countdown remainingMs={null} receivedAt={Date.now()} label="Dawn in" />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the label and the time as m:ss', () => {
    render(
      <Countdown remainingMs={90_000} receivedAt={Date.now()} label="Dawn in" />,
    );
    expect(screen.getByRole('timer')).toBeInTheDocument();
    expect(screen.getByText('Dawn in')).toBeInTheDocument();
    expect(screen.getByText('1:30')).toBeInTheDocument();
  });

  it('pads seconds to two digits', () => {
    render(
      <Countdown remainingMs={5_000} receivedAt={Date.now()} label="Vote ends" />,
    );
    expect(screen.getByText('0:05')).toBeInTheDocument();
  });

  it('counts down as time passes', () => {
    render(
      <Countdown remainingMs={90_000} receivedAt={Date.now()} label="Dawn in" />,
    );
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByText('1:00')).toBeInTheDocument();
  });

  it('stops at 0:00 and never goes negative', () => {
    render(
      <Countdown remainingMs={2_000} receivedAt={Date.now()} label="Dawn in" />,
    );
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByText('0:00')).toBeInTheDocument();
  });

  it('stops its timer on unmount', () => {
    const { unmount } = render(
      <Countdown remainingMs={60_000} receivedAt={Date.now()} label="Dawn in" />,
    );
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
