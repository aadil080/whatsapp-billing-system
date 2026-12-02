export function MockBanner() {
  return (
    <div className="banner" role="note">
      <strong>Mock mode.</strong> No backend is connected, so nothing is sent to WhatsApp. Receipts stay
      queued on this device.
    </div>
  );
}

export function Nav({ current }: { current: 'history' | 'settings' }) {
  return (
    <nav className="nav" aria-label="Pages">
      <a href="history.html" aria-current={current === 'history' ? 'page' : undefined}>
        Receipt history
      </a>
      <a href="settings.html" aria-current={current === 'settings' ? 'page' : undefined}>
        Settings and diagnostics
      </a>
    </nav>
  );
}
