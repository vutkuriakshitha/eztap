import { Component } from 'react';

// Catches a crash in any page, so one bug shows a friendly message instead of a blank screen.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="app-shell" style={{ maxWidth: 560 }}>
        <div className="card" role="alert">
          <h3 style={{ marginBottom: '.5rem' }}>Something went wrong</h3>
          <p style={{ color: 'var(--text2)', marginBottom: '1rem' }}>
            This page hit an unexpected error. Reloading usually fixes it.
          </p>
          <button className="btn btn-solid" onClick={() => window.location.reload()}>Reload page</button>
        </div>
      </div>
    );
  }
}
