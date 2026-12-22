import { Suspense, lazy } from "react";
import { Routes, Route } from "react-router-dom";
import Homepage from "./pages/Homepage";

const ConverterPage = lazy(() => import("./pages/ConverterPage"));
const ContactPage = lazy(() => import("./pages/ContactPage"));
const AboutPage = lazy(() => import("./pages/AboutPage"));
const BlogPage = lazy(() => import("./pages/BlogPage"));
const PrivacyPolicy = lazy(() => import("./pages/privacy"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

function RouteFallback() {
  return (
    <div className="flex min-h-[100svh] flex-col bg-canvas">
      <div className="h-16 border-b border-line bg-canvas" />
      <div className="flex flex-1 items-center justify-center">
        <div
          className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-accent"
          aria-label="Loading page"
          role="status"
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<Homepage />} />
        <Route path="/converter/:slug" element={<ConverterPage />} />
        <Route path="/contactpage" element={<ContactPage />} />
        <Route path="/aboutpage" element={<AboutPage />} />
        <Route path="/blogpage" element={<BlogPage />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

