import { Routes, Route, Navigate } from "react-router-dom";
import OwnerRoute from "./authentication/OwnerRoute";
import Header from "./components/Header";
import PageHeader from "./components/PageHeader";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Cadastro from "./pages/Cadastro.jsx";
import Agenda from "./pages/Agenda";
import AgendamentoPage from "./pages/AgendamentoPage.jsx";
import Clientes from "./pages/Clientes";
import Marketing from "./components/Marketing";

import Compromissos from "./pages/Compromissos";
import Prontuario from "./pages/Prontuario";
import Dashboard from "./pages/Dashboard";
import Consulta from "./pages/Consulta";
import AdminPremium from "./pages/AdminPremium.jsx";
import ContaPremium from "./pages/ContaPremium.jsx";
import { AppProvider } from "./context/AppContext.jsx";
import PausaGate from "./authentication/PausaGate.jsx";
import ProtectedRoute from "./authentication/ProtectedRoute";
import ProximaConsultaAviso from "./components/ProximaConsultaAviso.jsx";
function ProtectedPage({ children }) {
  return (
    <ProtectedRoute>
      <div
        style={{
          maxWidth: 1480,
          margin: "0 auto",
          padding: "26px 20px 0",
        }}
      >
        <PageHeader />
      </div>

      {children}
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <PausaGate>
    <AppProvider>
      <Header />
 <ProximaConsultaAviso />
      <Routes>
        {/* PUBLIC PAGES */}

        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/pausa" element={<Navigate to="/login" replace />} />
        <Route path="/cadastro" element={<Cadastro />} />
        <Route path="/marketing" element={<Marketing />} />
        

        {/* DASHBOARD */}

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/owner-admin"
          element={
            <OwnerRoute>
              <AdminPremium />
            </OwnerRoute>
          }
        />

        <Route path="/admin-premium" element={<ProtectedRoute><ContaPremium /></ProtectedRoute>} />

        {/* AGENDA - WITHOUT DUPLICATE HEADER */}

        <Route
          path="/agenda"
          element={
            <ProtectedRoute>
              <Agenda />
            </ProtectedRoute>
          }
        />

        {/* OTHER PROTECTED PAGES WITH PREMIUM HEADER */}

        <Route
          path="/agendar"
          element={
            <ProtectedPage>
              <AgendamentoPage />
            </ProtectedPage>
          }
        />

        <Route
          path="/clientes"
          element={
            <ProtectedPage>
              <Clientes />
            </ProtectedPage>
          }
        />

        <Route
          path="/compromissos"
          element={
            <ProtectedPage>
              <Compromissos />
            </ProtectedPage>
          }
        />

        <Route
          path="/prontuario"
          element={
            <ProtectedPage>
              <Prontuario />
            </ProtectedPage>
          }
        />
        <Route
          path="/team"
          element={
            <ProtectedRoute>
              <Navigate to="/admin-premium" replace />
            </ProtectedRoute>
          }
        />

        <Route
          path="/consulta"
          element={
            <ProtectedPage>
              <Consulta />
            </ProtectedPage>
          }
        />
      </Routes>
    </AppProvider>
    </PausaGate>
  );
}


