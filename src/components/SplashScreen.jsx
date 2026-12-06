import { useEffect, useState, useRef } from "react";

const STARS = Array.from({ length: 90 }, (_, i) => ({
  id: i,
  size: Math.random() * 2 + 0.5,
  top: Math.random() * 100,
  left: Math.random() * 100,
  duration: (Math.random() * 3 + 1.5).toFixed(1),
  opacity: (Math.random() * 0.6 + 0.2).toFixed(2),
  delay: (Math.random() * 4).toFixed(1),
}));

const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  color: ["#a78bfa", "#38bdf8", "#f472b6", "#34d399", "#fbbf24"][i % 5],
  bottom: Math.random() * 40 + 20,
  left: Math.random() * 80 + 10,
  duration: (Math.random() * 2 + 1.8).toFixed(1),
  delay: (Math.random() * 3).toFixed(1),
}));

export default function SplashScreen({ onFinish }) {
  const [alive, setAlive] = useState(false);
  const progressRef = useRef(null);

  useEffect(() => {
    const t1 = setTimeout(() => setAlive(true), 300);
    const t2 = onFinish ? setTimeout(onFinish, 4000) : null;
    return () => {
      clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, [onFinish]);

  // Reset progress bar width trick for CSS transition
  useEffect(() => {
    if (alive && progressRef.current) {
      progressRef.current.style.transition = "none";
      progressRef.current.style.width = "0%";
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          progressRef.current.style.transition = "width 3s cubic-bezier(0.4,0,0.2,1)";
          progressRef.current.style.width = "100%";
        });
      });
    }
  }, [alive]);

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@300;400;700;900&display=swap');

        @keyframes mc-twinkle {
          0%   { opacity: 0; transform: scale(0.6); }
          100% { opacity: var(--op); transform: scale(1.2); }
        }
        @keyframes mc-orbit-1 {
          from { transform: rotate(0deg) translateY(-90px); }
          to   { transform: rotate(360deg) translateY(-90px); }
        }
        @keyframes mc-orbit-2 {
          from { transform: rotate(0deg) translateY(-130px); }
          to   { transform: rotate(360deg) translateY(-130px); }
        }
        @keyframes mc-orbit-3 {
          from { transform: rotate(0deg) translateY(-160px); }
          to   { transform: rotate(360deg) translateY(-160px); }
        }
        @keyframes mc-scan {
          0%   { top: -10%; }
          100% { top: 110%; }
        }
        @keyframes mc-pulse-out {
          0%   { transform: translate(-50%,-50%) scale(1); opacity: 0.7; }
          100% { transform: translate(-50%,-50%) scale(2.8); opacity: 0; }
        }
        @keyframes mc-float-up {
          0%   { opacity: 0; transform: translateY(0) scale(0); }
          20%  { opacity: 0.7; transform: translateY(-20px) scale(1); }
          100% { opacity: 0; transform: translateY(-100px) scale(0.4); }
        }
        @keyframes mc-brand-glow {
          0%, 100% { filter: blur(18px); opacity: 0.4; }
          50%       { filter: blur(24px); opacity: 0.6; }
        }
      `}</style>

      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 9999,
          background: "#060612",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          fontFamily: "'Sora', sans-serif",
        }}
      >
        {/* Nebula blobs */}
        {[
          { w: 340, h: 340, color: "#5b21ff", top: -60, left: -60 },
          { w: 280, h: 280, color: "#ff2d7a", bottom: -40, right: -40 },
          { w: 220, h: 220, color: "#00c9e0", top: "40%", left: "30%" },
        ].map((n, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              width: n.w,
              height: n.h,
              borderRadius: "50%",
              background: n.color,
              filter: "blur(80px)",
              opacity: alive ? 0.18 : 0,
              transition: "opacity 1.2s ease",
              top: n.top,
              left: n.left,
              bottom: n.bottom,
              right: n.right,
              transform: n.top === "40%" ? "translate(-50%,-50%)" : undefined,
            }}
          />
        ))}

        {/* Stars */}
        {STARS.map((s) => (
          <div
            key={s.id}
            style={{
              position: "absolute",
              width: s.size,
              height: s.size,
              background: "#fff",
              borderRadius: "50%",
              top: `${s.top}%`,
              left: `${s.left}%`,
              "--op": s.opacity,
              animation: `mc-twinkle ${s.duration}s ease-in-out ${s.delay}s infinite alternate`,
              opacity: 0,
            }}
          />
        ))}

        {/* Grid lines */}
        <svg
          style={{ position: "absolute", inset: 0, opacity: alive ? 1 : 0, transition: "opacity 1s ease 0.4s", pointerEvents: "none" }}
          viewBox="0 0 680 560"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="mc-lineH" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#6d28d9" stopOpacity="0" />
              <stop offset="30%" stopColor="#6d28d9" stopOpacity="0.2" />
              <stop offset="70%" stopColor="#38bdf8" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[140, 280, 420].map((y) => (
            <line key={y} x1="0" y1={y} x2="680" y2={y} stroke="url(#mc-lineH)" strokeWidth="0.5" />
          ))}
        </svg>

        {/* Orbit rings + dots */}
        <div style={{ position: "absolute", width: 320, height: 320, top: "50%", left: "50%", transform: "translate(-50%,-50%)", pointerEvents: "none" }}>
          {[
            { size: 180, delay: "0.3s" },
            { size: 260, delay: "0.5s" },
            { size: 320, delay: "0.7s" },
          ].map((o, i) => (
            <div
              key={i}
              style={{
                position: "absolute",
                width: o.size,
                height: o.size,
                borderRadius: "50%",
                border: "1px solid rgba(255,255,255,0.06)",
                top: "50%",
                left: "50%",
                transform: alive
                  ? "translate(-50%,-50%) scale(1)"
                  : "translate(-50%,-50%) scale(0)",
                transition: `transform 0.9s cubic-bezier(0.22,1,0.36,1) ${o.delay}`,
              }}
            />
          ))}
          {/* Orbiting dots */}
          {[
            { color: "#a78bfa", anim: "mc-orbit-1", dur: "4s" },
            { color: "#38bdf8", anim: "mc-orbit-2", dur: "7s", dir: "reverse" },
            { color: "#f472b6", anim: "mc-orbit-3", dur: "11s" },
          ].map((d, i) => (
            <div
              key={i}
              style={{
                position: "absolute",
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: d.color,
                top: "calc(50% - 3.5px)",
                left: "calc(50% - 3.5px)",
                opacity: alive ? 1 : 0,
                transition: "opacity 0.4s ease",
                animation: `${d.anim} ${d.dur} linear infinite${d.dir ? " " + d.dir : ""}`,
                animationPlayState: alive ? "running" : "paused",
              }}
            />
          ))}
        </div>

        {/* Full Logo Component */}
        <div
          style={{
            position: "relative",
            zIndex: 10,
            transform: alive ? "scale(1) translateY(0)" : "scale(0.8) translateY(20px)",
            opacity: alive ? 1 : 0,
            transition: "all 1.2s cubic-bezier(0.22,1,0.36,1) 0.3s",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <img
            src="/full_logo.png"
            alt="MediChain"
            style={{
              width: "280px",
              height: "auto",
              filter: "drop-shadow(0 0 30px rgba(109,40,217,0.4))"
            }}
          />
        </div>

        {/* Particles */}
        {PARTICLES.map((p) => (
          <div
            key={p.id}
            style={{
              position: "absolute",
              width: 3,
              height: 3,
              borderRadius: "50%",
              background: p.color,
              bottom: `${p.bottom}%`,
              left: `${p.left}%`,
              opacity: 0,
              animation: alive
                ? `mc-float-up ${p.duration}s ease-out ${p.delay}s infinite`
                : "none",
            }}
          />
        ))}

        {/* Progress bar */}
        <div
          style={{
            position: "absolute",
            bottom: 36,
            left: "50%",
            transform: "translateX(-50%)",
            width: 140,
            height: 2,
            background: "rgba(255,255,255,0.08)",
            borderRadius: 2,
            overflow: "hidden",
            opacity: alive ? 1 : 0,
            transition: "opacity 0.4s ease 0.5s",
          }}
        >
          <div
            ref={progressRef}
            style={{
              height: "100%",
              width: "0%",
              background: "linear-gradient(90deg, #6d28d9, #818cf8, #38bdf8)",
              borderRadius: 2,
            }}
          />
        </div>
      </div>
    </>
  );
}