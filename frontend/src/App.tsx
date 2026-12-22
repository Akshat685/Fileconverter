import { Routes, Route } from "react-router-dom";
import Homepage from "./pages/Homepage";
import ConverterPage from "./pages/ConverterPage";
import ContactPage from "./pages/ContactPage";
import AboutPage from "./pages/AboutPage";
import BlogPage from "./pages/BlogPage";
import PrivacyPolicy from "./pages/privacy";
import NotFoundPage from "./pages/NotFoundPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Homepage />} />
      <Route path="/converter/:slug" element={<ConverterPage />} />
      <Route path="/contactpage" element={<ContactPage />} />
      <Route path="/aboutpage" element={<AboutPage />} />
      <Route path="/blogpage" element={<BlogPage />} />
      <Route path="/privacy" element={<PrivacyPolicy />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

