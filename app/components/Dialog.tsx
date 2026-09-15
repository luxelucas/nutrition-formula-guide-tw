"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Native modal dialogs provide focus containment and make the background inert.
export function Dialog({ children, className, label, onClose }: { children: ReactNode; className: string; label: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    document.body.classList.add("modal-open");
    return () => {
      dialog.close();
      if (!document.querySelector("dialog[open]")) document.body.classList.remove("modal-open");
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return <dialog ref={ref} className={className} aria-label={label}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    {children}
  </dialog>;
}
