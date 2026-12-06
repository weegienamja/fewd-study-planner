import { BrowserRouter, Routes, Route, Navigate } from "react-router";
import { useContext } from "react";
import { AuthContext } from "./context/AuthContext";
import Access from "./pages/Access";
import Dashboard from "./pages/Dashboard";

export default function App() {
  const { userId } = useContext(AuthContext);
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={userId ? <Navigate to="/dashboard" replace /> : <Access key="login" />} />
        <Route path="/register" element={userId ? <Navigate to="/dashboard" replace /> : <Access key="register" register />} />
        <Route path="/dashboard" element={userId ? <Dashboard key={userId} /> : <Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
