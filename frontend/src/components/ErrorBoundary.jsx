import { Component } from 'react';

// A screen that throws while drawing used to leave a completely blank page. This catches it, shows what happened
// and lets the person go back. `resetKey` (the current path) clears the error as soon as they navigate elsewhere.
export default class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) {
    // the app was updated while open, so an old screen file no longer exists: one reload fetches the new version
    if (/dynamically imported module|Loading chunk|Importing a module script failed|error loading dynamically/i.test(String(error?.message || error))) {
      try { if (!sessionStorage.getItem('smu_chunk_reload')) { sessionStorage.setItem('smu_chunk_reload', '1'); window.location.reload(); return; } } catch { /* ignore */ }
    } try { console.error('Screen crashed:', error, info?.componentStack); } catch { /* ignore */ } }
  componentDidUpdate(prev) { if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null }); }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="screen" role="alert" style={{ display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
        <div style={{ display: 'grid', gap: 12, maxWidth: 320 }}>
          <b style={{ fontSize: 18 }}>Something went wrong</b>
          <span className="muted">This screen could not be shown. You can go back and try again.</span>
          <code style={{ fontSize: 12, opacity: 0.7, overflowWrap: 'anywhere' }}>{String(error?.message || error).slice(0, 160)}</code>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button className="btn btn-outline btn-sm" onClick={() => { this.setState({ error: null }); window.history.length > 1 ? window.history.back() : window.location.assign('/home'); }}>Go back</button>
            <button className="btn btn-sm" onClick={() => window.location.reload()}>Reload</button>
          </div>
        </div>
      </div>
    );
  }
}
