import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/** Evita la pantalla en blanco: ante un fallo de render muestra un mensaje legible y permite recargar. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Solo consola: nunca se envía nada fuera del navegador.
    console.error('Error de render capturado:', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1rem',
          padding: '2rem',
          textAlign: 'center',
          background: '#0a0d14',
          color: '#f1f5f9',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <h1 style={{ fontSize: '1.5rem', margin: 0 }}>Algo salió mal</h1>
        <p style={{ maxWidth: '32rem', margin: 0, color: '#cbd5e1' }}>
          Códice Studio encontró un error inesperado y no pudo mostrar esta pantalla. Recarga la página para
          volver a intentarlo; tus datos locales no se han tocado.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            padding: '0.6rem 1.25rem',
            borderRadius: '0.5rem',
            border: '1px solid #0ea5e9',
            background: '#0ea5e9',
            color: '#0a0d14',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Recargar la página
        </button>
      </div>
    );
  }
}
