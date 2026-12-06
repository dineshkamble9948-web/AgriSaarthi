import { Navigate, useLocation } from "react-router-dom";

export default function ProtectedRoute({
  user,
  farm,
  requireFarm = true,
  children
}) {
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requireFarm && !farm) {
    return <Navigate to="/farm-setup" replace />;
  }

  return children;
}
