import { useEffect, useRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Armchair,
  Building2,
  Cake,
  Camera,
  Compass,
  Crown,
  Flower2,
  Gem,
  Heart,
  LampCeiling,
  Music,
  Palette,
  PartyPopper,
  Sofa,
  Sparkles,
  Star,
  UtensilsCrossed,
  Wine,
  type LucideIcon,
} from "lucide-react";

const DECOR_ICONS: LucideIcon[] = [
  LampCeiling,
  Sparkles,
  Flower2,
  Gem,
  Crown,
  Wine,
  Armchair,
  Sofa,
  Palette,
  Music,
  Building2,
  PartyPopper,
  UtensilsCrossed,
  Cake,
  Camera,
  Heart,
  Star,
  Compass,
];

const DARK_PALETTE = [
  "56, 189, 248",
  "129, 140, 248",
  "251, 191, 36",
  "232, 121, 249",
];

const LIGHT_PALETTE = [
  "2, 132, 199",
  "79, 70, 229",
  "217, 119, 6",
  "162, 28, 175",
];

interface IconParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  rotation: number;
  vRot: number;
  baseSize: number;
  iconIndex: number;
  colorIndex: number;
}

type SpriteCache = Map<string, HTMLImageElement>;

function buildIconSprites(): SpriteCache {
  const cache: SpriteCache = new Map();
  const palettes = [
    { key: "dark", colors: DARK_PALETTE },
    { key: "light", colors: LIGHT_PALETTE },
  ];

  for (const { key, colors } of palettes) {
    colors.forEach((rgb, colorIndex) => {
      const stroke = `rgb(${rgb})`;
      DECOR_ICONS.forEach((Icon, iconIndex) => {
        const svgMarkup = renderToStaticMarkup(
          <Icon
            xmlns="http://www.w3.org/2000/svg"
            width={48}
            height={48}
            viewBox="0 0 24 24"
            fill="none"
            stroke={stroke}
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
        const img = new Image();
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
        cache.set(`${key}-${colorIndex}-${iconIndex}`, img);
      });
    });
  }

  return cache;
}

export function SalonFuturisticBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sprites = buildIconSprites();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const mouse = { x: -9999, y: -9999, active: false };
    let nodes: IconParticle[] = [];
    let rafId = 0;

    const createNodes = () => {
      const count = width < 768 ? 48 : 88;
      nodes = Array.from({ length: count }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.45,
        vy: (Math.random() - 0.5) * 0.45,
        z: 0.35 + Math.random() * 0.65,
        vz: (Math.random() - 0.5) * 0.0035,
        rotation: (Math.random() - 0.5) * 0.5,
        vRot: (Math.random() - 0.5) * 0.005,
        baseSize: 10 + Math.random() * 6,
        iconIndex: idx % DECOR_ICONS.length,
        colorIndex: idx % DARK_PALETTE.length,
      }));
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      createNodes();
    };

    const onPointerMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    };

    const onPointerLeave = () => {
      mouse.active = false;
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);

    const maxLinkDist = 220;
    const mouseRadius = 200;
    const startTime = performance.now();

    const render = (now: number) => {
      const t = (now - startTime) / 1000;
      const cx = width * 0.5;
      const cy = height * 0.5;
      const isDark = document.documentElement.classList.contains("dark");
      const themeKey = isDark ? "dark" : "light";
      const activePalette = isDark ? DARK_PALETTE : LIGHT_PALETTE;

      ctx.clearRect(0, 0, width, height);

      const projected: Array<{
        px: number;
        py: number;
        size: number;
        alpha: number;
        rotation: number;
        rgb: string;
        boost: number;
        iconIndex: number;
        colorIndex: number;
      }> = [];

      for (const n of nodes) {
        if (!reducedMotion) {
          n.x += n.vx;
          n.y += n.vy;
          n.z += n.vz;
          n.rotation += n.vRot;

          if (n.z > 1.0) {
            n.z = 1.0;
            n.vz *= -1;
          } else if (n.z < 0.35) {
            n.z = 0.35;
            n.vz *= -1;
          }

          if (n.x < -30) n.x = width + 30;
          else if (n.x > width + 30) n.x = -30;
          if (n.y < -30) n.y = height + 30;
          else if (n.y > height + 30) n.y = -30;
        }

        const dxCenter = n.x - cx;
        const dyCenter = n.y - cy;
        const distCenter = Math.hypot(dxCenter, dyCenter) || 1;
        const wave = reducedMotion ? 0 : Math.sin(distCenter * 0.01 - t * 1.4);

        let px = cx + dxCenter * (0.95 + n.z * 0.08 + wave * 0.018);
        let py = cy + dyCenter * (0.95 + n.z * 0.08 + wave * 0.018);

        let boost = 0;
        if (mouse.active && !reducedMotion) {
          const dxMouse = px - mouse.x;
          const dyMouse = py - mouse.y;
          const distMouse = Math.hypot(dxMouse, dyMouse);
          if (distMouse > 0 && distMouse < mouseRadius) {
            const force = (1 - distMouse / mouseRadius) * 20 * n.z;
            px += (dxMouse / distMouse) * force;
            py += (dyMouse / distMouse) * force;
            boost = 1 - distMouse / mouseRadius;
          }
        }

        const size = n.baseSize * (0.72 + n.z * 0.34) + boost * 2.5;
        const alpha = Math.min(0.42, 0.12 + n.z * 0.22 + boost * 0.14);

        projected.push({
          px,
          py,
          size,
          alpha,
          rotation: n.rotation,
          rgb: activePalette[n.colorIndex] ?? activePalette[0],
          boost,
          iconIndex: n.iconIndex,
          colorIndex: n.colorIndex,
        });
      }

      for (let i = 0; i < projected.length; i += 1) {
        const a = projected[i];
        for (let j = i + 1; j < projected.length; j += 1) {
          const b = projected[j];
          const dx = a.px - b.px;
          const dy = a.py - b.py;
          const dist = Math.hypot(dx, dy);
          if (dist < maxLinkDist) {
            const linkAlpha =
              (1 - dist / maxLinkDist) * Math.min(a.alpha, b.alpha) * 0.85;
            if (linkAlpha > 0.008) {
              ctx.beginPath();
              ctx.moveTo(a.px, a.py);
              ctx.lineTo(b.px, b.py);
              ctx.strokeStyle = `rgba(${a.rgb}, ${linkAlpha.toFixed(3)})`;
              ctx.lineWidth = 0.85 + (a.boost + b.boost) * 0.45;
              ctx.stroke();
            }
          }
        }

        if (mouse.active && !reducedMotion) {
          const dxM = a.px - mouse.x;
          const dyM = a.py - mouse.y;
          const distM = Math.hypot(dxM, dyM);
          if (distM < 210) {
            const cursorAlpha = (1 - distM / 210) * 0.32;
            ctx.beginPath();
            ctx.moveTo(a.px, a.py);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.strokeStyle = `rgba(${a.rgb}, ${cursorAlpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      for (const pt of projected) {
        const sprite = sprites.get(`${themeKey}-${pt.colorIndex}-${pt.iconIndex}`);

        ctx.save();
        ctx.translate(pt.px, pt.py);

        ctx.beginPath();
        ctx.arc(0, 0, pt.size * 0.72, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${pt.rgb}, ${(pt.alpha * (0.05 + pt.boost * 0.08)).toFixed(3)})`;
        ctx.fill();

        if (pt.boost > 0.1 || pt.alpha > 0.28) {
          ctx.beginPath();
          ctx.arc(0, 0, pt.size * 0.72, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${pt.rgb}, ${(pt.alpha * 0.16).toFixed(3)})`;
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }

        if (sprite && sprite.complete && sprite.naturalWidth > 0) {
          ctx.rotate(pt.rotation);
          ctx.globalAlpha = pt.alpha;
          ctx.drawImage(sprite, -pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size);
        }

        ctx.restore();
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >

      <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:64px_64px] opacity-[0.2] [mask-image:radial-gradient(ellipse_at_center,transparent_22%,black_85%)]" />

      <div className="absolute -top-24 -left-24 h-80 w-80 rounded-full bg-sky-500/[0.07] blur-3xl dark:bg-sky-400/[0.09]" />
      <div className="absolute -right-24 -bottom-24 h-96 w-96 rounded-full bg-indigo-500/[0.07] blur-3xl dark:bg-indigo-400/[0.09]" />
      <div className="absolute top-1/2 left-1/2 h-72 w-[55%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-500/[0.035] blur-3xl" />

      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,var(--background)_10%,transparent_72%)] opacity-55" />
    </div>
  );
}
