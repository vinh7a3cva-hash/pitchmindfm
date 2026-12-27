import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'Đã xảy ra sự cố hiển thị ngoài ý muốn.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Log strictly non-sensitive runtime diagnostics
    console.error('[PitchMind FM ErrorBoundary]', error.name, info.componentStack?.slice(0, 300));
  }

  handleReload = (): void => {
    window.location.reload();
  };

  handleResetView = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-slate-100">
        <div className="max-w-md w-full fm-surface rounded-2xl p-6 border-rose-500/45 space-y-4 text-center">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7 text-rose-400" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-black text-white">Hệ thống Bảo vệ Giao diện đã kích hoạt</h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              Một thành phần gặp sự cố tạm thời nhưng dữ liệu sự nghiệp của bạn trong IndexedDB vẫn được bảo toàn an toàn.
            </p>
          </div>
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 text-left text-[11px] text-rose-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="break-words">{this.state.errorMessage}</span>
          </div>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleResetView}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 cursor-pointer transition"
            >
              Thử khôi phục
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tải lại ứng dụng
            </button>
          </div>
        </div>
      </div>
    );
  }
}
