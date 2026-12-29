import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

interface Tilt3DCardProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  liftZ?: number;
  as?: 'div' | 'article';
  onClick?: React.MouseEventHandler<HTMLElement>;
}

export function Tilt3DCard({
  children,
  className = '',
  maxTilt = 4.5,
  liftZ = 8,
  as = 'div',
  onClick,
}: Tilt3DCardProps) {
  const prefersReduced = useReducedMotion();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number>(0);
  const [finePointer, setFinePointer] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setFinePointer(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const enabled = !prefersReduced && finePointer;

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!enabled || !cardRef.current) return;
    const el = cardRef.current;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const ry = (px - 0.5) * 2 * maxTilt;
    const rx = (0.5 - py) * 2 * maxTilt;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      el.style.setProperty('--kx-rx', `${rx.toFixed(2)}deg`);
      el.style.setProperty('--kx-ry', `${ry.toFixed(2)}deg`);
      el.style.setProperty('--kx-tz', `${liftZ}px`);
      el.style.setProperty('--kx-gx', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--kx-gy', `${(py * 100).toFixed(1)}%`);
      el.style.setProperty('--kx-go', '1');
    });
  };

  const handleMouseLeave = () => {
    if (!cardRef.current) return;
    const el = cardRef.current;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      el.style.setProperty('--kx-rx', '0deg');
      el.style.setProperty('--kx-ry', '0deg');
      el.style.setProperty('--kx-tz', '0px');
      el.style.setProperty('--kx-go', '0');
    });
  };

  const Tag = as;

  return (
    <Tag
      ref={cardRef as React.RefObject<HTMLDivElement>}
      onMouseMove={enabled ? handleMouseMove : undefined}
      onMouseLeave={enabled ? handleMouseLeave : undefined}
      onClick={onClick}
      className={`kx-tilt-card relative ${className}`}
    >
      <div
        aria-hidden="true"
        className="kx-tilt-sheen pointer-events-none absolute inset-0 rounded-[inherit] z-10"
      />
      {children}
    </Tag>
  );
}
