"use client";

import React, { useEffect, useState } from "react";
import { motion, useMotionValueEvent, useMotionValue, MotionValue } from "framer-motion";

export interface SoScaleHeroProps {
  scrollYProgress?: MotionValue<number>;
}

export const SoScaleHero: React.FC<SoScaleHeroProps> = ({ scrollYProgress }) => {
  // Render complete logo immediately on SSR/first-paint so mobile cold loads show instant LCP
  const [isRevealed, setIsRevealed] = useState<boolean>(true);
  const [hasEntered, setHasEntered] = useState<boolean>(false);

  // Fallback MotionValue in case scrollYProgress is not passed
  const fallbackMotionValue = useMotionValue(0);
  const activeProgress = scrollYProgress || fallbackMotionValue;

  useEffect(() => {
    setHasEntered(true);
  }, []);

  // Listen to scroll progress to reverse animation on scroll down, and forward on scroll up
  useMotionValueEvent(activeProgress, "change", (latest) => {
    if (!hasEntered || !scrollYProgress) return;
    
    if (latest > 0.12 && isRevealed) {
      setIsRevealed(false); // Reverses: 'IGHTINMOTION' folds back
    } else if (latest <= 0.12 && !isRevealed) {
      setIsRevealed(true); // Forwards: 'IGHTINMOTION' unfolds
    }
  });

  return (
    <div className="relative w-full h-full min-h-[85svh] sm:min-h-[100svh] bg-transparent text-black select-none overflow-hidden flex flex-col items-center justify-center">
      {/* Main Logo Container */}
      <div className="relative z-10 flex items-center justify-center w-full px-2 sm:px-4 text-center">
        <div className="inline-flex items-center justify-center max-w-full py-2 sm:py-3">
          {/* Letter 'L' */}
          <span
            className="text-[7.6vw] sm:text-8xl md:text-9xl lg:text-[11.5vw] font-black tracking-tighter leading-none text-black shrink-0 font-sans antialiased"
          >
            L
          </span>

          {/* Remaining Letters 'IGHTINMOTION' (visible immediately at t=0; animates only on desktop scroll) */}
          <motion.div
            initial={false}
            animate={{
              width: isRevealed ? "auto" : 0,
              opacity: isRevealed ? 1 : 0,
            }}
            transition={{
              duration: isRevealed ? 0.45 : 0.35,
              ease: [0.16, 1, 0.3, 1],
              opacity: { duration: isRevealed ? 0.35 : 0.25 },
            }}
            className="overflow-hidden flex items-center whitespace-nowrap shrink-0 py-2 sm:py-3"
          >
            <motion.span
              initial={false}
              animate={{
                x: isRevealed ? 0 : -20,
                opacity: isRevealed ? 1 : 0,
              }}
              transition={{
                duration: isRevealed ? 0.4 : 0.3,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="text-[7.6vw] sm:text-8xl md:text-9xl lg:text-[11.5vw] font-black tracking-tighter leading-none text-black font-sans transform-gpu antialiased"
            >
              IGHTINMOTION
            </motion.span>
          </motion.div>
        </div>
      </div>

      {/* Mobile Subtitle & Explore Button */}
      <div className="relative z-10 flex flex-col items-center mt-3 sm:hidden px-4 text-center">
        <p className="text-[11px] font-mono tracking-[0.18em] uppercase text-neutral-600 font-semibold max-w-xs leading-relaxed">
          Cinema &amp; Gaming Ambient Illumination
        </p>
        <a
          href="#hardware-showcase"
          className="mt-4 inline-flex items-center gap-1.5 bg-black/[0.03] hover:bg-black/[0.06] border border-black/15 text-neutral-800 text-[11px] font-mono font-semibold uppercase tracking-[0.18em] px-4 py-2 rounded-full active:scale-95 transition-all"
        >
          <span>Explore Setup</span>
          <span className="text-xs text-neutral-600">↓</span>
        </a>
      </div>

      {/* Subtle Desktop Scroll Hint */}
      <div className="hidden sm:flex absolute bottom-6 sm:bottom-10 z-10 flex-col items-center gap-1 opacity-50 hover:opacity-90 transition-opacity pointer-events-none">
        <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-neutral-600">
          Scroll to explore
        </span>
        <motion.span
          animate={{ y: [0, 4, 0] }}
          transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
          className="text-xs text-neutral-500"
        >
          ↓
        </motion.span>
      </div>
    </div>
  );
};

export default SoScaleHero;
