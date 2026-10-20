/**
 * @file Client entry point: loads global styles and mounts the app.
 * @author Kevin Tran
 * @version 1.0
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/variables.css';
import './styles/global.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
