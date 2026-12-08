import React from "react";
import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="post-page-container">
      <h2 className="post-page-title">Page not found</h2>
      <p className="post-page-content">
        We couldn't find that page. <Link to="/">Go back home</Link> or{" "}
        <Link to="/community">explore the community</Link>.
      </p>
    </div>
  );
}
