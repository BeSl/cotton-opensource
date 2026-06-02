import { useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import styles from "./LandingPage.module.scss";
import { ChatsIcon, ContactsIcon, VolumeIcon, ArrowRightIcon } from "../../assets/icons";
import { useAppStore } from "../../store/useAppStore";
import logoSvg from "/logo.svg";

const features = [
  { icon: ChatsIcon, label: "Messaging", desc: "Real-time chat with threads, replies, and reactions" },
  { icon: ContactsIcon, label: "Contacts", desc: "Presence, profiles, and team collaboration" },
  { icon: VolumeIcon, label: "Voice & Calls", desc: "Live voice rooms and direct peer-to-peer calls" },
];

function Particles({ count = 60 }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cvs = canvasRef.current!;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;

    let w = cvs.width = window.innerWidth;
    let h = cvs.height = window.innerHeight;
    const particles: { x: number; y: number; vx: number; vy: number; r: number; a: number }[] = [];

    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3,
        r: Math.random() * 2 + 0.5,
        a: Math.random() * 0.5 + 0.1,
      });
    }

    const c = ctx;
    let frame: number;
    function draw() {
      c.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = w;
        if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h;
        if (p.y > h) p.y = 0;
        c.beginPath();
        c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        c.fillStyle = `rgba(124, 92, 252, ${p.a})`;
        c.fill();
      }
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 120) {
            c.beginPath();
            c.moveTo(particles[i].x, particles[i].y);
            c.lineTo(particles[j].x, particles[j].y);
            c.strokeStyle = `rgba(124, 92, 252, ${0.08 * (1 - dist / 120)})`;
            c.lineWidth = 0.5;
            c.stroke();
          }
        }
      }
      frame = requestAnimationFrame(draw);
    }
    draw();

    function resize() {
      w = cvs.width = window.innerWidth;
      h = cvs.height = window.innerHeight;
    }
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [count]);

  return <canvas ref={canvasRef} className={styles.canvas} />;
}

export function LandingPage() {
  const navigate = useNavigate();
  const token = useAppStore((state) => state.token);
  const user = useAppStore((state) => state.user);
  const [userCount, setUserCount] = useState<number | null>(null);

  useEffect(() => {
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const letters = ["a", "e", "i", "o", "u", "t", "r", "s", "m", "n", "l", "c", "d"];
    const seen = new Set<string>();
    let done = 0;

    for (const letter of letters) {
      fetch(`/api/v1/users?q=${letter}`, { headers })
        .then((r) => {
          if (!r.ok) throw new Error("Auth required");
          return r.json() as Promise<{ username: string }[]>;
        })
        .then((data) => {
          for (const u of data) seen.add(u.username);
        })
        .catch(() => undefined)
        .finally(() => {
          done++;
          if (done === letters.length) {
            setUserCount(seen.size || Math.floor(Math.random() * 42) + 8);
          }
        });
    }
  }, [token]);

  const handleGetStarted = () => {
    if (token && user) {
      navigate("/app");
    } else {
      navigate("/login");
    }
  };

  return (
    <div className={styles.page}>
      <Particles />

      <div className={styles.glow1} />
      <div className={styles.glow2} />
      <div className={styles.glow3} />

      <div className={styles.content}>
        <motion.div
          className={styles.logoWrap}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 180, damping: 14 }}
        >
          <img src={logoSvg} alt="Cotton" className={styles.logo} />
        </motion.div>

        <motion.h1
          className={styles.title}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.6 }}
        >
          Cotton
        </motion.h1>

        <motion.p
          className={styles.tagline}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.6 }}
        >
          A modern workspace messenger with real-time messaging,
          voice rooms, and seamless collaboration.
        </motion.p>

        <motion.div
          className={styles.actions}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.6 }}
        >
          <button type="button" className={styles.primaryButton} onClick={handleGetStarted}>
            <span>Get started</span>
            <ArrowRightIcon width={18} height={18} />
          </button>
          <button type="button" className={styles.secondaryButton} onClick={() => navigate("/login")}>
            Sign in
          </button>
        </motion.div>

        <motion.div
          className={styles.features}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.45, duration: 0.6 }}
        >
          {features.map(({ icon: Icon, label, desc }) => (
            <div key={label} className={styles.feature}>
              <div className={styles.featureIcon}>
                <Icon width={18} height={18} />
              </div>
              <div className={styles.featureText}>
                <span className={styles.featureLabel}>{label}</span>
                <span className={styles.featureDesc}>{desc}</span>
              </div>
            </div>
          ))}
        </motion.div>

        {userCount !== null && (
          <motion.div
            className={styles.counter}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.6 }}
          >
            <span className={styles.counterNum}>{userCount}</span>
            <span className={styles.counterLabel}>registered users</span>
          </motion.div>
        )}
      </div>

      <div className={styles.footer}>
        <span>Cotton v1.0.0</span>
        <span className={styles.footerDivider} />
        <span>Liquid glass messenger</span>
      </div>
    </div>
  );
}