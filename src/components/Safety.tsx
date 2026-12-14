import { Component, type ReactNode } from 'react';

/**
 * If anything on the page fails while it is being drawn, the visitor gets a plain message and a way
 * back, not an empty screen. Nothing is sent anywhere, and the checks saved in the browser are not touched.
 */
export class Safety extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  /** Back to the start page: forget the open brief (a refresh would otherwise open it again) and load the page afresh. */
  restart = () => {
    try {
      window.history.replaceState(null, '', window.location.pathname);
    } catch {
      /* the reload below is enough */
    }
    window.location.reload();
  };

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="app">
        <main className="oops" role="alert">
          <h1>This page could not be shown</h1>
          <p>
            Something went wrong while the page was being drawn. Nothing was sent anywhere, and the checks saved in this browser are still
            there. Go back to the start and open your check again.
          </p>
          <button type="button" className="primary" onClick={this.restart}>
            Back to the start
          </button>
        </main>
      </div>
    );
  }
}
