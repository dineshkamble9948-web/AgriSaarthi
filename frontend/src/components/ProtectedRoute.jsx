import { Navigate, useLocation } from "react-router-dom";

export default function ProtectedRoute({
  token,
  user,
  farm,
  requireFarm = true,
  children
}) {
  const location = useLocation();

  if (!token || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requireFarm && !farm) {
    return <Navigate to="/farm-setup" replace />;
  }

  return children;
}
