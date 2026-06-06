import React, { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends React.Component<Props, State> {
  props!: Props;
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in App:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-screen flex items-center justify-center bg-[#0f0f0f] text-white p-6 font-sans">
          <div className="max-w-md w-full bg-[#161616] rounded-3xl border border-white/5 p-8 text-center shadow-2xl relative overflow-hidden">
            {/* Ambient Background Aura */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 bg-red-500/10 rounded-full blur-3xl pointer-events-none" />

            {/* Error Icon */}
            <div className="w-16 h-16 bg-red-500/10 border border-red-500/20 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-sm">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <h1 className="text-xl font-bold tracking-tight mb-2">Something went wrong</h1>
            <p className="text-xs text-gray-400 mb-6 leading-relaxed max-w-xs mx-auto">
              An unexpected runtime error has occurred. We apologize for the inconvenience.
            </p>

            {this.state.error && (
              <div className="mb-6 p-4 bg-black/40 border border-white/5 rounded-xl text-left font-mono text-[10px] text-red-400 max-h-32 overflow-y-auto break-all select-all">
                <span className="font-bold block mb-1">Error details:</span>
                {this.state.error.toString()}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 items-center justify-center">
              <button
                onClick={this.handleReload}
                className="w-full sm:w-auto h-10 px-5 rounded-xl bg-[#0b5cff] hover:bg-[#0746cb] text-white text-xs font-bold transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[#0b5cff]/10"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reload Page
              </button>
              <button
                onClick={this.handleGoHome}
                className="w-full sm:w-auto h-10 px-5 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-bold transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                Go to Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
