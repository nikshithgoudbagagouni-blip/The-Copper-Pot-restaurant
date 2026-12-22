import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';

// Pages
import Login from './pages/Login';
import CustomerMenu from './pages/CustomerMenu';
import WaiterDashboard from './pages/WaiterDashboard';
import KitchenDashboard from './pages/KitchenDashboard';
import AdminDashboard from './pages/AdminDashboard';

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* Public Customer Ordering Flows */}
          <Route path="/table/:qr_code_key" element={<CustomerMenu />} />

          {/* Core Staff & Admin Logins */}
          <Route path="/login" element={<Login />} />

          {/* Protected Dashboards */}
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/waiter" element={<WaiterDashboard />} />
          <Route path="/kitchen" element={<KitchenDashboard />} />

          {/* Root Redirects */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
