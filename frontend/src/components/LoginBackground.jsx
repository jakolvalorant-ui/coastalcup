import { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';

const ORBS = [
  { color: '#E67E22', size: 280, x: '15%', y: '12%', duration: 22, delay: 0 },
  { color: '#3D2B1F', size: 380, x: '72%', y: '68%', duration: 28, delay: 2 },
  { color: '#D9822B', size: 250, x: '58%', y: '8%',  duration: 18, delay: 1 },
  { color: '#3D2B1F', size: 320, x: '8%',  y: '72%', duration: 25, delay: 3 },
  { color: '#F0A34D', size: 220, x: '42%', y: '48%', duration: 20, delay: 1.5 },
];

export default function LoginBackground() {
  const [reducedMotion, setReducedMotion] = useState(false);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { stiffness: 40, damping: 20 });
  const springY = useSpring(mouseY, { stiffness: 40, damping: 20 });
  const px = useTransform(springX, [-0.5, 0.5], [-24, 24]);
  const py = useTransform(springY, [-0.5, 0.5], [-18, 18]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    if (reducedMotion) return undefined;
    const onMove = (e) => {
      mouseX.set(e.clientX / window.innerWidth - 0.5);
      mouseY.set(e.clientY / window.innerHeight - 0.5);
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [reducedMotion, mouseX, mouseY]);

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <div className="absolute inset-0 bg-gradient-to-br from-[#0D0B0A] via-[#1A1410] to-[#3D2B1F]" />
      <motion.div className="absolute inset-0" style={{ x: reducedMotion ? 0 : px, y: reducedMotion ? 0 : py }}>
        {ORBS.map((o, i) => (
          <motion.div
            key={i}
            className="absolute rounded-full"
            style={{ left: o.x, top: o.y, width: o.size, height: o.size, background: o.color, filter: `blur(${o.size * 0.4}px)` }}
            animate={reducedMotion ? { opacity: 0.24 } : {
              x: [0, 30, -20, 15, 0], y: [0, -25, 20, -12, 0],
              scale: [1, 1.15, 0.95, 1.08, 1], opacity: [0.2, 0.35, 0.28, 0.32, 0.2],
            }}
            transition={{ duration: o.duration, delay: o.delay, repeat: Infinity, ease: 'easeInOut' }}
          />
        ))}
      </motion.div>
      {/* particles, beans, steam, sweep, vignette follow the same pattern as your original component */}
    </div>
  );
}