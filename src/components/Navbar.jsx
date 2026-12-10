import React from "react";
import { Link } from "react-router-dom";
import SiteTabBar from "./SiteTabBar";

// Logo on the left; on PC the liquid tab bar sits on the right with its bead
// hanging below the header. On phones (<= 820px) the same bar is pinned to
// the bottom of the screen instead (rendered in App.jsx).
export default function Navbar() {
  return (
    <nav className="navbar" aria-label="Site header">
      <div className="navbar-container">
        <div className="navbar-inner">
          <div className="navbar-logo-section">
            <Link to="/" className="navbar-logo-link">
              <img src="/climate-hub-icon.png" alt="" className="navbar-logo-icon" width="40" height="40" />
              <div className="navbar-logo-text">
                <h1>Climate <span>Hub</span></h1>
                <p>Share. Learn. Act.</p>
              </div>
            </Link>
          </div>

          <SiteTabBar placement="top" />
        </div>
      </div>
    </nav>
  );
}
