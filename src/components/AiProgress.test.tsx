import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AiProgress from './AiProgress';
import { startAiProgress } from '@/lib/aiProgress';

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('AI progress request lifecycle', () => {
  it('keeps elapsed time when a pending request panel reopens', () => {
    vi.useFakeTimers();
    const request = startAiProgress(0);
    const view = render(<AiProgress task="clarity" request={request} />);
    view.unmount();
    act(() => vi.advanceTimersByTime(16000));
    render(<AiProgress task="clarity" request={request} />);
    expect(screen.getByText('Taking longer than estimated. Still working…')).toBeInTheDocument();
  });
  it('keeps initial estimate while input changes and cleans up on request end', () => {
    vi.useFakeTimers();
    const view = render(<AiProgress task="rewrite" inputChars={0} />);
    expect(screen.getByText('About 18–27s left')).toBeInTheDocument();
    view.rerender(<AiProgress task="rewrite" inputChars={3800} />);
    expect(screen.getByText('About 18–27s left')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(18000));
    expect(screen.getByText('Taking longer than estimated. Still working…')).toBeInTheDocument();
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
    render(<AiProgress task="rewrite" inputChars={0} />);
    expect(screen.getByText('About 18–27s left')).toBeInTheDocument();
  });
});
