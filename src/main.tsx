import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import { DataProvider } from './state/DataContext';
import { RouterProvider } from './state/FilterContext';
import { ThemeProvider } from './state/ThemeContext';
import { Shell } from './components/Shell';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <RouterProvider>
        <DataProvider>
          <Shell />
        </DataProvider>
      </RouterProvider>
    </ThemeProvider>
  </StrictMode>,
);
