import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AdminConsoleApp } from './components/AdminConsoleApp';
import './index.css';

createRoot(document.getElementById('admin-root')!).render(
  <StrictMode>
    <AdminConsoleApp />
  </StrictMode>
);
