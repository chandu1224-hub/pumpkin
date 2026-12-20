import React from "react";

/**
 * ErrorBoundary component for Pumpkin that catches render-time crashes
 * and offers a reload instead of leaving the user on a blank screen.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Surface it in the console for diagnostics; Pumpkin has no error-reporting
    // backend wired up, so this intentionally doesn't call out to the network.
    console.error("Pumpkin crashed:", error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="app-shell crash-screen">
        <div className="crash-card">
          <div className="modal-emoji">🎃</div>
          <div className="eyebrow">SOMETHING WENT SIDEWAYS</div>
          <h2>Pumpkin hit a snag.</h2>
          <p>An unexpected error stopped the app. Reloading usually fixes it; your rooms and messages are safe.</p>
          <button className="primary-button full-button" onClick={() => window.location.reload()}>
            Reload Pumpkin
          </button>
        </div>
      </main>
    );
  }
}