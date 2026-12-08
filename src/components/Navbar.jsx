import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";

export default function Navbar() {
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  // Let Escape close the mobile menu.
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <nav className="navbar">
      <div className="navbar-container">
        <div className="navbar-inner">
          <div className="navbar-logo-section">
            <Link to="/" className="navbar-logo-link" onClick={close}>
              <img src="/climate-hub-icon.png" alt="" className="navbar-logo-icon" width="40" height="40" />
              <div className="navbar-logo-text">
                <h1>Climate <span>Hub</span></h1>
                <p>Share. Learn. Act.</p>
              </div>
            </Link>
          </div>

          <button
            type="button"
            className="navbar-toggle"
            aria-expanded={open}
            aria-controls="primary-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((o) => !o)}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {open ? (
                <path d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>

          <div id="primary-nav" className={`navbar-nav ${open ? "open" : ""}`}>
            <Link to="/" onClick={close} className={`navbar-nav-link ${loc.pathname === "/" ? "active" : ""}`}>Home</Link>
            <Link to="/community" onClick={close} className={`navbar-nav-link ${loc.pathname.startsWith("/community") ? "active" : ""}`}>Community</Link>
            <Link to="/create" onClick={close} className="navbar-nav-btn">Create Post</Link>
            <Link to="/flashcards" onClick={close} className={`navbar-nav-link ${loc.pathname === "/flashcards" ? "active" : ""}`}>Learn</Link>
            <Link to="/quiz" onClick={close} className={`navbar-nav-link ${loc.pathname === "/quiz" ? "active" : ""}`}>Quiz</Link>
          </div>
        </div>
      </div>
    </nav>
  );
}
