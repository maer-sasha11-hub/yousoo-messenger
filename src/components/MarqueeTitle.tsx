import { useRef, useState, useEffect, type ReactNode } from 'react';

/**
 * Title that truncates, and if the text is actually wider than the space,
 * smoothly scrolls back and forth (marquee) instead of getting cut off.
 */
export default function MarqueeTitle({
  text,
  className = '',
  visibleWidth = 120,
}: {
  text: string;
  className?: string;
  visibleWidth?: number;
}) {
  const textRef = useRef<HTMLSpanElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const check = () => setOverflowing(el.scrollWidth > (el.parentElement?.clientWidth ?? 0));
    check();
    const ro = new ResizeObserver(check);
    if (el.parentElement) ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, [text]);

  if (!overflowing) {
    return (
      <span ref={textRef} className={`block truncate ${className}`}>
        {text}
      </span>
    );
  }

  return (
    <span
      className={`block overflow-hidden ${className}`}
      style={{ ['--marquee-visible' as string]: `${visibleWidth}px` }}
    >
      <span ref={textRef} className="marquee-track">
        {text}
      </span>
    </span>
  );
}

export function MarqueeTitleWithChildren({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflowing(el.scrollWidth > (el.parentElement?.clientWidth ?? 0));
    check();
    const ro = new ResizeObserver(check);
    if (el.parentElement) ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, [children]);

  if (!overflowing) {
    return (
      <span ref={ref} className={`block truncate ${className}`}>
        {children}
      </span>
    );
  }

  return (
    <span className={`block overflow-hidden ${className}`}>
      <span ref={ref} className="marquee-track">
        {children}
      </span>
    </span>
  );
}
