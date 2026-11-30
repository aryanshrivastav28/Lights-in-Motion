"use client";

import React, { useEffect, useState } from "react";

/**
 * AntiInspectSecurity
 * Comprehensive protection against inspecting source code, opening DevTools,
 * right-click context menus, and keyboard inspection shortcuts.
 */
export const AntiInspectSecurity: React.FC = () => {
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);

  useEffect(() => {
    // 1. Prevent Right-Click (Context Menu)
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      showNotice("Right-click & Inspect option is disabled on this store for security.");
      return false;
    };

    // 2. Prevent Keyboard Inspection Shortcuts
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = typeof navigator !== "undefined" && /Mac|iPod|iPhone|iPad/.test(navigator.platform);
      const isCmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      // F12 key
      if (e.key === "F12" || e.keyCode === 123) {
        e.preventDefault();
        e.stopPropagation();
        showNotice("Developer tools (F12) access is restricted.");
        return false;
      }

      // Ctrl + Shift + I or Cmd + Option + I (Inspect)
      if (isCmdOrCtrl && e.shiftKey && (e.key === "I" || e.key === "i" || e.keyCode === 73)) {
        e.preventDefault();
        e.stopPropagation();
        showNotice("Inspect element is blocked.");
        return false;
      }

      // Ctrl + Shift + J or Cmd + Option + J (Console)
      if (isCmdOrCtrl && e.shiftKey && (e.key === "J" || e.key === "j" || e.keyCode === 74)) {
        e.preventDefault();
        e.stopPropagation();
        showNotice("Console access is blocked.");
        return false;
      }

      // Ctrl + Shift + C or Cmd + Option + C (Element selector)
      if (isCmdOrCtrl && e.shiftKey && (e.key === "C" || e.key === "c" || e.keyCode === 67)) {
        e.preventDefault();
        e.stopPropagation();
        showNotice("Element inspector is blocked.");
        return false;
      }

      // Ctrl + Shift + K (Firefox Console)
      if (isCmdOrCtrl && e.shiftKey && (e.key === "K" || e.key === "k" || e.keyCode === 75)) {
        e.preventDefault();
        e.stopPropagation();
        showNotice("Developer tools access is blocked.");
        return false;
      }

      // Ctrl + U or Cmd + Option + U (View Source)
      if (isCmdOrCtrl && (e.key === "U" || e.key === "u" || e.keyCode === 85)) {
        e.preventDefault();
        e.stopPropagation();
        showNotice("Viewing page source code is disabled.");
        return false;
      }

      // Ctrl + S or Cmd + S (Save page)
      if (isCmdOrCtrl && (e.key === "S" || e.key === "s" || e.keyCode === 83)) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    };

    // 3. Prevent Dragging Media to Inspect / Save
    const handleDragStart = (e: DragEvent) => {
      e.preventDefault();
      return false;
    };

    // 4. DevTools Detection via Dimension Difference & Debugger Threshold
    let devToolsOpen = false;
    const detectDevTools = () => {
      // Dimension threshold (DevTools docked to right or bottom)
      const threshold = 160;
      const widthThreshold = window.outerWidth - window.innerWidth > threshold;
      const heightThreshold = window.outerHeight - window.innerHeight > threshold;

      if ((widthThreshold || heightThreshold) && window.outerWidth > 0 && window.outerHeight > 0) {
        if (!devToolsOpen) {
          devToolsOpen = true;
          showNotice("Developer inspection tools detected and blocked.");
        }
      } else {
        devToolsOpen = false;
      }
    };

    // 5. Anti-Debugging / Console Clear Trap
    const debuggerInterval = setInterval(() => {
      // Clear console continuously
      try {
        console.clear();
      } catch {}

      // Measure debugger timing
      const start = performance.now();
      // eslint-disable-next-line no-debugger
      debugger;
      const end = performance.now();

      // If DevTools is open, debugger statement causes a measurable freeze (>100ms)
      if (end - start > 100) {
        showNotice("Security Alert: Developer debugging detected.");
      }
    }, 2000);

    const resizeInterval = setInterval(detectDevTools, 1000);

    // Attach event listeners
    document.addEventListener("contextmenu", handleContextMenu, { capture: true });
    document.addEventListener("keydown", handleKeyDown, { capture: true });
    document.addEventListener("dragstart", handleDragStart, { capture: true });

    return () => {
      document.removeEventListener("contextmenu", handleContextMenu, { capture: true });
      document.removeEventListener("keydown", handleKeyDown, { capture: true });
      document.removeEventListener("dragstart", handleDragStart, { capture: true });
      clearInterval(debuggerInterval);
      clearInterval(resizeInterval);
    };
  }, []);

  const showNotice = (msg: string) => {
    setBlockedNotice(msg);
    setTimeout(() => {
      setBlockedNotice(null);
    }, 3500);
  };

  if (!blockedNotice) return null;

  return (
    <div
      role="alert"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[999999] bg-black/95 text-white backdrop-blur-xl border border-white/20 shadow-2xl rounded-2xl px-5 py-3.5 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200 pointer-events-none select-none max-w-[92vw]"
    >
      <div className="w-8 h-8 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center shrink-0 border border-red-500/30">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
      </div>
      <div>
        <span className="block text-xs font-bold font-sans tracking-wide">
          Security Restriction
        </span>
        <span className="block text-[11px] text-neutral-300 font-sans mt-0.5">
          {blockedNotice}
        </span>
      </div>
    </div>
  );
};
