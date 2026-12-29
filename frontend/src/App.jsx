import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import Chatbot from './pages/Chatbot';
import Weather from './pages/Weather';
import CropExplorer from './pages/CropExplorer';
import PricePrediction from './pages/PricePrediction';
import GovtSchemes from './pages/GovtSchemes';
import Settings from './pages/Settings';

function MainApp() {
  return (
    <AppLayout>
      <Routes>
        <Route path="/chat" element={<Chatbot />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/weather" element={<Weather />} />
        <Route path="/crops" element={<CropExplorer />} />
        <Route path="/predict" element={<PricePrediction />} />
        <Route path="/schemes" element={<GovtSchemes />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AppLayout>
  );
}

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Onboarding />} />
        <Route path="/*" element={<MainApp />} />
      </Routes>
    </Router>
  );
}

export default App;
