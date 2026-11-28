import { useEffect, useRef, useState } from 'react';
import type React from 'react';

export function useSheetDrag(isOpen: boolean, onClose: () => void, durationMs = 290) {
  const [closing, setClosing] = useState(false);
  const closingLock = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const panelRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);

  const close = () => {
    if (closingLock.current) return;
    closingLock.current = true;
    if (panelRef.current) {
      panelRef.current.style.animation = '';
    }
    setClosing(true);
    window.setTimeout(() => {
      closingLock.current = false;
      setClosing(false);
      onCloseRef.current();
    }, durationMs);
  };

  useEffect(() => {
    if (isOpen) {
      closingLock.current = false;
      setClosing(false);
    }
  }, [isOpen]);

  const dragHandlers = {
    onTouchStart: (e: React.TouchEvent) => {
      startYRef.current = e.touches[0].clientY;
      if (panelRef.current) panelRef.current.style.animation = 'none';
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (startYRef.current === null) return;
      const dy = e.touches[0].clientY - startYRef.current;
      if (panelRef.current && dy > 0) {
        panelRef.current.style.transform = `translateY(${dy}px)`;
      }
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const startY = startYRef.current;
      startYRef.current = null;
      const panel = panelRef.current;
      if (!panel || startY === null) return;
      const dy = (e.changedTouches[0]?.clientY ?? startY) - startY;
      if (dy > 90) {
        panel.style.transition = 'transform 0.2s ease-in';
        panel.style.transform = 'translateY(105%)';
        window.setTimeout(() => onCloseRef.current(), 190);
      } else {
        panel.style.transition = 'transform 0.18s';
        panel.style.transform = '';
        window.setTimeout(() => {
          panel.style.transition = '';
        }, 200);
      }
    },
  };

  return { closing, close, panelRef, dragHandlers };
}
