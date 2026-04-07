import { createBrowserRouter, Navigate } from "react-router-dom";
import { AuthForm } from "./features/auth/AuthForm";
import { AppLayout } from "./layouts/AppLayout";
import { useAppStore } from "./store/useAppStore";

function AuthGate({ children }: { children: React.ReactNode }) {
  const hasHydrated = useAppStore((state) => state.hasHydrated);

  if (!hasHydrated) {
    return <div style={{ minHeight: "100vh", background: "#0b1020" }} />;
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
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

export const router = createBrowserRouter([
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
    path: "/",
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
