import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/plus-jakarta-sans';
import './index.css';
import App from './App';
import { LanguageProvider } from './lib/i18n';
import { ToastProvider } from './context/ToastContext';
import { AppProvider } from './context/AppContext';
import { PrintProvider } from './context/PrintContext';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <LanguageProvider>
        <ToastProvider>
          <AppProvider>
            <PrintProvider>
              <App />
            </PrintProvider>
          </AppProvider>
        </ToastProvider>
      </LanguageProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
