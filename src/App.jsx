import React, { Suspense, lazy } from "react";
import { Routes, Route } from "react-router-dom";
import Navbar from "./components/Navbar";
import LoadingSpinner from "./components/LoadingSpinner";
import Landing from "./pages/Landing";

// Load each page only when it's visited (keeps framer-motion, dayjs etc.
// out of the initial bundle).
const Community = lazy(() => import("./pages/Community"));
const CreatePost = lazy(() => import("./pages/CreatePost"));
const PostPage = lazy(() => import("./pages/PostPage"));
const Flashcards = lazy(() => import("./pages/Flashcards"));
const Quiz = lazy(() => import("./pages/Quiz"));
const NotFound = lazy(() => import("./pages/NotFound"));

export default function App() {
  return (
    <div className="app-container">
      <Navbar />
      <main className="app-main">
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
    </div>
  );
}
