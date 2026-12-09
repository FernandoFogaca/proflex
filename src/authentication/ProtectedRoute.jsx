
import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../services/firebase";
import CarregamentoPF from "../components/CarregamentoPF.jsx";

export default function ProtectedRoute({ children }) {
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user || !user.emailVerified) {
        setStatus("unauthenticated");
      } else {
        setStatus("authenticated");
      }
    });

    return () => unsubscribe();
  }, []);

  if (status === "loading") {
    return <div className="container py-4"><CarregamentoPF texto="Verificando acesso" /></div>;
  }

  if (status === "unauthenticated") {
    return <Navigate to="/login" replace />;
  }

  return children;
}
