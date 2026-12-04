import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HeroSection } from '@/components/home/HeroSection';

function mockMatchMedia(mobile = false) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('max-width: 767px') ? mobile : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('HeroSection video & end-of-video reveal', () => {
  beforeEach(() => {
    mockMatchMedia(false);
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
    HTMLMediaElement.prototype.pause = vi.fn();
  });

  it('keeps text hidden while playing, reveals with transition on ended, and has no Skip button', () => {
    const { container } = render(<HeroSection />);
    const video = container.querySelector('video');
    expect(video).not.toBeNull();
    expect(video?.hasAttribute('loop')).toBe(false);
    expect(video?.getAttribute('src')).toBe('/assets/video/hero_video.mp4');
    expect(screen.queryByRole('button', { name: /skip/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /replay/i })).toBeNull();

    const headline = screen.getByRole('heading', {
      name: 'Book Your Farm for a Relaxing Stay',
      hidden: true,
    });
    expect(headline.className).toContain('opacity-0');
    expect(headline.className).not.toContain('opacity-100');

    if (!video) throw new Error('Expected video element');
    fireEvent.ended(video);
    expect(headline.className).toContain('opacity-100');
    expect(screen.getByRole('button', { name: /replay intro video/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /replay intro video/i }));
    expect(headline.className).toContain('opacity-0');
    expect(screen.queryByRole('button', { name: /replay/i })).toBeNull();
  });

  it('does not reveal text prematurely when play() rejects with AbortError', async () => {
    HTMLMediaElement.prototype.play = vi
      .fn()
      .mockRejectedValue(new DOMException('Interrupted', 'AbortError'));
    render(<HeroSection />);
    await Promise.resolve();
    const headline = screen.getByRole('heading', {
      name: 'Book Your Farm for a Relaxing Stay',
      hidden: true,
    });
    expect(headline.className).toContain('opacity-0');
  });

  it('uses dedicated mobile video on small screens (<768px)', () => {
    mockMatchMedia(true);
    const { container } = render(<HeroSection />);
    const video = container.querySelector('video');
    expect(video?.getAttribute('src')).toBe('/assets/video/hero_video_mobile.mp4');
  });
});
