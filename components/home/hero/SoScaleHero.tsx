"use client";

import React, { useEffect, useState } from "react";
import { motion, useMotionValueEvent, useMotionValue, MotionValue } from "framer-motion";

export interface SoScaleHeroProps {
  scrollYProgress?: MotionValue<number>;
}

export const SoScaleHero: React.FC<SoScaleHeroProps> = ({ scrollYProgress }) => {
  const [isRevealed, setIsRevealed] = useState<boolean>(false);
  const [hasEntered, setHasEntered] = useState<boolean>(false);

  // Fallback MotionValue in case scrollYProgress is not passed
  const fallbackMotionValue = useMotionValue(0);
  const activeProgress = scrollYProgress || fallbackMotionValue;

  useEffect(() => {
    // Initial page load entrance animation
    const timer = setTimeout(() => {
      setIsRevealed(true);
      setHasEntered(true);
    }, 700);

    return () => clearTimeout(timer);
  }, []);

  // Listen to scroll progress to reverse animation on scroll down, and forward on scroll up
  useMotionValueEvent(activeProgress, "change", (latest) => {
    if (!hasEntered) return;
    
    if (latest > 0.12 && isRevealed) {
      setIsRevealed(false); // Reverses: 'IGHTINMOTION' folds back, 'L' slides back to center
    } else if (latest <= 0.12 && !isRevealed) {
      setIsRevealed(true); // Forwards: 'L' shifts left, 'IGHTINMOTION' unfolds
    }
  });

  return (
    <div className="relative w-full h-full min-h-[85svh] sm:min-h-[100svh] bg-transparent text-black select-none overflow-hidden flex flex-col items-center justify-center">
      {/* Main Logo Container */}
      <div className="relative z-10 flex items-center justify-center w-full px-2 sm:px-4 text-center">
        <div className="inline-flex items-center justify-center max-w-full py-2 sm:py-3">
          {/* Animated Letter 'L' */}
          <motion.span
            layout
            transition={{
              type: "spring",
              stiffness: 55,
              damping: 16,
              mass: 1.5,
            }}
            className="text-[7.6vw] sm:text-8xl md:text-9xl lg:text-[11.5vw] font-black tracking-tighter leading-none text-black shrink-0 font-sans transform-gpu antialiased"
          >
            L
          </motion.span>

          {/* Unfolding Remaining Letters 'IGHTINMOTION' */}
          <motion.div
            initial={{ width: 0, opacity: 0 }}
            animate={{
              width: isRevealed ? "auto" : 0,
              opacity: isRevealed ? 1 : 0,
            }}
            transition={{
              duration: isRevealed ? 1.8 : 1.2,
              ease: [0.16, 1, 0.3, 1], // Smooth cubic ease
              opacity: { duration: isRevealed ? 1.4 : 0.8, delay: isRevealed ? 0.2 : 0 },
            }}
            className="overflow-hidden flex items-center whitespace-nowrap shrink-0 py-2 sm:py-3"
          >
            <motion.span
              initial={{ x: -40, opacity: 0 }}
              animate={{
                x: isRevealed ? 0 : -40,
                opacity: isRevealed ? 1 : 0,
              }}
              transition={{
                duration: isRevealed ? 1.6 : 1.0,
                ease: [0.16, 1, 0.3, 1],
                delay: isRevealed ? 0.15 : 0,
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
          className="mt-4 inline-flex items-center gap-1.5 bg-black text-white text-[11px] font-bold uppercase tracking-wider px-5 py-2.5 rounded-full shadow-md active:scale-95 transition-transform"
        >
          <span>Explore Setup</span>
          <span className="text-xs">↓</span>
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
