import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { CardPrefsProvider } from './context/CardPrefsContext';
import './styles/tokens.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <CardPrefsProvider>
      <App />
    </CardPrefsProvider>
  </React.StrictMode>,
);
