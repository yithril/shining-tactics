import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const root = createRoot(document.getElementById('root')!);

async function bootstrap() {
  if (__BUILD_TARGET__ === 'game') {
    const { PlayerApp } = await import('./PlayerApp');
    root.render(
      <StrictMode>
        <PlayerApp />
      </StrictMode>,
    );
  } else {
    const { App } = await import('./App');
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  }
}

void bootstrap();
