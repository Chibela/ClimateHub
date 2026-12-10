import React, { Suspense, lazy } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import SiteTabBar from "./components/SiteTabBar";
import LoadingSpinner from "./components/LoadingSpinner";

// Load each page only when it's visited (keeps framer-motion, dayjs etc.
// out of the initial bundle).
const Landing = lazy(() => import("./pages/Landing"));
const Community = lazy(() => import("./pages/Community"));
const CreatePost = lazy(() => import("./pages/CreatePost"));
const PostPage = lazy(() => import("./pages/PostPage"));
const Flashcards = lazy(() => import("./pages/Flashcards"));
const Quiz = lazy(() => import("./pages/Quiz"));
const NotFound = lazy(() => import("./pages/NotFound"));

export default function App() {
  const { pathname } = useLocation();
  // The landing page hero is full-bleed, so drop the main column's width cap there.
  const mainClass = pathname === "/" ? "app-main app-main--bleed" : "app-main";

  return (
    <div className="app-container">
      <Navbar />
      <main className={mainClass}>
        <Suspense fallback={<LoadingSpinner size={40} />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/community" element={<Community />} />
            <Route path="/create" element={<CreatePost />} />
            <Route path="/post/:id" element={<PostPage />} />
            <Route path="/flashcards" element={<Flashcards />} />
            <Route path="/quiz" element={<Quiz />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      {/* Phones only (hidden above 820px by CSS); the header has the PC version. */}
      <SiteTabBar placement="bottom" />
    </div>
  );
}
