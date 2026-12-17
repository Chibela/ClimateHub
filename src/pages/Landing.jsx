import React, { useState } from "react";
import { Link } from "react-router-dom";
import ScrollExpandMedia from "@/components/ui/scroll-expansion-hero";
// Background: wind turbines on a forested hillside, by Taweesak Jang on
// Unsplash (Unsplash License)
// https://unsplash.com/photos/a-group-of-wind-turbines-on-top-of-a-lush-green-hillside-VxrqDeapMak
import bgImg from "../assets/wind-turbines-bg.jpg";
// Phone background (portrait): wind turbines on green hills, by Spencer DeMera
// on Unsplash (Unsplash License)
// https://unsplash.com/photos/green-hills-with-wind-turbines-under-a-bright-blue-sky-2BXtXc9CzS8
import bgImgMobile from "../assets/wind-turbines-bg-mobile.jpg";

// Hero video: "A rainbow is seen over the Victoria Falls", free on Pexels
// (Pexels License) — https://www.pexels.com/video/a-rainbow-is-seen-over-the-victoria-falls-16680519/
// Served straight from Pexels' CDN as native MP4, so there is no player UI.
const HERO_VIDEO = {
  uhd: "https://videos.pexels.com/video-files/16680519/16680519-uhd_3840_2160_24fps.mp4", // 4K, ~51 MB
  hd: "https://videos.pexels.com/video-files/16680519/16680519-hd_1920_1080_24fps.mp4", // 1080p, ~12 MB
  poster: "https://images.pexels.com/videos/16680519/pexels-photo-16680519.jpeg?auto=compress&cs=tinysrgb&w=1920",
};

export default function Landing() {
  // Full 4K on tablets/desktops; phones can't display more than 1080p in the
  // hero box anyway, so they get the much lighter HD file.
  const [videoSrc] = useState(() =>
    window.matchMedia("(min-width: 768px)").matches ? HERO_VIDEO.uhd : HERO_VIDEO.hd
  );

  return (
    <ScrollExpandMedia
      mediaType="video"
      mediaSrc={videoSrc}
      posterSrc={HERO_VIDEO.poster}
      bgImageSrc={bgImg}
      bgImageMobileSrc={bgImgMobile}
      title="Turn Small Actions Into Global Impact"
      date="Climate Hub"
      scrollToExpand="Scroll to explore"
    >
      <div className="landing-container max-w-4xl mx-auto">
        <p className="landing-hero-subtitle text-center">
          Share how you're fighting climate change, learn new facts, and inspire others.
        </p>
        <div className="landing-hero-buttons justify-center">
          <Link to="/community" state={{ compose: 1 }} className="btn btn-primary">Create Post</Link>
          <Link to="/community" className="btn btn-secondary">Explore Community</Link>
        </div>

        <section className="landing-features">
          <div className="card">
            <h3>Share</h3>
            <p>Post images & stories about your climate actions.</p>
          </div>
          <div className="card">
            <h3>Learn</h3>
            <p>Animated flashcards & light quizzes.</p>
          </div>
          <div className="card">
            <h3>Inspire</h3>
            <p>Like, comment, repost; build a community.</p>
          </div>
        </section>
      </div>
    </ScrollExpandMedia>
  );
}
