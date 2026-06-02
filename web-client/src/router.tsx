import { createBrowserRouter, Navigate } from "react-router-dom";
import { motion } from "framer-motion";
import { AuthForm } from "./features/auth/AuthForm";
import { LandingPage } from "./features/landing/LandingPage";
import { AppLayout } from "./layouts/AppLayout";
import { useAppStore } from "./store/useAppStore";

function LoadingScreen() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background:
          "radial-gradient(circle at top, rgba(139, 92, 246, 0.16), transparent 24%), radial-gradient(circle at bottom right, rgba(96, 165, 250, 0.08), transparent 18%), linear-gradient(180deg, #171b22 0%, #11151b 100%)",
        color: "var(--text-primary)",
      }}
      role="status"
      aria-live="polite"
      aria-label="Loading Cotton"
    >
      <div style={{ display: "grid", justifyItems: "center", gap: 14 }}>
        <motion.div
          aria-hidden="true"
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }}
          style={{
            width: 30,
            height: 30,
            borderRadius: "50%",
            border: "2px solid rgba(255, 255, 255, 0.14)",
            borderTopColor: "var(--accent)",
          }}
        />
        <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>Loading Cotton...</div>
      </div>
    </div>
  );
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const hasHydrated = useAppStore((state) => state.hasHydrated);

  if (!hasHydrated) {
    return <LoadingScreen />;
  }

  return <>{children}</>;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = useAppStore((state) => state.token);
  const user = useAppStore((state) => state.user);

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const token = useAppStore((state) => state.token);
  const user = useAppStore((state) => state.user);

  if (token && user) {
    return <Navigate to="/app" replace />;
  }

  return <>{children}</>;
}

export const router = createBrowserRouter([
  {
    path: "/",
    element: <LandingPage />,
  },
  {
    path: "/login",
    element: (
      <AuthGate>
        <PublicRoute>
          <AuthForm />
        </PublicRoute>
      </AuthGate>
    ),
  },
  {
    path: "/app",
    element: (
      <AuthGate>
        <ProtectedRoute>
          <AppLayout />
        </ProtectedRoute>
      </AuthGate>
    ),
  },
  {
    path: "*",
    element: <Navigate to="/" replace />,
  },
]);
