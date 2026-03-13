"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Code2 } from "lucide-react";

interface BridgeAnimationProps {
  isTranspiling: boolean;
  language?: "javascript" | "java" | "solidity";
}

// Particle tags for the "Floating Metadata" effect
const TAGS = [
  { left: "Typescript", right: "uint256" },
  { left: "Local Variable", right: "Storage" },
  { left: "Class", right: "Contract" },
  { left: "OOP", right: "EVM-Ready" }
];

export default function BridgeAnimation({ isTranspiling, language = "javascript" }: BridgeAnimationProps) {
  const [activeTagIndex, setActiveTagIndex] = useState(0);

  // Cycle through tags when transpiling
  useEffect(() => {
    if (!isTranspiling) return;
    
    const interval = setInterval(() => {
      setActiveTagIndex((prev) => (prev + 1) % TAGS.length);
    }, 800);
    
    return () => clearInterval(interval);
  }, [isTranspiling]);

  return (
    <div className="relative w-32 shrink-0 flex flex-col items-center justify-center border-x border-white/5 bg-[#09090b]/50 overflow-hidden z-20 transition-all duration-500">
      
      {/* 2. The "Global Grid" Background with distortion */}
      <div className="absolute inset-0 opacity-20 transition-opacity duration-1000 group-hover:opacity-40">
        <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="currentColor" strokeWidth="0.5" className="text-primary/30" />
            </pattern>
            <radialGradient id="distortion" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="transparent" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.8)" />
            </radialGradient>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
          {/* Gravity well effect when transpiling */}
          {isTranspiling && (
             <motion.rect 
               width="100%" height="100%" fill="url(#distortion)" 
               animate={{ scale: [1, 1.2, 1] }} 
               transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }} 
             />
          )}
        </svg>
      </div>

      {/* Moving scanlines */}
      {isTranspiling && (
        <motion.div 
          className="absolute inset-y-0 left-0 w-full bg-gradient-to-r from-transparent via-primary/20 to-transparent blur-sm"
          animate={{ x: ["-100%", "200%"] }}
          transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
        />
      )}

      {/* Connection Lines */}
      {isTranspiling && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 1 }}>
          <defs>
            <linearGradient id="lineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
               <stop offset="0%" stopColor="rgba(139, 92, 246, 0.8)" /> {/* Polygon Purple */}
               <stop offset="100%" stopColor="rgba(16, 185, 129, 0.8)" /> {/* Emerald Green */}
            </linearGradient>
          </defs>
          {[25, 50, 75].map((percent, i) => (
            <motion.path
              key={i}
              d={`M 0 ${percent}% Q 50% 50% 100% ${percent}%`}
              fill="none"
              stroke="url(#lineGrad)"
              strokeWidth="2"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: [0, 1, 0] }}
              transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.4, ease: "easeInOut" }}
            />
          ))}
        </svg>
      )}

      {/* 1. The Floating Metadata */}
      {isTranspiling && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10 overflow-visible">
            {TAGS.map((tag, i) => (
            <motion.div
                key={i}
                className="absolute flex items-center justify-center w-full"
                initial={{ x: "-80%", opacity: 0, scale: 0.5 }}
                animate={activeTagIndex === i ? {
                x: [ "-80%", "0%", "80%" ],
                opacity: [ 0, 1, 0 ],
                scale: [ 0.8, 1.2, 0.8 ],
                } : { opacity: 0 }}
                transition={{ duration: 1.2, ease: "easeInOut" }}
            >
                {/* Left word (Urban/JS) */}
                <motion.span 
                    className="text-[10px] font-bold text-purple-400 absolute whitespace-nowrap bg-black/40 px-2 py-0.5 rounded-sm border border-purple-500/20 backdrop-blur-sm"
                    animate={{ opacity: [1, 0, 0] }}
                    transition={{ duration: 1.2, times: [0, 0.5, 1] }}
                >
                    {tag.left}
                </motion.span>
                
                {/* Right word (Global/Solidity) */}
                <motion.span 
                    className="text-[10px] font-bold text-emerald-400 absolute whitespace-nowrap bg-black/40 px-2 py-0.5 rounded-sm border border-emerald-500/20 backdrop-blur-sm shadow-[0_0_10px_rgba(16,185,129,0.3)]"
                    animate={{ opacity: [0, 0, 1] }}
                    transition={{ duration: 1.2, times: [0, 0.5, 1] }}
                >
                    {tag.right}
                </motion.span>
            </motion.div>
            ))}
        </div>
      )}

      {/* The Morphing Center Icon */}
      <div className="relative z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#121214] border border-white/10 backdrop-blur-xl shadow-[0_0_30px_rgba(0,0,0,0.5)] overflow-hidden transition-all duration-300 group-hover:border-primary/50">
        
        {/* JS/Java icon state */}
        <motion.div
           className="absolute flex items-center justify-center w-full h-full text-purple-400"
           animate={isTranspiling ? { opacity: 0, scale: 0.5, rotateY: 90 } : { opacity: 1, scale: 1, rotateY: 0 }}
           transition={{ duration: 0.4 }}
        >
           {language === "javascript" ? (
               <div className="font-bold text-xl tracking-tighter">JS</div>
           ) : language === "java" ? (
               <div className="font-bold text-xl tracking-tighter">Java</div>
           ) : (
                <div className="font-bold text-xl tracking-tighter">Sol</div>
           )}
        </motion.div>

        {/* Ethereum Diamond state */}
        <motion.div
           className="absolute flex items-center justify-center w-full h-full text-[#00a180]"
           initial={{ opacity: 0, scale: 0.5, rotateY: -90 }}
           animate={isTranspiling ? { opacity: 1, scale: 1, rotateY: [0, 360] } : { opacity: 0, scale: 0.5, rotateY: -90 }}
           transition={isTranspiling 
             ? { opacity: { duration: 0.4 }, scale: { duration: 0.4 }, rotateY: { duration: 2, repeat: Infinity, ease: "linear" } }
             : { duration: 0.4 }
           }
        >
           <svg width="24" height="24" viewBox="0 0 256 417" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid">
              <path fill="#343434" opacity="0.6" d="M127.961 0l-2.795 9.5v275.668l2.795 2.79 127.962-75.638z" />
              <path fill="#8c8c8c" opacity="0.45" d="M127.962 0L0 212.32l127.962 75.639V154.158z" />
              <path fill="#3c3c3b" opacity="0.8" d="M127.961 312.187l-1.575 1.92v98.199l1.575 4.6L256 236.587z" />
              <path fill="#8c8c8c" opacity="0.45" d="M127.962 416.905v-104.72L0 236.585z" />
              <path fill="#141414" opacity="0.2" d="M127.961 287.958l127.96-75.637-127.96-58.162z" />
              <path fill="#393939" opacity="0.6" d="M0 212.32l127.96 75.638v-133.8z" />
           </svg>
        </motion.div>

        {/* Shockwave border glow during transpilation */}
        {isTranspiling && (
           <motion.div 
             className="absolute inset-0 rounded-2xl ring-2 ring-emerald-500/50"
             animate={{ opacity: [0.2, 0.8, 0.2], scale: [1, 1.05, 1] }}
             transition={{ duration: 1, repeat: Infinity }}
           />
        )}
      </div>

    </div>
  );
}
